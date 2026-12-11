import { useState } from 'react';
import { motion } from 'framer-motion';
import { PublicLayout } from '@/components/layout/public-layout';
import { useTranslation } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { Mail, Phone, MapPin, Clock, Send, MessageSquare } from 'lucide-react';

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] as const },
  }),
};

export function ContactPage() {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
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
      icon: MapPin,
      title: t('Saudi Headquarters', 'المقر الرئيسي بالمملكة'),
      value: t('King Fahd Road, Olaya District, Riyadh, KSA', 'طريق الملك فهد، حي العليا، الرياض، المملكة العربية السعودية'),
    },
    {
      icon: Mail,
      title: t('Email Support', 'البريد الإلكتروني'),
      value: 'support@kbdaftar.com',
    },
    {
      icon: Phone,
      title: t('Phone & WhatsApp', 'الهاتف والدعم المباشر'),
      value: '+966 11 482 9100',
    },
    {
      icon: Clock,
      title: t('Working Hours', 'ساعات العمل'),
      value: t('Sun – Thu, 9:00 AM – 6:00 PM (AST)', 'الأحد – الخميس، 9:00 صباحاً – 6:00 مساءً'),
    },
  ];

  return (
    <PublicLayout>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#f3fbf7] via-white to-white pt-14 pb-12 sm:pt-20 sm:pb-16">
        <div className="pointer-events-none absolute -top-20 right-0 h-72 w-72 rounded-full bg-emerald-200/35 blur-3xl" />

        <div className="relative mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-10 text-center">
          <motion.div
            initial="hidden"
            animate="visible"
            variants={fadeUp}
            className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/90 px-4 py-1.5 text-xs font-bold text-[#027C45] mb-5"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>{t('Contact & Support', 'تواصل مع فريق الدعم')}</span>
          </motion.div>

          <motion.h1
            initial="hidden"
            animate="visible"
            custom={1}
            variants={fadeUp}
            className="mx-auto max-w-2xl text-3xl sm:text-5xl font-extrabold tracking-tight text-[#0f1f2e]"
          >
            {t('We’re Here to ', 'نحن هنا ')}
            <span className="text-[#027C45]">{t('Help You Grow', 'لمساعدتك على النمو')}</span>
          </motion.h1>

          <motion.p
            initial="hidden"
            animate="visible"
            custom={2}
            variants={fadeUp}
            className="mx-auto mt-4 max-w-xl text-sm sm:text-base text-slate-600"
          >
            {t(
              'Questions about ZATCA Phase 2 onboarding, migrating from QuickBooks/Odoo, or enterprise plans? Send us a message.',
              'هل لديك استفسار حول الربط مع هيئة الزكاة أو نقل بياناتك من الأنظمة الأخرى؟ أرسل لنا رسالة وسنرد عليك فوراً.'
            )}
          </motion.p>
        </div>
      </section>

      {/* Contact Grid */}
      <section className="pb-16 sm:pb-24 bg-white">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-10 grid grid-cols-1 lg:grid-cols-5 gap-8">
          {/* Left Info Cards */}
          <div className="lg:col-span-2 space-y-4">
            {infoCards.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true }}
                  custom={idx}
                  variants={fadeUp}
                  className="flex items-start gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-5 hover:border-[#027C45]/30 hover:bg-white hover:shadow-md transition-all"
                >
                  <div className="w-11 h-11 rounded-xl bg-emerald-50 text-[#027C45] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#0f1f2e]">{item.title}</h3>
                    <p className="mt-1 text-sm text-slate-600 break-words">{item.value}</p>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Right Form */}
          <motion.form
            onSubmit={handleSubmit}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            custom={1}
            variants={fadeUp}
            className="lg:col-span-3 rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-lg space-y-5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {t('Full Name *', 'الاسم الكامل *')}
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('Ahmed Al-Rashid', 'أحمد الراشد')}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-900 focus:border-[#027C45] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#027C45]/15 transition"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {t('Work Email *', 'البريد الإلكتروني *')}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.sa"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-900 focus:border-[#027C45] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#027C45]/15 transition"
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
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-900 focus:border-[#027C45] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#027C45]/15 transition"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {t('How can we help? *', 'كيف يمكننا مساعدتك؟ *')}
              </label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t('Tell us about your business and accounting needs...', 'أخبرنا عن نشاطك التجاري واحتياجاتك المحاسبية...')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-900 focus:border-[#027C45] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#027C45]/15 transition resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={sending}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#027C45] hover:bg-[#02693a] disabled:opacity-60 text-white font-bold text-sm py-3.5 px-6 shadow-md shadow-[#027C45]/20 transition-all cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{sending ? t('Sending...', 'جاري الإرسال...') : t('Send Message', 'إرسال الرسالة')}</span>
            </button>
          </motion.form>
        </div>
      </section>
    </PublicLayout>
  );
}
