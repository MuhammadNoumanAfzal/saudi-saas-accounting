BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
-- Only new posting transitions are checked; existing financial history is preserved.
CREATE OR REPLACE FUNCTION accounting_assert_date_open(org uuid,branch uuid,day date) RETURNS void LANGUAGE plpgsql AS $$
DECLARE p accounting_periods;
BEGIN
 SELECT * INTO p FROM accounting_periods WHERE organization_id=org AND status='CLOSED'
  AND (branch_id IS NULL OR branch_id=branch OR branch IS NULL) AND day BETWEEN start_date AND end_date ORDER BY start_date,id LIMIT 1;
 IF p.id IS NOT NULL THEN
  RAISE EXCEPTION 'ACCOUNTING_PERIOD_CLOSED: Period is closed/locked for posting: % (%) on %',p.name,p.id,day USING ERRCODE='P0001';
 END IF;
 IF day IS NULL OR NOT EXISTS(SELECT 1 FROM accounting_periods WHERE organization_id=org
   AND (branch_id IS NULL OR branch_id=branch) AND status IN ('OPEN','REVIEWED') AND day BETWEEN start_date AND end_date) THEN
  RAISE EXCEPTION 'ACCOUNTING_PERIOD_REQUIRED: Define an open accounting period covering % before posting',day USING ERRCODE='P0001';
 END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS manual_journal_one_reversal
 ON journal_entries(organization_id,source_document_id) WHERE source_document_type='MANUAL_JOURNAL_REVERSAL';

-- Open launch access removes commercial plan locks, never approval requirements.
-- Preserve the installed approval function's decisions and audit checks.
DO $$
DECLARE definition text; marker text := 'IF NOT EXISTS(SELECT 1 FROM organization_subscriptions';
BEGIN
 SELECT pg_get_functiondef('approval_assert(text,uuid)'::regprocedure) INTO definition;
 IF position('app.all_modules_open' in definition)=0 THEN
  IF position(marker in definition)=0 THEN RAISE EXCEPTION 'Approval entitlement clause was not found; review the installed approval function before migration'; END IF;
  EXECUTE replace(definition,marker,'IF current_setting(''app.all_modules_open'',true) IS DISTINCT FROM ''true'' AND NOT EXISTS(SELECT 1 FROM organization_subscriptions');
 END IF;
END $$;

CREATE OR REPLACE FUNCTION manual_journal_party_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE j journal_entries; original journal_entries; invalid integer;
BEGIN
 IF TG_TABLE_NAME='journal_entries' THEN SELECT * INTO j FROM journal_entries WHERE id=NEW.id;
 ELSE SELECT * INTO j FROM journal_entries WHERE id=NEW.journal_entry_id; END IF;
 IF j.status<>'POSTED' OR j.source_document_type NOT IN ('MANUAL_JOURNAL','MANUAL_JOURNAL_REVERSAL') THEN RETURN NULL; END IF;
 IF j.source_document_type='MANUAL_JOURNAL_REVERSAL' THEN
  SELECT * INTO original FROM journal_entries WHERE id=j.source_document_id AND organization_id=j.organization_id
   AND branch_id IS NOT DISTINCT FROM j.branch_id AND source_document_type='MANUAL_JOURNAL' AND status='POSTED';
  IF original.id IS NULL OR EXISTS(
   (SELECT account_id,party_id,statement_currency,credit,debit,sort_order FROM journal_entry_lines WHERE journal_entry_id=original.id
    EXCEPT ALL SELECT account_id,party_id,statement_currency,debit,credit,sort_order FROM journal_entry_lines WHERE journal_entry_id=j.id)
   UNION ALL
   (SELECT account_id,party_id,statement_currency,debit,credit,sort_order FROM journal_entry_lines WHERE journal_entry_id=j.id
    EXCEPT ALL SELECT account_id,party_id,statement_currency,credit,debit,sort_order FROM journal_entry_lines WHERE journal_entry_id=original.id)) THEN
   RAISE EXCEPTION 'Reversal must preserve every original account, party, currency and amount with debit/credit swapped' USING ERRCODE='23514';
  END IF;
  PERFORM approval_assert('JOURNAL',j.id);
  -- Legacy unattributed originals can be cancelled by an exact opposite voucher;
  -- their immutable attribution is never fabricated or rewritten.
  RETURN NULL;
 END IF;
 SELECT count(*) INTO invalid FROM journal_entry_lines l JOIN accounts a ON a.id=l.account_id
 WHERE l.journal_entry_id=j.id AND (
  (a.code IN ('10300','20100') AND (l.party_id IS NULL OR NOT EXISTS(
    SELECT 1 FROM business_parties p JOIN party_roles r ON r.party_id=p.id AND r.organization_id=p.organization_id
    WHERE p.id=l.party_id AND p.organization_id=j.organization_id AND (p.branch_id IS NULL OR p.branch_id IS NOT DISTINCT FROM j.branch_id)
      AND r.role::text=CASE a.code WHEN '10300' THEN 'customer' ELSE 'supplier' END)))
  OR (a.code NOT IN ('10300','20100') AND l.party_id IS NOT NULL));
 IF invalid>0 THEN RAISE EXCEPTION 'Manual AR/AP journal lines require an owned Customer/Supplier matching the control account and branch' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS manual_journal_party_entry ON journal_entries;
CREATE CONSTRAINT TRIGGER manual_journal_party_entry AFTER INSERT OR UPDATE ON journal_entries DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION manual_journal_party_guard();
DROP TRIGGER IF EXISTS manual_journal_party_line ON journal_entry_lines;
CREATE CONSTRAINT TRIGGER manual_journal_party_line AFTER INSERT OR UPDATE ON journal_entry_lines DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION manual_journal_party_guard();
COMMIT;
