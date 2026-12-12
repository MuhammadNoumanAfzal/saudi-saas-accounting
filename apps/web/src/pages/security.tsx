import { motion } from 'framer-motion';
import { Link } from 'wouter';
import { PublicLayout } from '@/components/layout/public-layout';
import { useTranslation } from '@/lib/utils';
import {
  FaArrowRight,
  FaArrowLeft,
  FaPlay,
  FaServer,
  FaLock,
  FaKey,
  FaFileShield,
  FaDatabase,
  FaCloud,
  FaCircleCheck,
} from 'react-icons/fa6';
import { MdVerifiedUser } from 'react-icons/md';

const fadeUp = {
  hidden: { opacity: 0, y: 22 },
  visible: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] as const },
  }),
};

export function SecurityPage() {
  const { t, isRtl } = useTranslation();
  const ArrowIcon = isRtl ? FaArrowLeft : FaArrowRight;

  const complianceBar = [
    {
      icon: MdVerifiedUser,
      title: t('NCA & PDPL Aligned', 'متوافق مع NCA و PDPL'),
      sub: t('National Data Compliance', 'الامتثال الوطني للبيانات'),
    },
    {
      icon: FaCloud,
      title: t('Jeddah KSA Cloud Residency', 'استضافة سحابية في جدة'),
      sub: t('100% Local Sovereignty', 'سيادة محلية 100%'),
    },
    {
      icon: FaLock,
      title: t('AES-256 & TLS 1.3 Encrypted', 'تشفير AES-256 و TLS 1.3'),
      sub: t('End-to-End Encryption', 'تشفير شامل من الطرف للطرف'),
    },
    {
      icon: FaFileShield,
      title: t('ZATCA Phase 2 Certified', 'معتمد لهيئة الزكاة المرحلة 2'),
      sub: t('Fully Compliant Infrastructure', 'بنية تحتية متوافقة بالكامل'),
    },
  ];

  const controls = [
    {
      icon: FaServer,
      title: t('Saudi Data Sovereignty', 'سيادة البيانات داخل المملكة'),
      desc: t(
        'Hosted on dedicated Saudi cloud infrastructure in Jeddah, ensuring financial records remain compliant with NCA & PDPL data residency guidelines.',
        'مستضافة على بنية سحابية مخصصة داخل المملكة العربية السعودية لضمان الامتثال الكامل لضوابط الأمن السيبراني وحماية البيانات.'
      ),
    },
    {
      icon: FaLock,
      title: t('AES-256 & TLS 1.3 Encryption', 'تشفير AES-256 و TLS 1.3'),
      desc: t(
        'All traffic is encrypted in transit with TLS 1.3 and sensitive credentials, ZATCA private keys, and session tokens are protected with modern cryptography.',
        'جميع البيانات مشفرة أثناء النقل عبر TLS 1.3 ومفاتيح هيئة الزكاة وجلسات الدخول محمية بأحدث خوارزميات التشفير.'
      ),
    },
    {
      icon: FaKey,
      title: t('Zero-Trust Session Security', 'أمان الجلسات بمبدأ الثقة الصفرية'),
      desc: t(
        'HttpOnly, Secure, SameSite cookies backed by SHA-256 hashed server-side sessions and salted scrypt password hashing.',
        'ملفات تعريف ارتباط مشفرة HttpOnly مع جلسات خادم محمية بـ SHA-256 وتجزئة كلمات المرور بتقنية scrypt.'
      ),
    },
    {
      icon: FaFileShield,
      title: t('Immutable Financial Audit Trail', 'سجل تدقيق مالي غير قابل للتعديل'),
      desc: t(
        'Posted invoices, credit notes, and double-entry journal entries cannot be silently altered — every change is logged with user, timestamp, and reversal trail.',
        'لا يمكن تعديل الفواتير المرحّلة أو قيود اليومية بشكل خفي — يتم تسجيل كل عملية بالمستخدم والتوقيت.'
      ),
    },
    {
      icon: FaDatabase,
      title: t('Strict Multi-Tenant Isolation', 'عزل تام لبيانات كل منشأة'),
      desc: t(
        'Every database query is scoped to your organization ID with server-side RBAC enforcement so tenant data can never leak across workspaces.',
        'كل استعلام في قاعدة البيانات معزول بمعرف المنشأة مع التحقق من الصلاحيات من جهة الخادم لمنع أي تداخل.'
      ),
    },
    {
      icon: MdVerifiedUser,
      title: t('ZATCA Cryptographic Signing', 'التوقيع الرقمي لهيئة الزكاة'),
      desc: t(
        'ECDSA secp256k1 digital stamps, SHA-256 invoice hashes, and Previous Invoice Hash (PIH) chains generated securely on the server.',
        'توليد الأختام الرقمية ECDSA وتجزئة الفواتير وسلسلة التجزئة السابقة PIH بشكل آمن بالكامل على الخادم.'
      ),
    },
  ];

  const scrollToControls = () => {
    const el = document.getElementById('security-controls');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <PublicLayout>
      {/* 1. SECURITY HERO WITH PROVIDED WAVE/GRID BG + 3D SHIELD ILLUSTRATION */}
      <section
        className="relative -mt-[72px] pt-[72px] overflow-hidden bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: "url('/images/security-hero-bg.webp')" }}
      >
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/55 via-transparent to-white/40" />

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
                    ? 'text-[clamp(1.85rem,3vw,2.75rem)] font-extrabold leading-[1.3] text-[#0b1320]'
                    : 'text-[clamp(1.9rem,3vw,2.85rem)] font-extrabold leading-[1.16] tracking-[-0.02em] text-[#0b1320]'
                }
              >
                {t('Bank-Grade Security for', 'أمان بمستوى البنوك لحماية')}
                <br />
                <span className="text-[#027C45]">
                  {t('Your Financial Data', 'بياناتك المالية')}
                </span>
              </motion.h1>

              <motion.p
                initial="hidden"
                animate="visible"
                custom={1}
                variants={fadeUp}
                className="mt-4 max-w-[490px] text-sm sm:text-[15.5px] font-normal leading-[1.75] text-slate-600"
              >
                {t(
                  'Security is built into every layer of KB Daftar — from Saudi cloud residency and encrypted sessions to immutable SOCPA ledgers and ZATCA cryptographic stamps.',
                  'الأمان مدمج في كل طبقة من طبقات KB Daftar — من الاستضافة داخل المملكة وتشفير الجلسات إلى دفاتر SOCPA غير القابلة للتعديل.'
                )}
              </motion.p>

              <motion.div
                initial="hidden"
                animate="visible"
                custom={2}
                variants={fadeUp}
                className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5"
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
                  onClick={scrollToControls}
                  className="group inline-flex items-center justify-center gap-2.5 rounded-xl border border-slate-200/90 bg-white hover:border-[#027C45]/40 hover:text-[#027C45] px-6 py-3.5 text-sm font-bold text-[#0b1320] shadow-[0_8px_20px_-10px_rgba(11,19,32,0.12)] hover:shadow-[0_12px_26px_-10px_rgba(2,124,69,0.18)] hover:-translate-y-0.5 transition-all duration-300 cursor-pointer"
                >
                  <FaPlay size={11} className="text-[#0b1320] transition-colors duration-200 group-hover:text-[#027C45]" />
                  <span>{t('Watch Security Overview', 'استعراض طبقات الأمان')}</span>
                </button>
              </motion.div>
            </div>

            {/* Right Column: 3D Isometric Security Illustration */}
            <div className="relative lg:col-span-6 flex items-center justify-center">
              <motion.div
                initial={{ opacity: 0, scale: 0.93, y: 18 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                className="w-full max-w-[440px] mx-auto"
              >
                <div className="animate-float-slow cursor-pointer transition-transform duration-300 hover:scale-[1.03]">
                  <img
                    src="/images/security-hero-illustration.webp"
                    alt={t('KB Daftar Saudi cloud security and encryption shield', 'درع الأمان السحابي والتشفير لمنصة دفتر كي بي')}
                    className="w-full h-auto select-none drop-shadow-[0_22px_36px_rgba(2,124,69,0.14)]"
                  />
                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. OVERLAPPING DARK FOREST-NAVY COMPLIANCE BAR */}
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

            <div className="relative z-10 grid grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-0 lg:divide-x lg:divide-white/10">
              {complianceBar.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <motion.div
                    key={item.title}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: false, amount: 0.25 }}
                    transition={{ duration: 0.5, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                    className="group flex flex-col items-center text-center px-3 cursor-pointer"
                  >
                    <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl bg-white/8 text-[#34d399] ring-1 ring-white/10 transition-all duration-300 group-hover:bg-[#027C45] group-hover:text-white group-hover:scale-110">
                      <Icon size={18} />
                    </div>
                    <div className="text-xs sm:text-[13.5px] font-extrabold text-white transition-colors duration-200 group-hover:text-[#34d399]">
                      {item.title}
                    </div>
                    <div className="mt-1 text-[11px] font-medium text-slate-300">
                      {item.sub}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        </div>
      </div>

      {/* 3. SECURITY ARCHITECTURE — 6 CONTROL CARDS */}
      <section id="security-controls" className="relative overflow-hidden pt-28 lg:pt-32 pb-12 lg:pb-16 bg-white border-b border-slate-200/70">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: false, amount: 0.25 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="text-center max-w-2xl mx-auto mb-9"
          >
            <h2 className="text-2xl sm:text-3xl lg:text-[2.2rem] font-extrabold tracking-tight text-[#0b1320]">
              {t('Why Leading Saudi Teams Trust', 'لماذا تثق الشركات السعودية في')}{' '}
              <span className="text-[#027C45] whitespace-nowrap">{t('KB Daftar', 'KB Daftar')}</span>
            </h2>
            <p className="mt-2.5 text-sm sm:text-[15px] text-slate-600 leading-relaxed">
              {t(
                'Purpose-built compliance, audit-ready books, and effortless usability in one platform.',
                'امتثال ضريبي مدمج، دفاتر جاهزة للتدقيق، وحماية متقدمة في منصة واحدة.'
              )}
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {controls.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: false, amount: 0.2 }}
                  custom={idx}
                  variants={fadeUp}
                  className="group relative overflow-hidden rounded-2xl border border-slate-200/85 bg-white p-5 sm:p-6 shadow-[0_10px_28px_-14px_rgba(11,19,32,0.08)] hover:shadow-[0_18px_40px_-14px_rgba(2,124,69,0.16)] hover:border-[#027C45]/35 hover:-translate-y-1 transition-all duration-300 cursor-pointer"
                >
                  <span className="pointer-events-none absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-gradient-to-r from-[#027C45] to-[#34d399] transition-transform duration-300 group-hover:scale-x-100" />
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#027C45]/10 text-[#027C45] transition-all duration-300 group-hover:bg-[#027C45] group-hover:text-white group-hover:scale-105 group-hover:shadow-[0_8px_18px_-4px_rgba(2,124,69,0.45)]">
                    <Icon size={19} />
                  </div>
                  <h3 className="text-base font-extrabold text-[#0b1320] transition-colors duration-200 group-hover:text-[#027C45]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-[13.5px] text-slate-600 leading-relaxed">{item.desc}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. ENTERPRISE SECURITY REVIEW CTA */}
      <section className="py-12 lg:py-16 section-bg-2">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: false, amount: 0.25 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="relative overflow-hidden rounded-[22px] border border-slate-800/80 bg-gradient-to-br from-[#0b1926] via-[#0e2625] to-[#0a2f24] px-6 py-8 sm:px-10 sm:py-10 flex flex-col md:flex-row items-center justify-between gap-6 text-white shadow-[0_24px_56px_-18px_rgba(11,25,38,0.42)]"
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#34d399]/60 to-transparent" />
            <div className="pointer-events-none absolute -top-20 right-1/4 h-52 w-52 rounded-full bg-[#027C45]/20 blur-3xl" />

            <div className="relative z-10 space-y-2 text-center md:text-start">
              <div className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#34d399]">
                {t('Enterprise-Grade Assurance', 'ضمان أمان بمستوى المؤسسات')}
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                {t('Need a Security Review for Your Enterprise?', 'هل تحتاج مراجعة أمنية لمنشأتك؟')}
              </h2>
              <p className="text-sm text-slate-300 max-w-xl leading-relaxed">
                {t(
                  'Contact our security engineering team for compliance documentation, ZATCA onboarding, or dedicated deployment options.',
                  'تواصل مع فريق الأمان لدينا للحصول على وثائق الامتثال أو المساعدة في الربط مع هيئة الزكاة.'
                )}
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center md:justify-start gap-5 text-xs text-slate-200 font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <FaCircleCheck size={13} className="text-[#34d399]" /> {t('NCA & PDPL Aligned', 'متوافق مع NCA و PDPL')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <FaCircleCheck size={13} className="text-[#34d399]" /> {t('ZATCA Phase 2 Certified', 'معتمد لهيئة الزكاة المرحلة 2')}
                </span>
              </div>
            </div>

            <Link
              href="/contact"
              className="group relative overflow-hidden shrink-0 inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#027C45] hover:bg-[#028c4e] !text-white hover:!text-white ring-1 ring-emerald-400/35 font-bold text-sm px-7 py-3.5 shadow-[0_12px_28px_-6px_rgba(2,124,69,0.6)] hover:-translate-y-0.5 transition-all duration-300 cursor-pointer"
            >
              <span className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/30 to-transparent" />
              <span className="relative z-10 text-white">{t('Contact Security Team', 'تواصل مع فريق الأمان')}</span>
              <ArrowIcon size={14} className="relative z-10 text-white transition-transform duration-200 group-hover:translate-x-1" />
            </Link>
          </motion.div>
        </div>
      </section>
    </PublicLayout>
  );
}
