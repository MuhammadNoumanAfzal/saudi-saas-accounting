import { ReactNode, useEffect, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useLocalAuth } from '@/lib/auth';
import { useTranslation } from '@/lib/utils';
import {
  FaArrowRight,
  FaArrowLeft,
  FaGlobe,
  FaCircleCheck,
  FaChevronRight,
  FaLocationDot,
  FaEnvelope,
  FaPhone,
  FaBars,
  FaXmark,
} from 'react-icons/fa6';
import { MdVerifiedUser } from 'react-icons/md';

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <Link href="/" className="inline-flex items-center gap-2.5 group cursor-pointer shrink-0" data-testid="link-brand">
      {dark ? (
        <div className="inline-flex items-center gap-2.5 transition-transform duration-300 group-hover:scale-[1.02]">
          <img
            src={`${basePath}/kb-daftar-logo.webp`}
            className="h-9 w-9 object-contain"
            alt="KB Daftar"
            data-testid="img-brand-logo"
          />
          <div className="flex flex-col leading-tight">
            <span className="text-lg font-extrabold tracking-tight text-white">
              KB <span className="text-[#34d399]">Daftar</span>
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
              Saudi Accounting Cloud
            </span>
          </div>
        </div>
      ) : (
        <img
          src={`${basePath}/kb-daftar-logo-full.webp`}
          className="h-9 sm:h-11 w-auto object-contain transition-transform duration-300 group-hover:scale-[1.03]"
          alt="KB Daftar — Saudi Accounting Cloud"
          data-testid="img-brand-logo"
        />
      )}
    </Link>
  );
}

interface PublicLayoutProps {
  children: ReactNode;
}

export function PublicLayout({ children }: PublicLayoutProps) {
  const { isSignedIn } = useLocalAuth();
  const { lang, isRtl, toggleLanguage, t } = useTranslation();
  const [location, setLocation] = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Automatic smooth scroll to top on page navigation
  useEffect(() => {
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [location]);

  const handleSmoothScroll = (e: React.MouseEvent<HTMLAnchorElement>, targetId: string) => {
    e.preventDefault();
    if (location === '/') {
      const element = document.getElementById(targetId);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        window.history.pushState(null, '', `#${targetId}`);
      }
    } else {
      setLocation('/');
      setTimeout(() => {
        const element = document.getElementById(targetId);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }, 150);
    }
  };

  return (
    <div className="relative min-h-[100dvh] bg-white text-[#0f1f2e] selection:bg-[#027C45] selection:text-white flex flex-col justify-between overflow-x-hidden">
      
      {/* Clean Seamless Transparent Navigation Header */}
      <header className="sticky top-0 z-50 bg-gradient-to-r from-[#f3fbf7]/90 via-[#f8fdfb]/90 to-[#ebf7f1]/90 backdrop-blur-md border-b border-emerald-900/5 transition-all">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between px-4 sm:px-6 lg:px-10 h-[72px] gap-3">
          <Logo />
          
          <nav className="hidden md:flex items-center gap-6 lg:gap-7 text-[13.5px] font-semibold text-slate-600">
            <Link href="/" className={`relative py-1.5 transition-colors cursor-pointer ${location === '/' ? 'text-[#0f1f2e] font-bold after:content-[""] after:absolute after:left-0 after:right-0 after:-bottom-0.5 after:h-[2.5px] after:rounded-full after:bg-[#027C45]' : 'hover:text-[#027C45]'}`}>
              {t('Home', 'الرئيسية')}
            </Link>
            <a href="/#features" onClick={(e) => handleSmoothScroll(e, 'features')} className="py-1.5 hover:text-[#027C45] transition-colors cursor-pointer">
              {t('Features', 'المميزات')}
            </a>
            <Link href="/about" className={`relative py-1.5 transition-colors cursor-pointer ${location === '/about' ? 'text-[#0f1f2e] font-bold after:content-[""] after:absolute after:left-0 after:right-0 after:-bottom-0.5 after:h-[2.5px] after:rounded-full after:bg-[#027C45]' : 'hover:text-[#027C45]'}`}>
              {t('About Us', 'عن المنصة')}
            </Link>
            <Link href="/security" className={`relative py-1.5 transition-colors cursor-pointer ${location === '/security' ? 'text-[#0f1f2e] font-bold after:content-[""] after:absolute after:left-0 after:right-0 after:-bottom-0.5 after:h-[2.5px] after:rounded-full after:bg-[#027C45]' : 'hover:text-[#027C45]'}`}>
              {t('Security', 'الأمان')}
            </Link>
            <Link href="/contact" className={`relative py-1.5 transition-colors cursor-pointer ${location === '/contact' ? 'text-[#0f1f2e] font-bold after:content-[""] after:absolute after:left-0 after:right-0 after:-bottom-0.5 after:h-[2.5px] after:rounded-full after:bg-[#027C45]' : 'hover:text-[#027C45]'}`}>
              {t('Contact', 'اتصل بنا')}
            </Link>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={toggleLanguage}
              className="flex items-center gap-1.5 rounded-full border border-emerald-900/10 bg-white/80 px-3 sm:px-4 py-2 text-xs font-bold text-slate-700 hover:border-[#027C45] hover:text-[#027C45] transition cursor-pointer shadow-xs shrink-0"
              title={isRtl ? 'Switch to English' : 'التحول إلى اللغة العربية'}
              data-testid="btn-toggle-language-header"
            >
              <FaGlobe size={14} className="text-[#027C45] shrink-0" />
              <span className="hidden xs:inline sm:inline">{isRtl ? 'English' : 'العربية'}</span>
            </button>

            {isSignedIn ? (
              <Link href="/home" className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#027C45] hover:bg-[#02693a] !text-white text-xs font-bold px-5 py-2.5 cursor-pointer shadow-md shadow-[#027C45]/20 transition-all shrink-0">
                <span>{t('Go to Dashboard', 'الانتقال للوحة التحكم')}</span>
                {isRtl ? <FaArrowLeft size={13} /> : <FaArrowRight size={13} />}
              </Link>
            ) : (
              <>
                <Link
                  href="/sign-in"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#027C45]/30 bg-white/90 hover:bg-[#027C45]/5 hover:border-[#027C45] text-[#027C45] text-xs font-bold px-4 py-2 sm:py-2.5 cursor-pointer transition-all shrink-0"
                  data-testid="link-header-signin"
                >
                  <span>{t('Sign In', 'تسجيل الدخول')}</span>
                </Link>
                <Link href="/sign-up" className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#027C45] hover:bg-[#02693a] !text-white text-xs font-bold px-5 py-2.5 cursor-pointer shadow-md shadow-[#027C45]/20 transition-all shrink-0">
                  <span>{t('Create Account', 'إنشاء حساب')}</span>
                  {isRtl ? <FaArrowLeft size={13} /> : <FaArrowRight size={13} />}
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-emerald-900/10 bg-white/80 text-slate-700 hover:text-[#027C45] cursor-pointer"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <FaXmark size={18} /> : <FaBars size={18} />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-emerald-900/10 bg-white/95 backdrop-blur-lg px-5 py-4 space-y-2 shadow-lg">
            <Link href="/" onClick={() => setMobileMenuOpen(false)} className={`block py-2 text-sm font-semibold ${location === '/' ? 'text-[#027C45]' : 'text-slate-700'}`}>
              {t('Home', 'الرئيسية')}
            </Link>
            <a href="/#features" onClick={(e) => { setMobileMenuOpen(false); handleSmoothScroll(e, 'features'); }} className="block py-2 text-sm font-semibold text-slate-700">
              {t('Features', 'المميزات')}
            </a>
            <Link href="/about" onClick={() => setMobileMenuOpen(false)} className={`block py-2 text-sm font-semibold ${location === '/about' ? 'text-[#027C45]' : 'text-slate-700'}`}>
              {t('About Us', 'عن المنصة')}
            </Link>
            <Link href="/security" onClick={() => setMobileMenuOpen(false)} className={`block py-2 text-sm font-semibold ${location === '/security' ? 'text-[#027C45]' : 'text-slate-700'}`}>
              {t('Security', 'الأمان')}
            </Link>
            <Link href="/contact" onClick={() => setMobileMenuOpen(false)} className={`block py-2 text-sm font-semibold ${location === '/contact' ? 'text-[#027C45]' : 'text-slate-700'}`}>
              {t('Contact', 'اتصل بنا')}
            </Link>
            <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
              {isSignedIn ? (
                <Link href="/home" onClick={() => setMobileMenuOpen(false)} className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#027C45] !text-white text-xs font-bold px-5 py-2.5">
                  <span>{t('Dashboard', 'لوحة التحكم')}</span>
                </Link>
              ) : (
                <>
                  <Link href="/sign-up" onClick={() => setMobileMenuOpen(false)} className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#027C45] !text-white text-xs font-bold px-5 py-2.5">
                    <span>{t('Start Free Account', 'ابدأ مجاناً')}</span>
                  </Link>
                  <Link href="/sign-in" onClick={() => setMobileMenuOpen(false)} className="w-full inline-flex items-center justify-center gap-1.5 rounded-full border border-slate-200 text-slate-700 text-xs font-bold px-5 py-2.5">
                    <span>{t('Sign In', 'تسجيل الدخول')}</span>
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Page Content */}
      <main className="flex-1">
        {children}
      </main>

      {/* Public Global Footer */}
      <footer className="border-t border-slate-800 bg-[#0b1926] text-white pt-16 pb-12">
        <div className="mx-auto max-w-[1280px] px-6 lg:px-10">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-5 border-b border-white/10 pb-12">
            
            {/* Column 1: Brand Info */}
            <div className="lg:col-span-2 space-y-4">
              <Logo dark />
              <p className="text-xs leading-relaxed text-slate-400 max-w-[360px]">
                {t(
                  'The leading Saudi Enterprise SaaS Accounting platform. Purpose-built for Saudi Vision 2030, SOCPA double-entry accounting GAAP compliance, and ZATCA FATOORA Phase 1 & 2 e-invoicing.',
                  'المنصة المحاسبية السحابية القيادية للمؤسسات والشركات في المملكة. مصممة وفق رؤية 2030 ومعايير الهيئة السعودية للمراجعين والمحاسبين SOCPA ومتطلبات الفوترة الإلكترونية ZATCA المرحلة 1 و 2.'
                )}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#027C45]/25 border border-[#027C45]/60 px-3 py-1 text-[11px] font-bold text-[#6ee7b7]">
                  <FaCircleCheck size={12} /> {t('ZATCA Phase 1 & 2 Certified', 'معتمد لدى هيئة الزكاة المرحلة 1 و 2')}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 border border-white/15 px-3 py-1 text-[11px] font-bold text-slate-200">
                  <MdVerifiedUser size={13} className="text-[#34d399]" /> {t('SOCPA GAAP Compliant', 'معتمد وفق معايير SOCPA')}
                </span>
              </div>
            </div>

            {/* Column 2: Navigation Links */}
            <div>
              <h4 className="text-xs font-extrabold uppercase tracking-widest text-white mb-4">
                {t('Platform', 'المنصة')}
              </h4>
              <ul className="space-y-2.5 text-xs text-slate-400">
                <li><a href="/#features" onClick={(e) => handleSmoothScroll(e, 'features')} className="hover:text-white transition-colors cursor-pointer flex items-center gap-1.5"><FaChevronRight size={10} className="text-[#34d399]" /> {t('Core Features', 'المميزات الرئيسية')}</a></li>
                <li><a href="/#zatca" onClick={(e) => handleSmoothScroll(e, 'zatca')} className="hover:text-white transition-colors cursor-pointer flex items-center gap-1.5"><FaChevronRight size={10} className="text-[#34d399]" /> {t('ZATCA Phase 2 Sync', 'الربط المباشر مع هيئة الزكاة')}</a></li>
                <li><Link href="/security" className="hover:text-white transition-colors cursor-pointer flex items-center gap-1.5"><FaChevronRight size={10} className="text-[#34d399]" /> {t('Security & Encryption', 'الأمان والتشفير')}</Link></li>
                <li><Link href="/zatca-guide" className="hover:text-white transition-colors cursor-pointer flex items-center gap-1.5"><FaChevronRight size={10} className="text-[#34d399]" /> {t('ZATCA Phase 2 Guide', 'دليل الفوترة الإلكترونية')}</Link></li>
              </ul>
            </div>

            {/* Column 3: Company */}
            <div>
              <h4 className="text-xs font-extrabold uppercase tracking-widest text-white mb-4">
                {t('Company', 'الشركة')}
              </h4>
              <ul className="space-y-2.5 text-xs text-slate-400">
                <li><Link href="/about" className="hover:text-white transition-colors cursor-pointer flex items-center gap-1.5"><FaChevronRight size={10} className="text-[#34d399]" /> {t('About Us', 'من نحن')}</Link></li>
                <li><Link href="/contact" className="hover:text-white transition-colors cursor-pointer flex items-center gap-1.5"><FaChevronRight size={10} className="text-[#34d399]" /> {t('Contact & Support', 'الدعم والاتصال')}</Link></li>
                <li><Link href="/security" className="hover:text-white transition-colors cursor-pointer flex items-center gap-1.5"><FaChevronRight size={10} className="text-[#34d399]" /> {t('Privacy Policy', 'سياسة الخصوصية')}</Link></li>
                <li><Link href="/security" className="hover:text-white transition-colors cursor-pointer flex items-center gap-1.5"><FaChevronRight size={10} className="text-[#34d399]" /> {t('Terms of Service', 'شروط الخدمة')}</Link></li>
              </ul>
            </div>

            {/* Column 4: Contact Info */}
            <div>
              <h4 className="text-xs font-extrabold uppercase tracking-widest text-white mb-4">
                {t('Saudi HQ', 'المقر الرئيسي بالمملكة')}
              </h4>
              <ul className="space-y-3 text-xs text-slate-400">
                <li className="flex items-start gap-2.5">
                  <FaLocationDot size={14} className="text-[#34d399] shrink-0 mt-0.5" />
                  <span>{t('King Fahd Road, Olaya District, Riyadh, Kingdom of Saudi Arabia', 'طريق الملك فهد، حي العليا، الرياض، المملكة العربية السعودية')}</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <FaEnvelope size={13} className="text-[#34d399] shrink-0" />
                  <span>support@kbdaftar.com</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <FaPhone size={13} className="text-[#34d399] shrink-0" />
                  <span dir="ltr">+966 11 482 9100</span>
                </li>
              </ul>
            </div>

          </div>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-500 gap-4">
            <div>
              {t(
                `© ${new Date().getFullYear()} KB Daftar. All rights reserved.`,
                `© ${new Date().getFullYear()} KB Daftar (دفتر كي بي). جميع الحقوق محفوظة.`
              )}
            </div>
            <div className="flex items-center gap-4">
              <span>{t('15% Saudi VAT Compliant', 'متوافق 100% مع ضريبة القيمة المضافة 15%')}</span>
            </div>
          </div>
        </div>
      </footer>

      {/* Floating Sticky Quick Language Switcher removed for clean hero layout (header switcher is sticky) */}

    </div>
  );
}
