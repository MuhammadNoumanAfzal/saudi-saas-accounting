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
        className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl object-cover shadow-sm transition-transform duration-300 group-hover:scale-105"
        alt="KB Daftar"
        data-testid="img-brand-logo"
      />
      <div className="flex flex-col leading-none">
        <span className={`text-[16px] sm:text-[18px] font-extrabold tracking-tight ${dark ? 'text-white' : 'text-[#0f1f2e]'}`}>
          KB Daftar
        </span>
        <span className={`hidden sm:inline-block text-[10px] font-medium mt-0.5 ${dark ? 'text-[#8ea89e]' : 'text-[#4e645c]'}`}>
          {isRtl ? 'السحابة المحاسبية السعودية' : 'Saudi Accounting Cloud'}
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
    <div className="relative min-h-[100dvh] bg-gradient-to-br from-[#f4fbf8] via-[#ffffff] to-[#e2f4ec] text-[#0f1f2e] selection:bg-[#0e7c55] selection:text-white flex flex-col justify-between overflow-x-hidden">
      
      {/* Clean Seamless Transparent Navigation Header */}
      <header className="sticky top-0 z-50 bg-transparent backdrop-blur-[6px] transition-all">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between px-4 sm:px-6 lg:px-10 h-[72px] gap-4">
          <Logo />
          
          <nav className="hidden md:flex items-center gap-6 lg:gap-7 text-[13.5px] font-semibold text-[#1f352e]">
            <Link href="/" className={`relative py-1.5 transition-colors cursor-pointer ${location === '/' ? 'text-[#0f1f2e] font-bold after:content-[""] after:absolute after:left-0 after:right-0 after:-bottom-0.5 after:h-[2.5px] after:rounded-full after:bg-[#10b981]' : 'hover:text-[#0e7c55]'}`}>
              {t('Home', 'الرئيسية')}
            </Link>
            <a href="/#features" onClick={(e) => handleSmoothScroll(e, 'features')} className="py-1.5 hover:text-[#0e7c55] transition-colors cursor-pointer">
              {t('Features', 'المميزات')}
            </a>
            <Link href="/about" className={`relative py-1.5 transition-colors cursor-pointer ${location === '/about' ? 'text-[#0f1f2e] font-bold after:content-[""] after:absolute after:left-0 after:right-0 after:-bottom-0.5 after:h-[2.5px] after:rounded-full after:bg-[#10b981]' : 'hover:text-[#0e7c55]'}`}>
              {t('About Us', 'عن المنصة')}
            </Link>
            <Link href="/security" className={`relative py-1.5 transition-colors cursor-pointer ${location === '/security' ? 'text-[#0f1f2e] font-bold after:content-[""] after:absolute after:left-0 after:right-0 after:-bottom-0.5 after:h-[2.5px] after:rounded-full after:bg-[#10b981]' : 'hover:text-[#0e7c55]'}`}>
              {t('Security', 'الأمان')}
            </Link>
            <Link href="/contact" className={`relative py-1.5 transition-colors cursor-pointer ${location === '/contact' ? 'text-[#0f1f2e] font-bold after:content-[""] after:absolute after:left-0 after:right-0 after:-bottom-0.5 after:h-[2.5px] after:rounded-full after:bg-[#10b981]' : 'hover:text-[#0e7c55]'}`}>
              {t('Contact', 'اتصل بنا')}
            </Link>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={toggleLanguage}
              className="flex items-center gap-2 rounded-full border border-[#d6e4de] bg-white/90 px-4 py-2 text-xs font-bold text-[#153029] hover:border-[#0e7c55] hover:text-[#0e7c55] transition cursor-pointer shadow-xs shrink-0"
              title={isRtl ? 'Switch to English' : 'التحول إلى اللغة العربية'}
              data-testid="btn-toggle-language-header"
            >
              <Globe2 size={14} className="text-[#0e7c55] shrink-0" />
              <span>{isRtl ? 'English' : 'العربية'}</span>
            </button>

            {isSignedIn ? (
              <Link href="/home" className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#0e7c55] to-[#085a3e] !text-white text-xs font-bold px-5 py-2.5 cursor-pointer shadow-md shadow-[#0e7c55]/25 hover:brightness-110 transition-all shrink-0">
                <span>{t('Dashboard', 'لوحة التحكم')}</span>
                <ArrowRight size={14} />
              </Link>
            ) : (
              <Link href="/sign-up" className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#0e7c55] to-[#085a3e] !text-white text-xs font-bold px-5 py-2.5 cursor-pointer shadow-md shadow-[#0e7c55]/25 hover:brightness-110 transition-all shrink-0">
                <span>{t('Start Free Account', 'ابدأ مجاناً')}</span>
                <ArrowRight size={14} />
              </Link>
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

      {/* Floating Sticky Quick Language Switcher removed for clean hero layout (header switcher is sticky) */}

    </div>
  );
}
