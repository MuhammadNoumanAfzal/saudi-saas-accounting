-- Additive migration: Per-User Granular Module Access (RBAC)
ALTER TABLE organization_memberships ADD COLUMN IF NOT EXISTS allowed_modules JSONB;
