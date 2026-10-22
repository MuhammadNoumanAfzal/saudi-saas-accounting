import type { ModuleKey } from './index';

export type PlanKey = 'starter' | 'plus' | 'premium' | 'enterprise';
export const PLAN_KEYS = ['starter', 'plus', 'premium', 'enterprise'] as const;
export type FeatureKey = keyof typeof FEATURE_PLANS;
export const FEATURE_PLANS = {
  invoicing: 'starter', customers: 'starter', catalog: 'starter', basic_reports: 'starter',
  basic_zatca: 'starter', payments: 'starter',
  purchases: 'plus', banking: 'plus', reconciliation: 'plus', recurring_invoices: 'plus', better_ledgers: 'plus',
  advanced_aging: 'premium', credit_debit_notes: 'premium', server_pdfs: 'premium',
  bank_import_matching: 'premium', bulk_zatca: 'premium', approval_workflows: 'premium',
  custom_api: 'enterprise', dedicated_db: 'enterprise', advanced_integrations: 'enterprise',
} as const;
export const PLANNED_FEATURES: readonly FeatureKey[] = ['custom_api', 'dedicated_db', 'advanced_integrations'];
export const PLAN_MODULES: Record<PlanKey, readonly ModuleKey[]> = {
  starter: ['finance','sales','catalog','reports','zatca','branches','users'],
  plus: ['finance','sales','catalog','reports','zatca','branches','users','purchases','accounting','banking'],
  premium: ['finance','sales','catalog','reports','zatca','branches','users','purchases','accounting','banking'],
  enterprise: ['finance','sales','catalog','reports','zatca','branches','users','purchases','accounting','banking','inventory'],
};
export function normalizePlan(value: string): PlanKey | null {
  // Legacy Professional retains its historical commercial identity and maps to Plus.
  if (value === 'professional') return 'plus';
  return PLAN_KEYS.includes(value as PlanKey) ? value as PlanKey : null;
}
export function featuresForPlan(plan: string): FeatureKey[] {
  const normalized = normalizePlan(plan);
  if (!normalized) return [];
  return (Object.keys(FEATURE_PLANS) as FeatureKey[]).filter(key => PLAN_KEYS.indexOf(normalized) >= PLAN_KEYS.indexOf(FEATURE_PLANS[key]));
}
export function featureForPath(path: string): FeatureKey | null {
  const clean = path.split('?')[0];
  if(clean.startsWith('/accounting/approvals'))return 'approval_workflows';
  if(clean.startsWith('/settings/zatca/bulk'))return 'bulk_zatca';
  if (clean.startsWith('/finance/recurring-invoices')) return 'recurring_invoices';
  if (clean.startsWith('/accounting/banking') || clean.startsWith('/finance/banking')) return 'banking';
  if (/^\/finance\/(suppliers|bills|expenses)/.test(clean)) return 'purchases';
  if (/^\/reports\/(customer-statement|supplier-statement|account-ledger)/.test(clean)) return 'better_ledgers';
  if (clean.startsWith('/accounting')) return 'better_ledgers';
  if (clean.startsWith('/settings/zatca')) return 'basic_zatca';
  if (clean.startsWith('/finance/invoices')) return 'invoicing';
  if (clean.startsWith('/finance/customers') || clean.startsWith('/finance/quotations')) return 'customers';
  if (clean.startsWith('/finance/items')) return 'catalog';
  if (clean.startsWith('/reports')) return 'basic_reports';
  return null;
}
export function featureForApi(method: string, path: string, query: Record<string, unknown> = {}): FeatureKey | null {
  // Express accepts case variants and trailing slashes; authorization must resolve them identically.
  path = path.toLowerCase().replace(/\/+$/, '');
  if(path.startsWith('/approvals'))return 'approval_workflows';
  if (/^\/banking\/accounts\/[^/]+\/(imports|transactions|auto-match|adjustment-accounts|period-locks|matching-items|matching-groups)(\/|$)/.test(path)) return 'bank_import_matching';
  if (path.startsWith('/banking/reconciliation')) return 'reconciliation';
  // Payment account selectors remain available to Starter; bank CRUD and reconciliation do not.
  if (path.startsWith('/banking')) return ['GET','HEAD'].includes(method) && path === '/banking/accounts' ? 'payments' : 'banking';
  if (/\/pdf$/.test(path) || String(query.format || '') === 'pdf') return 'server_pdfs';
  if (/\/notes$/.test(path) && method === 'POST') return 'credit_debit_notes';
  if (path.includes('/recurring')) return 'recurring_invoices';
  if (/^\/zatca\/(bulk|batch)/.test(path)) return 'bulk_zatca';
  if (path.startsWith('/integrations')) return 'advanced_integrations';
  if (path.startsWith('/custom-api')) return 'custom_api';
  if (/^\/(suppliers|bills|purchase-bills|expenses)(\/|$)/.test(path) || /\/roles\/suppliers?$/.test(path)) return 'purchases';
  if (/^\/reports\/(customer-statement|supplier-statement|account-ledger)/.test(path)) return query.includeAging === 'true' ? 'advanced_aging' : 'better_ledgers';
  if (path.startsWith('/invoices')) return path.endsWith('/payments') ? 'payments' : 'invoicing';
  if (path.startsWith('/accounting') || /^\/(accounts|journal-entries|trial-balance)(\/|$)/.test(path)) return 'better_ledgers';
  if (path.startsWith('/zatca')) return 'basic_zatca';
  if (path.startsWith('/reports')) return 'basic_reports';
  if (path.startsWith('/catalog')) return 'catalog';
  if (path.startsWith('/customers') || path.startsWith('/quotations')) return 'customers';
  return null;
}
export type PlanAccess = { planKey: string; active: boolean; modules: string[]; features: FeatureKey[]; grandfathered: FeatureKey[] };
