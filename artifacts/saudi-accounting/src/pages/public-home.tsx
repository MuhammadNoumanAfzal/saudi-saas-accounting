import { useState } from 'react';
import { useAuth } from '@clerk/react';
import { Link } from 'wouter';
import { PlatformLoader } from '@/components/ui/platform-loader';
import { PublicLayout } from '@/components/layout/public-layout';
import { useTranslation } from '@/lib/utils';
import { 
  ArrowRight, 
  ArrowLeft,
  ShieldCheck, 
  QrCode, 
  Scale, 
  Zap,
  CheckCircle2,
  Receipt,
  Building2,
  BarChart3,
  Check,
  Globe2,
  Calculator,
  ChevronDown,
  RefreshCw,
  Server,
  Lock,
  FileSpreadsheet,
  Database,
  Cpu
} from 'lucide-react';

export function PublicHome() {
  const { isSignedIn, isLoaded } = useAuth();
  const { isRtl, t } = useTranslation();
  const [activeTab, setActiveTab] = useState<'invoice' | 'ledger' | 'vat'>('invoice');
  const [annualBilling, setAnnualBilling] = useState(true);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Live VAT Calculator State
  const [calcSubtotal, setCalcSubtotal] = useState<number>(5000);
  const vatAmount = calcSubtotal * 0.15;
  const grandTotal = calcSubtotal + vatAmount;

  if (!isLoaded) {
    return (
      <PlatformLoader
        fullScreen
        message="Opening KB Daftar Workspace..."
        messageAr="جاري تحضير منصة KB Daftar المحاسبية..."
      />
    );
  }

  const packages = [
    {
      id: "starter",
      name: "Starter Package",
      nameAr: "الباقة الأساسية",
      subtitle: "Ideal for freelancers, small shops & single stores.",
      subtitleAr: "مثالية للمحلات الصغيرة والأنشطة التجارية الفردية.",
      monthlyPrice: 99,
      annualPrice: 79,
      popular: false,
      ctaEn: "Start Free Account",
      ctaAr: "ابدأ مجاناً الآن",
      featuresEn: [
        "1 Organization User",
        "Up to 100 E-Invoices / Month",
        "ZATCA Phase 1 TLV QR Code",
        "Automatic 15% Saudi VAT",
        "Customer & Supplier Directory",
        "Double-Entry General Ledger",
        "Standard Email & Chat Support"
      ],
      featuresAr: [
        "مستخدم واحد للمنشأة",
        "حتى 100 فاتورة إلكترونية شهرياً",
        "رمز QR المعتمد لـ ZATCA المرحلة 1",
        "احتساب ضريبة القيمة المضافة 15%",
        "دليل العملاء والموردين الكامل",
        "دفتر الأستاذ العام المزدوج",
        "دعم فني عبر البريد والمحادثة"
      ]
    },
    {
      id: "professional",
      name: "Professional Package",
      nameAr: "الباقة الاحترافية",
      subtitle: "Designed for growing Saudi SMEs & VAT registrants.",
      subtitleAr: "مصممة للشركات المتوسطة والمنشآت المسجلة في الضريبة.",
      monthlyPrice: 299,
      annualPrice: 239,
      popular: true,
      ctaEn: "Get Started Now",
      ctaAr: "اشترك بالباقة الاحترافية",
      featuresEn: [
        "Up to 5 Team Members",
        "Unlimited Invoices & Quotations",
        "ZATCA Phase 2 Fatoora API Integration",
        "Official Form 21 VAT Declaration Report",
        "SOCPA Compliant Double-Entry Accounting",
        "Profit & Loss + Balance Sheet Reports",
        "Full Audit Log & History Tracking",
        "24/7 Priority Support & Setup Assistance"
      ],
      featuresAr: [
        "حتى 5 مستخدمين للمنشأة",
        "فواتير وعروض أسعار غير محدودة",
        "الربط المباشر مع هيئة الزكاة (ZATCA Phase 2)",
        "الإقرار الضريبي المعتمد (نموذج 21)",
        "المحاسبة المزدوجة وفق معايير SOCPA",
        "تقارير الأرباح والخسائر والميزانية العمومية",
        "سجل مراجعة كامل وتتبع العمليات",
        "دعم فني أولوية على مدار 24/7"
      ]
    },
    {
      id: "enterprise",
      name: "Enterprise Package",
      nameAr: "باقة المؤسسات والفروع",
      subtitle: "Full multi-branch suite for corporate & high-volume trading.",
      subtitleAr: "حلول شاملة للمؤسسات المتعددة الفروع والتجارة الكبيرة.",
      monthlyPrice: 599,
      annualPrice: 479,
      popular: false,
      ctaEn: "Contact Enterprise Sales",
      ctaAr: "تواصل مع المبيعات",
      featuresEn: [
        "Unlimited Team Members",
        "Multi-Branch & Multi-CR Support",
        "Real-Time ZATCA Clearance & Clearance API",
        "Automated Nightly Backups & 99.99% Uptime",
        "Custom Roles & Granular RBAC Permissions",
        "Dedicated Saudi Account Manager",
        "Custom API Integration & Webhooks",
        "SLA Guarantee & Onboarding Training"
      ],
      featuresAr: [
        "عدد غير محدود من الموظفين",
        "إدارة الفروع والسجلات التجارية المتعددة",
        "تطهير واعتماد الفواتير الفوري مع الزكاة",
        "نسخ احتياطي آلي يومي وضمان تشغيل 99.99%",
        "صلاحيات مخصصة ومتقدمة لكل موظف",
        "مدير حساب سعودي مخصص",
        "ربط API مخصص مع الأنظمة الأخرى",
        "تدريب كامل وضمان مستوى الخدمة SLA"
      ]
    }
  ];

  const migrationSources = [
    { name: "QuickBooks", descEn: "1-Click import of accounts, invoices, and clients", descAr: "استيراد الحسابات والفواتير والعملاء بضغطة زر واحدة", icon: "QB" },
    { name: "Excel & CSV", descEn: "Bulk upload using pre-formatted ready templates", descAr: "رفع جميع القوائم والأصناف عبر قوالب أكسل الجاهزة", icon: "XLS" },
    { name: "Odoo ERP", descEn: "Seamless transfer of Chart of Accounts and Sales", descAr: "نقل شجرة الحسابات ودليل المشتريات والمبيعات بسلاسة", icon: "ODOO" },
    { name: "Zoho Books", descEn: "Convert VAT logs and customer directories safely", descAr: "تحويل سجلات الضريبة والعملاء بدون أي فقدان للبيانات", icon: "ZOHO" },
    { name: "Legacy Desktop ERPs", descEn: "Modernize legacy systems into certified KSA Cloud", descAr: "تحديث الأنظمة القديمة إلى السحابة السعودية المعتمدة", icon: "ERP" }
  ];

  const faqs = [
    {
      qEn: "Is KB Daftar certified for ZATCA E-Invoicing Phase 1 & 2?",
      qAr: "هل منصة نكسس معتمدة للفوترة الإلكترونية المرحلة الأولى والثانية؟",
      aEn: "Yes. Our platform generates 100% compliant Base64 TLV QR codes for Phase 1 and includes cryptographic ECDSA stamp signatures, SHA-256 previous invoice hash (PIH) chaining, and UBL 2.1 XML clearance APIs for ZATCA Phase 2.",
      aAr: "نعم بالكامل. المنصة تولد رموز QR بصيغة Base64 TLV المعتمدة للمرحلة الأولى، وتتضمن التوقيع الرقمي المشفر ECDSA، وسلسلة التشفير SHA-256، وملفات UBL 2.1 XML الجاهزة للربط المباشر مع منصة فاتورة (ZATCA Phase 2)."
    },
    {
      qEn: "How easy is it to migrate from our old accounting system (QuickBooks/Excel/Odoo)?",
      qAr: "كيف يمكنني الانتقال من نظامي المحاسبي القديم (كويك بوكس / أكسل / أودو)؟",
      aEn: "Migration is instant and seamless. You can upload your Chart of Accounts, Customers, Suppliers, and Products in 1 click using our pre-formatted Excel/CSV templates with zero downtime.",
      aAr: "الانتقال يتم بسهولة وبدون أي توقف للعمل. يمكنك استيراد شجرة الحسابات ودليل العملاء والموردين والمنتجات بضغطة زر واحدة باستخدام قوالب الأكسل الجاهزة لدينا."
    },
    {
      qEn: "Where is our business financial data hosted?",
      qAr: "أين يتم استضافة البيانات المالية لمنشأتنا؟",
      aEn: "Your data is strictly hosted in high-availability, bank-grade encrypted Saudi cloud data centers compliant with KSA cybersecurity laws, backed up nightly with 99.99% uptime guarantee.",
      aAr: "تستضيف المنصة بياناتك في مراكز بيانات سحابية سعودية عالية الأمان ومتوافقة مع أنظمة الأمن السيبراني بالمملكة، بتشفير 256-bit ونظام نسخ احتياطي يومي آلي."
    },
    {
      qEn: "Does the system calculate Saudi 15% VAT and Form 21 automatically?",
      qAr: "هل يقوم النظام بحساب ضريبة القيمة المضافة 15% وإعداد الإقرار الضريبي نموذج 21 تلقائياً؟",
      aEn: "Yes. All sales invoices, purchase bills, and operational expenses automatically compute Output VAT and Input VAT, generating an official ZATCA Form 21 Tax Return report ready for submission.",
      aAr: "نعم، جميع الفواتير والمشتريات والمصاريف تحسب ضريبة المخرجات والمدخلات تلقائياً، وتولد تقرير الإقرار الضريبي الرسمي (نموذج 21) الجاهز للتقديم لهيئة الزكاة."
    }
  ];

  return (
    <PublicLayout>
      
      {/* MODERN HERO SECTION */}
      <section className="relative -mt-[72px] pt-[72px] overflow-hidden bg-gradient-to-br from-[#f4fbf8] via-[#f9fdfb] to-[#cbead9] border-b border-[#0e7c55]/10">
        <div className="pointer-events-none absolute -top-24 right-0 h-[540px] w-[620px] rounded-full bg-[#10b981]/15 blur-[120px]" />
        <div className="pointer-events-none absolute -bottom-24 left-0 h-[380px] w-[420px] rounded-full bg-[#0e7c55]/10 blur-[110px]" />

        <div className="relative z-10 mx-auto grid max-w-[1280px] items-center gap-8 lg:gap-6 px-4 sm:px-6 py-8 sm:py-10 lg:grid-cols-[0.88fr_1.12fr] lg:px-10 lg:py-12">
          {/* Left Column: Copy, CTAs & Trust Strip */}
          <div className="fade-up">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#0e7c55]/20 bg-[#e6f6ef] px-3.5 py-1 text-[11.5px] font-bold text-[#0b5d42] mb-4">
              <ShieldCheck size={14} className="text-[#0e7c55] shrink-0" />
              <span>{t('ZATCA Phase 1 & 2 Certified', 'معتمد من هيئة الزكاة المرحلة 1 و 2')}</span>
            </div>

            <h1 className={isRtl ? "text-[clamp(1.9rem,3.3vw,3.1rem)] font-extrabold leading-[1.18] text-[#0b1320]" : "text-[clamp(2.2rem,3.8vw,3.65rem)] font-black leading-[1.06] tracking-tight text-[#0b1320]"}>
              {t('Smart Accounting', 'محاسبة ذكية')} <br />
              <span className="text-[#0e7c55]">
                {t('for Saudi Business.', 'للمنشآت السعودية.')}
              </span>
            </h1>

            <p className="mt-4 text-[15px] sm:text-base font-medium leading-relaxed text-[#111827] max-w-[440px]">
              {t(
                'Issue ZATCA Phase 2 e-invoices, automate 15% VAT, and manage your accounts in real time.',
                'أصدر فواتير زاتكا المرحلة الثانية، أتمت ضريبة 15%، وأدر حساباتك لحظياً بكل سهولة.'
              )}
            </p>

            {/* Animated Pill CTAs */}
            <div className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
              <Link
                href={isSignedIn ? '/home' : '/sign-up'}
                className="group relative overflow-hidden inline-flex items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-[#0a6847] via-[#0e8a5f] to-[#085a3e] px-7 py-3.5 text-sm font-bold !text-white shadow-[0_10px_25px_-5px_rgba(14,124,85,0.45)] hover:shadow-[0_14px_30px_-5px_rgba(14,124,85,0.6)] hover:-translate-y-0.5 active:translate-y-0 transition-all duration-300 cursor-pointer"
                data-testid="link-hero-start"
              >
                <span className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
                <span className="relative z-10">{isSignedIn ? t('Go to Workspace', 'الانتقال إلى مساحة العمل') : t('Start Free Account', 'ابدأ حسابك المجاني')}</span>
                {isRtl ? (
                  <ArrowLeft size={16} className="relative z-10 transition-transform duration-300 group-hover:-translate-x-1" />
                ) : (
                  <ArrowRight size={16} className="relative z-10 transition-transform duration-300 group-hover:translate-x-1" />
                )}
              </Link>
              <a
                href="#features"
                className="group inline-flex items-center justify-center gap-2.5 rounded-full border border-[#cbd5e1] bg-white px-6 py-3.5 text-sm font-bold text-[#0b1320] shadow-xs hover:border-[#0e7c55] hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all duration-300 cursor-pointer"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0e7c55] text-white transition-transform duration-300 group-hover:scale-110">
                  <BarChart3 size={13} />
                </span>
                <span>{t('Explore Features', 'استكشف المميزات')}</span>
              </a>
            </div>

            {/* Clean 3-Column Trust Strip */}
            <div className="mt-8 flex flex-wrap items-center gap-5 sm:gap-6 pt-5 border-t border-[#0e7c55]/12">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e3f6ed] text-[#0e7c55]">
                  <ShieldCheck size={17} />
                </div>
                <div className="leading-tight">
                  <div className="text-xs font-extrabold text-[#0b1320]">{t('ZATCA', 'زاتكا')}</div>
                  <div className="text-[11px] font-semibold text-[#1f2937]">{t('Phase 1 & 2', 'المرحلة 1 و 2')}</div>
                </div>
              </div>
              <div className="hidden sm:block h-7 w-px bg-[#0e7c55]/15" />
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e3f6ed] text-[#0e7c55]">
                  <Scale size={17} />
                </div>
                <div className="leading-tight">
                  <div className="text-xs font-extrabold text-[#0b1320]">SOCPA</div>
                  <div className="text-[11px] font-semibold text-[#1f2937]">{t('Double-Entry', 'محاسبة مزدوجة')}</div>
                </div>
              </div>
              <div className="hidden sm:block h-7 w-px bg-[#0e7c55]/15" />
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e3f6ed] text-[#0e7c55]">
                  <QrCode size={17} />
                </div>
                <div className="leading-tight">
                  <div className="text-xs font-extrabold text-[#0b1320]">{t('Instant', 'فوري')}</div>
                  <div className="text-[11px] font-semibold text-[#1f2937]">{t('TLV QR', 'رمز QR')}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Seamless Blended Hero Showcase Image */}
          <div className="relative flex items-center justify-center lg:justify-end -mr-2 lg:-mr-6">
            <img
              src="/images/hero.png"
              alt={t('KB Daftar Saudi Enterprise Accounting Dashboard & ZATCA E-Invoice', 'لوحة تحكم KB Daftar والفوترة الإلكترونية السعودية')}
              className="w-full max-w-[740px] object-contain"
              style={{
                WebkitMaskImage: 'linear-gradient(to right, transparent 0%, black 14%, black 96%, transparent 100%), linear-gradient(to bottom, transparent 0%, black 10%, black 90%, transparent 100%)',
                WebkitMaskComposite: 'source-in',
                maskImage: 'linear-gradient(to right, transparent 0%, black 14%, black 96%, transparent 100%), linear-gradient(to bottom, transparent 0%, black 10%, black 90%, transparent 100%)',
                maskComposite: 'intersect',
              }}
            />
          </div>
        </div>
      </section>

      {/* MOVING TEXT MARQUEE BANNER (LEFT-TO-RIGHT ANIMATED TICKER) */}
      <div className="w-full overflow-hidden bg-[#071f19] py-3.5 border-y border-[#176752]/40 text-white relative z-20 shadow-inner">
        <div className="flex animate-marquee-ltr whitespace-nowrap gap-10 text-xs font-black tracking-wider uppercase">
          {/* Ticker Group 1 */}
          <div className="flex items-center gap-10">
            <span className="flex items-center gap-2 text-[#6ee7b7]"><Zap size={14} className="text-[#d4af37]" /> {t('ZATCA Phase 1 & 2 Approved E-Invoicing', 'الفوترة الإلكترونية المرحلة 1 و 2 المعتمدة')}</span>
            <span className="text-white/25">•</span>
            <span className="flex items-center gap-2 text-white"><Scale size={14} className="text-[#6ee7b7]" /> {t('SOCPA Double-Entry Accounting Engine', 'المحاسبة المزدوجة بمعايير SOCPA')}</span>
            <span className="text-white/25">•</span>
            <span className="flex items-center gap-2 text-[#fde68a]"><Receipt size={14} className="text-[#d4af37]" /> {t('Automatic 15% Saudi VAT & Form 21 Tax Return', 'إقرار ضريبة القيمة المضافة 15% نموذج 21')}</span>
            <span className="text-white/25">•</span>
            <span className="flex items-center gap-2 text-white"><ShieldCheck size={14} className="text-[#6ee7b7]" /> {t('Bank-Grade 256-Bit AES Saudi Cloud Security', 'تشفير سعودي سحابي بمستوى البنوك')}</span>
            <span className="text-white/25">•</span>
            <span className="flex items-center gap-2 text-[#6ee7b7]"><RefreshCw size={14} className="text-[#d4af37]" /> {t('1-Click QuickBooks, Odoo & Excel Migration', 'استيراد فوري بضغطة زر من الأنظمة القديمة')}</span>
            <span className="text-white/25">•</span>
          </div>

          {/* Ticker Group 2 (Duplicate for Seamless Loop) */}
          <div className="flex items-center gap-10">
            <span className="flex items-center gap-2 text-[#6ee7b7]"><Zap size={14} className="text-[#d4af37]" /> {t('ZATCA Phase 1 & 2 Approved E-Invoicing', 'الفوترة الإلكترونية المرحلة 1 و 2 المعتمدة')}</span>
            <span className="text-white/25">•</span>
            <span className="flex items-center gap-2 text-white"><Scale size={14} className="text-[#6ee7b7]" /> {t('SOCPA Double-Entry Accounting Engine', 'المحاسبة المزدوجة بمعايير SOCPA')}</span>
            <span className="text-white/25">•</span>
            <span className="flex items-center gap-2 text-[#fde68a]"><Receipt size={14} className="text-[#d4af37]" /> {t('Automatic 15% Saudi VAT & Form 21 Tax Return', 'إقرار ضريبة القيمة المضافة 15% نموذج 21')}</span>
            <span className="text-white/25">•</span>
            <span className="flex items-center gap-2 text-white"><ShieldCheck size={14} className="text-[#6ee7b7]" /> {t('Bank-Grade 256-Bit AES Saudi Cloud Security', 'تشفير سعودي سحابي بمستوى البنوك')}</span>
            <span className="text-white/25">•</span>
            <span className="flex items-center gap-2 text-[#6ee7b7]"><RefreshCw size={14} className="text-[#d4af37]" /> {t('1-Click QuickBooks, Odoo & Excel Migration', 'استيراد فوري بضغطة زر من الأنظمة القديمة')}</span>
            <span className="text-white/25">•</span>
          </div>
        </div>
      </div>

      {/* ULTRA-COMPACT METRICS BAR */}
      <section className="border-y border-[#e2dcce] bg-[#efeade]/80 py-6">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-6 overflow-x-auto text-xs font-extrabold text-[#071f19] lg:px-10">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <ShieldCheck size={16} className="text-[#176752]" />
            <span>{t('100% ZATCA Compliant', 'مطابق لمتطلبات هيئة الزكاة 100%')}</span>
          </div>
          <span className="text-[#c5bea9]">|</span>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <Receipt size={16} className="text-[#b8800b]" />
            <span>{t('15% Saudi VAT Form 21', 'إقرار ضريبة القيمة المضافة 15% (نموذج 21)')}</span>
          </div>
          <span className="text-[#c5bea9]">|</span>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <Scale size={16} className="text-[#176752]" />
            <span>{t('SOCPA Standard', 'معايير المحاسبة السعودية SOCPA')}</span>
          </div>
          <span className="text-[#c5bea9]">|</span>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <Zap size={16} className="text-[#b8800b]" />
            <span>{t('Instant Base64 QR', 'رمز QR المعتمد الفوري')}</span>
          </div>
          <span className="text-[#c5bea9]">|</span>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <Globe2 size={16} className="text-[#176752]" />
            <span>{t('Arabic & English', 'دعم كامل للغة العربية والإنجليزية')}</span>
          </div>
        </div>
      </section>

      {/* SYSTEM MIGRATION & EASY TRANSITION SECTION */}
      <section id="migration" className="relative overflow-hidden py-16 lg:py-24 bg-gradient-to-br from-[#f4fbf8] via-[#ffffff] to-[#e4f5ed] border-b border-[#0e7c55]/10">
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-[320px] w-[420px] rounded-full bg-[#10b981]/12 blur-[100px]" />
        <div className="relative z-10 mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            
            {/* Left Column */}
            <div className="lg:col-span-6 space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#0e7c55]/20 bg-[#e6f6ef] px-3.5 py-1.5 text-xs font-bold text-[#0b5d42]">
                <RefreshCw size={14} className="text-[#0e7c55]" />
                <span>{t('Seamless Data Migration', 'سهولة الانتقال من الأنظمة القديمة')}</span>
              </div>

              <h2 className="text-3xl sm:text-4xl font-black text-[#0b1320] leading-[1.12] tracking-tight">
                {t('Easily Upgrade from Legacy', 'انتقل بسلاسة من الأنظمة القديمة')} <br />
                <span className="text-[#0e7c55]">{t('Systems to KB Daftar', 'إلى منصة KB Daftar')}</span>
              </h2>

              <p className="text-sm sm:text-[15px] font-medium text-[#111827] leading-relaxed max-w-[490px]">
                {t(
                  'Stuck on outdated desktop accounting software or manual Excel spreadsheets? Migrate your Chart of Accounts, Customers, Suppliers, and Inventory in minutes.',
                  'هل تعاني من البرامج القديمة أو ملفات الأكسل اليدوية؟ انقل شجرة الحسابات والعملاء والموردين والمنتجات إلى السحابة السعودية خلال دقائق.'
                )}
              </p>

              {/* 2 Pill Feature Badges */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                <div className="rounded-full border border-[#d6e7df] bg-white/95 px-4 py-3 shadow-xs flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0e7c55] text-white shadow-xs">
                    <Zap size={16} />
                  </div>
                  <div className="leading-tight">
                    <h4 className="text-xs font-extrabold text-[#0b1320]">{t('1-Click Excel / CSV Import', 'استيراد Excel / CSV فوري')}</h4>
                    <p className="text-[11px] font-medium text-[#374151] mt-0.5">{t('Upload lists using templates', 'رفع القوائم بقوالب جاهزة')}</p>
                  </div>
                </div>

                <div className="rounded-full border border-[#d6e7df] bg-white/95 px-4 py-3 shadow-xs flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0e7c55] text-white shadow-xs">
                    <ShieldCheck size={16} />
                  </div>
                  <div className="leading-tight">
                    <h4 className="text-xs font-extrabold text-[#0b1320]">{t('Zero Data Loss Guarantee', 'ضمان حفظ البيانات 100%')}</h4>
                    <p className="text-[11px] font-medium text-[#374151] mt-0.5">{t('Complete balance & history', 'حفظ الأرصدة والسجل بالكامل')}</p>
                  </div>
                </div>
              </div>

              {/* Animated Start Migration CTA */}
              <div className="pt-2">
                <Link
                  href={isSignedIn ? '/home' : '/sign-up'}
                  className="group relative overflow-hidden inline-flex items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-[#0a6847] via-[#0e8a5f] to-[#085a3e] px-7 py-3.5 text-sm font-bold !text-white shadow-[0_10px_25px_-5px_rgba(14,124,85,0.45)] hover:shadow-[0_14px_30px_-5px_rgba(14,124,85,0.6)] hover:-translate-y-0.5 transition-all duration-300 cursor-pointer"
                >
                  <span className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
                  <span className="relative z-10">{t('Start Migration', 'ابدأ نقل البيانات')}</span>
                  {isRtl ? (
                    <ArrowLeft size={16} className="relative z-10 transition-transform duration-300 group-hover:-translate-x-1" />
                  ) : (
                    <ArrowRight size={16} className="relative z-10 transition-transform duration-300 group-hover:translate-x-1" />
                  )}
                </Link>
              </div>
            </div>

            {/* Right Column: Supported Platforms */}
            <div className="lg:col-span-6 lg:border-l lg:border-[#0e7c55]/12 lg:pl-10 space-y-3">
              <div className="flex items-center gap-2.5 mb-4">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#e3f6ed] text-[#0e7c55]">
                  <Database size={16} />
                </div>
                <span className="text-sm font-extrabold text-[#0b1320]">
                  {t('Supported Legacy Platforms for Direct Import:', 'أنظمة المحاسبة المتاحة للاستيراد المباشر:')}
                </span>
              </div>

              {migrationSources.map((src, idx) => {
                const badgeStyle =
                  src.icon === 'QB'
                    ? 'bg-[#2ca01c] text-white'
                    : src.icon === 'ODOO'
                      ? 'bg-[#714b67] text-white'
                      : src.icon === 'ZOHO'
                        ? 'bg-[#e42527] text-white'
                        : src.icon === 'XLS'
                          ? 'bg-[#1d6f42] text-white'
                          : 'bg-[#0e7c55] text-white';

                return (
                  <Link
                    key={idx}
                    href={isSignedIn ? '/home' : '/sign-up'}
                    className="group flex items-center justify-between gap-3 rounded-2xl border border-[#e3efe9] bg-white px-4 py-3.5 shadow-[0_4px_16px_-4px_rgba(11,19,32,0.06)] hover:border-[#0e7c55]/40 hover:shadow-[0_8px_24px_-6px_rgba(14,124,85,0.16)] hover:-translate-y-0.5 transition-all duration-200 cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[11px] font-black tracking-tight shadow-xs ${badgeStyle}`}>
                        {src.icon === 'ERP' ? <Database size={18} /> : src.icon === 'XLS' ? <FileSpreadsheet size={18} /> : src.icon}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-[#0b1320] truncate">{src.name}</div>
                        <div className="text-xs font-medium text-[#374151] truncate">{isRtl ? src.descAr : src.descEn}</div>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 shrink-0 rounded-full bg-[#e6f6ef] text-[#0b5d42] group-hover:bg-[#0e7c55] group-hover:text-white text-[11px] font-bold px-3 py-1.5 transition-colors">
                      <span>{t('Ready to Import', 'جاهز للاستيراد')}</span>
                      <ArrowRight size={12} className="transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                );
              })}
            </div>

          </div>
        </div>
      </section>

      {/* SAUDI DATA SOVEREIGNTY, SECURITY & RESILIENCY */}
      <section className="relative overflow-hidden py-16 lg:py-24 bg-gradient-to-br from-[#f3fbf7] via-[#ffffff] to-[#ddf2e8] border-b border-[#0e7c55]/10">
        <div className="pointer-events-none absolute -top-24 right-0 h-[440px] w-[520px] rounded-full bg-[#10b981]/12 blur-[110px]" />

        <div className="relative z-10 mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-4 items-center">
            {/* Left Column */}
            <div className="lg:col-span-5 space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#0e7c55]/20 bg-[#e6f6ef] px-3.5 py-1.5 text-xs font-bold text-[#0b5d42]">
                <ShieldCheck size={14} className="text-[#0e7c55]" />
                <span>{t('Saudi Data Hosting & Enterprise Resiliency', 'استضافة سحابية سعودية وأمان مؤسسي')}</span>
              </div>

              <h2 className="text-3xl sm:text-4xl font-black text-[#0b1320] leading-[1.12] tracking-tight">
                {t('Bank-Grade Security &', 'أمان بمستوى البنوك')} <br />
                <span className="text-[#0e7c55]">{t('Local Data Sovereignty', 'واستضافة بيانات داخل المملكة')}</span>
              </h2>

              <p className="text-sm sm:text-[15px] font-medium text-[#111827] leading-relaxed max-w-[460px]">
                {t(
                  'Compliant with National Cybersecurity Authority regulations within Saudi Arabia.',
                  'متوافق مع ضوابط الهيئة الوطنية للأمن السيبراني داخل المملكة العربية السعودية.'
                )}
              </p>

              {/* 3 Compact Feature Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
                <div className="rounded-2xl border border-[#dceae3] bg-white p-4 text-center shadow-[0_6px_20px_-6px_rgba(11,19,32,0.08)] hover:-translate-y-0.5 transition-all">
                  <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#e3f6ed] text-[#0e7c55]">
                    <Server size={18} />
                  </div>
                  <h3 className="text-xs font-extrabold text-[#0b1320] leading-snug">{t('Local KSA Cloud Hosting', 'استضافة سحابية سعودية')}</h3>
                  <p className="mt-1 text-[11px] font-medium text-[#374151]">{t('NCA Cybersecurity Compliant', 'متوافق مع NCA')}</p>
                </div>

                <div className="rounded-2xl border border-[#dceae3] bg-white p-4 text-center shadow-[0_6px_20px_-6px_rgba(11,19,32,0.08)] hover:-translate-y-0.5 transition-all">
                  <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#e3f6ed] text-[#0e7c55]">
                    <Lock size={18} />
                  </div>
                  <h3 className="text-xs font-extrabold text-[#0b1320] leading-snug">{t('256-Bit AES Encryption', 'تشفير 256-Bit AES')}</h3>
                  <p className="mt-1 text-[11px] font-medium text-[#374151]">{t('Military-Grade Protection', 'حماية فائقة للبيانات')}</p>
                </div>

                <div className="rounded-2xl border border-[#dceae3] bg-white p-4 text-center shadow-[0_6px_20px_-6px_rgba(11,19,32,0.08)] hover:-translate-y-0.5 transition-all">
                  <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#e3f6ed] text-[#0e7c55]">
                    <Cpu size={18} />
                  </div>
                  <h3 className="text-xs font-extrabold text-[#0b1320] leading-snug">{t('99.99% Uptime Guarantee', 'تشغيل مستمر 99.99%')}</h3>
                  <p className="mt-1 text-[11px] font-medium text-[#374151]">{t('High-Availability Architecture', 'بنية سحابية فائقة')}</p>
                </div>
              </div>

              {/* Checkmark Note */}
              <div className="flex items-start gap-2.5 border-l-2 border-[#0e7c55] pl-3.5 py-0.5">
                <CheckCircle2 size={17} className="text-[#0e7c55] shrink-0 mt-0.5" />
                <p className="text-xs sm:text-[13px] font-medium text-[#111827] leading-relaxed">
                  {t(
                    'End-to-end 256-bit AES encryption at rest and TLS 1.3 in transit with automated nightly offsite database backups.',
                    'تشفير كامل 256-bit AES للبيانات أثناء التخزين والنقل عبر TLS 1.3 مع نسخ احتياطي آلي يومي.'
                  )}
                </p>
              </div>

              {/* Animated Learn More CTA */}
              <div className="pt-1">
                <Link
                  href="/security"
                  className="group relative overflow-hidden inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0a6847] via-[#0e8a5f] to-[#085a3e] px-7 py-3 text-sm font-bold !text-white shadow-[0_10px_25px_-5px_rgba(14,124,85,0.45)] hover:shadow-[0_14px_30px_-5px_rgba(14,124,85,0.6)] hover:-translate-y-0.5 transition-all duration-300 cursor-pointer"
                >
                  <span className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
                  <span className="relative z-10">{t('Learn More', 'اعرف المزيد')}</span>
                  {isRtl ? (
                    <ArrowLeft size={15} className="relative z-10 transition-transform duration-300 group-hover:-translate-x-1" />
                  ) : (
                    <ArrowRight size={15} className="relative z-10 transition-transform duration-300 group-hover:translate-x-1" />
                  )}
                </Link>
              </div>
            </div>

            {/* Right Column: Large Full-Bleed Blended Saudi Security Visual */}
            <div className="lg:col-span-7 flex items-center justify-center lg:justify-end lg:-mr-14">
              <img
                src="/images/security-ksa.jpg"
                alt={t('Saudi Data Sovereignty & Bank-Grade Cloud Security', 'أمان السحابة السعودية واستضافة البيانات')}
                className="w-full lg:w-[112%] max-w-none object-contain"
                style={{
                  WebkitMaskImage: 'linear-gradient(to right, transparent 0%, black 18%, black 100%), linear-gradient(to bottom, transparent 0%, black 8%, black 92%, transparent 100%)',
                  WebkitMaskComposite: 'source-in',
                  maskImage: 'linear-gradient(to right, transparent 0%, black 18%, black 100%), linear-gradient(to bottom, transparent 0%, black 8%, black 92%, transparent 100%)',
                  maskComposite: 'intersect',
                }}
              />
            </div>
          </div>

          {/* Bottom Floating Compliance Strip */}
          <div className="mt-10 rounded-3xl lg:rounded-full border border-[#d6e7df] bg-white/95 px-6 py-4 shadow-[0_10px_30px_-10px_rgba(11,19,32,0.08)]">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-center">
              <div className="flex items-center justify-center gap-3 lg:border-r lg:border-[#0e7c55]/12 lg:pr-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e3f6ed] text-[#0e7c55]">
                  <ShieldCheck size={20} />
                </div>
                <div className="leading-tight">
                  <div className="text-xs font-extrabold text-[#0b1320]">NCA</div>
                  <div className="text-[11px] font-medium text-[#374151]">{t('Cybersecurity Authority', 'الأمن السيبراني')}</div>
                </div>
              </div>

              <div className="flex items-center justify-center gap-3 lg:border-r lg:border-[#0e7c55]/12 lg:pr-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e3f6ed] text-[#0e7c55]">
                  <QrCode size={20} />
                </div>
                <div className="leading-tight">
                  <div className="text-xs font-extrabold text-[#0b1320]">ZATCA</div>
                  <div className="text-[11px] font-medium text-[#374151]">{t('Phase 1 & 2 Compliant', 'معتمد المرحلة 1 و 2')}</div>
                </div>
              </div>

              <div className="flex items-center justify-center gap-3 lg:border-r lg:border-[#0e7c55]/12 lg:pr-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e3f6ed] text-[#0e7c55]">
                  <Scale size={20} />
                </div>
                <div className="leading-tight">
                  <div className="text-xs font-extrabold text-[#0b1320]">SOCPA</div>
                  <div className="text-[11px] font-medium text-[#374151]">{t('Accounting Standard', 'المعايير المحاسبية')}</div>
                </div>
              </div>

              <div className="flex items-center justify-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0e7c55] text-white">
                  <CheckCircle2 size={20} />
                </div>
                <div className="leading-tight">
                  <div className="text-xs font-extrabold text-[#0b1320]">{t('100% ZATCA', 'مطابق 100%')}</div>
                  <div className="text-[11px] font-medium text-[#374151]">{t('VAT Form 21 Ready', 'إقرار نموذج 21')}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PRICING SECTION HIDDEN FOR NOW */}
      {false && (
      <section id="packages" className="py-20 lg:py-24 bg-[#f8f5ee] border-b border-[#e2dcce]">
        <div className="mx-auto max-w-[1280px] px-6 lg:px-10">
          
          <div className="text-center max-w-3xl mx-auto mb-16">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#176752]/25 bg-white px-4 py-1.5 text-xs font-bold text-[#176752] shadow-sm mb-4">
              <ShieldCheck size={14} className="text-[#d4af37]" />
              <span>{t('Packages & Subscription Plans', 'باقات الاشتراك والأسعار')}</span>
            </div>
            
            <h2 className="text-3xl font-black text-[#071f19] sm:text-4xl">
              {t('Choose the Right Package for Your Business', 'اختر الباقة المناسبة لمنشأتك بدون أي مصاريف خفية')}
            </h2>
            
            <p className="mt-4 text-sm text-[#485d56]">
              {t(
                'All packages include 15% Saudi VAT calculation, SOCPA double-entry accounting, Base64 TLV QR codes, and bilingual Arabic & English interface.',
                'جميع الباقات تشمل احتساب ضريبة 15%، المحاسبة المزدوجة بمعايير SOCPA، وإنشاء رموز QR المعتمدة فورياً.'
              )}
            </p>

            {/* Billing Cycle Toggle */}
            <div className="mt-8 flex items-center justify-center gap-4">
              <span className={`text-xs font-bold uppercase tracking-wider ${!annualBilling ? 'text-[#176752]' : 'text-[#78938a]'}`}>
                {t('Monthly', 'شهري')}
              </span>
              <button
                onClick={() => setAnnualBilling(!annualBilling)}
                className="relative h-7 w-14 rounded-full bg-[#176752] p-1 transition-colors cursor-pointer"
              >
                <div className={`h-5 w-5 rounded-full bg-white transition-transform ${annualBilling ? 'translate-x-7' : 'translate-x-0'}`} />
              </button>
              <div className="flex items-center gap-1.5">
                <span className={`text-xs font-bold uppercase tracking-wider ${annualBilling ? 'text-[#176752]' : 'text-[#78938a]'}`}>
                  {t('Annual Billing', 'سنوي')}
                </span>
                <span className="rounded-full bg-[#d4af37]/20 border border-[#d4af37] px-2.5 py-0.5 text-[10px] font-extrabold text-[#b8800b]">
                  {t('Save 20%', 'خصم 20%')}
                </span>
              </div>
            </div>
          </div>

          {/* Package Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-stretch">
            {packages.map((pkg) => {
              const price = annualBilling ? pkg.annualPrice : pkg.monthlyPrice;
              const pkgName = isRtl ? pkg.nameAr : pkg.name;
              const pkgSubtitle = isRtl ? pkg.subtitleAr : pkg.subtitle;
              const pkgFeatures = isRtl ? pkg.featuresAr : pkg.featuresEn;
              const pkgCta = isRtl ? pkg.ctaAr : pkg.ctaEn;

              return (
                <div
                  key={pkg.id}
                  className={`glow-card relative flex flex-col justify-between rounded-3xl p-8 transition-all duration-300 cursor-pointer ${
                    pkg.popular
                      ? 'bg-[#071f19] text-white ring-2 ring-[#176752] shadow-2xl scale-[1.03] z-10'
                      : 'bg-white border border-[#e2dcce] text-[#0a2620] shadow-sm hover:border-[#176752]'
                  }`}
                >
                  {pkg.popular && (
                    <div className="absolute -top-4 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-[#176752] to-[#d4af37] px-4 py-1 text-[11px] font-extrabold uppercase tracking-widest text-white shadow-md flex items-center gap-1.5 badge-glow">
                      <ShieldCheck size={12} className="text-[#fde68a]" />
                      <span>{t('Most Popular', 'الأكثر طلباً للمنشآت')}</span>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className={`text-2xl font-black ${pkg.popular ? 'text-white' : 'text-[#071f19]'}`}>{pkgName}</h3>
                    </div>

                    <p className={`mt-2 text-xs leading-relaxed ${pkg.popular ? 'text-[#a3b8b0]' : 'text-[#5c726a]'}`}>
                      {pkgSubtitle}
                    </p>

                    <div className="mt-6 flex items-baseline gap-1.5">
                      <span className="text-4xl font-black font-mono">{price}</span>
                      <span className={`text-xs font-bold ${pkg.popular ? 'text-[#6ee7b7]' : 'text-[#176752]'}`}>
                        {t('SAR / Month', 'ر.س / شهرياً')}
                      </span>
                    </div>
                    <div className={`text-[10px] font-semibold mt-1 ${pkg.popular ? 'text-[#78938a]' : 'text-[#94a3b8]'}`}>
                      {annualBilling ? t('Billed annually (20% Off)', 'مفوترة سنوياً (خصم 20%)') : t('Billed monthly', 'مفوترة شهرياً')}
                    </div>

                    <hr className={`my-6 ${pkg.popular ? 'border-white/10' : 'border-[#e2dcce]'}`} />

                    <div className="space-y-3">
                      <div className="text-[10px] uppercase font-extrabold tracking-wider opacity-75">{t('Package Features:', 'مميزات الباقة:')}</div>
                      <ul className="space-y-2.5 text-xs">
                        {pkgFeatures.map((feat, fIdx) => (
                          <li key={fIdx} className="flex items-start gap-2.5">
                            <Check size={15} className={pkg.popular ? 'text-[#6ee7b7] shrink-0 mt-0.5' : 'text-[#176752] shrink-0 mt-0.5'} />
                            <span className={pkg.popular ? 'text-[#e2e8f0] font-medium' : 'text-[#334155] font-medium'}>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="mt-8">
                    <Link
                      href={isSignedIn ? "/home" : "/sign-up"}
                      className={`w-full py-3.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md ${
                        pkg.popular
                          ? 'btn-primary text-white shadow-[#176752]/40 hover:scale-[1.03]'
                          : 'bg-[#f0ece1] text-[#0a2620] hover:bg-[#176752] hover:text-white'
                      }`}
                    >
                      <span>{isSignedIn ? t("Go to Workspace", "الانتقال إلى مساحة العمل") : pkgCta}</span>
                      {isRtl ? <ArrowLeft size={14} /> : <ArrowRight size={14} />}
                    </Link>
                  </div>

                </div>
              );
            })}
          </div>

        </div>
      </section>
      )}

      {/* CORE PLATFORM FEATURES */}
      <section id="features" className="relative overflow-hidden py-16 lg:py-24 bg-gradient-to-b from-[#f4fbf8] via-[#ffffff] to-[#e6f6ef] border-b border-[#0e7c55]/10">
        <div className="pointer-events-none absolute -top-24 -left-24 h-[380px] w-[420px] rounded-full bg-[#10b981]/10 blur-[100px]" />
        <div className="pointer-events-none absolute -bottom-24 -right-24 h-[380px] w-[420px] rounded-full bg-[#0e7c55]/10 blur-[100px]" />

        <div className="relative z-10 mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10">
          {/* Centered Header */}
          <div className="text-center max-w-2xl mx-auto mb-12 space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#0e7c55]/20 bg-[#e6f6ef] px-4 py-1.5 text-xs font-bold text-[#0b5d42]">
              <ShieldCheck size={14} className="text-[#0e7c55]" />
              <span>{t('Platform Capabilities', 'مميزات وإمكانيات النظام')}</span>
            </div>

            <h2 className="text-3xl sm:text-4xl lg:text-[42px] font-black text-[#0b1320] leading-[1.12] tracking-tight">
              {t('Engineered for', 'مصمم خصيصاً لتلبية')}{' '}
              <span className="text-[#0e7c55]">{t('Saudi', 'متطلبات الأعمال')}</span>
              <br />
              <span className="text-[#0e7c55]">{t('business requirements.', 'والأنظمة السعودية.')}</span>
            </h2>

            <p className="text-sm sm:text-[15px] font-medium text-[#111827] leading-relaxed">
              {t(
                'Powerful features to meet ZATCA and SOCPA standards with complete accounting, invoicing, and business management tools.',
                'أدوات محاسبية متكاملة تلبي متطلبات هيئة الزكاة ومعايير SOCPA للفوترة الإلكترونية وإدارة المنشآت.'
              )}
            </p>

            <div className="pt-1">
              <Link
                href={isSignedIn ? '/home' : '/sign-up'}
                className="group relative overflow-hidden inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0a6847] via-[#0e8a5f] to-[#085a3e] px-7 py-3 text-sm font-bold !text-white shadow-[0_10px_25px_-5px_rgba(14,124,85,0.45)] hover:shadow-[0_14px_30px_-5px_rgba(14,124,85,0.6)] hover:-translate-y-0.5 transition-all duration-300 cursor-pointer"
              >
                <span className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
                <span className="relative z-10">{isSignedIn ? t('Go to Workspace', 'الانتقال إلى مساحة العمل') : t('Explore Full Platform', 'استكشف المنصة بالكامل')}</span>
                {isRtl ? (
                  <ArrowLeft size={15} className="relative z-10 transition-transform duration-300 group-hover:-translate-x-1" />
                ) : (
                  <ArrowRight size={15} className="relative z-10 transition-transform duration-300 group-hover:translate-x-1" />
                )}
              </Link>
            </div>
          </div>

          {/* 3 Modern Capability Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Card 1: ZATCA E-Invoicing */}
            <div className="group relative flex flex-col justify-between rounded-3xl border border-[#dceae3] bg-white p-6 shadow-[0_10px_30px_-10px_rgba(11,19,32,0.08)] hover:border-[#0e7c55]/40 hover:shadow-[0_16px_36px_-10px_rgba(14,124,85,0.18)] hover:-translate-y-1 transition-all duration-300">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#e3f6ed] text-[#0e7c55]">
                    <Receipt size={21} />
                  </div>
                  <h3 className="text-lg font-extrabold text-[#0b1320] leading-snug">
                    {t('ZATCA E-Invoicing Phase 1 & 2', 'الفوترة الإلكترونية المرحلة 1 و 2')}
                  </h3>
                  <p className="mt-2.5 text-xs font-medium leading-relaxed text-[#1f2937]">
                    {t(
                      'Generates Base64 TLV QR Codes, cryptographic signatures, XML formatting, and direct ZATCA FATOORA portal sync.',
                      'إنشاء رموز QR بمعيار Base64 TLV، التوقيع التشفيري، ملفات XML، والربط المباشر مع منصة فاتورة.'
                    )}
                  </p>
                </div>
                {/* Mini Tax Invoice Visual */}
                <div className="hidden sm:flex flex-col items-center justify-between w-28 shrink-0 rounded-2xl border border-[#d6e7df] bg-gradient-to-b from-[#f7fcf9] to-[#e9f7f1] p-3 shadow-sm group-hover:rotate-1 transition-transform">
                  <div className="text-[9px] font-extrabold uppercase tracking-wider text-[#0b1320]">Tax Invoice</div>
                  <div className="my-2 flex h-12 w-12 items-center justify-center rounded-xl bg-white border border-[#d6e7df] text-[#0b1320]">
                    <QrCode size={28} />
                  </div>
                  <div className="inline-flex items-center gap-1 rounded-full bg-[#0e7c55] px-2 py-0.5 text-[8px] font-bold text-white">
                    <Check size={9} /> ZATCA
                  </div>
                </div>
              </div>
              <div className="mt-5 pt-3 border-t border-[#eef5f1] flex items-center justify-between">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0e7c55] text-white">
                  <Check size={13} />
                </span>
                <span className="text-[11px] font-bold text-[#0e7c55]">{t('FATOORA Ready', 'جاهز لمنصة فاتورة')}</span>
              </div>
            </div>

            {/* Card 2: Double-Entry SOCPA Ledger */}
            <div className="group relative flex flex-col justify-between rounded-3xl border border-[#dceae3] bg-white p-6 shadow-[0_10px_30px_-10px_rgba(11,19,32,0.08)] hover:border-[#0e7c55]/40 hover:shadow-[0_16px_36px_-10px_rgba(14,124,85,0.18)] hover:-translate-y-1 transition-all duration-300">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#e3f6ed] text-[#0e7c55]">
                    <Scale size={21} />
                  </div>
                  <h3 className="text-lg font-extrabold text-[#0b1320] leading-snug">
                    {t('Double-Entry SOCPA Ledger', 'دفتر الأستاذ المزدوج SOCPA')}
                  </h3>
                  <p className="mt-2.5 text-xs font-medium leading-relaxed text-[#1f2937]">
                    {t(
                      'Complete Chart of Accounts, Journal Vouchers, Account Ledgers, Trial Balance, Profit & Loss, and Balance Sheet.',
                      'شجرة حسابات متكاملة، قيود اليومية، دفاتر الأستاذ، ميزان المراجعة، الأرباح والخسائر، والميزانية.'
                    )}
                  </p>
                </div>
                {/* Mini SOCPA Ledger Book Visual */}
                <div className="hidden sm:flex flex-col items-center justify-center w-28 shrink-0 rounded-2xl bg-gradient-to-br from-[#0e7c55] to-[#073a29] p-3.5 text-center shadow-md border-l-4 border-[#d4af37] group-hover:-rotate-1 transition-transform">
                  <Scale size={26} className="text-[#f3d06b] mb-1.5" />
                  <div className="text-[10px] font-black tracking-widest text-[#f3d06b]">SOCPA</div>
                  <div className="mt-1.5 h-1 w-10 rounded-full bg-[#34d399]/70" />
                </div>
              </div>
              <div className="mt-5 pt-3 border-t border-[#eef5f1] flex items-center justify-between">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0e7c55] text-white">
                  <Check size={13} />
                </span>
                <span className="text-[11px] font-bold text-[#0e7c55]">{t('GAAP & IFRS Aligned', 'متوافق مع المعايير')}</span>
              </div>
            </div>

            {/* Card 3: Multi-Branch & Catalog */}
            <div className="group relative flex flex-col justify-between rounded-3xl border border-[#dceae3] bg-white p-6 shadow-[0_10px_30px_-10px_rgba(11,19,32,0.08)] hover:border-[#0e7c55]/40 hover:shadow-[0_16px_36px_-10px_rgba(14,124,85,0.18)] hover:-translate-y-1 transition-all duration-300">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#e3f6ed] text-[#0e7c55]">
                    <Building2 size={21} />
                  </div>
                  <h3 className="text-lg font-extrabold text-[#0b1320] leading-snug">
                    {t('Multi-Branch & Catalog', 'إدارة الفروع والكتالوج')}
                  </h3>
                  <p className="mt-2.5 text-xs font-medium leading-relaxed text-[#1f2937]">
                    {t(
                      'Manage multiple Saudi branches, CR numbers, commercial catalogs, VAT rates, customer and supplier directories.',
                      'إدارة فروع متعددة وسجلات تجارية، كتالوج الأصناف، نسب الضريبة، ودليل العملاء والموردين.'
                    )}
                  </p>
                </div>
                {/* Mini Multi-Branch Visual */}
                <div className="hidden sm:flex flex-col items-center justify-center w-28 shrink-0 rounded-2xl border border-[#d6e7df] bg-gradient-to-b from-[#f7fcf9] to-[#e3f6ed] p-3 shadow-sm group-hover:rotate-1 transition-transform">
                  <div className="flex items-end gap-1.5 text-[#0e7c55]">
                    <Building2 size={18} className="opacity-70" />
                    <Building2 size={28} />
                    <Building2 size={18} className="opacity-70" />
                  </div>
                  <div className="mt-2 rounded-full bg-white border border-[#cde0d8] px-2 py-0.5 text-[8px] font-extrabold text-[#0b1320]">
                    Multi-CR
                  </div>
                </div>
              </div>
              <div className="mt-5 pt-3 border-t border-[#eef5f1] flex items-center justify-between">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0e7c55] text-white">
                  <Check size={13} />
                </span>
                <span className="text-[11px] font-bold text-[#0e7c55]">{t('Branch Isolation', 'عزل كامل للفروع')}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="zatca" className="border-t border-[#e2dcce] bg-[#f4f0e6] py-20 lg:py-24">
        <div className="mx-auto max-w-[1280px] px-6 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#176752]/10 border border-[#176752]/20 px-3.5 py-1 text-xs font-bold text-[#176752] badge-glow">
                <Calculator size={14} className="text-[#d4af37]" />
                <span>{t('Live Calculator Tool', 'حاسبة ضريبة القيمة المضافة الفورية')}</span>
              </div>

              <h2 className="text-3xl font-black text-[#071f19] sm:text-4xl">
                {t('Instant 15% Saudi VAT & Invoice Breakdown', 'حساب آلي فوري لضريبة 15% وتفاصيل الفاتورة')}
              </h2>
              <p className="text-sm text-[#485d56] leading-relaxed">
                {t(
                  'Test how KB Daftar calculates tax subtotals and 15% output VAT according to ZATCA regulations.',
                  'تجربة حية لتأكيد احتساب المبالغ قبل الضريبة وضريبة المخرجات وفق اشتراطات هيئة الزكاة.'
                )}
              </p>

              <div className="space-y-4 pt-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#3e524b] mb-2">
                    {t('Enter Invoice Subtotal (SAR)', 'أدخل المبلغ قبل الضريبة (ر.س)')}
                  </label>
                  <input
                    type="number"
                    value={calcSubtotal}
                    onChange={(e) => setCalcSubtotal(Math.max(0, parseFloat(e.target.value) || 0))}
                    className="w-full max-w-sm rounded-xl border border-[#d6cfbe] bg-white px-4 py-3 text-base font-mono font-bold text-[#071f19] focus:border-[#176752] focus:outline-none focus:ring-2 focus:ring-[#176752]/20 transition-all"
                  />
                </div>
              </div>
            </div>

            <div className="glow-card lg:col-span-6 rounded-3xl border border-[#071f19] bg-[#071f19] text-white p-8 lg:p-10 shadow-2xl cursor-pointer">
              <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
                <span className="text-xs font-bold uppercase tracking-wider text-[#d4af37]">{t('ZATCA Compliant Breakdown', 'تفاصيل الفاتورة الضريبية')}</span>
                <span className="text-[10px] font-bold text-[#6ee7b7] bg-[#6ee7b7]/20 px-2.5 py-1 rounded-full">{t('15% Rate Applied', 'تطبيق نسبة 15%')}</span>
              </div>

              <div className="space-y-4 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[#a3b8b0]">{t('Net Subtotal:', 'المبلغ قبل الضريبة:')}</span>
                  <span className="font-mono font-bold text-white text-base">{isRtl ? `${calcSubtotal.toFixed(2)} ر.س` : `SAR ${calcSubtotal.toFixed(2)}`}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#a3b8b0]">{t('15% Output VAT:', 'ضريبة القيمة المضافة 15%:')}</span>
                  <span className="font-mono font-bold text-[#6ee7b7] text-base">{isRtl ? `+ ${vatAmount.toFixed(2)} ر.س` : `+ SAR ${vatAmount.toFixed(2)}`}</span>
                </div>
                <hr className="border-white/10 my-4" />
                <div className="flex items-center justify-between">
                  <span className="font-black text-white">{t('Grand Total:', 'المبلغ الإجمالي النهائي:')}</span>
                  <span className="font-mono font-black text-[#d4af37] text-2xl">{isRtl ? `${grandTotal.toFixed(2)} ر.س` : `SAR ${grandTotal.toFixed(2)}`}</span>
                </div>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* FAQ ACCORDION SECTION */}
      <section id="faq" className="py-20 lg:py-24">
        <div className="mx-auto max-w-[1280px] px-6 lg:px-10">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <div className="eyebrow">{t('Got Questions?', 'الأسئلة الشائعة حول النظام والفوترة')}</div>
            <h2 className="mt-2 text-3xl font-black text-[#071f19] sm:text-4xl">
              {t('Frequently Asked Questions', 'الأسئلة الأكثر تكراراً عن الفوترة والمحاسبة')}
            </h2>
          </div>

          <div className="max-w-3xl mx-auto space-y-4">
            {faqs.map((faq, idx) => {
              const qText = isRtl ? faq.qAr : faq.qEn;
              const aText = isRtl ? faq.aAr : faq.aEn;
              return (
                <div
                  key={idx}
                  className="rounded-2xl border border-[#e2dcce] bg-white transition-all cursor-pointer overflow-hidden shadow-sm"
                >
                  <button
                    onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                    className="w-full flex items-center justify-between p-6 text-start cursor-pointer"
                  >
                    <div>
                      <div className="text-base font-bold text-[#071f19]">{qText}</div>
                    </div>
                    <ChevronDown
                      size={20}
                      className={`text-[#176752] transition-transform duration-300 shrink-0 ${openFaq === idx ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {openFaq === idx && (
                    <div className="px-6 pb-6 text-xs leading-relaxed border-t border-[#f0ece1] pt-4 animate-in fade-in duration-200">
                      <p className="text-[#485d56] font-medium leading-relaxed">{aText}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

        </div>
      </section>

      {/* CTA BANNER */}
      <section className="relative overflow-hidden bg-[#071f19] px-6 py-20 text-white lg:px-10">
        <div className="mx-auto flex max-w-[1280px] flex-col items-center text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#d4af37]/20 border border-[#d4af37]/30 px-3.5 py-1 text-xs font-bold text-[#fde68a]">
            🇸🇦 {t('Saudi Arabia Enterprise SaaS Edition', 'المملكة العربية السعودية | إصدار المنشآت')}
          </span>

          <h2 className="mt-6 max-w-[680px] text-3xl font-black text-white sm:text-4xl">
            {t('Ready to Streamline Your Saudi Business Accounting?', 'جاهز لتطوير أعمالك ونظامك المحاسبي مع نكسس؟')}
          </h2>

          <p className="mt-3 text-sm text-[#a4c0b6] max-w-[520px]">
            {t(
              'Setup your organization, configure ZATCA e-invoicing, and generate SOCPA compliant reports in minutes.',
              'قم بإعداد منشأتك، تفعيل الفوترة الإلكترونية مع الزكاة، واستخراج التقارير المعتمدة خلال دقائق.'
            )}
          </p>

          <div className="mt-8 flex items-center gap-4">
            <Link href={isSignedIn ? "/home" : "/sign-up"} className="btn-primary inline-flex items-center gap-2 px-8 py-4 text-sm font-bold bg-[#d4af37] text-[#071f19] hover:bg-[#ebd074] transition-all shadow-xl hover:scale-[1.03] cursor-pointer">
              <span>{isSignedIn ? t("Go to Workspace", "الانتقال إلى مساحة العمل") : t("Start Free Trial", "ابدأ التجربة المجانية الآن")}</span>
              {isRtl ? <ArrowLeft size={16} /> : <ArrowRight size={16} />}
            </Link>
          </div>
        </div>
      </section>

    </PublicLayout>
  );
}
