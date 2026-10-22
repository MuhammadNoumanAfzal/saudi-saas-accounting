BEGIN;
DO $migration$
BEGIN
  IF to_regclass('public.organization_feature_grants') IS NULL THEN
    CREATE TABLE organization_feature_grants (
      organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      feature_key text NOT NULL,
      enabled boolean NOT NULL DEFAULT true,
      source text NOT NULL DEFAULT 'grandfathered',
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (organization_id,feature_key)
    );
    -- One-time snapshot only: rerunning this migration must not grandfather new tenants.
    INSERT INTO organization_feature_grants(organization_id,feature_key)
    SELECT DISTINCT o.id, f.feature
    FROM organizations o
    CROSS JOIN (VALUES
      ('sales','credit_debit_notes'),('sales','server_pdfs'),
      ('reports','better_ledgers'),('reports','advanced_aging'),('reports','server_pdfs'),
      ('accounting','banking'),('accounting','reconciliation'),('accounting','bank_import_matching')
    ) f(module,feature)
    WHERE EXISTS (SELECT 1 FROM organization_modules m WHERE m.organization_id=o.id AND m.module_key=f.module AND m.enabled AND m.suspended_at IS NULL)
       OR EXISTS (SELECT 1 FROM organization_subscriptions s JOIN subscription_plans p ON p.key=s.plan_key
         WHERE s.organization_id=o.id AND s.status='ACTIVE' AND s.suspended_at IS NULL AND p.is_active AND p.included_modules ? f.module);
  END IF;
END
$migration$;
DO $legacy$
BEGIN
  IF to_regclass('public.organization_plan_legacy_access') IS NULL THEN
    CREATE TABLE organization_plan_legacy_access (
      organization_id uuid PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
      module_keys jsonb NOT NULL DEFAULT '[]'::jsonb
    );
    INSERT INTO organization_plan_legacy_access(organization_id,module_keys)
    SELECT o.id,coalesce((SELECT jsonb_agg(DISTINCT keys.key) FROM (
      SELECT module_key as key FROM organization_modules WHERE organization_id=o.id AND enabled AND suspended_at IS NULL
      UNION SELECT jsonb_array_elements_text(p.included_modules) FROM organization_subscriptions s JOIN subscription_plans p ON p.key=s.plan_key
        WHERE s.organization_id=o.id AND s.status='ACTIVE' AND s.suspended_at IS NULL AND p.is_active
    ) keys),'[]'::jsonb) FROM organizations o;
  END IF;
END
$legacy$;
INSERT INTO subscription_plans(key,name,description,included_modules,limits,sort_order)
VALUES
 ('plus','Plus','Purchases, banking, reconciliation and enhanced statements.','["finance","sales","catalog","reports","zatca","branches","users","purchases","accounting","banking"]','{}',20),
 ('premium','Premium','Advanced aging, linked notes, server PDFs and bank statement matching.','["finance","sales","catalog","reports","zatca","branches","users","purchases","accounting","banking"]','{}',30)
ON CONFLICT(key) DO NOTHING;
COMMIT;

