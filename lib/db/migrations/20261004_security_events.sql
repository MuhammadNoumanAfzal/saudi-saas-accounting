BEGIN;
CREATE TABLE IF NOT EXISTS account_security_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 action text NOT NULL, result text NOT NULL CHECK(result IN ('REQUESTED','COMPLETED','PARTIAL','FAILED')),
 affected_count integer NOT NULL DEFAULT 0, preserve_current boolean NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS account_security_events_user_date_idx ON account_security_events(user_id,created_at,id);
CREATE OR REPLACE FUNCTION account_security_event_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Account security evidence is immutable' USING ERRCODE='23514'; END $$;
DROP TRIGGER IF EXISTS account_security_event_history ON account_security_events;
CREATE TRIGGER account_security_event_history BEFORE UPDATE OR DELETE ON account_security_events FOR EACH ROW EXECUTE FUNCTION account_security_event_immutable();
COMMIT;
