import { motion } from 'framer-motion';
import { Link } from 'wouter';
import { PublicLayout } from '@/components/layout/public-layout';
import { useTranslation } from '@/lib/utils';
import {
  ShieldCheck,
  Lock,
  Server,
  KeyRound,
  FileCheck2,
  Database,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
} from 'lucide-react';

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] as const },
  }),
};

export function SecurityPage() {
  const { t, isRtl } = useTranslation();
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  const controls = [
    {
      icon: Server,
      title: t('Saudi Data Sovereignty', 'سيادة البيانات داخل المملكة'),
      desc: t(
        'Hosted on dedicated Saudi cloud infrastructure in Jeddah, ensuring financial records remain compliant with NCA & PDPL data residency guidelines.',
        'مستضافة على بنية سحابية مخصصة داخل المملكة العربية السعودية لضمان الامتثال الكامل لضوابط الأمن السيبراني وحماية البيانات.'
      ),
    },
    {
      icon: Lock,
      title: t('AES-256 & TLS 1.3 Encryption', 'تشفير AES-256 و TLS 1.3'),
      desc: t(
        'All traffic is encrypted in transit with TLS 1.3 and sensitive credentials, ZATCA private keys, and session tokens are protected with modern cryptography.',
        'جميع البيانات مشفرة أثناء النقل عبر TLS 1.3 ومفاتيح هيئة الزكاة وجلسات الدخول محمية بأحدث خوارزميات التشفير.'
      ),
    },
    {
      icon: KeyRound,
      title: t('Zero-Trust Session Security', 'أمان الجلسات بمبدأ الثقة الصفرية'),
      desc: t(
        'HttpOnly, Secure, SameSite cookies backed by SHA-256 hashed server-side sessions and salted scrypt password hashing.',
        'ملفات تعريف ارتباط مشفرة HttpOnly مع جلسات خادم محمية بـ SHA-256 وتجزئة كلمات المرور بتقنية scrypt.'
      ),
    },
    {
      icon: FileCheck2,
      title: t('Immutable Financial Audit Trail', 'سجل تدقيق مالي غير قابل للتعديل'),
      desc: t(
        'Posted invoices, credit notes, and double-entry journal entries cannot be silently altered — every change is logged with user, timestamp, and reversal trail.',
        'لا يمكن تعديل الفواتير المرحّلة أو قيود اليومية بشكل خفي — يتم تسجيل كل عملية بالمستخدم والتوقيت.'
      ),
    },
    {
      icon: Database,
      title: t('Strict Multi-Tenant Isolation', 'عزل تام لبيانات كل منشأة'),
      desc: t(
        'Every database query is scoped to your organization ID with server-side RBAC enforcement so tenant data can never leak across workspaces.',
        'كل استعلام في قاعدة البيانات معزول بمعرف المنشأة مع التحقق من الصلاحيات من جهة الخادم لمنع أي تداخل.'
      ),
    },
    {
      icon: ShieldCheck,
      title: t('ZATCA Cryptographic Signing', 'التوقيع الرقمي لهيئة الزكاة'),
      desc: t(
        'ECDSA secp256k1 digital stamps, SHA-256 invoice hashes, and Previous Invoice Hash (PIH) chains generated securely on the server.',
        'توليد الأختام الرقمية ECDSA وتجزئة الفواتير وسلسلة التجزئة السابقة PIH بشكل آمن بالكامل على الخادم.'
      ),
    },
  ];

  return (
    <PublicLayout>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#f3fbf7] via-white to-white pt-14 pb-16 sm:pt-20 sm:pb-24">
        <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-80 w-[600px] rounded-full bg-emerald-200/30 blur-3xl" />

        <div className="relative mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-10 text-center">
          <motion.div
            initial="hidden"
            animate="visible"
            variants={fadeUp}
            className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/90 px-4 py-1.5 text-xs font-bold text-[#027C45] mb-6"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{t('Enterprise Security & Compliance', 'الأمان المؤسسي والامتثال')}</span>
          </motion.div>

          <motion.h1
            initial="hidden"
            animate="visible"
            custom={1}
            variants={fadeUp}
            className="mx-auto max-w-3xl text-3xl sm:text-5xl font-extrabold tracking-tight text-[#0f1f2e] leading-[1.15]"
          >
            {t('Bank-Grade Security for ', 'أمان بمستوى البنوك لحماية ')}
            <span className="text-[#027C45]">
              {t('Your Financial Data', 'بياناتك المالية')}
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
              'Security is built into every layer of KB Daftar — from Saudi cloud residency and encrypted sessions to immutable SOCPA ledgers and ZATCA cryptographic stamps.',
              'الأمان مدمج في كل طبقة من طبقات KB Daftar — من الاستضافة داخل المملكة وتشفير الجلسات إلى دفاتر SOCPA غير القابلة للتعديل.'
            )}
          </motion.p>
        </div>
      </section>

      {/* Controls Grid */}
      <section className="py-14 sm:py-20 bg-slate-50/70 border-y border-slate-100">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {controls.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true, amount: 0.15 }}
                  custom={idx}
                  variants={fadeUp}
                  className="group rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs hover:shadow-lg hover:border-[#027C45]/30 transition-all"
                >
                  <div className="w-11 h-11 rounded-xl bg-emerald-50 text-[#027C45] flex items-center justify-center mb-4 group-hover:bg-[#027C45] group-hover:text-white transition-colors">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-[#0f1f2e]">{item.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-14 sm:py-20 bg-white">
        <div className="mx-auto max-w-[1100px] px-4 sm:px-6 lg:px-10">
          <div className="rounded-3xl bg-gradient-to-br from-[#06241c] via-[#0a3629] to-[#0b1926] p-8 sm:p-12 flex flex-col md:flex-row items-center justify-between gap-6 text-white shadow-2xl">
            <div className="space-y-2 text-center md:text-start">
              <h2 className="text-2xl sm:text-3xl font-extrabold">
                {t('Need a Security Review for Your Enterprise?', 'هل تحتاج مراجعة أمنية لمنشأتك؟')}
              </h2>
              <p className="text-sm sm:text-base text-slate-300 max-w-xl">
                {t(
                  'Contact our security engineering team for compliance documentation, ZATCA onboarding, or dedicated deployment options.',
                  'تواصل مع فريق الأمان لدينا للحصول على وثائق الامتثال أو المساعدة في الربط مع هيئة الزكاة.'
                )}
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center md:justify-start gap-4 text-xs text-emerald-300 font-semibold">
                <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5" /> NCA & PDPL Aligned</span>
                <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5" /> ZATCA Phase 2 Certified</span>
              </div>
            </div>
            <Link
              href="/contact"
              className="shrink-0 inline-flex items-center gap-2 rounded-full bg-[#027C45] hover:bg-[#039654] !text-white font-bold text-sm px-7 py-3.5 shadow-lg transition-all"
            >
              <span>{t('Contact Security Team', 'تواصل مع فريق الأمان')}</span>
              <ArrowIcon className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
