import { motion } from 'framer-motion';
import { Link } from 'wouter';
import { PublicLayout } from '@/components/layout/public-layout';
import { useTranslation } from '@/lib/utils';
import {
  ShieldCheck,
  Building2,
  Award,
  Globe2,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Layers,
  Users,
  TrendingUp,
} from 'lucide-react';

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] as const },
  }),
};

export function AboutPage() {
  const { t, isRtl } = useTranslation();
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  const stats = [
    { value: '100%', label: t('ZATCA Phase 1 & 2 Ready', 'متوافق 100% مع المرحلة 1 و 2') },
    { value: '15%', label: t('Automated Saudi VAT', 'ضريبة القيمة المضافة الآلية') },
    { value: '99.9%', label: t('Cloud Uptime SLA', 'استمرارية الخدمة السحابية') },
    { value: 'KSA', label: t('Sovereign Cloud Hosting', 'استضافة سحابية داخل المملكة') },
  ];

  const pillars = [
    {
      icon: ShieldCheck,
      title: t('ZATCA FATOORA Native', 'متكامل مع فاتورة الزكاة'),
      desc: t(
        'Built from day one around UBL 2.1 XML, ECDSA cryptographic stamps, PIH hash chaining, and real-time B2B clearance & B2C reporting.',
        'مصمم من اليوم الأول حول معايير XML UBL 2.1 والتوقيع الرقمي ECDSA وسلاسل التجزئة والربط المباشر مع هيئة الزكاة.'
      ),
    },
    {
      icon: Layers,
      title: t('SOCPA Double-Entry Core', 'نظام قيد مزدوج وفق SOCPA'),
      desc: t(
        'Every invoice, purchase bill, expense, and bank transaction posts automatically to an immutable SOCPA-aligned Chart of Accounts.',
        'كل فاتورة ومشتريات ومصروف ومعاملة بنكية تُرحّل تلقائياً إلى دليل حسابات متوافق مع معايير SOCPA.'
      ),
    },
    {
      icon: Globe2,
      title: t('Bilingual Arabic & English', 'ثنائي اللغة عربي وإنجليزي'),
      desc: t(
        'Seamless RTL Arabic and LTR English experience across dashboards, invoices, VAT returns, and financial statements.',
        'تجربة سلسة باللغتين العربية والإنجليزية في لوحات التحكم والفواتير وإقرارات الضريبة والتقارير المالية.'
      ),
    },
    {
      icon: TrendingUp,
      title: t('Built for Vision 2030 Growth', 'مصمم لنمو رؤية 2030'),
      desc: t(
        'Multi-branch, multi-user, and role-based permissions designed to scale effortlessly from startups to Saudi enterprises.',
        'إدارة متعددة الفروع والمستخدمين وصلاحيات دقيقة تتوسع بسلاسة من الشركات الناشئة إلى المؤسسات الكبرى.'
      ),
    },
  ];

  return (
    <PublicLayout>
      {/* Hero Banner */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#f3fbf7] via-white to-white pt-14 pb-16 sm:pt-20 sm:pb-24">
        <div className="pointer-events-none absolute -top-24 right-0 h-80 w-80 rounded-full bg-emerald-200/35 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-0 h-72 w-72 rounded-full bg-teal-100/40 blur-3xl" />

        <div className="relative mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-10 text-center">
          <motion.div
            initial="hidden"
            animate="visible"
            variants={fadeUp}
            className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/90 px-4 py-1.5 text-xs font-bold text-[#027C45] mb-6"
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>{t('About KB Daftar', 'عن منصة KB Daftar')}</span>
          </motion.div>

          <motion.h1
            initial="hidden"
            animate="visible"
            custom={1}
            variants={fadeUp}
            className="mx-auto max-w-3xl text-3xl sm:text-5xl font-extrabold tracking-tight text-[#0f1f2e] leading-[1.15]"
          >
            {t('Modern Cloud Accounting ', 'محاسبة سحابية حديثة ')}
            <span className="text-[#027C45]">
              {t('Engineered for Saudi Arabia', 'مصممة خصيصاً للمملكة العربية السعودية')}
            </span>
          </motion.h1>

          <motion.p
            initial="hidden"
            animate="visible"
            custom={2}
            variants={fadeUp}
            className="mx-auto mt-5 max-w-2xl text-base sm:text-lg text-slate-600 leading-relaxed"
          >
            {t(
              'KB Daftar empowers Saudi businesses to replace fragmented spreadsheets and legacy ERPs with one unified, ZATCA Phase 2 compliant financial operating system.',
              'تمكّن منصة KB Daftar الشركات السعودية من استبدال الجداول المتفرقة والأنظمة التقليدية بنظام مالي سحابي موحد ومتوافق مع المرحلة الثانية من الفوترة الإلكترونية.'
            )}
          </motion.p>

          {/* Stats Strip */}
          <motion.div
            initial="hidden"
            animate="visible"
            custom={3}
            variants={fadeUp}
            className="mt-12 grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6"
          >
            {stats.map((s) => (
              <div
                key={s.label}
                className="rounded-2xl border border-emerald-900/10 bg-white/90 p-5 sm:p-6 shadow-sm hover:shadow-md hover:border-emerald-500/30 transition-all"
              >
                <div className="text-2xl sm:text-3xl font-black text-[#027C45]">{s.value}</div>
                <div className="mt-1 text-xs sm:text-sm font-semibold text-slate-600">{s.label}</div>
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Mission & Pillars */}
      <section className="py-14 sm:py-20 bg-slate-50/70 border-y border-slate-100">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-10">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0f1f2e]">
              {t('Why Leading Saudi Teams Choose KB Daftar', 'لماذا تختار الشركات السعودية KB Daftar')}
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600">
              {t(
                'Purpose-built compliance, audit-ready books, and effortless usability in one platform.',
                'امتثال ضريبي مدمج، دفاتر جاهزة للتدقيق، وسهولة استخدام فائقة في منصة واحدة.'
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {pillars.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true, amount: 0.2 }}
                  custom={idx}
                  variants={fadeUp}
                  className="group rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-7 shadow-xs hover:shadow-lg hover:border-[#027C45]/30 transition-all"
                >
                  <div className="w-12 h-12 rounded-xl bg-emerald-50 text-[#027C45] flex items-center justify-center mb-4 group-hover:bg-[#027C45] group-hover:text-white transition-colors">
                    <Icon className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-bold text-[#0f1f2e]">{item.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="py-14 sm:py-20 bg-white">
        <div className="mx-auto max-w-[1100px] px-4 sm:px-6 lg:px-10">
          <div className="rounded-3xl bg-gradient-to-br from-[#06241c] via-[#0a3629] to-[#0b1926] p-8 sm:p-12 text-center text-white shadow-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 border border-emerald-400/30 px-3.5 py-1 text-xs font-bold text-emerald-300 mb-4">
              <Award className="w-3.5 h-3.5" />
              <span>{t('Saudi Vision 2030 Ready', 'جاهز لرؤية السعودية 2030')}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold">
              {t('Ready to Modernize Your Accounting?', 'هل أنت مستعد لتطوير محاسبة شركتك؟')}
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm sm:text-base text-slate-300">
              {t(
                'Launch your ZATCA Phase 2 compliant workspace in minutes — no credit card required.',
                'أطلق مساحة عملك المتوافقة مع هيئة الزكاة في دقائق — بدون بطاقة ائتمان.'
              )}
            </p>
            <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/sign-up"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#027C45] hover:bg-[#039654] !text-white font-bold text-sm px-7 py-3.5 shadow-lg transition-all"
              >
                <span>{t('Start Free Account', 'ابدأ حسابك المجاني')}</span>
                <ArrowIcon className="w-4 h-4" />
              </Link>
              <Link
                href="/contact"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full border border-white/20 bg-white/10 hover:bg-white/15 !text-white font-bold text-sm px-7 py-3.5 transition-all"
              >
                <Users className="w-4 h-4" />
                <span>{t('Talk to Our Team', 'تواصل مع فريقنا')}</span>
              </Link>
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> {t('Instant Setup', 'إعداد فوري')}</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> {t('15% VAT Automated', 'ضريبة 15% آلية')}</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> {t('Saudi Data Sovereignty', 'سيادة البيانات السعودية')}</span>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
