import { useEffect, useState } from 'react';
import { Link, Redirect, Route, Switch, useLocation } from 'wouter';
import { ClerkProvider, SignIn, SignUp, useAuth, useClerk, useUser } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './lib/queryClient';
import { getGetCurrentSessionQueryKey, getListOrganizationModulesQueryKey, setAuthTokenGetter, useGetCurrentSession, useListOrganizationModules } from '@workspace/api-client-react';
import type { ModuleKey } from '@workspace/platform-core';

import { showAlert } from './lib/alerts';

function AuthAlertNotifier() {
  const { isSignedIn, isLoaded } = useAuth();
  const { user } = useUser();
  const { t } = useTranslation();

  useEffect(() => {
    if (isLoaded && isSignedIn && user?.id) {
      // Set long-lived client trust cookie so Clerk remembers this device
      const nowSecs = Math.floor(Date.now() / 1000);
      document.cookie = `__client_uat=${nowSecs}; path=/; max-age=31536000; SameSite=Lax`;

      const storageKey = `nexus_auth_alert_${user.id}`;
      const hasAlerted = sessionStorage.getItem(storageKey);
      
      if (!hasAlerted) {
        sessionStorage.setItem(storageKey, 'true');
        
        const createdAtTime = user.createdAt ? new Date(user.createdAt).getTime() : Date.now();
        const isNewAccount = (Date.now() - createdAtTime) < 15 * 60 * 1000;

        if (isNewAccount) {
          showAlert.success(
            t('Account Verified & Workspace Created! 🎉', 'تم إنشاء وتفعيل الحساب بنجاح! 🎉'),
            t('Welcome to KB Daftar! Your ZATCA Phase 1 & 2 compliant accounting workspace is now active.', 'مرحباً بك في منصة نكسس! مساحة عملك المحاسبية المعتمدة نشطة وجاهزة الآن.')
          );
        } else {
          showAlert.toast(
            t('Signed In Successfully!', 'تم تسجيل الدخول بنجاح!'),
            'success'
          );
        }
      }
    }
  }, [isSignedIn, isLoaded, user, t]);

  return null;
}

function ClerkTokenInitializer({ children }: { children: React.ReactNode }) {
  const { getToken } = useAuth();
  useEffect(() => {
    setAuthTokenGetter(async () => {
      try {
        return await getToken();
      } catch {
        return null;
      }
    });
  }, [getToken]);

  return (
    <>
      <AuthAlertNotifier />
      {children}
    </>
  );
}

import { AppShell } from './components/layout/app-shell';
import { Onboarding } from './pages/onboarding';
import { FinanceOverview } from './pages/finance';
import { NexusHome } from './pages/nexus-home';
import { ModulesSettings } from './pages/settings/modules';
import { PlatformAdminPage } from './pages/platform-admin';
import { WorkspaceEntry } from './components/workspace-entry';
import { OrganizationProfile } from './pages/settings/organization-profile';
import { UsersSettings } from './pages/settings/users';
import { AppearanceSettings } from './pages/settings/appearance';
import { SecuritySettings } from './pages/settings/security';
import { BranchesSettings } from './pages/settings/branches';
import { ZatcaSettings } from './pages/settings/zatca';
import {ZatcaBulkPage} from './pages/settings/zatca-bulk';
import { LanguageSettings } from './pages/settings/language';
import { PublicHome } from './pages/public-home';
import { AboutPage } from './pages/about';
import { ContactPage } from './pages/contact';
import { PricingPage } from './pages/pricing';
import { SecurityPage } from './pages/security';
import { ZatcaGuidePage } from './pages/zatca-guide';
import NotFound from '@/pages/not-found';
import { ErrorBoundary } from '@/components/error-boundary';

import './index.css';

import { Customers } from './pages/customers';
import { CustomerDetail } from './pages/customer-detail';
import { Suppliers } from './pages/suppliers';
import { SupplierDetail } from './pages/supplier-detail';
import { CatalogItems } from './pages/catalog-items';
import { CatalogItemDetail } from './pages/catalog-item-detail';
import { QuotationsPage } from './pages/quotations';
import { QuotationDetailPage } from './pages/quotation-detail';
import { InvoicesPage } from './pages/invoices';
import { InvoiceDetailPage } from './pages/invoice-detail';
import { BillsPage } from './pages/bills';
import { BillDetailPage } from './pages/bill-detail';
import { ExpensesPage } from './pages/expenses';
import { ChartOfAccountsPage } from './pages/chart-of-accounts';
import { JournalEntriesPage } from './pages/journal-entries';
import { JournalEntryDetailPage } from './pages/journal-entry-detail';
import { ApprovalsPage } from './pages/approvals';
import { AccountingPeriodsPage } from './pages/accounting-periods';
import { TrialBalancePage } from './pages/trial-balance-page';
import { ReportsPage } from './pages/reports-page';
import { ProfitLossPage } from './pages/profit-loss-page';
import { BalanceSheetPage } from './pages/balance-sheet-page';
import { VatReturnPage } from './pages/vat-return-page';
import { AccountLedgerPage } from './pages/account-ledger-page';
import { CustomerStatementPage } from './pages/customer-statement-page';
import { SupplierStatementPage } from './pages/supplier-statement-page';
import { BankingPage } from './pages/banking';
import {RecurringInvoicesPage} from './pages/recurring-invoices';

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const rawPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
const clerkPubKey = clerkProxyUrl ? publishableKeyFromHost(window.location.hostname, rawPubKey) : rawPubKey;

if (!clerkPubKey) throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');

import { PlatformLoader, SkeletonPage } from './components/ui/platform-loader';


function PublicHomeRoute() {
  const { isSignedIn, isLoaded } = useAuth();

  if (!isLoaded) {
    return <PublicHome />;
  }

  if (isSignedIn) {
    return <Redirect to="/home" />;
  }

  return <PublicHome />;
}
function AuthGuard({ children }: { children: React.ReactNode }) {
  const { isSignedIn, isLoaded } = useAuth();
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (!isLoaded) {
      const timer = setTimeout(() => {
        setTimedOut(true);
      }, 7000);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [isLoaded]);

  if (!isLoaded) {
    if (timedOut) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-background text-foreground">
          <div className="max-w-md text-center p-8 rounded-3xl bg-card border border-border shadow-2xl space-y-4 fade-up">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold">
              <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <h2 className="text-lg font-black text-foreground">Authentication Response Delayed</h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              استجابة خدمة الهوية تستغرق وقتاً أطول من المتوقع. يرجى التثبت من الاتصال بشبكة الإنترنت وإعادة المحاولة.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 rounded-xl btn-primary text-xs font-bold shadow-xs cursor-pointer"
            >
              Refresh Page (إعادة تحميل الصفحة)
            </button>
          </div>
        </div>
      );
    }
    return (
      <PlatformLoader fullScreen message="Authenticating User Session..." messageAr="جاري التحقق من الهوية والصلوحية..." />
    );
  }
  if (!isSignedIn) return <Redirect to="/sign-in" />;
  
  return <SessionGuard>{children}</SessionGuard>;
}

function SimpleAuthGuard({ children }: { children: React.ReactNode }) {
  const { isSignedIn, isLoaded } = useAuth();

  if (!isLoaded) {
    return <PlatformLoader fullScreen message="Authenticating User Session..." messageAr="Authenticating User Session..." />;
  }

  if (!isSignedIn) return <Redirect to="/sign-in" />;

  return <>{children}</>;
}
function SessionGuard({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { userId } = useAuth();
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
    if(normalized.startsWith('/finance/recurring-invoices'))return true;
    return normalized.startsWith('/finance/customers') ||
      normalized.startsWith('/finance/quotations') ||
      normalized.startsWith('/finance/invoices') ||
      normalized.startsWith('/finance/items');
  }

  if (role === 'purchasing') {
    if(normalized.startsWith('/accounting/approvals'))return true;
    return normalized.startsWith('/finance/suppliers') ||
      normalized.startsWith('/finance/bills') ||
      normalized.startsWith('/finance/expenses') ||
      normalized.startsWith('/finance/items');
  }

  if (role === 'accountant') {
    return normalized.startsWith('/finance') || normalized.startsWith('/accounting') || normalized.startsWith('/reports') || normalized.startsWith('/settings/branches') || normalized.startsWith('/settings/organization') || normalized.startsWith('/settings/zatca');
  }

  if (role === 'viewer') {
    if(normalized.startsWith('/finance/recurring-invoices'))return true;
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
import { ShieldCheck, Landmark, Zap } from 'lucide-react';
import { useTranslation } from './lib/utils';

function AuthLayout({ children, title, subtitle }: { children: React.ReactNode; title: string; subtitle: string }) {
  return (
    <div className="flex min-h-[100dvh] w-full bg-background text-foreground overflow-hidden">
      {/* Left Column: Premium Branding & Saudi Enterprise Showcase */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between sidebar-bg p-12 relative overflow-hidden">
        {/* Decorative background glow */}
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-primary/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-accent/15 rounded-full blur-3xl pointer-events-none" />

        <Link href="/" className="relative z-10 flex items-center gap-3 group cursor-pointer hover:opacity-90 transition-opacity" title="Back to Home Page">
          <img src={`${basePath}/kb-daftar-logo.png`} className="h-10 w-10 rounded-xl shadow-md group-hover:scale-105 transition-transform" alt="NEXUS" />
          <div>
            <div className="text-xl font-bold tracking-tight text-white">KB Daftar</div>
            <div className="text-xs text-emerald-300 font-semibold uppercase tracking-wider">Saudi SaaS ERP & SOCPA Accounting</div>
          </div>
        </Link>

        <div className="relative z-10 space-y-6 max-w-lg my-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 text-emerald-300 text-xs font-bold uppercase tracking-wider border border-white/15 backdrop-blur-sm">
            <Zap size={14} className="text-amber-400" />
            <span>ZATCA Phase 2 Compliant</span>
          </div>

          <h1 className="text-3xl lg:text-4xl font-extrabold text-white tracking-tight leading-tight">
            {title}
          </h1>
          <p className="text-sm text-emerald-100/80 leading-relaxed">
            {subtitle}
          </p>

          <div className="grid grid-cols-1 gap-3 pt-4 border-t border-white/15">
            <div className="flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-white/10">
              <div className="p-2 rounded-lg bg-emerald-500/20 text-emerald-300 shrink-0">
                <ShieldCheck size={18} />
              </div>
              <div>
                <div className="text-xs font-bold text-white">ZATCA Cryptographic E-Invoicing</div>
                <div className="text-[11px] text-emerald-200/70">ECDSA secp256k1 stamps & real-time B2B/B2C QR codes</div>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-white/10">
              <div className="p-2 rounded-lg bg-amber-500/20 text-amber-300 shrink-0">
                <Landmark size={18} />
              </div>
              <div>
                <div className="text-xs font-bold text-white">SOCPA Double-Entry General Ledger</div>
                <div className="text-[11px] text-emerald-200/70">Automated trial balance, Profit & Loss, and VAT Return Form 21</div>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-white/60 flex items-center justify-between border-t border-white/10 pt-4">
          <span>© 2026 KB Daftar. All rights reserved.</span>
          <span>Kingdom of Saudi Arabia</span>
        </div>
      </div>

      {/* Right Column: Clean Clerk Auth Form Card with Stable Backdrop */}
      <div className="flex-1 flex flex-col justify-center items-center p-6 md:p-12 relative bg-muted/30 dark:bg-background">
        <div className="absolute top-1/4 right-1/4 w-80 h-80 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
        <div className="w-full max-w-md flex flex-col items-center relative z-10">
          <Link href="/" className="lg:hidden flex items-center gap-2 mb-6 group cursor-pointer" title="Back to Home Page">
            <img src={`${basePath}/kb-daftar-logo.png`} className="h-9 w-9 rounded-lg group-hover:scale-105 transition-transform" alt="NEXUS" />
            <span className="text-lg font-bold text-foreground">KB Daftar</span>
          </Link>

          <div className="w-full flex justify-center min-h-[480px]">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

function SignInPage() {
  const { t } = useTranslation();
  const { isSignedIn, isLoaded } = useAuth();
  const { user } = useUser();
  const { signOut } = useClerk();
  const [location, setLocation] = useLocation();

  if (location.includes('/tasks/choose-organization')) {
    return (
      <AuthLayout
        title={t('KHANBAS uses one clean SaaS access model', 'KHANBAS uses one clean SaaS access model')}
        subtitle={t('Authentication is handled by Clerk. Organizations, branches, roles, approvals, and permissions are handled by KHANBAS PostgreSQL.', 'Authentication is handled by Clerk. Organizations, branches, roles, approvals, and permissions are handled by KHANBAS PostgreSQL.')}
      >
        <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center shadow-xl">
          <h2 className="text-lg font-black text-[#071f19]">Clerk organization task is enabled</h2>
          <p className="mt-3 text-sm leading-6 text-amber-900">
            Disable Clerk Organizations membership-required mode, or enable Personal Accounts / Membership optional. Then sign in again. KHANBAS will connect the user to the approved invitation from its own database.
          </p>
          <Link
            href="/sign-in"
            className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground shadow-md hover:bg-primary/90"
          >
            Back to sign in
          </Link>
        </div>
      </AuthLayout>
    );
  }

  if (!isLoaded) {
    return (
      <PlatformLoader fullScreen message="Loading Authentication..." messageAr="Loading authentication..." />
    );
  }

  if (isSignedIn) {
    return (
      <AuthLayout
        title={t('Empowering Saudi Enterprises with Smart Accounting', 'Empowering Saudi Enterprises with Smart Accounting')}
        subtitle={t('Access your consolidated financial ledger, ZATCA tax invoices, and real-time executive analytics.', 'Access your consolidated financial ledger, ZATCA tax invoices, and real-time executive analytics.')}
      >
        <div className="w-full max-w-md bg-card p-6 rounded-2xl shadow-xl border border-border text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center mx-auto text-xl font-bold">
            OK
          </div>
          <div>
            <h3 className="font-bold text-lg text-foreground">
              {t('Already Signed In', 'Already Signed In')}
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              {t('Logged in as', 'Logged in as')}: <span className="font-semibold text-foreground">{user?.primaryEmailAddress?.emailAddress || user?.fullName || 'User'}</span>
            </p>
          </div>
          <div className="pt-2 flex flex-col gap-2">
            <button
              onClick={() => setLocation('/home')}
              className="w-full py-2.5 px-4 rounded-xl bg-primary text-primary-foreground font-bold text-xs shadow-md hover:bg-primary/90 transition-all"
            >
              {t('Go to Workspace / Dashboard', 'Go to Workspace / Dashboard')}
            </button>
            <button
              onClick={() => signOut()}
              className="w-full py-2.5 px-4 rounded-xl border border-border bg-background hover:bg-muted text-foreground font-bold text-xs transition-all"
            >
              {t('Sign Out to Test New Credentials', 'Sign Out to Test New Credentials')}
            </button>
          </div>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={t('Empowering Saudi Enterprises with Smart Accounting', 'Empowering Saudi Enterprises with Smart Accounting')}
      subtitle={t('Access your consolidated financial ledger, ZATCA tax invoices, and real-time executive analytics.', 'Access your consolidated financial ledger, ZATCA tax invoices, and real-time executive analytics.')}
    >
      <div className="w-full max-w-md space-y-3">
        <SignIn
          routing="path"
          path={`${basePath}/sign-in`}
          signUpUrl={`${basePath}/sign-up`}
          fallbackRedirectUrl={`${basePath}/finance`}
          forceRedirectUrl={`${basePath}/finance`}
        />
        <div className="rounded-2xl border border-border bg-card/95 p-4 text-center shadow-sm">
          <p className="text-sm font-bold text-foreground">
            {t('Invited to a company?', 'Invited to a company?')}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t('If this is your first time, create an account with the approved invitation email. After that you can sign in normally.', 'If this is your first time, create an account with the approved invitation email. After that you can sign in normally.')}
          </p>
          <Link
            href="/sign-up"
            className="mt-3 inline-flex w-full items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground shadow-md hover:bg-primary/90"
          >
            {t('Create invited account', 'Create invited account')}
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}

function SignUpPage() {
  const { t } = useTranslation();
  const { isSignedIn, isLoaded } = useAuth();
  const { user } = useUser();
  const { signOut } = useClerk();
  const [, setLocation] = useLocation();

  if (!isLoaded) {
    return (
      <PlatformLoader fullScreen message="Loading Registration..." messageAr="جاري تحضير التسجيل..." />
    );
  }

  if (isSignedIn) {
    return (
      <AuthLayout
        title={t('Start Your ZATCA Compliant Workspace Today', 'ابدأ مساحة عملك المتوافقة مع هيئة الزكاة والضريبة اليوم')}
        subtitle={t('Join thousands of Saudi enterprises managing SOCPA accounts, purchase bills, and VAT return reporting.', 'انضم إلى آلاف المنشآت السعودية في إدارة الحسابات، فواتير المشتريات، وإقرارات الضريبة.')}
      >
        <div className="w-full max-w-md bg-card p-6 rounded-2xl shadow-xl border border-border text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center mx-auto text-xl font-bold">
            ✓
          </div>
          <div>
            <h3 className="font-bold text-lg text-foreground">
              {t('Already Signed In', 'أنت مسجل الدخول بالفعل')}
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              {t('Logged in as', 'مسجل باسم')}: <span className="font-semibold text-foreground">{user?.primaryEmailAddress?.emailAddress || user?.fullName || 'User'}</span>
            </p>
          </div>
          <div className="pt-2 flex flex-col gap-2">
            <button
              onClick={() => setLocation('/home')}
              className="w-full py-2.5 px-4 rounded-xl bg-primary text-primary-foreground font-bold text-xs shadow-md hover:bg-primary/90 transition-all"
            >
              {t('Go to Workspace / Dashboard', 'الانتقال إلى مساحة العمل / لوحة التحكم')}
            </button>
            <button
              onClick={() => signOut()}
              className="w-full py-2.5 px-4 rounded-xl border border-border bg-background hover:bg-muted text-foreground font-bold text-xs transition-all"
            >
              {t('Sign Out to Test New Credentials', 'تسجيل الخروج لتجربة بيانات دخول جديدة')}
            </button>
          </div>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={t('Start Your ZATCA Compliant Workspace Today', 'ابدأ مساحة عملك المتوافقة مع هيئة الزكاة والضريبة اليوم')}
      subtitle={t('Join thousands of Saudi enterprises managing SOCPA accounts, purchase bills, and VAT return reporting.', 'انضم إلى آلاف المنشآت السعودية في إدارة الحسابات، فواتير المشتريات، وإقرارات الضريبة.')}
    >
      <SignUp
        routing="path"
        path={`${basePath}/sign-up`}
        signInUrl={`${basePath}/sign-in`}
        fallbackRedirectUrl={`${basePath}/finance`}
        forceRedirectUrl={`${basePath}/finance`}
      />
    </AuthLayout>
  );
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/kb-daftar-logo.png`,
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
  return (
    <ErrorBoundary>
      <ClerkProvider
        publishableKey={clerkPubKey}
        {...(clerkProxyUrl ? { proxyUrl: clerkProxyUrl } : {})}
        appearance={clerkAppearance}
        signInUrl={`${basePath}/sign-in`}
        signUpUrl={`${basePath}/sign-up`}
      >
        <ClerkTokenInitializer>
          <QueryClientProvider client={queryClient}>
          <Switch>
            <Route path="/admin">
              <SimpleAuthGuard><PlatformAdminPage /></SimpleAuthGuard>
            </Route>
            <Route path="/about" component={AboutPage} />
            <Route path="/contact" component={ContactPage} />
            <Route path="/pricing">{() => <Redirect to="/" />}</Route>
            <Route path="/security" component={SecurityPage} />
            <Route path="/zatca-guide" component={ZatcaGuidePage} />
            <Route path="/sign-in/*?" component={SignInPage} />
            <Route path="/sign-up/*?" component={SignUpPage} />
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
        </QueryClientProvider>
      </ClerkTokenInitializer>
    </ClerkProvider>
    </ErrorBoundary>
  );
}
