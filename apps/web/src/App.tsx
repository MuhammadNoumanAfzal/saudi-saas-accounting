import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, Redirect, Route, Switch, useLocation } from 'wouter';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './lib/queryClient';
import { getGetCurrentSessionQueryKey, getListOrganizationModulesQueryKey, useGetCurrentSession, useListOrganizationModules } from '@workspace/api-client-react';
import type { ModuleKey } from '@workspace/platform-core';

import { LocalAuthProvider, useLocalAuth } from './lib/auth';
import { CustomSignInForm, CustomSignUpForm, CustomForgotPasswordForm } from './components/auth/auth-forms';
import { showAlert } from './lib/alerts';

import { AppShell } from './components/layout/app-shell';
import { PublicHome } from './pages/public-home';
import { ErrorBoundary } from '@/components/error-boundary';

import './index.css';

// Lazy-loaded route pages for optimal code-splitting & fast initial load
const Onboarding = lazy(() => import('./pages/onboarding').then((m) => ({ default: m.Onboarding })));
const FinanceOverview = lazy(() => import('./pages/finance').then((m) => ({ default: m.FinanceOverview })));
const NexusHome = lazy(() => import('./pages/nexus-home').then((m) => ({ default: m.NexusHome })));
const ModulesSettings = lazy(() => import('./pages/settings/modules').then((m) => ({ default: m.ModulesSettings })));
const PlatformAdminPage = lazy(() => import('./pages/platform-admin').then((m) => ({ default: m.PlatformAdminPage })));
const WorkspaceEntry = lazy(() => import('./components/workspace-entry').then((m) => ({ default: m.WorkspaceEntry })));
const OrganizationProfile = lazy(() => import('./pages/settings/organization-profile').then((m) => ({ default: m.OrganizationProfile })));
const UsersSettings = lazy(() => import('./pages/settings/users').then((m) => ({ default: m.UsersSettings })));
const AppearanceSettings = lazy(() => import('./pages/settings/appearance').then((m) => ({ default: m.AppearanceSettings })));
const SecuritySettings = lazy(() => import('./pages/settings/security').then((m) => ({ default: m.SecuritySettings })));
const BranchesSettings = lazy(() => import('./pages/settings/branches').then((m) => ({ default: m.BranchesSettings })));
const ZatcaSettings = lazy(() => import('./pages/settings/zatca').then((m) => ({ default: m.ZatcaSettings })));
const ZatcaBulkPage = lazy(() => import('./pages/settings/zatca-bulk').then((m) => ({ default: m.ZatcaBulkPage })));
const LanguageSettings = lazy(() => import('./pages/settings/language').then((m) => ({ default: m.LanguageSettings })));
const AboutPage = lazy(() => import('./pages/about').then((m) => ({ default: m.AboutPage })));
const ContactPage = lazy(() => import('./pages/contact').then((m) => ({ default: m.ContactPage })));
const SecurityPage = lazy(() => import('./pages/security').then((m) => ({ default: m.SecurityPage })));
const ZatcaGuidePage = lazy(() => import('./pages/zatca-guide').then((m) => ({ default: m.ZatcaGuidePage })));
const QaTrackerPage = lazy(() => import('./pages/qa-tracker').then((m) => ({ default: m.QaTrackerPage })));

const Customers = lazy(() => import('./pages/customers').then((m) => ({ default: m.Customers })));
const CustomerDetail = lazy(() => import('./pages/customer-detail').then((m) => ({ default: m.CustomerDetail })));
const Suppliers = lazy(() => import('./pages/suppliers').then((m) => ({ default: m.Suppliers })));
const SupplierDetail = lazy(() => import('./pages/supplier-detail').then((m) => ({ default: m.SupplierDetail })));
const CatalogItems = lazy(() => import('./pages/catalog-items').then((m) => ({ default: m.CatalogItems })));
const CatalogItemDetail = lazy(() => import('./pages/catalog-item-detail').then((m) => ({ default: m.CatalogItemDetail })));
const QuotationsPage = lazy(() => import('./pages/quotations').then((m) => ({ default: m.QuotationsPage })));
const QuotationDetailPage = lazy(() => import('./pages/quotation-detail').then((m) => ({ default: m.QuotationDetailPage })));
const InvoicesPage = lazy(() => import('./pages/invoices').then((m) => ({ default: m.InvoicesPage })));
const InvoiceDetailPage = lazy(() => import('./pages/invoice-detail').then((m) => ({ default: m.InvoiceDetailPage })));
const BillsPage = lazy(() => import('./pages/bills').then((m) => ({ default: m.BillsPage })));
const BillDetailPage = lazy(() => import('./pages/bill-detail').then((m) => ({ default: m.BillDetailPage })));
const ExpensesPage = lazy(() => import('./pages/expenses').then((m) => ({ default: m.ExpensesPage })));
const ChartOfAccountsPage = lazy(() => import('./pages/chart-of-accounts').then((m) => ({ default: m.ChartOfAccountsPage })));
const JournalEntriesPage = lazy(() => import('./pages/journal-entries').then((m) => ({ default: m.JournalEntriesPage })));
const JournalEntryDetailPage = lazy(() => import('./pages/journal-entry-detail').then((m) => ({ default: m.JournalEntryDetailPage })));
const ApprovalsPage = lazy(() => import('./pages/approvals').then((m) => ({ default: m.ApprovalsPage })));
const AccountingPeriodsPage = lazy(() => import('./pages/accounting-periods').then((m) => ({ default: m.AccountingPeriodsPage })));
const TrialBalancePage = lazy(() => import('./pages/trial-balance-page').then((m) => ({ default: m.TrialBalancePage })));
const ReportsPage = lazy(() => import('./pages/reports-page').then((m) => ({ default: m.ReportsPage })));
const ProfitLossPage = lazy(() => import('./pages/profit-loss-page').then((m) => ({ default: m.ProfitLossPage })));
const BalanceSheetPage = lazy(() => import('./pages/balance-sheet-page').then((m) => ({ default: m.BalanceSheetPage })));
const VatReturnPage = lazy(() => import('./pages/vat-return-page').then((m) => ({ default: m.VatReturnPage })));
const AccountLedgerPage = lazy(() => import('./pages/account-ledger-page').then((m) => ({ default: m.AccountLedgerPage })));
const CustomerStatementPage = lazy(() => import('./pages/customer-statement-page').then((m) => ({ default: m.CustomerStatementPage })));
const SupplierStatementPage = lazy(() => import('./pages/supplier-statement-page').then((m) => ({ default: m.SupplierStatementPage })));
const BankingPage = lazy(() => import('./pages/banking').then((m) => ({ default: m.BankingPage })));
const RecurringInvoicesPage = lazy(() => import('./pages/recurring-invoices').then((m) => ({ default: m.RecurringInvoicesPage })));
const PurchaseOrdersPage = lazy(() => import('./pages/purchase-orders').then((m) => ({ default: m.PurchaseOrdersPage })));
const DeliveryNotesPage = lazy(() => import('./pages/delivery-notes').then((m) => ({ default: m.DeliveryNotesPage })));
const InventoryWarehousesPage = lazy(() => import('./pages/inventory-warehouses').then((m) => ({ default: m.InventoryWarehousesPage })));
const InventoryStockPage = lazy(() => import('./pages/inventory-stock').then((m) => ({ default: m.InventoryStockPage })));
const InventoryMovementsPage = lazy(() => import('./pages/inventory-movements').then((m) => ({ default: m.InventoryMovementsPage })));
const CostCentersPage = lazy(() => import('./pages/cost-centers').then((m) => ({ default: m.CostCentersPage })));
const FixedAssetsPage = lazy(() => import('./pages/fixed-assets').then((m) => ({ default: m.FixedAssetsPage })));
const PayrollEmployeesPage = lazy(() => import('./pages/payroll-employees').then((m) => ({ default: m.PayrollEmployeesPage })));
const PayrollRunsPage = lazy(() => import('./pages/payroll-runs').then((m) => ({ default: m.PayrollRunsPage })));
const PayrollClaimsPage = lazy(() => import('./pages/payroll-claims').then((m) => ({ default: m.PayrollClaimsPage })));
const ProjectProfitabilityPage = lazy(() => import('./pages/project-profitability').then((m) => ({ default: m.ProjectProfitabilityPage })));

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

import { PlatformLoader, SkeletonPage } from './components/ui/platform-loader';


function PublicHomeRoute() {
  const { isSignedIn, isLoaded } = useLocalAuth();
  if (!isLoaded) return <PublicHome />;
  if (isSignedIn) return <Redirect to="/home" />;
  return <PublicHome />;
}

function AuthGuard({ children }: { children: React.ReactNode }) {
  const { isSignedIn, isLoaded } = useLocalAuth();
  if (!isLoaded) {
    return <PlatformLoader fullScreen message="Authenticating User Session..." messageAr="جاري التحقق من الهوية..." />;
  }
  if (!isSignedIn) return <Redirect to="/sign-in" />;
  return <SessionGuard>{children}</SessionGuard>;
}

function SimpleAuthGuard({ children }: { children: React.ReactNode }) {
  const { isSignedIn, isLoaded } = useLocalAuth();
  if (!isLoaded) {
    return <PlatformLoader fullScreen message="Authenticating User Session..." messageAr="جاري التحقق من الهوية..." />;
  }
  if (!isSignedIn) return <Redirect to="/sign-in" />;
  return <>{children}</>;
}

function SessionGuard({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { user } = useLocalAuth();
  const userId = user?.id ?? null;
  const { data: session, isLoading, isError, error, refetch } = useGetCurrentSession({
    query: { queryKey: getGetCurrentSessionQueryKey(), staleTime: 10 * 60 * 1000, retry: false }
  });

  if (isLoading && !session) {
    return (
      <PlatformLoader fullScreen message="Loading Saudi Fintech Environment..." messageAr="جاري إعداد البيئة المالية السعودية..." />
    );
  }

  if (isError) {
    const rawMessage = error instanceof Error ? error.message : 'Unable to load your session.';
    const isUnauthorized = /401|unauthorized/i.test(rawMessage);
    const title = isUnauthorized ? 'Authentication needs one setting change' : 'Session setup failed';
    const message = isUnauthorized
      ? 'Your account was created, but Clerk is still requiring its own organization setup before it issues an app token. KHANBAS uses its own organization and invitation system, so enable Personal Accounts or make Clerk Organizations optional in the Clerk Dashboard, then sign in again.'
      : 'Your workspace could not be loaded. The server or database may be unavailable. Please try again after the connection is restored.';
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f8fafc] px-6 text-center">
        <div className="max-w-lg rounded-2xl border border-border bg-white p-8 shadow-xl">
          <h1 className="text-2xl font-bold text-[#071f19]">{title}</h1>
          <p className="mt-3 text-sm leading-6 text-[#566861]">{message}</p>
          {isUnauthorized && (
            <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs font-semibold leading-5 text-amber-800">
              Clerk Dashboard path: Organizations settings - enable Personal Accounts or switch membership to optional. Then close incognito, open /sign-in, and log in with the invited email.
            </p>
          )}
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => refetch()}
              className="rounded-lg bg-[#071f19] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#0d352b]"
            >
              Try again
            </button>
            <Link
              href="/sign-in"
              className="rounded-lg border border-border bg-white px-5 py-2.5 text-sm font-bold text-[#071f19] hover:bg-[#eef5f2]"
            >
              Back to sign in
            </Link>
          </div>
        </div>
      </main>
    );
  }
  const hasOrganizations = Boolean(session?.organizations && session.organizations.length > 0);
  const activeOrg = session?.organizations?.find(
    item => item.organization.id === session?.preferences?.currentOrganizationId,
  )?.organization ?? session?.organizations?.[0]?.organization;    // Easier SaaS flow: an existing organization is enough to enter the workspace.
  const isOnboarded = hasOrganizations && Boolean(activeOrg);

  // Platform administrators intentionally have no automatically created tenant.
  if (!isOnboarded) {
    return <WorkspaceEntry userId={userId} retryWorkspace={refetch} />;
  }

  if (location === '/onboarding') {
    return <Redirect to="/settings/organization" />;
  }

  return <AppShell>{children}</AppShell>;
}

function canAccessAppRoute(role: string | undefined, path: string) {
  const normalized = path.split('?')[0];
  if (!role) return false;
  if (['owner', 'admin'].includes(role)) return true;
  if (['/home', '/finance'].includes(normalized)) return true;
  if (normalized.startsWith('/settings/security') || normalized.startsWith('/settings/appearance') || normalized.startsWith('/settings/language')) return true;

  if (role === 'sales') {
    if (normalized.startsWith('/finance/recurring-invoices')) return true;
    return normalized.startsWith('/finance/customers') ||
      normalized.startsWith('/finance/quotations') ||
      normalized.startsWith('/finance/invoices') ||
      normalized.startsWith('/finance/items');
  }

  if (role === 'purchasing') {
    if (normalized.startsWith('/accounting/approvals')) return true;
    return normalized.startsWith('/finance/suppliers') ||
      normalized.startsWith('/finance/bills') ||
      normalized.startsWith('/finance/expenses') ||
      normalized.startsWith('/finance/items');
  }

  if (role === 'accountant') {
    return normalized.startsWith('/finance') || normalized.startsWith('/accounting') || normalized.startsWith('/reports') || normalized.startsWith('/settings/branches') || normalized.startsWith('/settings/organization') || normalized.startsWith('/settings/zatca');
  }

  if (role === 'viewer') {
    if (normalized.startsWith('/finance/recurring-invoices')) return true;
    return normalized.startsWith('/finance/customers') ||
      normalized.startsWith('/finance/suppliers') ||
      normalized.startsWith('/finance/quotations') ||
      normalized.startsWith('/finance/invoices') ||
      normalized.startsWith('/finance/items') ||
      normalized.startsWith('/reports/customer-statement') ||
      normalized.startsWith('/reports/supplier-statement');
  }

  return false;
}

function defaultRouteForRole(role: string | undefined) {
  if (role === 'sales') return '/finance/customers';
  if (role === 'purchasing') return '/finance/suppliers';
  if (role === 'viewer') return '/finance/customers';
  return '/finance';
}

function ModuleGuard({
  children,
}: {
  moduleKey: ModuleKey;
  children: React.ReactNode;
}) {
  const [location] = useLocation();
  const { data: session } = useGetCurrentSession();
  const orgId = session?.preferences?.currentOrganizationId || session?.organizations?.[0]?.organization.id || '';
  const role = session?.organizations?.find((item) => item.organization.id === orgId)?.role || session?.organizations?.[0]?.role;

  if (!canAccessAppRoute(role, location)) {
    return <Redirect to={defaultRouteForRole(role)} />;
  }

  return <>{children}</>;
}
import { FaFileInvoice, FaScaleBalanced, FaBuilding, FaCalculator } from 'react-icons/fa6';
import { MdVerifiedUser, MdCloudDone } from 'react-icons/md';
import { useTranslation } from './lib/utils';

function AuthLayout({
  children,
  title,
  titleHighlight,
  subtitle,
  variant = 'sign-up',
  inlineTitle = false,
}: {
  children: React.ReactNode;
  title: string;
  titleHighlight?: string;
  subtitle: string;
  variant?: 'sign-up' | 'sign-in';
  inlineTitle?: boolean;
}) {
  const { t } = useTranslation();
  const bgImage = variant === 'sign-in' ? `${basePath}/images/signin-bg.webp` : `${basePath}/images/auth-bg.webp`;

  return (
    <div
      className="relative min-h-[100dvh] lg:min-h-[100dvh] w-full overflow-x-hidden bg-[#043b2c] bg-cover bg-center bg-no-repeat flex items-center justify-center"
      style={{ backgroundImage: `url('${bgImage}')` }}
    >
      {/* Subtle readability gradient on the left so white copy is crisp while keeping the Riyadh skyline vivid */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(105deg, rgba(2, 44, 34, 0.58) 0%, rgba(4, 62, 46, 0.28) 42%, rgba(6, 78, 59, 0.06) 72%, rgba(255, 255, 255, 0.04) 100%)',
        }}
      />

      <div className="relative z-10 mx-auto w-full max-w-[460px] sm:max-w-[520px] lg:max-w-[960px] px-3 sm:px-6 py-5 sm:py-8 lg:py-3">
        <div className="rounded-[22px] sm:rounded-[28px] bg-[#042b20]/20 backdrop-blur-[10px] border border-white/15 shadow-[0_30px_80px_-20px_rgba(2,20,14,0.5)] p-3 sm:p-5 lg:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-4 sm:gap-6 lg:gap-8">
            {/* Left Column: Brand, Two-Tone Headline & 3 Clean Features */}
            <div className="hidden lg:flex lg:col-span-6 flex-col justify-center space-y-4">
              <Link
                href="/"
                className="inline-flex items-center gap-3.5 group cursor-pointer hover:opacity-95 transition-opacity"
                title="Back to Home Page"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/95 p-1.5 shadow-lg ring-1 ring-white/30 group-hover:scale-105 transition-transform">
                  <img
                    src={`${basePath}/kb-daftar-logo.webp`}
                    className="h-full w-full object-contain"
                    alt="KB Daftar"
                  />
                </div>
                <div>
                  <div className="text-xl font-extrabold tracking-tight text-white leading-tight">
                    KB Daftar
                  </div>
                  <div className="text-xs font-medium text-emerald-100/85 tracking-wide">
                    {t('Saudi Accounting Cloud', 'السحابة المحاسبية السعودية')}
                  </div>
                </div>
              </Link>

              <div className="space-y-2.5 max-w-md">
                <h1 className="text-4xl xl:text-[46px] font-black tracking-tight leading-[1.08] text-white drop-shadow-sm">
                  {inlineTitle ? (
                    <>
                      <span>{title} </span>
                      {titleHighlight && (
                        <span className="text-[#34d399]">{titleHighlight}</span>
                      )}
                    </>
                  ) : (
                    <>
                      <span className="block">{title}</span>
                      {titleHighlight && (
                        <span className="block text-[#34d399]">{titleHighlight}</span>
                      )}
                    </>
                  )}
                </h1>
                <p className="text-base xl:text-[17px] text-emerald-50/90 leading-relaxed max-w-sm">
                  {subtitle}
                </p>
              </div>

              {variant === 'sign-in' ? (
                <div className="space-y-3 pt-1 max-w-sm">
                  <div className="flex items-center gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#027C45]/85 border border-emerald-300/45 text-white backdrop-blur-sm shadow-md">
                      <MdVerifiedUser size={21} />
                    </div>
                    <div className="text-[15px] font-bold leading-snug text-white">
                      {t('ZATCA Phase 1 & 2 Compliant', 'متوافق مع زاتكا المرحلة 1 و 2')}
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#027C45]/85 border border-emerald-300/45 text-white backdrop-blur-sm shadow-md">
                      <MdCloudDone size={21} />
                    </div>
                    <div className="text-[15px] font-bold leading-snug text-white">
                      {t('Secure Saudi Cloud Hosting', 'استضافة سحابية سعودية آمنة')}
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#027C45]/85 border border-emerald-300/45 text-white backdrop-blur-sm shadow-md">
                      <FaCalculator size={18} />
                    </div>
                    <div className="text-[15px] font-bold leading-snug text-white">
                      {t('Smart Accounting Tools', 'أدوات محاسبية ذكية')}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 pt-1 max-w-sm">
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#027C45]/80 border border-emerald-300/45 text-white backdrop-blur-sm shadow-md">
                      <FaFileInvoice size={20} />
                    </div>
                    <div className="text-[15px] font-bold leading-snug text-white">
                      <div>{t('ZATCA Compliant', 'متوافق مع هيئة الزكاة')}</div>
                      <div className="text-emerald-100/85 font-medium text-sm">{t('E-Invoicing', 'والفوترة الإلكترونية')}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#027C45]/80 border border-emerald-300/45 text-white backdrop-blur-sm shadow-md">
                      <FaScaleBalanced size={20} />
                    </div>
                    <div className="text-[15px] font-bold leading-snug text-white">
                      <div>{t('Double-Entry', 'القيد المزدوج')}</div>
                      <div className="text-emerald-100/85 font-medium text-sm">{t('SOCPA Ledger', 'ودفتر الأستاذ SOCPA')}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#027C45]/80 border border-emerald-300/45 text-white backdrop-blur-sm shadow-md">
                      <FaBuilding size={20} />
                    </div>
                    <div className="text-[15px] font-bold leading-snug text-white">
                      {t('Multi-Branch Support', 'دعم الفروع المتعددة')}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Floating Elevated Auth Card */}
            <div className="lg:col-span-6 flex flex-col items-center lg:items-end justify-center w-full">
              {/* Compact Mobile/Tablet Headline (Desktop uses left column unchanged) */}
              <div className="lg:hidden text-center mb-3 px-1">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight leading-snug text-white drop-shadow-sm">
                  <span>{title} </span>
                  {titleHighlight && (
                    <span className="text-[#34d399]">{titleHighlight}</span>
                  )}
                </h1>
                <p className="mt-1 text-xs sm:text-sm text-emerald-50/90 leading-relaxed max-w-sm mx-auto">
                  {subtitle}
                </p>
              </div>

              <div className="w-full flex justify-center lg:justify-end">
                {children}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SignInPage() {
  const { t } = useTranslation();
  const { isSignedIn, isLoaded, user, logout } = useLocalAuth();
  const [, setLocation] = useLocation();

  if (!isLoaded) {
    return <PlatformLoader fullScreen message="Loading Authentication..." messageAr="جاري التحقق..." />;
  }

  if (isSignedIn) {
    return (
      <AuthLayout
        variant="sign-in"
        inlineTitle
        title={t('Welcome', 'مرحباً')}
        titleHighlight={t('Back!', 'بعودتك!')}
        subtitle={t('Sign in to your KB Daftar account and continue your journey.', 'سجّل الدخول إلى حسابك في KB Daftar وواصل رحلتك.')}
      >
        <div className="w-full max-w-[405px] bg-white/85 backdrop-blur-md p-6 rounded-[24px] shadow-[0_25px_70px_-15px_rgba(3,28,20,0.45)] border border-white/60 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-[#027C45]/15 text-[#027C45] flex items-center justify-center mx-auto text-xl font-bold">✓</div>
          <div>
            <h3 className="font-bold text-lg text-[#0b1320]">{t('Already Signed In', 'أنت مسجل الدخول بالفعل')}</h3>
            <p className="text-xs text-slate-500 mt-1">
              {t('Logged in as', 'مسجل باسم')}: <span className="font-semibold text-[#0b1320]">{user?.email || user?.displayName}</span>
            </p>
          </div>
          <div className="pt-2 flex flex-col gap-2">
            <button onClick={() => setLocation('/finance')} className="w-full py-2.5 px-4 rounded-full bg-[#027C45] hover:bg-[#02693a] !text-white font-bold text-xs shadow-md transition cursor-pointer">
              {t('Go to Workspace / Dashboard', 'الانتقال إلى مساحة العمل')}
            </button>
            <button onClick={() => logout()} className="w-full py-2.5 px-4 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0b1320] font-bold text-xs transition cursor-pointer">
              {t('Sign Out', 'تسجيل الخروج')}
            </button>
          </div>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      variant="sign-in"
      inlineTitle
      title={t('Welcome', 'مرحباً')}
      titleHighlight={t('Back!', 'بعودتك!')}
      subtitle={t('Sign in to your KB Daftar account and continue your journey.', 'سجّل الدخول إلى حسابك في KB Daftar وواصل رحلتك.')}
    >
      <CustomSignInForm />
    </AuthLayout>
  );
}

function ForgotPasswordPage() {
  const { t } = useTranslation();

  return (
    <AuthLayout
      variant="sign-in"
      title={t('Reset', 'استعادة')}
      titleHighlight={t('Password', 'كلمة المرور')}
      subtitle={t('Recover access to your KB Daftar account quickly and securely.', 'استعد الوصول إلى حسابك في KB Daftar بسرعة وأمان.')}
    >
      <CustomForgotPasswordForm />
    </AuthLayout>
  );
}

function SignUpPage() {
  const { t } = useTranslation();
  const { isSignedIn, isLoaded, user, logout } = useLocalAuth();
  const [, setLocation] = useLocation();

  if (!isLoaded) {
    return <PlatformLoader fullScreen message="Loading Registration..." messageAr="جاري تحضير التسجيل..." />;
  }

  if (isSignedIn) {
    return (
      <AuthLayout
        title={t('Create Your', 'أنشئ')}
        titleHighlight={t('Account', 'حسابك')}
        subtitle={t('Get started with KB Daftar and manage your business accounts easily.', 'ابدأ مع KB Daftar وأدر حسابات منشأتك بكل سهولة.')}
      >
        <div className="w-full max-w-[440px] bg-white/97 backdrop-blur-md p-7 rounded-[28px] shadow-[0_25px_70px_-15px_rgba(3,28,20,0.45)] border border-white/70 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-emerald-500/15 text-[#0e7c55] flex items-center justify-center mx-auto text-xl font-bold">✓</div>
          <div>
            <h3 className="font-bold text-lg text-[#0b1320]">{t('Already Signed In', 'أنت مسجل الدخول بالفعل')}</h3>
            <p className="text-xs text-slate-500 mt-1">
              {t('Logged in as', 'مسجل باسم')}: <span className="font-semibold text-[#0b1320]">{user?.email || user?.displayName}</span>
            </p>
          </div>
          <div className="pt-2 flex flex-col gap-2">
            <button onClick={() => setLocation('/finance')} className="w-full py-3 px-4 rounded-full bg-gradient-to-r from-[#0a6b48] via-[#0e8259] to-[#085c3e] !text-white font-bold text-xs shadow-md hover:brightness-105 transition cursor-pointer">
              {t('Go to Workspace / Dashboard', 'الانتقال إلى مساحة العمل')}
            </button>
            <button onClick={() => logout()} className="w-full py-2.5 px-4 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0b1320] font-bold text-xs transition cursor-pointer">
              {t('Sign Out', 'تسجيل الخروج')}
            </button>
          </div>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={t('Create Your', 'أنشئ')}
      titleHighlight={t('Account', 'حسابك')}
      subtitle={t('Get started with KB Daftar and manage your business accounts easily.', 'ابدأ مع KB Daftar وأدر حسابات منشأتك بكل سهولة.')}
    >
      <CustomSignUpForm />
    </AuthLayout>
  );
}

const clerkAppearance = {
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/kb-daftar-logo.webp`,
  },
  variables: {
    colorPrimary: "hsl(165 61% 28%)",
    colorBackground: "hsl(var(--card))",
    colorForeground: "hsl(var(--foreground))",
    colorInput: "hsl(var(--background))",
    colorInputForeground: "hsl(var(--foreground))",
    fontFamily: "var(--app-font-sans)",
  },
  elements: {
    rootBox: "w-full flex justify-center min-h-[480px]",
    cardBox: "bg-card rounded-[24px] shadow-2xl w-[460px] max-w-full overflow-hidden border border-border/80 p-1 transition-all duration-300 min-h-[480px] flex flex-col justify-between",
    card: "w-full !shadow-none !border-0 !bg-card !rounded-none p-6 sm:p-8 flex flex-col justify-between min-h-[460px]",
    footer: "bg-muted/30 border-t border-border/40 py-3.5 text-center flex justify-center items-center rounded-b-[22px]",
    footerAction: "flex items-center justify-center gap-1.5 text-xs text-muted-foreground font-medium",
    footerActionLink: "text-primary font-bold hover:underline ml-1",
    footerActionText: "text-muted-foreground text-xs",
    devModeBadge: "!hidden",
    internalB3fy6s: "!hidden",
    headerTitle: "text-foreground font-black tracking-tight text-xl text-center",
    headerSubtitle: "text-muted-foreground text-xs text-center mt-1 leading-relaxed",
    socialButtonsBlockButton: "border-border hover:bg-muted font-semibold rounded-xl text-xs py-2.5 transition-all",
    socialButtonsBlockButtonText: "text-foreground font-semibold text-xs",
    dividerRow: "my-4",
    dividerText: "text-xs text-muted-foreground uppercase font-bold tracking-wider",
    formFieldLabel: "text-foreground font-bold text-xs uppercase tracking-wide mb-1.5",
    formFieldInput: "field rounded-xl text-sm py-2.5 bg-background text-foreground border-border focus:border-emerald-600 font-medium",
    formButtonPrimary: "btn-primary bg-emerald-700 hover:bg-emerald-800 text-white font-bold shadow-lg shadow-emerald-700/25 rounded-xl py-3 text-sm transition-all mt-3 cursor-pointer w-full flex items-center justify-center gap-2",

    /* OTP Verification & Password Reset Checkbox / Field Styling */
    formFieldRow: "flex items-center gap-2.5 my-3 w-full",
    formFieldInputCheckbox: "w-5 h-5 min-w-[20px] min-h-[20px] accent-emerald-600 rounded cursor-pointer",
    formFieldCheckboxInput: "w-5 h-5 min-w-[20px] min-h-[20px] accent-emerald-600 rounded cursor-pointer",
    formFieldCheckboxLabel: "text-xs font-semibold text-foreground cursor-pointer leading-normal whitespace-nowrap",
    otpCodeField: "flex justify-center gap-2 my-4",
    otpCodeFieldInputs: "flex justify-center gap-2 my-3",
    otpCodeFieldInput: "w-11 h-14 border-2 border-emerald-500/60 focus:border-emerald-600 rounded-xl text-center text-xl font-bold font-mono bg-background text-foreground shadow-sm focus:ring-4 focus:ring-emerald-500/20 transition-all",
    formFieldInput__code: "w-11 h-14 border-2 border-emerald-500/60 focus:border-emerald-600 rounded-xl text-center text-xl font-bold font-mono bg-background text-foreground shadow-sm focus:ring-4 focus:ring-emerald-500/20 transition-all",
    otpInput: "w-11 h-14 border-2 border-emerald-500/60 focus:border-emerald-600 rounded-xl text-center text-xl font-bold font-mono bg-background text-foreground shadow-sm focus:ring-4 focus:ring-emerald-500/20 transition-all",
    formFieldInputShowPasswordButton: "text-xs text-emerald-600 font-bold hover:underline",
    identityPreview: "p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-300 font-medium text-xs flex items-center justify-between my-3 shadow-xs",
    identityPreviewText: "font-semibold text-xs text-foreground",
    identityPreviewEditButton: "text-xs font-bold text-emerald-600 hover:text-emerald-700 underline ml-2 cursor-pointer",
    formResendCodeLink: "text-xs font-bold text-emerald-600 hover:text-emerald-700 hover:underline cursor-pointer my-2 text-center block",
  }
};

export default function App() {
  const routes = (
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={<PlatformLoader fullScreen />}>
      <Switch>
                <Route path="/admin">
                  <SimpleAuthGuard><PlatformAdminPage /></SimpleAuthGuard>
                </Route>
                <Route path="/about" component={AboutPage} />
                <Route path="/contact" component={ContactPage} />
                <Route path="/pricing">{() => <Redirect to="/" />}</Route>
                <Route path="/security" component={SecurityPage} />
                <Route path="/zatca-guide" component={ZatcaGuidePage} />
                <Route path="/qa-tracker" component={QaTrackerPage} />
                <Route path="/sign-in/*?" component={SignInPage} />
                <Route path="/sign-up/*?" component={SignUpPage} />
                <Route path="/forgot-password" component={ForgotPasswordPage} />
                <Route path="/onboarding">
                  <AuthGuard><Onboarding /></AuthGuard>
                </Route>

                <Route path="/home">
                  <AuthGuard><NexusHome /></AuthGuard>
                </Route>

                <Route path="/finance">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <FinanceOverview />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/dashboard">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <Redirect to="/finance" />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/settings/modules">
                  <AuthGuard><ModulesSettings /></AuthGuard>
                </Route>

                <Route path="/settings/organization">
                  <AuthGuard><OrganizationProfile /></AuthGuard>
                </Route>
                <Route path="/settings/users">
                  <AuthGuard><UsersSettings /></AuthGuard>
                </Route>
                <Route path="/settings/appearance">
                  <AuthGuard><AppearanceSettings /></AuthGuard>
                </Route>
                <Route path="/settings/security">
                  <AuthGuard><SecuritySettings /></AuthGuard>
                </Route>
                <Route path="/settings/branches">
                  <AuthGuard><BranchesSettings /></AuthGuard>
                </Route>
                <Route path="/settings/zatca/bulk">
                  <AuthGuard><ZatcaBulkPage /></AuthGuard>
                </Route>
                <Route path="/settings/zatca">
                  <AuthGuard><ZatcaSettings /></AuthGuard>
                </Route>
                <Route path="/settings/language">
                  <AuthGuard><LanguageSettings /></AuthGuard>
                </Route>

                <Route path="/finance/customers">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <Customers />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/finance/customers/:id">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <CustomerDetail />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/finance/suppliers">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <Suppliers />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/finance/suppliers/:id">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <SupplierDetail />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/finance/items">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <CatalogItems />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/finance/items/:id">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <CatalogItemDetail />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/finance/quotations">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <QuotationsPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/finance/quotations/:quotationId">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <QuotationDetailPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/finance/recurring-invoices">
                  <AuthGuard><ModuleGuard moduleKey="finance"><RecurringInvoicesPage /></ModuleGuard></AuthGuard>
                </Route>
                <Route path="/finance/invoices">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <InvoicesPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/finance/invoices/:invoiceId">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <InvoiceDetailPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/finance/bills">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <BillsPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/finance/purchase-bills">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <BillsPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/finance/purchase-bills/:billId">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <BillDetailPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/finance/bills/:billId">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <BillDetailPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/finance/expenses">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <ExpensesPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/accounting">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <Redirect to="/accounting/accounts" />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/accounting/accounts">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <ChartOfAccountsPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/accounting/journal-entries">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <JournalEntriesPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/accounting/periods">
                  <AuthGuard><ModuleGuard moduleKey="accounting"><AccountingPeriodsPage /></ModuleGuard></AuthGuard>
                </Route>
                <Route path="/accounting/approvals">
                  <AuthGuard><ModuleGuard moduleKey="accounting"><ApprovalsPage /></ModuleGuard></AuthGuard>
                </Route>

                <Route path="/accounting/journal-entries/:entryId">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <JournalEntryDetailPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>


                <Route path="/accounting/banking">
                  <AuthGuard>
                    <ModuleGuard moduleKey="accounting">
                      <BankingPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>
                <Route path="/accounting/trial-balance">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <TrialBalancePage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/reports">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <ReportsPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/reports/profit-and-loss">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <ProfitLossPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/reports/balance-sheet">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <BalanceSheetPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/reports/zatca-vat-return">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <VatReturnPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/reports/customer-statement">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <CustomerStatementPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/reports/supplier-statement">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <SupplierStatementPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/reports/account-ledger">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <AccountLedgerPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/finance/purchase-orders">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <PurchaseOrdersPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/finance/delivery-notes">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <DeliveryNotesPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/inventory/warehouses">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <InventoryWarehousesPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/inventory/stock-levels">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <InventoryStockPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/inventory/movements">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <InventoryMovementsPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/accounting/cost-centers">
                  <AuthGuard>
                    <ModuleGuard moduleKey="accounting">
                      <CostCentersPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/reports/project-profitability">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <ProjectProfitabilityPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/accounting/fixed-assets">
                  <AuthGuard>
                    <ModuleGuard moduleKey="accounting">
                      <FixedAssetsPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/payroll/employees">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <PayrollEmployeesPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/payroll/runs">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <PayrollRunsPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/payroll/claims">
                  <AuthGuard>
                    <ModuleGuard moduleKey="finance">
                      <PayrollClaimsPage />
                    </ModuleGuard>
                  </AuthGuard>
                </Route>

                <Route path="/" component={PublicHomeRoute} />

                {/* Placeholders for coming soon routes */}
                <Route path="/:rest*">
                  <AuthGuard>
                    <div className="flex flex-col items-center justify-center h-[50vh] text-center fade-up">
                      <div className="p-4 bg-muted rounded-full text-muted-foreground mb-4">
                        <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 002-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                        </svg>
                      </div>
                      <h2 className="text-xl font-bold">Coming Soon</h2>
                      <p className="text-muted-foreground mt-2 max-w-sm">This module is currently in development and will be available in a future update.</p>
                    </div>
                  </AuthGuard>
                </Route>
      </Switch>
      </Suspense>
    </QueryClientProvider>
  );

  return (
    <ErrorBoundary>
      <LocalAuthProvider>{routes}</LocalAuthProvider>
    </ErrorBoundary>
  );
}
