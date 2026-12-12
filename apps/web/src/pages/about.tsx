import { useEffect, useRef, useState } from 'react';
import { motion, useInView, animate } from 'framer-motion';
import { Link } from 'wouter';
import { PublicLayout } from '@/components/layout/public-layout';
import { useTranslation } from '@/lib/utils';
import {
  FaArrowRight,
  FaArrowLeft,
  FaPlay,
  FaFileInvoice,
  FaFileInvoiceDollar,
  FaScaleBalanced,
  FaGlobe,
  FaChartLine,
  FaClock,
  FaCloud,
  FaLocationDot,
  FaUsers,
  FaCircleCheck,
} from 'react-icons/fa6';
import { MdVerifiedUser } from 'react-icons/md';

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] as const },
  }),
};

function StatCounter({
  target,
  decimals = 0,
  suffix = '',
}: {
  target: number;
  decimals?: number;
  suffix?: string;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const isInView = useInView(ref, { once: false, amount: 0.4 });
  const [display, setDisplay] = useState<string>(decimals > 0 ? (0).toFixed(decimals) : '0');

  useEffect(() => {
    if (!isInView) {
      setDisplay(decimals > 0 ? (0).toFixed(decimals) : '0');
      return;
    }
    const controls = animate(0, target, {
      duration: 1.5,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        setDisplay(decimals > 0 ? latest.toFixed(decimals) : String(Math.round(latest)));
      },
    });
    return () => controls.stop();
  }, [isInView, target, decimals]);

  return (
    <span ref={ref}>
      {display}
      {suffix}
    </span>
  );
}

export function AboutPage() {
  const { t, isRtl } = useTranslation();
  const ArrowIcon = isRtl ? FaArrowLeft : FaArrowRight;

  const stats = [
    {
      icon: MdVerifiedUser,
      target: 100,
      decimals: 0,
      suffix: '%',
      textValue: null as string | null,
      label: t('ZATCA Phase 1 & 2 Ready', 'متوافق 100% مع المرحلة 1 و 2'),
    },
    {
      icon: FaFileInvoiceDollar,
      target: 15,
      decimals: 0,
      suffix: '%',
      textValue: null as string | null,
      label: t('Automated Saudi VAT', 'ضريبة القيمة المضافة الآلية'),
    },
    {
      icon: FaClock,
      target: 99.9,
      decimals: 1,
      suffix: '%',
      textValue: null as string | null,
      label: t('Cloud Uptime SLA', 'استمرارية الخدمة السحابية'),
    },
    {
      icon: FaCloud,
      target: null as number | null,
      decimals: 0,
      suffix: '',
      textValue: 'KSA',
      label: t('Sovereign Cloud Hosting', 'استضافة سحابية داخل المملكة'),
    },
  ];

  const pillars = [
    {
      icon: FaFileInvoice,
      title: t('ZATCA FATOORA Native', 'متكامل مع فاتورة الزكاة'),
      desc: t(
        'Built from day one around UBL 2.1 XML, ECDSA cryptographic stamps, PIH hash chaining, and real-time B2B clearance & B2C reporting.',
        'مصمم من اليوم الأول حول معايير XML UBL 2.1 والتوقيع الرقمي ECDSA وسلاسل التجزئة والربط المباشر مع هيئة الزكاة.'
      ),
    },
    {
      icon: FaScaleBalanced,
      title: t('SOCPA Double-Entry Core', 'نظام قيد مزدوج وفق SOCPA'),
      desc: t(
        'Every invoice, purchase bill, expense, and bank transaction posts automatically to an immutable SOCPA-aligned Chart of Accounts.',
        'كل فاتورة ومشتريات ومصروف ومعاملة بنكية تُرحّل تلقائياً إلى دليل حسابات متوافق مع معايير SOCPA.'
      ),
    },
    {
      icon: FaGlobe,
      title: t('Bilingual Arabic & English', 'ثنائي اللغة عربي وإنجليزي'),
      desc: t(
        'Seamless RTL Arabic and LTR English experience across dashboards, invoices, VAT returns, and financial statements.',
        'تجربة سلسة باللغتين العربية والإنجليزية في لوحات التحكم والفواتير وإقرارات الضريبة والتقارير المالية.'
      ),
    },
    {
      icon: FaChartLine,
      title: t('Built for Vision 2030 Growth', 'مصمم لنمو رؤية 2030'),
      desc: t(
        'Multi-branch, multi-user, and role-based permissions designed to scale effortlessly from startups to Saudi enterprises.',
        'إدارة متعددة الفروع والمستخدمين وصلاحيات دقيقة تتوسع بسلاسة من الشركات الناشئة إلى المؤسسات الكبرى.'
      ),
    },
  ];

  const riyadhHighlights = [
    t('Native Bilingual Experience (Arabic & English)', 'تجربة ثنائية اللغة أصلية (عربي وإنجليزي)'),
    t('Hosted on Saudi Cloud Infrastructure (Data Sovereignty)', 'استضافة سحابية داخل المملكة لضمان سيادة البيانات'),
    t('Direct ZATCA Phase 2 Portal Synchronization', 'ربط مباشر وفوري مع منصة فاتورة المرحلة الثانية'),
    t('Aligned with Saudi Vision 2030 digital transformation goals', 'متوافق مع مستهدفات التحول الرقمي لرؤية السعودية 2030'),
  ];

  const scrollToStory = () => {
    const el = document.getElementById('our-story');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <PublicLayout>
      {/* 1. MODERN ABOUT HERO SECTION */}
      <section className="relative -mt-[72px] pt-[72px] overflow-hidden section-bg-1">
        <div className="pointer-events-none absolute -top-24 right-0 h-[440px] w-[500px] rounded-full bg-emerald-100/35 blur-[130px]" />
        <div className="pointer-events-none absolute -bottom-24 left-0 h-[340px] w-[380px] rounded-full bg-slate-200/25 blur-[110px]" />

        <div className="relative z-10 mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10 pt-12 lg:pt-16 pb-24 lg:pb-28">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-10">
            {/* Left Column: Heading, Subtitle, Dual CTAs */}
            <div className="lg:col-span-6">
              <motion.h1
                initial="hidden"
                animate="visible"
                custom={0}
                variants={fadeUp}
                className={
                  isRtl
                    ? 'text-[clamp(1.8rem,2.9vw,2.6rem)] font-extrabold leading-[1.3] text-[#0b1320]'
                    : 'text-[clamp(1.85rem,2.9vw,2.65rem)] font-extrabold leading-[1.18] tracking-[-0.02em] text-[#0b1320]'
                }
              >
                {t('Modern Cloud Accounting', 'محاسبة سحابية حديثة')}
                <br />
                <span className="text-[#027C45]">
                  {t('Engineered for Saudi Arabia', 'مصممة للمملكة العربية السعودية')}
                </span>
              </motion.h1>

              <motion.p
                initial="hidden"
                animate="visible"
                custom={1}
                variants={fadeUp}
                className="mt-4 max-w-[480px] text-sm sm:text-[15.5px] font-normal leading-[1.72] text-slate-600"
              >
                {t(
                  'KB Daftar empowers Saudi businesses to replace fragmented spreadsheets and legacy ERPs with one unified, ZATCA Phase 2 compliant financial operating system.',
                  'تمكّن منصة KB Daftar الشركات السعودية من استبدال الجداول المتفرقة والأنظمة التقليدية بنظام مالي سحابي موحد ومتوافق مع المرحلة الثانية من الفوترة الإلكترونية.'
                )}
              </motion.p>

              <motion.div
                initial="hidden"
                animate="visible"
                custom={2}
                variants={fadeUp}
                className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
              >
                <Link
                  href="/sign-up"
                  className="group relative overflow-hidden inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#027C45] hover:bg-[#02693a] px-7 py-3.5 text-sm font-bold !text-white hover:!text-white shadow-[0_12px_26px_-6px_rgba(2,124,69,0.45)] hover:shadow-[0_16px_32px_-6px_rgba(2,124,69,0.55)] hover:-translate-y-0.5 transition-all duration-300 cursor-pointer"
                >
                  <span className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/30 to-transparent" />
                  <span className="relative z-10 text-white">{t('Start Free Account', 'ابدأ حسابك المجاني')}</span>
                  <ArrowIcon size={14} className="relative z-10 text-white transition-transform duration-300 group-hover:translate-x-1" />
                </Link>

                <button
                  type="button"
                  onClick={scrollToStory}
                  className="group inline-flex items-center justify-center gap-2.5 rounded-xl border border-slate-200/90 bg-white hover:border-[#027C45]/40 hover:text-[#027C45] px-6 py-3.5 text-sm font-bold text-[#0b1320] shadow-[0_8px_20px_-10px_rgba(11,19,32,0.12)] hover:shadow-[0_12px_26px_-10px_rgba(2,124,69,0.18)] hover:-translate-y-0.5 transition-all duration-300 cursor-pointer"
                >
                  <FaPlay size={11} className="text-[#0b1320] transition-colors duration-200 group-hover:text-[#027C45]" />
                  <span>{t('Watch Our Story', 'اكتشف قصتنا')}</span>
                </button>
              </motion.div>
            </div>

            {/* Right Column: Framed Riyadh Team Photo + Floating Badges */}
            <div className="relative lg:col-span-6 px-2 sm:px-6 lg:px-4">
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
                className="relative max-w-[520px] mx-auto"
              >
                {/* Main Framed Team Image */}
                <div className="group overflow-hidden rounded-[24px] border-[6px] border-white bg-white shadow-[0_26px_64px_-18px_rgba(11,19,32,0.22)] transition-all duration-300 hover:shadow-[0_32px_72px_-16px_rgba(2,124,69,0.24)] cursor-pointer">
                  <img
                    src="/images/about-hero-team.webp"
                    alt={t('Saudi finance team collaborating in Riyadh office', 'فريق مالي سعودي يعمل في مكتب بالرياض')}
                    className="w-full h-auto object-cover select-none transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>

                {/* Top-Right Floating SAR 125,000 Badge */}
                <motion.div
                  initial={{ opacity: 0, x: isRtl ? -26 : 26, y: -10 }}
                  animate={{ opacity: 1, x: 0, y: 0 }}
                  transition={{ duration: 0.7, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  className={`absolute ${isRtl ? '-left-3 sm:-left-6' : '-right-3 sm:-right-6'} top-[10%] z-20 w-[38%] sm:w-[34%] max-w-[195px]`}
                >
                  <div className="animate-float-slow cursor-pointer transition-transform duration-300 hover:scale-105">
                    <img
                      src="/images/about-badge-sar.webp"
                      alt={t('SAR 125,000 growth metric', 'نمو 125,000 ريال سعودي')}
                      className="w-full h-auto select-none drop-shadow-[0_14px_26px_rgba(11,19,32,0.14)]"
                    />
                  </div>
                </motion.div>

                {/* Bottom-Left Floating ZATCA Phase 2 Active Badge */}
                <motion.div
                  initial={{ opacity: 0, x: isRtl ? 26 : -26, y: 12 }}
                  animate={{ opacity: 1, x: 0, y: 0 }}
                  transition={{ duration: 0.7, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  className={`absolute ${isRtl ? '-right-3 sm:-right-6' : '-left-3 sm:-left-6'} bottom-[8%] z-20 w-[44%] sm:w-[38%] max-w-[210px]`}
                >
                  <div className="animate-float-gentle cursor-pointer transition-transform duration-300 hover:scale-105">
                    <img
                      src="/images/about-badge-zatca.webp"
                      alt={t('ZATCA Phase 2 Active badge', 'شارة تفعيل المرحلة الثانية لهيئة الزكاة')}
                      className="w-full h-auto select-none drop-shadow-[0_14px_26px_rgba(11,19,32,0.14)]"
                    />
                  </div>
                </motion.div>
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. OVERLAPPING DARK FOREST-NAVY STATS BAR (STRADDLES HERO & MISSION) */}
      <div className="relative z-20 -mt-14 lg:-mt-16 -mb-14 lg:-mb-16">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10">
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: false, amount: 0.25 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="relative overflow-hidden rounded-[22px] border border-slate-800/80 bg-gradient-to-br from-[#0b1926] via-[#0e2625] to-[#0a2f24] px-6 py-6 sm:px-8 sm:py-7 shadow-[0_24px_56px_-16px_rgba(11,25,38,0.42)]"
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#34d399]/60 to-transparent" />
            <div className="pointer-events-none absolute -top-24 left-1/3 h-48 w-48 rounded-full bg-[#027C45]/20 blur-3xl" />

            <div className="relative z-10 grid grid-cols-2 md:grid-cols-4 gap-5 md:gap-0 md:divide-x md:divide-white/10">
              {stats.map((s, idx) => {
                const Icon = s.icon;
                return (
                  <motion.div
                    key={s.label}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: false, amount: 0.25 }}
                    transition={{ duration: 0.5, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                    className="group flex flex-col items-center text-center px-3 cursor-pointer"
                  >
                    <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-lg bg-white/8 text-[#34d399] ring-1 ring-white/10 transition-all duration-300 group-hover:bg-[#027C45] group-hover:text-white group-hover:scale-110">
                      <Icon size={17} />
                    </div>
                    <div className="text-xl sm:text-2xl font-black tracking-tight text-white transition-colors duration-200 group-hover:text-[#34d399]">
                      {s.target !== null ? (
                        <StatCounter target={s.target} decimals={s.decimals} suffix={s.suffix} />
                      ) : (
                        s.textValue
                      )}
                    </div>
                    <div className="mt-1 text-[11.5px] sm:text-xs font-medium text-slate-300">
                      {s.label}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        </div>
      </div>

      {/* 3. MISSION & PILLARS — WHY LEADING SAUDI TEAMS CHOOSE KB DAFTAR */}
      <section id="our-story" className="relative overflow-hidden pt-28 lg:pt-32 pb-12 lg:pb-16 bg-white border-b border-slate-200/70">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: false, amount: 0.25 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="text-center max-w-2xl mx-auto mb-8"
          >
            <h2 className="text-2xl sm:text-3xl lg:text-[2.15rem] font-extrabold tracking-tight text-[#0b1320]">
              {t('Why Leading Saudi Teams Choose', 'لماذا تختار الشركات السعودية')}{' '}
              <span className="text-[#027C45] whitespace-nowrap">{t('KB Daftar', 'KB Daftar')}</span>
            </h2>
            <p className="mt-2.5 text-sm sm:text-[15px] text-slate-600 leading-relaxed">
              {t(
                'Purpose-built compliance, audit-ready books, and effortless usability in one platform.',
                'امتثال ضريبي مدمج، دفاتر جاهزة للتدقيق، وسهولة استخدام فائقة في منصة واحدة.'
              )}
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {pillars.map((item, idx) => {
              const Icon = item.icon;
              const isLeftColumn = idx % 2 === 0;
              return (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, x: isLeftColumn ? -56 : 56 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: false, amount: 0.2 }}
                  transition={{
                    duration: 0.65,
                    delay: Math.floor(idx / 2) * 0.14,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="group relative flex items-start gap-4 overflow-hidden rounded-2xl border border-slate-200/85 bg-white/95 backdrop-blur-xs p-5 sm:p-6 shadow-[0_10px_28px_-14px_rgba(11,19,32,0.08)] hover:shadow-[0_18px_40px_-14px_rgba(2,124,69,0.16)] hover:border-[#027C45]/35 hover:-translate-y-1 transition-all duration-300 cursor-pointer"
                >
                  <span className="pointer-events-none absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-gradient-to-r from-[#027C45] to-[#34d399] transition-transform duration-300 group-hover:scale-x-100" />
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#027C45]/10 text-[#027C45] transition-all duration-300 group-hover:bg-[#027C45] group-hover:text-white group-hover:scale-105 group-hover:shadow-[0_8px_18px_-4px_rgba(2,124,69,0.45)]">
                    <Icon size={19} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-[17px] font-extrabold text-[#0b1320] transition-colors duration-200 group-hover:text-[#027C45]">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-[13.5px] text-slate-600 leading-relaxed">{item.desc}</p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. ENGINEERED LOCALLY IN RIYADH */}
      <section className="py-12 lg:py-16 section-bg-3 border-b border-slate-200/70">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-10">
            {/* Left Column: Riyadh Skyline Photo + Floating Riyadh HQ Card */}
            <motion.div
              initial={{ opacity: 0, x: isRtl ? 28 : -28 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: false, amount: 0.25 }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              className="relative lg:col-span-6"
            >
              <div className="group relative max-w-[540px] mx-auto overflow-hidden rounded-[22px] border border-slate-200/80 bg-white shadow-[0_20px_48px_-18px_rgba(11,19,32,0.18)] transition-all duration-300 hover:shadow-[0_26px_56px_-18px_rgba(2,124,69,0.22)] cursor-pointer">
                <img
                  src="/images/about-riyadh-skyline.webp"
                  alt={t('Riyadh Kingdom Centre skyline — KB Daftar HQ', 'أفق مدينة الرياض وبرج المملكة — المقر الرئيسي لدفتر كي بي')}
                  className="w-full h-auto object-cover select-none transition-transform duration-500 group-hover:scale-[1.03]"
                />

                {/* Floating Riyadh HQ Overlay Card */}
                <div
                  className={`animate-float-gentle absolute top-3.5 ${isRtl ? 'left-3.5' : 'right-3.5'} z-10 flex items-center gap-2.5 rounded-xl border border-white/70 bg-white/92 backdrop-blur-md px-3.5 py-2.5 shadow-[0_12px_28px_-10px_rgba(11,19,32,0.2)]`}
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#027C45]/12 text-[#027C45]">
                    <FaLocationDot size={14} />
                  </div>
                  <div className="leading-tight">
                    <div className="text-xs font-extrabold text-[#0b1320]">
                      {t('Riyadh HQ', 'المقر الرئيسي بالرياض')}
                    </div>
                    <div className="text-[10.5px] font-medium text-slate-500">
                      {t('Saudi Cloud Infrastructure', 'بنية سحابية سعودية')}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Right Column: Built for the Kingdom Copy + Checklist */}
            <motion.div
              initial={{ opacity: 0, x: isRtl ? -28 : 28 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: false, amount: 0.25 }}
              transition={{ duration: 0.7, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 space-y-4"
            >
              <div className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#027C45]">
                {t('Built for the Kingdom', 'مصمم خصيصاً للمملكة')}
              </div>

              <h2 className="text-2xl sm:text-3xl lg:text-[2.2rem] font-extrabold tracking-tight text-[#0b1320] leading-[1.18]">
                {t('Engineered Locally in', 'مُطوّر محلياً في')}{' '}
                <span className="text-[#027C45]">{t('Riyadh', 'الرياض')}</span>
              </h2>

              <ul className="space-y-2.5 pt-1">
                {riyadhHighlights.map((point, idx) => (
                  <motion.li
                    key={idx}
                    initial={{ opacity: 0, x: isRtl ? -16 : 16 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: false, amount: 0.25 }}
                    transition={{ duration: 0.45, delay: 0.12 + idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                    className="group flex items-center gap-3 rounded-xl border border-transparent bg-white/70 px-3.5 py-2.5 shadow-2xs transition-all duration-200 hover:border-[#027C45]/25 hover:bg-white hover:shadow-sm cursor-pointer"
                  >
                    <FaCircleCheck size={16} className="text-[#027C45] shrink-0 transition-transform duration-200 group-hover:scale-110" />
                    <span className="text-sm font-semibold text-[#0b1320]">
                      {point}
                    </span>
                  </motion.li>
                ))}
              </ul>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 5. BOTTOM CTA BANNER */}
      <section className="py-12 lg:py-16 section-bg-5">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: false, amount: 0.2 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="relative overflow-hidden rounded-[22px] border border-slate-800/80 bg-gradient-to-br from-[#0b1926] via-[#0e2625] to-[#0a2f24] px-6 py-8 sm:px-10 sm:py-10 text-center text-white shadow-[0_22px_54px_-18px_rgba(11,25,38,0.42)]"
          >
            <div className="pointer-events-none absolute -top-20 left-1/4 h-52 w-52 rounded-full bg-[#027C45]/20 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-20 right-1/4 h-52 w-52 rounded-full bg-[#34d399]/15 blur-3xl" />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#34d399]/60 to-transparent" />

            <h2 className="relative z-10 text-2xl sm:text-3xl font-extrabold tracking-tight leading-[1.18]">
              {t('Ready to Modernize', 'هل أنت مستعد لتطوير')}{' '}
              <span className="text-[#34d399]">{t('Your Accounting?', 'محاسبة شركتك؟')}</span>
            </h2>

            <p className="relative z-10 mx-auto mt-2.5 max-w-lg text-sm text-slate-300 leading-relaxed">
              {t(
                'Launch your ZATCA Phase 2 compliant workspace in minutes — no credit card required.',
                'أطلق مساحة عملك المتوافقة مع هيئة الزكاة في دقائق — بدون بطاقة ائتمان.'
              )}
            </p>

            <div className="relative z-10 mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/sign-up"
                className="group relative overflow-hidden w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#027C45] hover:bg-[#028c4e] !text-white hover:!text-white ring-1 ring-emerald-400/35 font-bold text-sm px-6 py-3 shadow-[0_12px_28px_-6px_rgba(2,124,69,0.6)] hover:-translate-y-0.5 transition-all duration-300 cursor-pointer"
              >
                <span className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/30 to-transparent" />
                <span className="relative z-10 text-white">{t('Start Free Account', 'ابدأ حسابك المجاني')}</span>
                <ArrowIcon size={14} className="relative z-10 text-white transition-transform duration-200 group-hover:translate-x-1" />
              </Link>

              <Link
                href="/contact"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 hover:border-white/35 !text-white hover:!text-white font-bold text-sm px-6 py-3 hover:-translate-y-0.5 transition-all duration-300 cursor-pointer"
              >
                <FaUsers size={14} className="text-white" />
                <span className="text-white">{t('Talk to Our Team', 'تواصل مع فريقنا')}</span>
              </Link>
            </div>

            <div className="relative z-10 mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <FaCircleCheck size={13} className="text-[#34d399]" /> {t('Instant Setup', 'إعداد فوري')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <FaCircleCheck size={13} className="text-[#34d399]" /> {t('15% VAT Automated', 'ضريبة 15% آلية')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <FaCircleCheck size={13} className="text-[#34d399]" /> {t('Saudi Data Sovereignty', 'سيادة البيانات السعودية')}
              </span>
            </div>
          </motion.div>
        </div>
      </section>
    </PublicLayout>
  );
}
