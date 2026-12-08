import { ReactNode, useEffect } from 'react';
import { Link, useLocation } from 'wouter';
import { useAuth } from '@clerk/react';
import { useTranslation } from '@/lib/utils';
import { 
  ArrowRight, 
  ShieldCheck, 
  Building2, 
  Mail, 
  Phone, 
  MapPin, 
  CheckCircle2, 
  Globe2, 
  FileText, 
  HelpCircle,
  ExternalLink,
  ChevronRight
} from 'lucide-react';

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

export function Logo({ dark = false }: { dark?: boolean }) {
  const { isRtl } = useTranslation();
  return (
    <Link href="/" className="flex items-center gap-2.5 group cursor-pointer shrink-0" data-testid="link-brand">
      <img
        src={`${basePath}/kb-daftar-logo.png`}
        className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl object-cover shadow-md shadow-[#176752]/20 ring-1 ring-[#d4af37]/30 transition-transform duration-300 group-hover:scale-105"
        alt="KB Daftar"
        data-testid="img-brand-logo"
      />
      <div className="flex flex-col leading-none">
        <span className={`text-[15px] sm:text-[17px] font-black tracking-tight ${dark ? 'text-[#f9f5e9]' : 'text-[#071f19]'}`}>
          KB <span className="text-[#c59b27]">DAFTAR</span>
        </span>
        <span className={`hidden sm:inline-block text-[9px] font-semibold tracking-wider uppercase mt-0.5 ${dark ? 'text-[#8ea89e]' : 'text-[#5c726a]'}`}>
          {isRtl ? 'دفتر كي بي للمحاسبة' : 'Saudi Accounting Cloud'}
        </span>
      </div>
    </Link>
  );
}

interface PublicLayoutProps {
  children: ReactNode;
}

export function PublicLayout({ children }: PublicLayoutProps) {
  const { isSignedIn } = useAuth();
  const { lang, isRtl, toggleLanguage, t } = useTranslation();
  const [location, setLocation] = useLocation();

  // Automatic smooth scroll to top on page navigation
  useEffect(() => {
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
    <div className="app-noise relative min-h-[100dvh] bg-[#f8f6f0] text-[#0a2620] selection:bg-[#176752] selection:text-white flex flex-col justify-between overflow-x-hidden">
      
      {/* Radiant Background Lighting */}
      <div className="pointer-events-none absolute left-1/2 -top-24 -z-10 h-[550px] w-[1000px] -translate-x-1/2 rounded-full bg-gradient-to-b from-[#176752]/18 via-[#d4af37]/12 to-transparent blur-[140px]" />

      {/* Clean Modern Public Navigation Header */}
      <header className="sticky top-0 z-50 backdrop-blur-xl bg-white/85 border-b border-[#e6e2d8] transition-all">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between px-4 sm:px-6 lg:px-8 h-16 gap-4">
          <Logo />
          
          <nav className="hidden md:flex items-center gap-1 lg:gap-2 text-[13px] font-semibold text-[#3f544c]">
            <Link href="/" className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${location === '/' ? 'text-[#176752] bg-[#176752]/8 font-bold' : 'hover:text-[#071f19] hover:bg-black/5'}`}>
              {t('Home', 'الرئيسية')}
            </Link>
            <a href="/#features" onClick={(e) => handleSmoothScroll(e, 'features')} className="px-3 py-1.5 rounded-lg hover:text-[#071f19] hover:bg-black/5 transition-colors cursor-pointer">
              {t('Features', 'المميزات')}
            </a>
            <a href="/#zatca" onClick={(e) => handleSmoothScroll(e, 'zatca')} className="px-3 py-1.5 rounded-lg hover:text-[#071f19] hover:bg-black/5 transition-colors cursor-pointer">
              {t('ZATCA', 'الفوترة الإلكترونية')}
            </a>
            <Link href="/about" className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${location === '/about' ? 'text-[#176752] bg-[#176752]/8 font-bold' : 'hover:text-[#071f19] hover:bg-black/5'}`}>
              {t('About', 'عن المنصة')}
            </Link>
            <Link href="/security" className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${location === '/security' ? 'text-[#176752] bg-[#176752]/8 font-bold' : 'hover:text-[#071f19] hover:bg-black/5'}`}>
              {t('Security', 'الأمان')}
            </Link>
            <Link href="/contact" className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${location === '/contact' ? 'text-[#176752] bg-[#176752]/8 font-bold' : 'hover:text-[#071f19] hover:bg-black/5'}`}>
              {t('Contact', 'اتصل بنا')}
            </Link>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={toggleLanguage}
              className="flex items-center gap-1.5 rounded-lg border border-[#dcd6c8] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0a2620] hover:border-[#176752] hover:text-[#176752] transition cursor-pointer shrink-0"
              title={isRtl ? 'Switch to English' : 'التحول إلى اللغة العربية'}
              data-testid="btn-toggle-language-header"
            >
              <Globe2 size={14} className="text-[#176752] shrink-0" />
              <span>{isRtl ? 'EN' : 'العربية'}</span>
            </button>

            {isSignedIn ? (
              <Link href="/home" className="btn-primary flex items-center gap-1.5 rounded-lg text-xs font-bold px-4 py-2 cursor-pointer shadow-sm hover:shadow-md transition-all shrink-0">
                <span>{t('Dashboard', 'لوحة التحكم')}</span>
                <ArrowRight size={14} />
              </Link>
            ) : (
              <>
                <Link href="/sign-in" className="hidden sm:inline-flex items-center rounded-lg px-3.5 py-2 text-xs font-bold text-[#0a2620] hover:bg-black/5 transition cursor-pointer">
                  {t('Sign In', 'تسجيل الدخول')}
                </Link>
                <Link href="/sign-up" className="btn-primary flex items-center gap-1.5 rounded-lg text-xs font-bold px-4 py-2 cursor-pointer shadow-sm hover:shadow-md transition-all shrink-0">
                  <span>{t('Start Free', 'ابدأ مجاناً')}</span>
                  <ArrowRight size={14} />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Page Content */}
      <main className="flex-1">
        {children}
      </main>

      {/* Public Global Footer */}
      <footer className="mt-20 border-t border-[#071f19] bg-[#071f19] text-white pt-16 pb-12">
        <div className="mx-auto max-w-[1280px] px-6 lg:px-10">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-5 border-b border-white/10 pb-12">
            
            {/* Column 1: Brand Info */}
            <div className="lg:col-span-2 space-y-4">
              <Logo dark />
              <p className="text-xs leading-relaxed text-[#a3b8b0] max-w-[360px]">
                {t(
                  'The leading Saudi Enterprise SaaS Accounting platform. Purpose-built for Saudi Vision 2030, SOCPA double-entry accounting GAAP compliance, and ZATCA FATOORA Phase 1 & 2 e-invoicing.',
                  'المنصة المحاسبية السحابية القيادية للمؤسسات والشركات في المملكة. مصممة وفق رؤية 2030 ومعايير الهيئة السعودية للمراجعين والمحاسبين SOCPA ومتطلبات الفوترة الإلكترونية ZATCA المرحلة 1 و 2.'
                )}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#176752]/40 border border-[#176752] px-3 py-1 text-[11px] font-bold text-[#6ee7b7]">
                  <CheckCircle2 size={13} /> {t('🇸🇦 ZATCA Phase 1 & 2 Certified', '🇸🇦 معتمد لدى هيئة الزكاة المرحلة 1 و 2')}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#d4af37]/20 border border-[#d4af37]/50 px-3 py-1 text-[11px] font-bold text-[#fef08a]">
                  <ShieldCheck size={13} /> {t('SOCPA GAAP Compliant', 'معتمد وفق معايير SOCPA')}
                </span>
              </div>
            </div>

            {/* Column 2: Navigation Links */}
            <div>
              <h4 className="text-xs font-extrabold uppercase tracking-widest text-[#d4af37] mb-4">
                {t('Platform', 'المنصة')}
              </h4>
              <ul className="space-y-2.5 text-xs text-[#c3d4cd]">
                <li><a href="/#features" onClick={(e) => handleSmoothScroll(e, 'features')} className="hover:text-white transition-colors cursor-pointer flex items-center gap-1"><ChevronRight size={12} className="text-[#176752]" /> {t('Core Features', 'المميزات الرئيسية')}</a></li>
                <li><a href="/#zatca" onClick={(e) => handleSmoothScroll(e, 'zatca')} className="hover:text-white transition-colors cursor-pointer flex items-center gap-1"><ChevronRight size={12} className="text-[#176752]" /> {t('ZATCA Phase 2 Sync', 'الربط المباشر مع هيئة الزكاة')}</a></li>
                <li><Link href="/security" className="hover:text-white transition-colors cursor-pointer flex items-center gap-1"><ChevronRight size={12} className="text-[#176752]" /> {t('Security & Encryption', 'الأمان والتشفير')}</Link></li>
                <li><Link href="/zatca-guide" className="hover:text-white transition-colors cursor-pointer flex items-center gap-1"><ChevronRight size={12} className="text-[#176752]" /> {t('ZATCA Phase 2 Guide', 'دليل الفوترة الإلكترونية')}</Link></li>
              </ul>
            </div>

            {/* Column 3: Company */}
            <div>
              <h4 className="text-xs font-extrabold uppercase tracking-widest text-[#d4af37] mb-4">
                {t('Company', 'الشركة')}
              </h4>
              <ul className="space-y-2.5 text-xs text-[#c3d4cd]">
                <li><Link href="/about" className="hover:text-white transition-colors cursor-pointer flex items-center gap-1"><ChevronRight size={12} className="text-[#176752]" /> {t('About Us', 'من نحن')}</Link></li>
                <li><Link href="/contact" className="hover:text-white transition-colors cursor-pointer flex items-center gap-1"><ChevronRight size={12} className="text-[#176752]" /> {t('Contact & Support', 'الدعم والاتصال')}</Link></li>
                <li><Link href="/security" className="hover:text-white transition-colors cursor-pointer flex items-center gap-1"><ChevronRight size={12} className="text-[#176752]" /> {t('Privacy Policy', 'سياسة الخصوصية')}</Link></li>
                <li><Link href="/security" className="hover:text-white transition-colors cursor-pointer flex items-center gap-1"><ChevronRight size={12} className="text-[#176752]" /> {t('Terms of Service', 'شروط الخدمة')}</Link></li>
              </ul>
            </div>

            {/* Column 4: Contact Info */}
            <div>
              <h4 className="text-xs font-extrabold uppercase tracking-widest text-[#d4af37] mb-4">
                {t('Saudi HQ', 'المقر الرئيسي بالمملكة')}
              </h4>
              <ul className="space-y-3 text-xs text-[#c3d4cd]">
                <li className="flex items-start gap-2">
                  <MapPin size={14} className="text-[#176752] shrink-0 mt-0.5" />
                  <span>{t('King Fahd Road, Olaya District, Riyadh, Kingdom of Saudi Arabia', 'طريق الملك فهد، حي العليا، الرياض، المملكة العربية السعودية')}</span>
                </li>
                <li className="flex items-center gap-2">
                  <Mail size={14} className="text-[#176752] shrink-0" />
                  <span>support@kbdaftar.com</span>
                </li>
                <li className="flex items-center gap-2">
                  <Phone size={14} className="text-[#176752] shrink-0" />
                  <span dir="ltr">+966 11 482 9100</span>
                </li>
              </ul>
            </div>

          </div>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-between text-[11px] text-[#78938a] gap-4">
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

      {/* Floating Sticky Quick Language Switcher */}
      <div className={`hidden sm:block fixed bottom-6 ${isRtl ? 'left-6' : 'right-6'} z-50`}>
        <button
          onClick={toggleLanguage}
          className="flex items-center gap-2 rounded-full bg-[#071f19] text-[#fde68a] border-2 border-[#d4af37] px-4.5 py-3 text-xs font-black shadow-2xl hover:scale-110 hover:bg-[#176752] hover:text-white transition-all cursor-pointer ring-4 ring-black/20"
          title={isRtl ? 'Switch Language to English' : 'تغيير اللغة إلى العربية'}
          data-testid="btn-toggle-language-floating"
        >
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#10b981] opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#34d399]"></span>
          </span>
          <Globe2 size={16} className="text-[#d4af37]" />
          <span>{isRtl ? 'English 🇺🇸' : 'العربية 🇸🇦'}</span>
        </button>
      </div>

    </div>
  );
}
