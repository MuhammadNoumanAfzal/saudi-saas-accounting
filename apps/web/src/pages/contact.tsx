import { useState } from 'react';
import { motion } from 'framer-motion';
import { PublicLayout } from '@/components/layout/public-layout';
import { useTranslation } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import {
  FaLocationDot,
  FaEnvelope,
  FaPhone,
  FaClock,
  FaPaperPlane,
  FaArrowRight,
  FaArrowLeft,
  FaCheck,
  FaHeadset,
  FaArrowUpRightFromSquare,
} from 'react-icons/fa6';

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] as const },
  }),
};

const RIYADH_ADDRESS_EN = 'Building No. 7036, Saiyda Street, Al Duraihemiyah Dist, Riyadh, KSA';
const RIYADH_ADDRESS_AR = 'مبنى رقم 7036، شارع السيدة، حي الدريهمية، الرياض، المملكة العربية السعودية';
const GOOGLE_MAPS_QUERY = encodeURIComponent(
  'Building 7036, Saiyda Street, Al Duraihemiyah, Riyadh, Saudi Arabia'
);
const GOOGLE_MAPS_EMBED_URL = `https://maps.google.com/maps?q=${GOOGLE_MAPS_QUERY}&t=&z=16&ie=UTF8&iwloc=&output=embed`;
const GOOGLE_MAPS_OPEN_URL = `https://www.google.com/maps/search/?api=1&query=${GOOGLE_MAPS_QUERY}`;

export function ContactPage() {
  const { t, isRtl } = useTranslation();
  const ArrowIcon = isRtl ? FaArrowLeft : FaArrowRight;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [topic, setTopic] = useState('zatca-onboarding');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) {
      showAlert.error(
        t('Missing Details', 'بيانات ناقصة'),
        t('Please fill in your name, email, and message.', 'يرجى إدخال الاسم والبريد الإلكتروني والرسالة.')
      );
      return;
    }
    setSending(true);
    setTimeout(() => {
      setSending(false);
      setName('');
      setEmail('');
      setCompany('');
      setTopic('zatca-onboarding');
      setMessage('');
      showAlert.success(
        t('Message Sent!', 'تم إرسال رسالتك بنجاح!'),
        t(
          'Thank you for reaching out to KB Daftar. Our Saudi support team will respond shortly.',
          'شكراً لتواصلك مع KB Daftar. سيتواصل معك فريق الدعم في أقرب وقت.'
        )
      );
    }, 500);
  };

  const infoCards = [
    {
      icon: FaLocationDot,
      title: t('Saudi Headquarters', 'المقر الرئيسي بالمملكة'),
      value: t(RIYADH_ADDRESS_EN, RIYADH_ADDRESS_AR),
      href: GOOGLE_MAPS_OPEN_URL,
      external: true,
    },
    {
      icon: FaEnvelope,
      title: t('Email Support', 'البريد الإلكتروني'),
      value: 'support@kbdaftar.com',
      href: 'mailto:support@kbdaftar.com',
      external: false,
    },
    {
      icon: FaPhone,
      title: t('Phone & WhatsApp', 'الهاتف والدعم المباشر'),
      value: '+966 11 482 9100',
      href: 'tel:+966114829100',
      external: false,
      ltr: true,
    },
    {
      icon: FaClock,
      title: t('Working Hours', 'ساعات العمل'),
      value: t('Sun – Thu, 9:00 AM – 6:00 PM (AST)', 'الأحد – الخميس، 9:00 صباحاً – 6:00 مساءً'),
      href: null as string | null,
      external: false,
    },
  ];

  const scrollToForm = () => {
    const el = document.getElementById('contact-form');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <PublicLayout>
      {/* 1. CONTACT HERO WITH RIYADH ARCHITECTURAL PHOTO BACKDROP */}
      <section className="relative -mt-[72px] pt-[72px] overflow-hidden border-b border-slate-200/70">
        {/* Background Photo + Soft Light Veil */}
        <motion.div
          initial={{ scale: 1.06, opacity: 0.75 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute inset-0 bg-cover bg-center bg-no-repeat"
          style={{ backgroundImage: "url('/images/contact-hero-bg.webp')" }}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/82 via-[#f4fbf7]/76 to-white/94" />

        <div className="relative z-10 mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10 py-20 sm:py-24 lg:py-28 text-center">
          <motion.h1
            initial="hidden"
            animate="visible"
            custom={0}
            variants={fadeUp}
            className="mx-auto max-w-3xl text-3xl sm:text-5xl lg:text-[3.2rem] font-extrabold tracking-tight text-[#0b1320] leading-[1.15]"
          >
            {t('We’re Here to ', 'نحن هنا ')}
            <span className="text-[#027C45]">{t('Help You Grow', 'لمساعدتك على النمو')}</span>
          </motion.h1>

          <motion.p
            initial="hidden"
            animate="visible"
            custom={1}
            variants={fadeUp}
            className="mx-auto mt-5 max-w-2xl text-base sm:text-lg text-slate-600 leading-relaxed"
          >
            {t(
              'Questions about ZATCA Phase 2 onboarding, migrating from QuickBooks/Odoo, or enterprise plans? Send us a message.',
              'هل لديك استفسار حول الربط مع هيئة الزكاة أو نقل بياناتك من الأنظمة الأخرى؟ أرسل لنا رسالة وسنرد عليك فوراً.'
            )}
          </motion.p>
        </div>
      </section>

      {/* 2. MAIN CONTACT GRID: BALANCED 50/50 SPLIT MATCHING REFERENCE */}
      <section className="relative overflow-hidden pt-12 lg:pt-16 pb-24 lg:pb-28 bg-white">
        <div className="mx-auto max-w-[1040px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-7 lg:gap-8 items-start">

            {/* Left Column: 4 Info Cards + Full Support Specialist Photo */}
            <div className="space-y-3.5">
              {infoCards.map((item, idx) => {
                const Icon = item.icon;
                const cardInner = (
                  <>
                    <span
                      className={`pointer-events-none absolute inset-y-0 ${isRtl ? 'right-0' : 'left-0'} w-[3px] origin-top scale-y-0 bg-gradient-to-b from-[#027C45] to-[#34d399] transition-transform duration-300 group-hover:scale-y-100`}
                    />
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#027C45]/10 text-[#027C45] transition-all duration-300 group-hover:bg-[#027C45] group-hover:text-white group-hover:scale-105">
                      <Icon size={16} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-[13.5px] font-extrabold text-[#0b1320] transition-colors duration-200 group-hover:text-[#027C45]">
                        {item.title}
                      </h3>
                      <p
                        dir={item.ltr ? 'ltr' : undefined}
                        className="mt-0.5 text-xs text-slate-600 leading-snug break-words"
                      >
                        {item.value}
                      </p>
                    </div>
                  </>
                );

                return (
                  <motion.div
                    key={item.title}
                    initial={{ opacity: 0, x: isRtl ? 40 : -40 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: false, amount: 0.2 }}
                    transition={{ duration: 0.55, delay: idx * 0.07, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {item.href ? (
                      <a
                        href={item.href}
                        target={item.external ? '_blank' : undefined}
                        rel={item.external ? 'noopener noreferrer' : undefined}
                        className="group relative flex items-center gap-3.5 overflow-hidden rounded-2xl border border-slate-200/85 bg-white px-4 py-3.5 shadow-[0_6px_18px_-10px_rgba(11,19,32,0.08)] hover:border-[#027C45]/35 hover:shadow-[0_12px_26px_-10px_rgba(2,124,69,0.16)] hover:-translate-y-0.5 transition-all duration-300 cursor-pointer"
                      >
                        {cardInner}
                      </a>
                    ) : (
                      <div className="group relative flex items-center gap-3.5 overflow-hidden rounded-2xl border border-slate-200/85 bg-white px-4 py-3.5 shadow-[0_6px_18px_-10px_rgba(11,19,32,0.08)] hover:border-[#027C45]/35 hover:shadow-[0_12px_26px_-10px_rgba(2,124,69,0.16)] hover:-translate-y-0.5 transition-all duration-300 cursor-pointer">
                        {cardInner}
                      </div>
                    )}
                  </motion.div>
                );
              })}

              {/* Full Support Specialist Photo Card */}
              <motion.div
                initial={{ opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: false, amount: 0.2 }}
                transition={{ duration: 0.65, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="pt-1"
              >
                <div className="group relative overflow-hidden rounded-[20px] border-[4px] border-white bg-white shadow-[0_18px_42px_-16px_rgba(11,19,32,0.18)] ring-1 ring-slate-200/80 hover:shadow-[0_24px_52px_-16px_rgba(2,124,69,0.22)] transition-all duration-300 cursor-pointer">
                  <img
                    src="/images/contact-support-agent.webp"
                    alt={t('KB Daftar Saudi customer support specialist', 'أخصائي دعم العملاء في دفتر كي بي')}
                    className="w-full h-auto block select-none transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  <div
                    className={`animate-float-gentle absolute top-3.5 ${isRtl ? 'left-3.5' : 'right-3.5'} z-10 inline-flex items-center gap-1.5 rounded-full border border-white/75 bg-white/94 backdrop-blur-md px-3.5 py-1.5 text-[11px] font-bold text-[#0b1320] shadow-md`}
                  >
                    <FaLocationDot size={11} className="text-[#027C45] shrink-0" />
                    <span>{t('Riyadh Head Office • Al Duraihemiyah', 'المقر الرئيسي • حي الدريهمية، الرياض')}</span>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* Right Column: Sleek Narrower Contact Form Card Matching Reference */}
            <motion.form
              id="contact-form"
              onSubmit={handleSubmit}
              initial={{ opacity: 0, x: isRtl ? -40 : 40 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: false, amount: 0.2 }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden rounded-2xl border border-slate-200/85 border-t-[4px] border-t-[#027C45] bg-white p-6 sm:p-7 shadow-[0_18px_46px_-16px_rgba(11,19,32,0.12)] space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {t('Full Name', 'الاسم الكامل')} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('Ahmed Al-Rashid', 'أحمد الراشد')}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/75 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#027C45] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#027C45]/15 transition"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {t('Work Email', 'البريد الإلكتروني')} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.sa"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/75 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#027C45] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#027C45]/15 transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {t('Company / Organization', 'اسم الشركة أو المنشأة')}
                </label>
                <input
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder={t('Al-Rashid Trading Co.', 'شركة الراشد للتجارة')}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/75 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#027C45] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#027C45]/15 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {t('How can we help?', 'كيف يمكننا مساعدتك؟')} <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={t(
                    'Tell us about your business and accounting needs...',
                    'أخبرنا عن نشاطك التجاري واحتياجاتك المحاسبية...'
                  )}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/75 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#027C45] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#027C45]/15 transition resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {t('Topic', 'الموضوع')} <span className="text-rose-500">*</span>
                </label>
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/75 px-3.5 py-2.5 text-sm font-medium text-slate-800 focus:border-[#027C45] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#027C45]/15 transition cursor-pointer"
                >
                  <option value="zatca-onboarding">
                    {t('Inquiry / ZATCA Phase 2 Onboarding', 'استفسار / تهيئة الربط مع هيئة الزكاة المرحلة 2')}
                  </option>
                  <option value="migration">
                    {t('Migrating from QuickBooks / Odoo / Excel', 'الانتقال من QuickBooks / Odoo / Excel')}
                  </option>
                  <option value="enterprise">
                    {t('Enterprise & Multi-Branch Plans', 'باقات الشركات وتعدد الفروع')}
                  </option>
                  <option value="support">
                    {t('Technical Support & Training', 'الدعم الفني والتدريب')}
                  </option>
                </select>
              </div>

              <button
                type="submit"
                disabled={sending}
                className="group relative overflow-hidden w-full inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#027C45] hover:bg-[#02693a] disabled:opacity-60 !text-white font-bold text-sm py-3 px-6 shadow-[0_12px_28px_-6px_rgba(2,124,69,0.45)] hover:shadow-[0_16px_34px_-6px_rgba(2,124,69,0.55)] hover:-translate-y-0.5 transition-all duration-300 cursor-pointer"
              >
                <span className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/30 to-transparent" />
                <FaPaperPlane size={13} className="relative z-10 text-white" />
                <span className="relative z-10 text-white">
                  {sending ? t('Sending...', 'جاري الإرسال...') : t('Send Message', 'إرسال الرسالة')}
                </span>
                {!sending && (
                  <ArrowIcon size={13} className="relative z-10 text-white transition-transform duration-200 group-hover:translate-x-1" />
                )}
              </button>

              <div className="flex items-center justify-center gap-2 text-xs font-medium text-slate-500">
                <FaCheck size={11} className="text-[#027C45]" />
                <span>{t('Responses within 2 hours · 100% Secure & Confidential', 'الرد خلال ساعتين · آمن وسري 100%')}</span>
              </div>
            </motion.form>

          </div>
        </div>
      </section>

      {/* 3. OVERLAPPING ENTERPRISE & PRIORITY SUPPORT CTA (STRADDLES FORM & MAP) */}
      <div className="relative z-20 -mt-14 lg:-mt-16 -mb-14 lg:-mb-16">
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: false, amount: 0.25 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="relative overflow-hidden rounded-[24px] border border-slate-800/80 bg-gradient-to-br from-[#0b1926] via-[#0e2625] to-[#0a2f24] px-7 py-8 sm:px-10 sm:py-9 shadow-[0_26px_60px_-18px_rgba(11,25,38,0.45)]"
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#34d399]/60 to-transparent" />
            <div className="pointer-events-none absolute -top-20 right-1/4 h-52 w-52 rounded-full bg-[#027C45]/20 blur-3xl" />

            <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div>
                <div className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#34d399]">
                  {t('Need Immediate Assistance?', 'هل تحتاج مساعدة فورية؟')}
                </div>
                <h2 className="mt-1.5 text-2xl sm:text-[1.85rem] font-extrabold text-white tracking-tight">
                  {t('Enterprise & Priority Support', 'دعم المؤسسات والأولوية القصوى')}
                </h2>
              </div>

              <div className="flex flex-col sm:items-end gap-2">
                <button
                  type="button"
                  onClick={scrollToForm}
                  className="group relative overflow-hidden inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#027C45] hover:bg-[#028c4e] !text-white ring-1 ring-emerald-400/35 px-7 py-3.5 text-[15px] font-bold shadow-[0_12px_28px_-6px_rgba(2,124,69,0.6)] hover:-translate-y-0.5 transition-all duration-300 cursor-pointer"
                >
                  <span className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/30 to-transparent" />
                  <FaHeadset size={15} className="relative z-10 text-white" />
                  <span className="relative z-10 text-white">{t('Talk to a ZATCA Expert', 'تحدث مع خبير هيئة الزكاة')}</span>
                </button>
                <div className="text-xs sm:text-[13px] text-slate-300">
                  {t('Call support at ', 'اتصل بالدعم على ')}
                  <a href="tel:+966114829100" dir="ltr" className="font-bold text-white hover:text-[#34d399] transition-colors cursor-pointer">
                    +966 11 482 9100
                  </a>
                  {t(' · WhatsApp Available', ' · واتساب متاح')}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* 4. INTERACTIVE GOOGLE MAP SECTION */}
      <section className="pt-24 lg:pt-28 pb-12 lg:pb-16 section-bg-2">
        <div className="mx-auto max-w-[1040px] px-4 sm:px-6 lg:px-8">
          {/* Interactive Google Maps Embed */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: false, amount: 0.2 }}
            transition={{ duration: 0.65, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="relative overflow-hidden rounded-[22px] border border-slate-200/85 bg-slate-100 shadow-[0_18px_46px_-16px_rgba(11,19,32,0.14)]"
          >
            <iframe
              title={t('KB Daftar Riyadh HQ — Google Map', 'خريطة المقر الرئيسي لدفتر كي بي في الرياض')}
              src={GOOGLE_MAPS_EMBED_URL}
              className="w-full h-[280px] sm:h-[320px] border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />

            {/* Floating HQ Address Card Overlay */}
            <div
              className={`absolute top-3.5 ${isRtl ? 'left-3.5' : 'right-3.5'} z-10 max-w-[285px] rounded-2xl border border-white/80 bg-white/95 backdrop-blur-md p-3.5 shadow-[0_14px_34px_-10px_rgba(11,19,32,0.22)]`}
            >
              <div className="flex items-start gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#027C45]/12 text-[#027C45]">
                  <FaLocationDot size={14} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-[#0b1320]">
                    {t('Saudi Cloud HQ', 'المقر الرئيسي بالرياض')}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                    {t(RIYADH_ADDRESS_EN, RIYADH_ADDRESS_AR)}
                  </p>
                  <a
                    href={GOOGLE_MAPS_OPEN_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-bold text-[#027C45] hover:text-[#02693a] transition-colors cursor-pointer"
                  >
                    <span>{t('Open in Google Maps', 'فتح في خرائط جوجل')}</span>
                    <FaArrowUpRightFromSquare size={10} />
                  </a>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>
    </PublicLayout>
  );
}
