import { useState } from 'react';
import { motion } from 'framer-motion';
import { useLocalAuth } from '@/lib/auth';
import { Link } from 'wouter';
import { PlatformLoader } from '@/components/ui/platform-loader';
import { PublicLayout } from '@/components/layout/public-layout';
import { useTranslation } from '@/lib/utils';
import {
  FaArrowRight,
  FaArrowLeft,
  FaChartColumn,
  FaChartLine,
  FaScaleBalanced,
  FaQrcode,
  FaFileInvoice,
  FaFileInvoiceDollar,
  FaFileExcel,
  FaReceipt,
  FaArrowsRotate,
  FaBoxesStacked,
  FaUserTie,
  FaCalculator,
  FaGlobe,
  FaDatabase,
  FaServer,
  FaLock,
  FaClock,
  FaCircleCheck,
  FaCheck,
  FaBuilding,
  FaChevronDown,
} from 'react-icons/fa6';
import { BsShieldFillCheck } from 'react-icons/bs';
import { MdVerifiedUser } from 'react-icons/md';

export function PublicHome() {
  const { isSignedIn, isLoaded } = useLocalAuth();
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
      <section className="relative -mt-[72px] pt-[72px] overflow-hidden section-bg-1 border-b border-slate-200/70">
        <div className="pointer-events-none absolute -top-24 right-0 h-[480px] w-[540px] rounded-full bg-slate-100/40 blur-[130px]" />
        <div className="pointer-events-none absolute -bottom-24 left-0 h-[340px] w-[380px] rounded-full bg-slate-200/25 blur-[110px]" />

        <div className="relative z-10 mx-auto grid max-w-[1280px] items-center gap-8 lg:gap-6 px-4 sm:px-6 py-8 sm:py-10 lg:grid-cols-[0.88fr_1.12fr] lg:px-10 lg:py-12">
          {/* Left Column: Copy, CTAs & Trust Strip */}
          <div className="fade-up">
            <h1 className={isRtl ? "text-[clamp(1.85rem,3vw,2.75rem)] font-extrabold leading-[1.35] text-[#0b1320]" : "text-[clamp(1.95rem,3vw,2.95rem)] font-extrabold leading-[1.22] tracking-[-0.02em] text-[#0b1320]"}>
              {t('Smart Accounting & E-Invoicing', 'محاسبة ذكية وفوترة إلكترونية')}
              <br />
              <span className="text-[#027C45]">
                {t('Built for Growing Saudi Businesses', 'مصممة لنمو المنشآت السعودية')}
              </span>
            </h1>

            <p className="mt-5 text-[15.5px] sm:text-[16.5px] font-normal leading-[1.8] text-slate-600 max-w-[490px]">
              {t(
                'Replace manual spreadsheets with instant ZATCA e-invoicing, automated SOCPA-compliant books, and real-time financial reports all in one cloud platform.',
                'استبدل الجداول اليدوية بفوترة زاتكا الفورية، دفاتر محاسبية آلية متوافقة مع SOCPA، وتقارير مالية لحظية في منصة سحابية واحدة.'
              )}
            </p>

            {/* Animated Pill CTAs */}
            <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
              <Link
                href={isSignedIn ? '/home' : '/sign-up'}
                className="group relative overflow-hidden inline-flex items-center justify-center gap-2.5 rounded-full bg-[#027C45] hover:bg-[#02693a] px-7 py-3.5 text-sm font-bold !text-white shadow-[0_10px_25px_-5px_rgba(2,124,69,0.35)] hover:shadow-[0_14px_30px_-5px_rgba(2,124,69,0.45)] hover:-translate-y-0.5 active:translate-y-0 transition-all duration-300 cursor-pointer"
                data-testid="link-hero-start"
              >
                <span className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
                <span className="relative z-10">{isSignedIn ? t('Go to Workspace', 'الانتقال إلى مساحة العمل') : t('Start Free Account', 'ابدأ حسابك المجاني')}</span>
                {isRtl ? (
                  <FaArrowLeft size={14} className="relative z-10 transition-transform duration-300 group-hover:-translate-x-1" />
                ) : (
                  <FaArrowRight size={14} className="relative z-10 transition-transform duration-300 group-hover:translate-x-1" />
                )}
              </Link>
              <a
                href="#features"
                className="group inline-flex items-center justify-center gap-2.5 rounded-full border border-slate-200 bg-white px-6 py-3.5 text-sm font-bold text-[#0b1320] shadow-xs hover:border-[#027C45]/50 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all duration-300 cursor-pointer"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#027C45]/10 text-[#027C45] transition-transform duration-300 group-hover:scale-110">
                  <FaChartColumn size={12} />
                </span>
                <span>{t('Explore Features', 'استكشف المميزات')}</span>
              </a>
            </div>

            {/* Clean 3-Column Trust Strip */}
            <div className="mt-8 flex flex-wrap items-center gap-5 sm:gap-6 pt-5 border-t border-slate-200/70">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[#027C45]">
                  <MdVerifiedUser size={18} />
                </div>
                <div className="leading-tight">
                  <div className="text-xs font-extrabold text-[#0b1320]">{t('ZATCA', 'زاتكا')}</div>
                  <div className="text-[11px] font-semibold text-slate-500">{t('Phase 1 & 2', 'المرحلة 1 و 2')}</div>
                </div>
              </div>
              <div className="hidden sm:block h-7 w-px bg-slate-200" />
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[#027C45]">
                  <FaScaleBalanced size={16} />
                </div>
                <div className="leading-tight">
                  <div className="text-xs font-extrabold text-[#0b1320]">SOCPA</div>
                  <div className="text-[11px] font-semibold text-slate-500">{t('Double-Entry', 'محاسبة مزدوجة')}</div>
                </div>
              </div>
              <div className="hidden sm:block h-7 w-px bg-slate-200" />
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[#027C45]">
                  <FaQrcode size={16} />
                </div>
                <div className="leading-tight">
                  <div className="text-xs font-extrabold text-[#0b1320]">{t('Instant', 'فوري')}</div>
                  <div className="text-[11px] font-semibold text-slate-500">{t('TLV QR', 'رمز QR')}</div>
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
      <div className="w-full overflow-hidden bg-[#0b1926] py-3.5 border-y border-slate-800 text-white relative z-20">
        <div className="flex animate-marquee-ltr whitespace-nowrap gap-10 text-xs font-black tracking-wider uppercase">
          {/* Ticker Group 1 */}
          <div className="flex items-center gap-10">
            <span className="flex items-center gap-2 text-[#6ee7b7]"><FaFileInvoice size={14} className="text-[#d4af37]" /> {t('ZATCA Phase 1 & 2 Approved E-Invoicing', 'الفوترة الإلكترونية المرحلة 1 و 2 المعتمدة')}</span>
            <span className="text-white/25">•</span>
            <span className="flex items-center gap-2 text-white"><FaScaleBalanced size={14} className="text-[#6ee7b7]" /> {t('SOCPA Double-Entry Accounting Engine', 'المحاسبة المزدوجة بمعايير SOCPA')}</span>
            <span className="text-white/25">•</span>
            <span className="flex items-center gap-2 text-[#fde68a]"><FaReceipt size={14} className="text-[#d4af37]" /> {t('Automatic 15% Saudi VAT & Form 21 Tax Return', 'إقرار ضريبة القيمة المضافة 15% نموذج 21')}</span>
            <span className="text-white/25">•</span>
            <span className="flex items-center gap-2 text-white"><MdVerifiedUser size={15} className="text-[#6ee7b7]" /> {t('Bank-Grade 256-Bit AES Saudi Cloud Security', 'تشفير سعودي سحابي بمستوى البنوك')}</span>
            <span className="text-white/25">•</span>
            <span className="flex items-center gap-2 text-[#6ee7b7]"><FaArrowsRotate size={13} className="text-[#d4af37]" /> {t('1-Click QuickBooks, Odoo & Excel Migration', 'استيراد فوري بضغطة زر من الأنظمة القديمة')}</span>
            <span className="text-white/25">•</span>
          </div>

          {/* Ticker Group 2 (Duplicate for Seamless Loop) */}
          <div className="flex items-center gap-10">
            <span className="flex items-center gap-2 text-[#6ee7b7]"><FaFileInvoice size={14} className="text-[#d4af37]" /> {t('ZATCA Phase 1 & 2 Approved E-Invoicing', 'الفوترة الإلكترونية المرحلة 1 و 2 المعتمدة')}</span>
            <span className="text-white/25">•</span>
            <span className="flex items-center gap-2 text-white"><FaScaleBalanced size={14} className="text-[#6ee7b7]" /> {t('SOCPA Double-Entry Accounting Engine', 'المحاسبة المزدوجة بمعايير SOCPA')}</span>
            <span className="text-white/25">•</span>
            <span className="flex items-center gap-2 text-[#fde68a]"><FaReceipt size={14} className="text-[#d4af37]" /> {t('Automatic 15% Saudi VAT & Form 21 Tax Return', 'إقرار ضريبة القيمة المضافة 15% نموذج 21')}</span>
            <span className="text-white/25">•</span>
            <span className="flex items-center gap-2 text-white"><MdVerifiedUser size={15} className="text-[#6ee7b7]" /> {t('Bank-Grade 256-Bit AES Saudi Cloud Security', 'تشفير سعودي سحابي بمستوى البنوك')}</span>
            <span className="text-white/25">•</span>
            <span className="flex items-center gap-2 text-[#6ee7b7]"><FaArrowsRotate size={13} className="text-[#d4af37]" /> {t('1-Click QuickBooks, Odoo & Excel Migration', 'استيراد فوري بضغطة زر من الأنظمة القديمة')}</span>
            <span className="text-white/25">•</span>
          </div>
        </div>
      </div>

      {/* ULTRA-COMPACT METRICS BAR */}
      <section className="border-b border-slate-200/80 bg-[#f8fafc] py-5">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-6 overflow-x-auto text-xs font-bold text-slate-700 lg:px-10">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <MdVerifiedUser size={16} className="text-[#027C45]" />
            <span>{t('100% ZATCA Compliant', 'مطابق لمتطلبات هيئة الزكاة 100%')}</span>
          </div>
          <span className="text-slate-300">|</span>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <FaReceipt size={15} className="text-[#b8800b]" />
            <span>{t('15% Saudi VAT Form 21', 'إقرار ضريبة القيمة المضافة 15% (نموذج 21)')}</span>
          </div>
          <span className="text-slate-300">|</span>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <FaScaleBalanced size={15} className="text-[#027C45]" />
            <span>{t('SOCPA Standard', 'معايير المحاسبة السعودية SOCPA')}</span>
          </div>
          <span className="text-slate-300">|</span>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <FaQrcode size={15} className="text-[#b8800b]" />
            <span>{t('Instant Base64 QR', 'رمز QR المعتمد الفوري')}</span>
          </div>
          <span className="text-slate-300">|</span>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <FaGlobe size={15} className="text-[#027C45]" />
            <span>{t('Arabic & English', 'دعم كامل للغة العربية والإنجليزية')}</span>
          </div>
        </div>
      </section>

      {/* EVERYTHING YOU NEED IN ONE PLACE SECTION */}
      <section className="relative overflow-hidden section-bg-2 border-b border-slate-200/70 py-14 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10">
          {/* Centered Header */}
          <div className="text-center max-w-3xl mx-auto">
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.2] text-[#0b1320]">
              {t('One Complete Platform for Your', 'منصة متكاملة لإدارة')}{' '}
              <span className="text-[#027C45]">{t('Entire Financial Workflow', 'كامل عملياتك المالية')}</span>
            </h2>

            <p className="mt-2.5 text-sm sm:text-[15px] font-medium text-slate-600 leading-relaxed max-w-2xl mx-auto">
              {t(
                'Replace scattered spreadsheets and legacy tools with unified e-invoicing, inventory, payroll, and SOCPA compliant reporting built to scale with you.',
                'استبدل الجداول المبعثرة والأدوات القديمة بفوترة إلكترونية موحدة، إدارة المخزون، الرواتب، وتقارير متوافقة مع SOCPA مصممة لتنمو معك.'
              )}
            </p>
          </div>

          {/* 2-Column Content: 6 Cards (Left) + 3D Illustration with Floating 100% Compliant Badge (Right) */}
          <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-6">
            {/* Left: 3x2 Feature Cards Grid */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {[
                {
                  icon: <FaFileInvoiceDollar size={19} />,
                  title: t('Invoicing & Billing', 'الفوترة والفواتير'),
                  desc: t('Create and send professional invoices easily.', 'أنشئ وأرسل فواتير احترافية بكل سهولة.'),
                },
                {
                  icon: <FaChartLine size={18} />,
                  title: t('Financial Reports', 'التقارير المالية'),
                  desc: t('Get real-time insights with powerful reports.', 'احصل على رؤى فورية عبر تقارير مالية متقدمة.'),
                },
                {
                  icon: <FaBoxesStacked size={18} />,
                  title: t('Inventory Tracking', 'تتبع المخزون'),
                  desc: t('Track stock and manage inventory effortlessly.', 'تابع الكميات وأدر مخزونك بكل سلاسة.'),
                },
                {
                  icon: <FaUserTie size={18} />,
                  title: t('Payroll & Employees', 'الرواتب والموظفون'),
                  desc: t('Handle payroll and employee claims.', 'أدر الرواتب ومطالبات الموظفين بسهولة.'),
                },
                {
                  icon: <FaCalculator size={18} />,
                  title: t('VAT Return', 'الإقرار الضريبي'),
                  desc: t('Generate VAT returns with ease.', 'أصدر إقرارات ضريبة القيمة المضافة بسهولة.'),
                },
                {
                  icon: <BsShieldFillCheck size={19} />,
                  title: t('Secure & Compliant', 'آمن ومتوافق'),
                  desc: t('Stay compliant with ZATCA & SOCPA regulations.', 'ابقَ متوافقاً مع أنظمة زاتكا ومعايير SOCPA.'),
                },
              ].map((card, idx) => (
                <div
                  key={idx}
                  className="group relative overflow-hidden cursor-pointer rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] transition-all duration-300 ease-out hover:border-[#027C45]/30 hover:shadow-[0_20px_40px_-15px_rgba(2,124,69,0.18)]"
                >
                  {/* Animated top accent hairline */}
                  <span
                    className="pointer-events-none absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-gradient-to-r from-[#027C45] to-[#34d399] transition-transform duration-300 ease-out group-hover:scale-x-100"
                    aria-hidden="true"
                  />
                  {/* Subtle ambient glow on hover */}
                  <span
                    className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-[#027C45]/[0.06] opacity-0 blur-2xl transition-opacity duration-300 group-hover:opacity-100"
                    aria-hidden="true"
                  />

                  <div className="relative z-10">
                    <div className="mb-3.5 flex h-11 w-11 items-center justify-center rounded-xl bg-[#027C45]/10 text-[#027C45] ring-1 ring-[#027C45]/15 transition-all duration-300 group-hover:bg-[#027C45] group-hover:text-white group-hover:shadow-[0_8px_20px_-4px_rgba(2,124,69,0.45)] group-hover:scale-105">
                      {card.icon}
                    </div>
                    <h3 className="text-[14.5px] font-extrabold text-[#0b1320] leading-snug transition-colors duration-200 group-hover:text-[#027C45]">
                      {card.title}
                    </h3>
                    <p className="mt-1.5 text-xs font-medium text-slate-500 leading-relaxed">
                      {card.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Right: Layered 3D Illustration — Base Invoices + Animated Sweeping Growth Arrow + Floating 100% Compliant Badge */}
            <div className="lg:col-span-5 relative flex items-center justify-center lg:-mt-6">
              <div className="relative w-full max-w-[400px] mx-auto">
                {/* Base invoices & calculator */}
                <img
                  src="/images/solution-base.png"
                  alt={t('Complete Saudi Accounting Solution', 'حل محاسبي سعودي متكامل')}
                  className="relative z-10 w-full h-auto object-contain select-none"
                />
                {/* Sweeping green growth arrow emerging from behind the invoice into its original position on scroll */}
                <motion.img
                  src="/images/solution-arrow.png"
                  alt=""
                  aria-hidden="true"
                  initial={{ opacity: 0, x: -75, y: 70, scale: 0.7 }}
                  whileInView={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                  viewport={{ once: false, amount: 0.55 }}
                  transition={{ duration: 1.7, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
                  className="pointer-events-none select-none absolute inset-0 z-20 w-full h-full object-contain"
                />
                {/* Gently floating 100% Compliant badge */}
                <img
                  src="/images/compliant-badge.png"
                  alt={t('100% Compliant', 'متوافق 100%')}
                  className="animate-float-gentle pointer-events-none select-none absolute bottom-3 right-0 sm:right-2 z-30 w-[165px] sm:w-[190px] h-auto drop-shadow-[0_14px_26px_rgba(11,19,32,0.14)]"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CUSTOMIZE AND SEND INVOICES EASILY SECTION */}
      <section className="relative overflow-hidden section-bg-3 border-b border-slate-200/60 py-14 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-10 lg:gap-8">
            {/* Left Column: Large Static Center Invoice + Left & Right Cards Emerging From Behind on Scroll */}
            <div className="lg:col-span-6 flex items-center justify-center">
              <div className="relative w-full max-w-[660px] mx-auto">
                {/* Left background invoices emerging from behind center */}
                <motion.img
                  src="/images/invoice-stack-left.png"
                  alt=""
                  aria-hidden="true"
                  initial={{ opacity: 0, x: 95, rotate: 6, scale: 0.92 }}
                  whileInView={{ opacity: 1, x: 0, rotate: 0, scale: 1 }}
                  viewport={{ once: false, amount: 0.45 }}
                  transition={{ duration: 1.35, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
                  className="pointer-events-none select-none absolute inset-0 z-10 w-full h-full object-contain"
                />
                {/* Right background invoice emerging from behind center */}
                <motion.img
                  src="/images/invoice-stack-right.png"
                  alt=""
                  aria-hidden="true"
                  initial={{ opacity: 0, x: -95, rotate: -6, scale: 0.92 }}
                  whileInView={{ opacity: 1, x: 0, rotate: 0, scale: 1 }}
                  viewport={{ once: false, amount: 0.45 }}
                  transition={{ duration: 1.35, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
                  className="pointer-events-none select-none absolute inset-0 z-10 w-full h-full object-contain"
                />
                {/* Static center KB Daftar PAID invoice */}
                <img
                  src="/images/invoice-stack-center.png"
                  alt={t('Customize and Send Invoices Easily', 'تخصيص وإرسال الفواتير بسهولة')}
                  className="relative z-20 w-full h-auto object-contain select-none drop-shadow-[0_18px_36px_rgba(11,19,32,0.12)]"
                />
              </div>
            </div>

            {/* Right Column: Full-Width Text Block (Foreground) + Compact Floating Email/WhatsApp & Dotted Plane Arc (Behind on Right) */}
            <div className="lg:col-span-6 relative py-4 lg:py-8">
              {/* Background-Right: Compact Floating Email & WhatsApp Cards + Plane Flying Along Dotted Arc */}
              <motion.div
                initial="hidden"
                whileInView="visible"
                viewport={{ once: false, amount: 0.4 }}
                className="hidden sm:flex items-center justify-center absolute -right-2 lg:-right-4 top-1/2 -translate-y-1/2 z-10 w-[230px] h-[230px]"
              >
                {/* Curved dotted path revealed frame-by-frame right behind the flying plane */}
                <svg
                  viewBox="0 0 230 230"
                  fill="none"
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute inset-0 z-0 w-full h-full overflow-visible"
                >
                  <defs>
                    <mask id="invoice-plane-trail-mask" maskUnits="userSpaceOnUse" x="-20" y="-20" width="270" height="270">
                      <motion.path
                        d="M 76 212 C 12 182, 10 74, 82 32 C 128 6, 174 10, 206 16"
                        pathLength={1}
                        stroke="white"
                        strokeWidth="14"
                        strokeLinecap="round"
                        strokeDasharray="1 1"
                        variants={{
                          hidden: { strokeDashoffset: 1 },
                          visible: {
                            strokeDashoffset: 0,
                            transition: { duration: 2.2, delay: 0.15, ease: [0.22, 1, 0.36, 1] },
                          },
                        }}
                      />
                    </mask>
                  </defs>
                  <path
                    d="M 76 212 C 12 182, 10 74, 82 32 C 128 6, 174 10, 206 16"
                    stroke="#94a3b8"
                    strokeOpacity="0.55"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeDasharray="5 8"
                    mask="url(#invoice-plane-trail-mask)"
                  />
                </svg>

                {/* Paper plane flying in exact lock-step with the dotted trail */}
                <motion.img
                  src="/images/share-plane-only.png"
                  alt=""
                  aria-hidden="true"
                  style={{
                    offsetPath: "path('M 76 212 C 12 182, 10 74, 82 32 C 128 6, 174 10, 206 16')",
                    offsetRotate: 'auto -18deg',
                  }}
                  variants={{
                    hidden: { offsetDistance: '0%', opacity: 0, scale: 0.72 },
                    visible: {
                      offsetDistance: '100%',
                      opacity: [0, 1, 1],
                      scale: 1,
                      transition: {
                        duration: 2.2,
                        delay: 0.15,
                        ease: [0.22, 1, 0.36, 1],
                        opacity: { duration: 0.25, delay: 0.15 },
                      },
                    },
                  }}
                  className="pointer-events-none select-none absolute top-0 left-0 z-0 w-[44px] h-auto drop-shadow-[0_4px_10px_rgba(15,23,42,0.12)]"
                />

                {/* Compact Slow Floating Email & WhatsApp Cards */}
                <div className="relative z-10 flex flex-col items-center gap-3.5 ml-6">
                  <div className="animate-float-slow cursor-pointer transition-transform duration-300 hover:scale-105">
                    <img
                      src="/images/share-email.png"
                      alt={t('Send via Email', 'إرسال عبر البريد الإلكتروني')}
                      className="w-[132px] h-auto select-none drop-shadow-[0_10px_20px_rgba(15,23,42,0.09)]"
                    />
                  </div>
                  <div
                    className="animate-float-slow cursor-pointer transition-transform duration-300 hover:scale-105"
                    style={{ animationDelay: '2.4s' }}
                  >
                    <img
                      src="/images/share-whatsapp.png"
                      alt={t('Send via WhatsApp', 'إرسال عبر واتساب')}
                      className="w-[132px] h-auto select-none drop-shadow-[0_10px_20px_rgba(15,23,42,0.09)]"
                    />
                  </div>
                </div>
              </motion.div>

              {/* Foreground Text Block with Full Breathing Room */}
              <div className="relative z-20 space-y-5 max-w-[440px]">
                <h2 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight leading-[1.16] text-[#0b1320]">
                  {t('Customize and', 'خصّص فواتيرك')}
                  <br />
                  <span className="text-[#027C45]">
                    {t('Send Invoices Easily', 'وأرسلها بكل سهولة')}
                  </span>
                </h2>

                <p className="text-[15px] sm:text-base font-medium text-slate-600 leading-relaxed max-w-[390px]">
                  {t(
                    'Tailor your invoices to match your brand and send them via email or WhatsApp in just a few clicks.',
                    'صمّم فواتيرك بما يعكس هوية علامتك التجارية وأرسلها عبر البريد الإلكتروني أو واتساب بنقرات بسيطة.'
                  )}
                </p>

                <ul className="space-y-3 pt-1">
                  {[
                    t('Change column labels & colors', 'تخصيص عناوين الأعمدة والألوان'),
                    t('Save invoice templates', 'حفظ قوالب الفواتير الجاهزة'),
                    t('Add your company stamp', 'إضافة ختم وشعار منشأتك'),
                  ].map((item, idx) => (
                    <li
                      key={idx}
                      className="group flex items-center gap-3 cursor-pointer text-[15px] font-semibold text-slate-700 transition-colors duration-200 hover:text-[#027C45]"
                    >
                      <FaCircleCheck
                        size={18}
                        className="text-[#027C45] shrink-0 transition-transform duration-200 group-hover:scale-110"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="pt-3">
                  <Link
                    href={isSignedIn ? '/home' : '/sign-up'}
                    className="group relative overflow-hidden inline-flex items-center justify-center gap-2.5 rounded-full bg-[#027C45] hover:bg-[#02693a] px-8 py-3.5 text-[15px] font-bold !text-white shadow-[0_10px_25px_-5px_rgba(2,124,69,0.4)] hover:shadow-[0_14px_30px_-5px_rgba(2,124,69,0.55)] hover:-translate-y-0.5 active:translate-y-0 transition-all duration-300 cursor-pointer"
                  >
                    <span
                      className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                      aria-hidden="true"
                    />
                    <span className="relative z-10">{t('Try it Now', 'جرّبها الآن')}</span>
                    {isRtl ? (
                      <FaArrowLeft size={14} className="relative z-10 transition-transform duration-300 group-hover:-translate-x-1" />
                    ) : (
                      <FaArrowRight size={14} className="relative z-10 transition-transform duration-300 group-hover:translate-x-1" />
                    )}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SYSTEM MIGRATION & EASY TRANSITION SECTION */}
      <section id="migration" className="relative overflow-hidden py-14 lg:py-20 section-bg-4 border-b border-slate-200/70">
        <div className="relative z-10 mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10">
          <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            
            {/* Animated Glass-Mint Curved Arrow Connecting Left Copy to Right Platforms */}
            <motion.img
              src="/images/migration-arrow.png"
              alt=""
              aria-hidden="true"
              initial={{ opacity: 0, x: -20, scale: 0.82 }}
              whileInView={{ opacity: 1, x: 0, scale: 1 }}
              viewport={{ once: false, amount: 0.35 }}
              transition={{ duration: 1.0, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="hidden lg:block pointer-events-none select-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-[104px] h-auto"
            />

            {/* Left Column: Smooth Slide-In Copy, Modern Highlight Cards & Shining CTA */}
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: false, amount: 0.3 }}
              transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 space-y-5 lg:pr-6"
            >
              <h2 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold text-[#0b1320] leading-[1.15] tracking-tight">
                {t('Easily Upgrade', 'انتقل بسلاسة')}{' '}
                <span className="text-[#027C45]">{t('from Legacy', 'من الأنظمة القديمة')}</span>
                <br />
                <span className="text-[#027C45]">{t('Systems', 'التقليدية')}</span>{' '}
                {t('to KB Daftar', 'إلى KB Daftar')}
              </h2>

              <p className="text-[15px] sm:text-base font-medium text-slate-600 leading-relaxed max-w-[490px]">
                {t(
                  'Stuck on outdated desktop accounting software or manual Excel spreadsheets? Migrate your Chart of Accounts, Customers, Suppliers, and Inventory in minutes.',
                  'هل تعاني من البرامج القديمة أو ملفات الأكسل اليدوية؟ انقل شجرة الحسابات والعملاء والموردين والمنتجات إلى السحابة السعودية خلال دقائق.'
                )}
              </p>

              {/* 2 Modern Interactive Feature Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="group relative overflow-hidden cursor-pointer rounded-2xl border border-slate-200/80 bg-white/95 px-4 py-3.5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] transition-all duration-300 hover:border-[#027C45]/30 hover:shadow-[0_16px_32px_-12px_rgba(2,124,69,0.18)] flex items-center gap-3.5">
                  <span
                    className="pointer-events-none absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-gradient-to-r from-[#027C45] to-[#34d399] transition-transform duration-300 group-hover:scale-x-100"
                    aria-hidden="true"
                  />
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#027C45]/10 text-[#027C45] ring-1 ring-[#027C45]/15 transition-all duration-300 group-hover:bg-[#027C45] group-hover:text-white group-hover:shadow-[0_8px_18px_-4px_rgba(2,124,69,0.45)] group-hover:scale-105">
                    <FaFileExcel size={17} />
                  </div>
                  <div className="leading-tight">
                    <h4 className="text-xs font-extrabold text-[#0b1320] transition-colors group-hover:text-[#027C45]">{t('1-Click Excel / CSV Import', 'استيراد Excel / CSV فوري')}</h4>
                    <p className="text-[11px] font-medium text-slate-500 mt-1">{t('Upload lists using templates', 'رفع القوائم بقوالب جاهزة')}</p>
                  </div>
                </div>

                <div className="group relative overflow-hidden cursor-pointer rounded-2xl border border-slate-200/80 bg-white/95 px-4 py-3.5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] transition-all duration-300 hover:border-[#027C45]/30 hover:shadow-[0_16px_32px_-12px_rgba(2,124,69,0.18)] flex items-center gap-3.5">
                  <span
                    className="pointer-events-none absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-gradient-to-r from-[#027C45] to-[#34d399] transition-transform duration-300 group-hover:scale-x-100"
                    aria-hidden="true"
                  />
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#027C45]/10 text-[#027C45] ring-1 ring-[#027C45]/15 transition-all duration-300 group-hover:bg-[#027C45] group-hover:text-white group-hover:shadow-[0_8px_18px_-4px_rgba(2,124,69,0.45)] group-hover:scale-105">
                    <BsShieldFillCheck size={17} />
                  </div>
                  <div className="leading-tight">
                    <h4 className="text-xs font-extrabold text-[#0b1320] transition-colors group-hover:text-[#027C45]">{t('Zero Data Loss Guarantee', 'ضمان حفظ البيانات 100%')}</h4>
                    <p className="text-[11px] font-medium text-slate-500 mt-1">{t('Complete balance & history', 'حفظ الأرصدة والسجل بالكامل')}</p>
                  </div>
                </div>
              </div>

              {/* Shining Start Free Migration CTA */}
              <div className="pt-2">
                <Link
                  href={isSignedIn ? '/home' : '/sign-up'}
                  className="group relative overflow-hidden inline-flex items-center justify-center gap-2.5 rounded-full bg-[#027C45] hover:bg-[#02693a] px-8 py-3.5 text-[15px] font-bold !text-white shadow-[0_10px_25px_-5px_rgba(2,124,69,0.4)] hover:shadow-[0_14px_30px_-5px_rgba(2,124,69,0.55)] hover:-translate-y-0.5 active:translate-y-0 transition-all duration-300 cursor-pointer"
                >
                  <span
                    className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                    aria-hidden="true"
                  />
                  <span className="relative z-10">{t('Start Free Migration', 'ابدأ نقل البيانات مجاناً')}</span>
                  {isRtl ? (
                    <FaArrowLeft size={14} className="relative z-10 transition-transform duration-300 group-hover:-translate-x-1" />
                  ) : (
                    <FaArrowRight size={14} className="relative z-10 transition-transform duration-300 group-hover:translate-x-1" />
                  )}
                </Link>
              </div>
            </motion.div>

            {/* Right Column: Staggered Animated Supported Platforms */}
            <div className="lg:col-span-6 lg:border-l lg:border-slate-200/80 lg:pl-12 space-y-3">
              <div className="flex items-center gap-2.5 mb-4">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#027C45]/10 text-[#027C45] ring-1 ring-[#027C45]/15">
                  <FaDatabase size={15} />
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
                          : 'bg-[#027C45] text-white';

                return (
                  <motion.div
                    key={idx}
                    initial={{ opacity: 0, x: 36 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: false, amount: 0.25 }}
                    transition={{ duration: 0.65, delay: idx * 0.09, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <Link
                      href={isSignedIn ? '/home' : '/sign-up'}
                      className="group relative overflow-hidden flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/95 px-4 py-3.5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] hover:border-[#027C45]/35 hover:shadow-[0_14px_28px_-10px_rgba(2,124,69,0.16)] hover:-translate-y-0.5 transition-all duration-300 cursor-pointer"
                    >
                      {/* Animated left emerald accent bar on hover */}
                      <span
                        className="pointer-events-none absolute inset-y-0 left-0 w-[3.5px] origin-bottom scale-y-0 bg-gradient-to-t from-[#027C45] to-[#34d399] transition-transform duration-300 group-hover:scale-y-100"
                        aria-hidden="true"
                      />
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[11px] font-black tracking-tight shadow-xs transition-transform duration-300 group-hover:scale-105 ${badgeStyle}`}>
                          {src.icon === 'ERP' ? <FaDatabase size={16} /> : src.icon === 'XLS' ? <FaFileExcel size={16} /> : src.icon}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold text-[#0b1320] truncate transition-colors group-hover:text-[#027C45]">{src.name}</div>
                          <div className="text-xs font-medium text-slate-500 truncate">{isRtl ? src.descAr : src.descEn}</div>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1.5 shrink-0 rounded-full border border-slate-200 bg-slate-50 text-slate-700 group-hover:bg-[#027C45] group-hover:text-white group-hover:border-[#027C45] text-[11px] font-bold px-3.5 py-1.5 transition-all duration-200">
                        <span>{t('Ready to Import', 'جاهز للاستيراد')}</span>
                        <FaArrowRight size={11} className="transition-transform duration-200 group-hover:translate-x-0.5" />
                      </span>
                    </Link>
                  </motion.div>
                );
              })}
            </div>

          </div>
        </div>
      </section>

      {/* SAUDI DATA SOVEREIGNTY, SECURITY & RESILIENCY */}
      <section className="relative overflow-hidden py-16 lg:py-24 section-bg-2 border-b border-slate-200/70">
        <div className="relative z-10 mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-4 items-center">
            {/* Left Column */}
            <div className="lg:col-span-5 space-y-5">
              <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0b1320] leading-[1.15] tracking-tight">
                {t('Bank-Grade Security &', 'أمان بمستوى البنوك')} <br />
                <span className="text-[#027C45]">{t('Local Data Sovereignty', 'واستضافة بيانات داخل المملكة')}</span>
              </h2>

              <p className="text-sm sm:text-[15px] font-medium text-slate-600 leading-relaxed max-w-[460px]">
                {t(
                  'Compliant with National Cybersecurity Authority regulations within Saudi Arabia.',
                  'متوافق مع ضوابط الهيئة الوطنية للأمن السيبراني داخل المملكة العربية السعودية.'
                )}
              </p>

              {/* 3 Modern Interactive Feature Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
                {[
                  {
                    icon: <FaServer size={17} />,
                    title: t('Local KSA Cloud Hosting', 'استضافة سحابية سعودية'),
                    desc: t('NCA Cybersecurity Compliant', 'متوافق مع NCA'),
                  },
                  {
                    icon: <FaLock size={16} />,
                    title: t('256-Bit AES Encryption', 'تشفير 256-Bit AES'),
                    desc: t('Military-Grade Protection', 'حماية فائقة للبيانات'),
                  },
                  {
                    icon: <FaClock size={17} />,
                    title: t('99.99% Uptime Guarantee', 'تشغيل مستمر 99.99%'),
                    desc: t('High-Availability Architecture', 'بنية سحابية فائقة'),
                  },
                ].map((item, idx) => (
                  <div
                    key={idx}
                    className="group relative overflow-hidden cursor-pointer rounded-2xl border border-slate-200/80 bg-white/95 p-4 text-center shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] transition-all duration-300 ease-out hover:border-[#027C45]/35 hover:shadow-[0_16px_32px_-12px_rgba(2,124,69,0.18)] hover:-translate-y-0.5"
                  >
                    <span
                      className="pointer-events-none absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-gradient-to-r from-[#027C45] to-[#34d399] transition-transform duration-300 group-hover:scale-x-100"
                      aria-hidden="true"
                    />
                    <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl bg-[#027C45]/10 text-[#027C45] ring-1 ring-[#027C45]/15 transition-all duration-300 group-hover:bg-[#027C45] group-hover:text-white group-hover:shadow-[0_8px_18px_-4px_rgba(2,124,69,0.45)] group-hover:scale-105">
                      {item.icon}
                    </div>
                    <h3 className="text-xs font-extrabold text-[#0b1320] leading-snug transition-colors group-hover:text-[#027C45]">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-[11px] font-medium text-slate-500">{item.desc}</p>
                  </div>
                ))}
              </div>

              {/* Checkmark Note */}
              <div className="flex items-start gap-2.5 border-l-2 border-[#027C45] pl-3.5 py-0.5">
                <FaCircleCheck size={16} className="text-[#027C45] shrink-0 mt-0.5" />
                <p className="text-xs sm:text-[13px] font-medium text-slate-600 leading-relaxed">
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
                  className="group relative overflow-hidden inline-flex items-center justify-center gap-2 rounded-full bg-[#027C45] hover:bg-[#02693a] px-7 py-3 text-sm font-bold !text-white shadow-[0_10px_25px_-5px_rgba(2,124,69,0.35)] hover:shadow-[0_14px_30px_-5px_rgba(2,124,69,0.45)] hover:-translate-y-0.5 transition-all duration-300 cursor-pointer"
                >
                  <span className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
                  <span className="relative z-10">{t('Learn More', 'اعرف المزيد')}</span>
                  {isRtl ? (
                    <FaArrowLeft size={13} className="relative z-10 transition-transform duration-300 group-hover:-translate-x-1" />
                  ) : (
                    <FaArrowRight size={13} className="relative z-10 transition-transform duration-300 group-hover:translate-x-1" />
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
          <div className="mt-10 rounded-3xl lg:rounded-full border border-slate-200/80 bg-white/95 px-6 py-4 shadow-[0_10px_30px_-10px_rgba(11,19,32,0.06)]">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-center">
              <div className="group cursor-pointer flex items-center justify-center gap-3 lg:border-r lg:border-slate-200 lg:pr-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#027C45]/10 text-[#027C45] transition-all duration-200 group-hover:bg-[#027C45] group-hover:text-white group-hover:scale-105">
                  <BsShieldFillCheck size={18} />
                </div>
                <div className="leading-tight">
                  <div className="text-xs font-extrabold text-[#0b1320] transition-colors group-hover:text-[#027C45]">NCA</div>
                  <div className="text-[11px] font-medium text-slate-500">{t('Cybersecurity Authority', 'الأمن السيبراني')}</div>
                </div>
              </div>

              <div className="group cursor-pointer flex items-center justify-center gap-3 lg:border-r lg:border-slate-200 lg:pr-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#027C45]/10 text-[#027C45] transition-all duration-200 group-hover:bg-[#027C45] group-hover:text-white group-hover:scale-105">
                  <FaQrcode size={17} />
                </div>
                <div className="leading-tight">
                  <div className="text-xs font-extrabold text-[#0b1320] transition-colors group-hover:text-[#027C45]">ZATCA</div>
                  <div className="text-[11px] font-medium text-slate-500">{t('Phase 1 & 2 Compliant', 'معتمد المرحلة 1 و 2')}</div>
                </div>
              </div>

              <div className="group cursor-pointer flex items-center justify-center gap-3 lg:border-r lg:border-slate-200 lg:pr-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#027C45]/10 text-[#027C45] transition-all duration-200 group-hover:bg-[#027C45] group-hover:text-white group-hover:scale-105">
                  <FaScaleBalanced size={17} />
                </div>
                <div className="leading-tight">
                  <div className="text-xs font-extrabold text-[#0b1320] transition-colors group-hover:text-[#027C45]">SOCPA</div>
                  <div className="text-[11px] font-medium text-slate-500">{t('Accounting Standard', 'المعايير المحاسبية')}</div>
                </div>
              </div>

              <div className="group cursor-pointer flex items-center justify-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#027C45] text-white transition-transform duration-200 group-hover:scale-105">
                  <FaCircleCheck size={18} />
                </div>
                <div className="leading-tight">
                  <div className="text-xs font-extrabold text-[#0b1320] transition-colors group-hover:text-[#027C45]">{t('100% ZATCA', 'مطابق 100%')}</div>
                  <div className="text-[11px] font-medium text-slate-500">{t('VAT Form 21 Ready', 'إقرار نموذج 21')}</div>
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
              <MdVerifiedUser size={15} className="text-[#d4af37]" />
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
                      <MdVerifiedUser size={13} className="text-[#fde68a]" />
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
                            <FaCheck size={13} className={pkg.popular ? 'text-[#6ee7b7] shrink-0 mt-0.5' : 'text-[#176752] shrink-0 mt-0.5'} />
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
                      {isRtl ? <FaArrowLeft size={13} /> : <FaArrowRight size={13} />}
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
      <section id="features" className="relative overflow-hidden py-16 lg:py-24 section-bg-1 border-b border-slate-200/60">
        <div className="relative z-10 mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10">
          {/* Centered Header */}
          <div className="text-center max-w-2xl mx-auto mb-12 space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-4 py-1.5 text-xs font-bold text-slate-700">
              <MdVerifiedUser size={15} className="text-[#027C45]" />
              <span>{t('Platform Capabilities', 'مميزات وإمكانيات النظام')}</span>
            </div>

            <h2 className="text-3xl sm:text-4xl lg:text-[42px] font-black text-[#0b1320] leading-[1.12] tracking-tight">
              {t('Engineered for', 'مصمم خصيصاً لتلبية')}{' '}
              <span className="text-[#027C45]">{t('Saudi', 'متطلبات الأعمال')}</span>
              <br />
              <span className="text-[#027C45]">{t('business requirements.', 'والأنظمة السعودية.')}</span>
            </h2>

            <p className="text-sm sm:text-[15px] font-medium text-slate-600 leading-relaxed">
              {t(
                'Powerful features to meet ZATCA and SOCPA standards with complete accounting, invoicing, and business management tools.',
                'أدوات محاسبية متكاملة تلبي متطلبات هيئة الزكاة ومعايير SOCPA للفوترة الإلكترونية وإدارة المنشآت.'
              )}
            </p>

            <div className="pt-1">
              <Link
                href={isSignedIn ? '/home' : '/sign-up'}
                className="group relative overflow-hidden inline-flex items-center justify-center gap-2 rounded-full bg-[#027C45] hover:bg-[#02693a] px-7 py-3 text-sm font-bold !text-white shadow-[0_10px_25px_-5px_rgba(2,124,69,0.35)] hover:shadow-[0_14px_30px_-5px_rgba(2,124,69,0.45)] hover:-translate-y-0.5 transition-all duration-300 cursor-pointer"
              >
                <span className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
                <span className="relative z-10">{isSignedIn ? t('Go to Workspace', 'الانتقال إلى مساحة العمل') : t('Explore Full Platform', 'استكشف المنصة بالكامل')}</span>
                {isRtl ? (
                  <FaArrowLeft size={13} className="relative z-10 transition-transform duration-300 group-hover:-translate-x-1" />
                ) : (
                  <FaArrowRight size={13} className="relative z-10 transition-transform duration-300 group-hover:translate-x-1" />
                )}
              </Link>
            </div>
          </div>

          {/* 3 Modern Capability Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Card 1: ZATCA E-Invoicing */}
            <div className="group relative flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_10px_30px_-10px_rgba(11,19,32,0.06)] hover:border-[#027C45]/40 hover:shadow-[0_16px_36px_-10px_rgba(2,124,69,0.12)] hover:-translate-y-1 transition-all duration-300">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-[#027C45]">
                    <FaReceipt size={20} />
                  </div>
                  <h3 className="text-lg font-extrabold text-[#0b1320] leading-snug">
                    {t('ZATCA E-Invoicing Phase 1 & 2', 'الفوترة الإلكترونية المرحلة 1 و 2')}
                  </h3>
                  <p className="mt-2.5 text-xs font-medium leading-relaxed text-slate-600">
                    {t(
                      'Generates Base64 TLV QR Codes, cryptographic signatures, XML formatting, and direct ZATCA FATOORA portal sync.',
                      'إنشاء رموز QR بمعيار Base64 TLV، التوقيع التشفيري، ملفات XML، والربط المباشر مع منصة فاتورة.'
                    )}
                  </p>
                </div>
                {/* Mini Tax Invoice Visual */}
                <div className="hidden sm:flex flex-col items-center justify-between w-28 shrink-0 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3 shadow-2xs group-hover:rotate-1 transition-transform">
                  <div className="text-[9px] font-extrabold uppercase tracking-wider text-[#0b1320]">Tax Invoice</div>
                  <div className="my-2 flex h-12 w-12 items-center justify-center rounded-xl bg-white border border-slate-200 text-[#0b1320]">
                    <FaQrcode size={26} />
                  </div>
                  <div className="inline-flex items-center gap-1 rounded-full bg-[#027C45] px-2 py-0.5 text-[8px] font-bold text-white">
                    <FaCheck size={8} /> ZATCA
                  </div>
                </div>
              </div>
              <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#027C45]/10 text-[#027C45]">
                  <FaCheck size={12} />
                </span>
                <span className="text-[11px] font-bold text-[#027C45]">{t('FATOORA Ready', 'جاهز لمنصة فاتورة')}</span>
              </div>
            </div>

            {/* Card 2: Double-Entry SOCPA Ledger */}
            <div className="group relative flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_10px_30px_-10px_rgba(11,19,32,0.06)] hover:border-[#027C45]/40 hover:shadow-[0_16px_36px_-10px_rgba(2,124,69,0.12)] hover:-translate-y-1 transition-all duration-300">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-[#027C45]">
                    <FaScaleBalanced size={20} />
                  </div>
                  <h3 className="text-lg font-extrabold text-[#0b1320] leading-snug">
                    {t('Double-Entry SOCPA Ledger', 'دفتر الأستاذ المزدوج SOCPA')}
                  </h3>
                  <p className="mt-2.5 text-xs font-medium leading-relaxed text-slate-600">
                    {t(
                      'Complete Chart of Accounts, Journal Vouchers, Account Ledgers, Trial Balance, Profit & Loss, and Balance Sheet.',
                      'شجرة حسابات متكاملة، قيود اليومية، دفاتر الأستاذ، ميزان المراجعة، الأرباح والخسائر، والميزانية.'
                    )}
                  </p>
                </div>
                {/* Mini SOCPA Ledger Book Visual */}
                <div className="hidden sm:flex flex-col items-center justify-center w-28 shrink-0 rounded-2xl bg-[#0b1926] p-3.5 text-center shadow-md border-l-4 border-[#027C45] group-hover:-rotate-1 transition-transform">
                  <FaScaleBalanced size={24} className="text-[#34d399] mb-1.5" />
                  <div className="text-[10px] font-black tracking-widest text-white">SOCPA</div>
                  <div className="mt-1.5 h-1 w-10 rounded-full bg-[#34d399]/70" />
                </div>
              </div>
              <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#027C45]/10 text-[#027C45]">
                  <FaCheck size={12} />
                </span>
                <span className="text-[11px] font-bold text-[#027C45]">{t('GAAP & IFRS Aligned', 'متوافق مع المعايير')}</span>
              </div>
            </div>

            {/* Card 3: Multi-Branch & Catalog */}
            <div className="group relative flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_10px_30px_-10px_rgba(11,19,32,0.06)] hover:border-[#027C45]/40 hover:shadow-[0_16px_36px_-10px_rgba(2,124,69,0.12)] hover:-translate-y-1 transition-all duration-300">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-[#027C45]">
                    <FaBuilding size={19} />
                  </div>
                  <h3 className="text-lg font-extrabold text-[#0b1320] leading-snug">
                    {t('Multi-Branch & Catalog', 'إدارة الفروع والكتالوج')}
                  </h3>
                  <p className="mt-2.5 text-xs font-medium leading-relaxed text-slate-600">
                    {t(
                      'Manage multiple Saudi branches, CR numbers, commercial catalogs, VAT rates, customer and supplier directories.',
                      'إدارة فروع متعددة وسجلات تجارية، كتالوج الأصناف، نسب الضريبة، ودليل العملاء والموردين.'
                    )}
                  </p>
                </div>
                {/* Mini Multi-Branch Visual */}
                <div className="hidden sm:flex flex-col items-center justify-center w-28 shrink-0 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3 shadow-2xs group-hover:rotate-1 transition-transform">
                  <div className="flex items-end gap-1.5 text-[#027C45]">
                    <FaBuilding size={16} className="opacity-70" />
                    <FaBuilding size={26} />
                    <FaBuilding size={16} className="opacity-70" />
                  </div>
                  <div className="mt-2 rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[8px] font-extrabold text-[#0b1320]">
                    Multi-CR
                  </div>
                </div>
              </div>
              <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#027C45]/10 text-[#027C45]">
                  <FaCheck size={12} />
                </span>
                <span className="text-[11px] font-bold text-[#027C45]">{t('Branch Isolation', 'عزل كامل للفروع')}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="zatca" className="border-t border-slate-200/70 section-bg-3 py-20 lg:py-24">
        <div className="mx-auto max-w-[1280px] px-6 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full bg-white border border-slate-200 px-3.5 py-1 text-xs font-bold text-slate-700 shadow-2xs">
                <FaCalculator size={13} className="text-[#027C45]" />
                <span>{t('Live Calculator Tool', 'حاسبة ضريبة القيمة المضافة الفورية')}</span>
              </div>

              <h2 className="text-3xl font-black text-[#0b1320] sm:text-4xl">
                {t('Instant 15% Saudi VAT & Invoice Breakdown', 'حساب آلي فوري لضريبة 15% وتفاصيل الفاتورة')}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {t(
                  'Test how KB Daftar calculates tax subtotals and 15% output VAT according to ZATCA regulations.',
                  'تجربة حية لتأكيد احتساب المبالغ قبل الضريبة وضريبة المخرجات وفق اشتراطات هيئة الزكاة.'
                )}
              </p>

              <div className="space-y-4 pt-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                    {t('Enter Invoice Subtotal (SAR)', 'أدخل المبلغ قبل الضريبة (ر.س)')}
                  </label>
                  <input
                    type="number"
                    value={calcSubtotal}
                    onChange={(e) => setCalcSubtotal(Math.max(0, parseFloat(e.target.value) || 0))}
                    className="w-full max-w-sm rounded-xl border border-slate-200 bg-white px-4 py-3 text-base font-mono font-bold text-[#0b1320] focus:border-[#027C45] focus:outline-none focus:ring-2 focus:ring-[#027C45]/15 transition-all"
                  />
                </div>
              </div>
            </div>

            <div className="glow-card lg:col-span-6 rounded-3xl border border-slate-800 bg-[#0b1926] text-white p-8 lg:p-10 shadow-2xl cursor-pointer">
              <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300">{t('ZATCA Compliant Breakdown', 'تفاصيل الفاتورة الضريبية')}</span>
                <span className="text-[10px] font-bold text-[#6ee7b7] bg-[#027C45]/30 px-2.5 py-1 rounded-full">{t('15% Rate Applied', 'تطبيق نسبة 15%')}</span>
              </div>

              <div className="space-y-4 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">{t('Net Subtotal:', 'المبلغ قبل الضريبة:')}</span>
                  <span className="font-mono font-bold text-white text-base">{isRtl ? `${calcSubtotal.toFixed(2)} ر.س` : `SAR ${calcSubtotal.toFixed(2)}`}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">{t('15% Output VAT:', 'ضريبة القيمة المضافة 15%:')}</span>
                  <span className="font-mono font-bold text-[#34d399] text-base">{isRtl ? `+ ${vatAmount.toFixed(2)} ر.س` : `+ SAR ${vatAmount.toFixed(2)}`}</span>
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
      <section id="faq" className="section-bg-4 py-20 lg:py-24">
        <div className="mx-auto max-w-[1280px] px-6 lg:px-10">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <div className="text-xs font-bold uppercase tracking-widest text-[#027C45]">{t('Got Questions?', 'الأسئلة الشائعة حول النظام والفوترة')}</div>
            <h2 className="mt-2 text-3xl font-black text-[#0b1320] sm:text-4xl">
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
                  className="rounded-2xl border border-slate-200/80 bg-white transition-all cursor-pointer overflow-hidden shadow-2xs hover:border-slate-300"
                >
                  <button
                    onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                    className="w-full flex items-center justify-between p-6 text-start cursor-pointer"
                  >
                    <div>
                      <div className="text-base font-bold text-[#0b1320]">{qText}</div>
                    </div>
                    <FaChevronDown
                      size={16}
                      className={`text-[#027C45] transition-transform duration-300 shrink-0 ${openFaq === idx ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {openFaq === idx && (
                    <div className="px-6 pb-6 text-xs leading-relaxed border-t border-slate-100 pt-4 animate-in fade-in duration-200">
                      <p className="text-slate-600 font-medium leading-relaxed">{aText}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

        </div>
      </section>

      {/* CTA BANNER */}
      <section className="section-bg-5 px-6 py-10 lg:px-10">
        <div className="mx-auto max-w-[1280px] rounded-3xl border border-slate-200/80 bg-white/90 backdrop-blur-xs px-6 py-14 sm:py-16 flex flex-col items-center text-center shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-slate-200 px-3.5 py-1 text-xs font-bold text-slate-700 shadow-2xs">
            🇸🇦 {t('Saudi Arabia Enterprise SaaS Edition', 'المملكة العربية السعودية | إصدار المنشآت')}
          </span>

          <h2 className="mt-5 max-w-[680px] text-3xl font-black text-[#0b1320] sm:text-4xl">
            {t('Ready to Streamline Your Saudi Business Accounting?', 'جاهز لتطوير أعمالك ونظامك المحاسبي مع نكسس؟')}
          </h2>

          <p className="mt-3 text-sm text-slate-600 max-w-[520px]">
            {t(
              'Setup your organization, configure ZATCA e-invoicing, and generate SOCPA compliant reports in minutes.',
              'قم بإعداد منشأتك، تفعيل الفوترة الإلكترونية مع الزكاة، واستخراج التقارير المعتمدة خلال دقائق.'
            )}
          </p>

          <div className="mt-7 flex items-center gap-4">
            <Link href={isSignedIn ? "/home" : "/sign-up"} className="inline-flex items-center gap-2 rounded-full px-8 py-3.5 text-sm font-bold bg-[#027C45] hover:bg-[#02693a] !text-white transition-all shadow-[0_10px_25px_-5px_rgba(2,124,69,0.35)] hover:-translate-y-0.5 cursor-pointer">
              <span>{isSignedIn ? t("Go to Workspace", "الانتقال إلى مساحة العمل") : t("Start Free Trial", "ابدأ التجربة المجانية الآن")}</span>
              {isRtl ? <FaArrowLeft size={14} /> : <FaArrowRight size={14} />}
            </Link>
          </div>
        </div>
      </section>

    </PublicLayout>
  );
}
