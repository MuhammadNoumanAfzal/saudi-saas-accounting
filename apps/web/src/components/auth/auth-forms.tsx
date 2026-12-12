import { useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import {
  FaChevronRight,
  FaChevronLeft,
  FaCheck,
  FaCircleCheck,
  FaEye,
  FaEyeSlash,
  FaLock,
  FaEnvelope,
  FaUser,
  FaUserPlus,
  FaCircleExclamation,
} from "react-icons/fa6";
import { useLocalAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/utils";
import { showAlert } from "@/lib/alerts";

export function CustomSignInForm() {
  const { t } = useTranslation();
  const { login } = useLocalAuth();
  const [, setLocation] = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res = await login(email, password);
    setSubmitting(false);
    if (!res.ok) {
      const msg = res.error || t("Invalid email or password.", "البريد الإلكتروني أو كلمة المرور غير صحيحة.");
      setError(msg);
      showAlert.toast(msg, "error");
      return;
    }
    showAlert.toast(t("Signed in successfully!", "تم تسجيل الدخول بنجاح!"), "success");
    try {
      const meRes = await fetch("/api/me", { credentials: "include" });
      if (meRes.ok) {
        const me = await meRes.json();
        const org =
          me?.organizations?.find((o: any) => o.organization?.id === me?.preferences?.currentOrganizationId)?.organization ||
          me?.organizations?.[0]?.organization;
        if (!org?.crNumber && !org?.vatNumber) {
          setLocation("/settings/organization");
          return;
        }
      }
    } catch {}
    setLocation("/finance");
  };

  return (
    <div className="relative overflow-hidden w-full max-w-[405px] rounded-[20px] sm:rounded-[24px] border border-white/60 bg-white/85 backdrop-blur-md p-4 sm:p-6 shadow-[0_25px_70px_-15px_rgba(3,28,20,0.45)]">
      {/* Subtle top-left mint sheen matching target card design */}
      <div
        className="pointer-events-none absolute -top-10 -left-10 h-40 w-40 rounded-full bg-emerald-100/55 blur-2xl"
        aria-hidden="true"
      />

      <div className="relative z-10">
        <div className="text-center mb-4">
          <Link href="/" className="inline-block cursor-pointer" title="Back to Home Page">
            <img
              src="/kb-daftar-logo-full.webp"
              alt="KB Daftar"
              className="mx-auto h-9 sm:h-10 w-auto object-contain mb-2.5 hover:scale-105 transition-transform"
            />
          </Link>
          <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#0b1320]">
            {t("Sign in to KB Daftar", "تسجيل الدخول إلى KB Daftar")}
          </h2>
          <p className="mt-0.5 text-[11px] font-medium text-slate-500">
            {t("Enter your credentials to access your account", "أدخل بياناتك للوصول إلى حسابك")}
          </p>
        </div>

        {/* Segmented Login / Sign Up Navigation Pill */}
        <div className="mb-4 grid grid-cols-2 rounded-full bg-slate-100/90 p-1 border border-slate-200/70">
          <div className="flex items-center justify-center gap-1.5 rounded-full bg-[#027C45] py-1.5 text-xs font-bold text-white shadow-sm">
            <FaUser size={11} />
            <span>{t("Login", "دخول")}</span>
          </div>
          <Link
            href="/sign-up"
            className="flex items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-bold text-slate-600 hover:text-[#027C45] transition"
          >
            <FaUserPlus size={12} />
            <span>{t("Sign Up", "حساب جديد")}</span>
          </Link>
        </div>

        {error && (
          <div className="mb-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
            <FaCircleExclamation size={14} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-3">
          <div>
            <label className="block text-[11px] font-bold text-[#1e293b] mb-1">
              {t("Email Address", "البريد الإلكتروني")}
            </label>
            <div className="relative">
              <FaEnvelope size={13} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t("Enter your email address", "أدخل بريدك الإلكتروني")}
                className="w-full rounded-xl border border-slate-200/90 bg-slate-50/70 pl-9 pr-3.5 py-2.5 sm:py-2 text-base sm:text-[13px] font-medium text-[#0b1320] placeholder:text-slate-400 outline-none focus:border-[#027C45] focus:bg-white focus:ring-2 focus:ring-[#027C45]/15 transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#1e293b] mb-1">
              {t("Password", "كلمة المرور")}
            </label>
            <div className="relative">
              <FaLock size={13} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type={showPw ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t("Enter your password", "أدخل كلمة المرور")}
                className="w-full rounded-xl border border-slate-200/90 bg-slate-50/70 pl-9 pr-9 py-2.5 sm:py-2 text-base sm:text-[13px] font-medium text-[#0b1320] placeholder:text-slate-400 outline-none focus:border-[#027C45] focus:bg-white focus:ring-2 focus:ring-[#027C45]/15 transition"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#027C45] cursor-pointer"
                aria-label="Toggle password visibility"
              >
                {showPw ? <FaEyeSlash size={14} /> : <FaEye size={14} />}
              </button>
            </div>
            <div className="mt-1.5 flex justify-end">
              <Link
                href="/forgot-password"
                className="text-[11px] font-bold text-[#027C45] hover:underline"
              >
                {t("Forgot Password?", "نسيت كلمة المرور؟")}
              </Link>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="group relative overflow-hidden w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#027C45] hover:bg-[#02693a] py-2.5 text-[13px] font-bold !text-white shadow-[0_10px_24px_-6px_rgba(2,124,69,0.5)] disabled:opacity-60 transition cursor-pointer mt-1"
          >
            <span>{submitting ? t("Signing in...", "جاري الدخول...") : t("Sign In", "تسجيل الدخول")}</span>
            <FaChevronRight size={12} className="transition-transform group-hover:translate-x-0.5" />
          </button>
        </form>

        <div className="mt-4 pt-3.5 border-t border-slate-100 text-center text-[11px] font-medium text-slate-500">
          {t("Don't have an account?", "ليس لديك حساب بعد؟")}{" "}
          <Link href="/sign-up" className="inline-flex items-center gap-0.5 font-bold text-[#027C45] hover:underline">
            <span>{t("Create Account", "إنشاء حساب")}</span>
            <FaChevronRight size={10} />
          </Link>
        </div>
      </div>
    </div>
  );
}

export function CustomSignUpForm() {
  const { t } = useTranslation();
  const { register } = useLocalAuth();
  const [, setLocation] = useLocation();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const rules = {
    length: password.length >= 8,
    letter: /[a-zA-Z]/.test(password),
    number: /[0-9]/.test(password),
    symbol: /[^a-zA-Z0-9]/.test(password),
  };
  const allRulesPass = rules.length && rules.letter && rules.number && rules.symbol;
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!allRulesPass) {
      setError("Password must be 8+ characters with a letter, number, and symbol.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    const res = await register({ fullName, email, password, confirmPassword });
    setSubmitting(false);
    if (!res.ok) {
      const msg = res.error || t("Unable to create account.", "تعذر إنشاء الحساب.");
      setError(msg);
      showAlert.toast(msg, "error");
      return;
    }
    showAlert.success(
      t("Account Created Successfully!", "تم إنشاء الحساب بنجاح!"),
      t(
        "Welcome to KB Daftar! Complete your organization profile to get started.",
        "مرحباً بك في KB Daftar! أكمل بيانات منشأتك للبدء."
      )
    );
    setLocation("/settings/organization");
  };

  return (
    <div className="relative overflow-hidden w-full max-w-[405px] rounded-[20px] sm:rounded-[24px] border border-white/60 bg-white/85 backdrop-blur-md p-4 sm:p-5 shadow-[0_25px_70px_-15px_rgba(3,28,20,0.45)]">
      {/* Subtle top-left mint sheen matching target card design */}
      <div
        className="pointer-events-none absolute -top-10 -left-10 h-40 w-40 rounded-full bg-emerald-100/55 blur-2xl"
        aria-hidden="true"
      />

      <div className="relative z-10">
        <div className="text-center mb-2.5">
          <Link href="/" className="inline-block cursor-pointer" title="Back to Home Page">
            <img
              src="/kb-daftar-logo-full.webp"
              alt="KB Daftar"
              className="mx-auto h-8 sm:h-9 w-auto object-contain mb-2 hover:scale-105 transition-transform"
            />
          </Link>
          <h2 className="text-lg font-extrabold tracking-tight text-[#0b1320]">
            {t("Create Your Account", "أنشئ حسابك")}
          </h2>
          <p className="mt-0.5 text-[11px] font-medium text-slate-500">
            {t("Fill in the details below to get started", "أدخل بياناتك أدناه للبدء")}
          </p>
        </div>

        {error && (
          <div className="mb-2.5 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] font-semibold text-red-700">
            <FaCircleExclamation size={14} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-2">
          <div>
            <label className="block text-[11px] font-bold text-[#1e293b] mb-0.5">
              {t("Full Name", "الاسم الكامل")}
            </label>
            <div className="relative">
              <FaUser size={13} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                required
                minLength={2}
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={t("Enter your full name", "أدخل اسمك الكامل")}
                className="w-full rounded-xl border border-slate-200/90 bg-slate-50/70 pl-9 pr-3.5 py-2 sm:py-1.5 text-base sm:text-[13px] font-medium text-[#0b1320] placeholder:text-slate-400 outline-none focus:border-[#0d7a52] focus:bg-white focus:ring-2 focus:ring-[#0d7a52]/15 transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#1e293b] mb-0.5">
              {t("Email Address", "البريد الإلكتروني")}
            </label>
            <div className="relative">
              <FaEnvelope size={13} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t("Enter your email address", "أدخل بريدك الإلكتروني")}
                className="w-full rounded-xl border border-slate-200/90 bg-slate-50/70 pl-9 pr-3.5 py-2 sm:py-1.5 text-base sm:text-[13px] font-medium text-[#0b1320] placeholder:text-slate-400 outline-none focus:border-[#0d7a52] focus:bg-white focus:ring-2 focus:ring-[#0d7a52]/15 transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#1e293b] mb-0.5">
              {t("Password", "كلمة المرور")}
            </label>
            <div className="relative">
              <FaLock size={13} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type={showPw ? "text" : "password"}
                required
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t("Create a strong password", "أنشئ كلمة مرور قوية")}
                className="w-full rounded-xl border border-slate-200/90 bg-slate-50/70 pl-9 pr-9 py-2 sm:py-1.5 text-base sm:text-[13px] font-medium text-[#0b1320] placeholder:text-slate-400 outline-none focus:border-[#0d7a52] focus:bg-white focus:ring-2 focus:ring-[#0d7a52]/15 transition"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0d7a52] cursor-pointer"
                aria-label="Toggle password visibility"
              >
                {showPw ? <FaEyeSlash size={14} /> : <FaEye size={14} />}
              </button>
            </div>
            {/* Live Password Strength Checklist */}
            <div className="mt-1 grid grid-cols-2 gap-1 text-[10px] font-semibold">
              {[
                { ok: rules.length, label: t("8+ characters", "8 أحرف على الأقل") },
                { ok: rules.letter, label: t("1 Letter (A-Z)", "حرف واحد") },
                { ok: rules.number, label: t("1 Number (0-9)", "رقم واحد") },
                { ok: rules.symbol, label: t("1 Symbol (!@#$)", "رمز خاص (!@#$)") },
              ].map((r, i) => (
                <div
                  key={i}
                  className={`flex items-center gap-1 ${r.ok ? "text-[#0d7a52]" : "text-slate-400"}`}
                >
                  <span
                    className={`flex h-3 w-3 items-center justify-center rounded-full ${
                      r.ok ? "bg-[#0d7a52] text-white" : "bg-slate-200 text-slate-400"
                    }`}
                  >
                    <FaCheck size={8} />
                  </span>
                  <span>{r.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#1e293b] mb-0.5">
              {t("Confirm Password", "تأكيد كلمة المرور")}
            </label>
            <div className="relative">
              <FaLock size={13} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type={showConfirm ? "text" : "password"}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t("Confirm your password", "أعد إدخال كلمة المرور")}
                className="w-full rounded-xl border border-slate-200/90 bg-slate-50/70 pl-9 pr-9 py-2 sm:py-1.5 text-base sm:text-[13px] font-medium text-[#0b1320] placeholder:text-slate-400 outline-none focus:border-[#0d7a52] focus:bg-white focus:ring-2 focus:ring-[#0d7a52]/15 transition"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0d7a52] cursor-pointer"
                aria-label="Toggle confirm password visibility"
              >
                {showConfirm ? <FaEyeSlash size={14} /> : <FaEye size={14} />}
              </button>
            </div>
            {confirmPassword.length > 0 && (
              <div
                className={`mt-0.5 text-[10px] font-bold ${
                  passwordsMatch ? "text-[#0d7a52]" : "text-red-600"
                }`}
              >
                {passwordsMatch
                  ? t("Passwords match ✓", "كلمة المرور متطابقة ✓")
                  : t("Passwords do not match", "كلمة المرور غير متطابقة")}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || !allRulesPass || !passwordsMatch}
            className="group relative overflow-hidden w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#027C45] hover:bg-[#02693a] py-2 text-[13px] font-bold !text-white shadow-[0_10px_24px_-6px_rgba(2,124,69,0.5)] disabled:opacity-75 transition cursor-pointer mt-1"
          >
            <span>
              {submitting
                ? t("Creating Workspace...", "جاري إنشاء الحساب...")
                : t("Create Account", "إنشاء الحساب")}
            </span>
            <FaChevronRight size={12} className="transition-transform group-hover:translate-x-0.5" />
          </button>
        </form>

        <div className="mt-2.5 pt-2.5 border-t border-slate-100 text-center text-[11px] font-medium text-slate-500">
          {t("Already have an account?", "لديك حساب بالفعل؟")}{" "}
          <Link href="/sign-in" className="inline-flex items-center gap-0.5 font-bold text-[#027C45] hover:underline">
            <span>{t("Sign In", "تسجيل الدخول")}</span>
            <FaChevronRight size={10} />
          </Link>
        </div>
      </div>
    </div>
  );
}

export function CustomForgotPasswordForm() {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitted(true);
  };

  return (
    <div className="relative overflow-hidden w-full max-w-[405px] rounded-[20px] sm:rounded-[24px] border border-white/60 bg-white/85 backdrop-blur-md p-4 sm:p-6 shadow-[0_25px_70px_-15px_rgba(3,28,20,0.45)]">
      {/* Subtle top-left mint sheen matching target card design */}
      <div
        className="pointer-events-none absolute -top-10 -left-10 h-40 w-40 rounded-full bg-emerald-100/55 blur-2xl"
        aria-hidden="true"
      />

      <div className="relative z-10">
        <div className="text-center mb-4">
          <Link href="/" className="inline-block cursor-pointer" title="Back to Home Page">
            <img
              src="/kb-daftar-logo-full.webp"
              alt="KB Daftar"
              className="mx-auto h-9 sm:h-10 w-auto object-contain mb-2.5 hover:scale-105 transition-transform"
            />
          </Link>
          <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#0b1320]">
            {t("Forgot Password?", "نسيت كلمة المرور؟")}
          </h2>
          <p className="mt-0.5 text-[11px] font-medium text-slate-500">
            {t(
              "Enter your email to receive a password reset link",
              "أدخل بريدك الإلكتروني لاستلام رابط إعادة تعيين كلمة المرور",
            )}
          </p>
        </div>

        {submitted ? (
          <div className="space-y-4 text-center py-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#027C45]/15 text-[#027C45]">
              <FaCircleCheck size={24} />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-[#0b1320]">
                {t("Check your email", "تحقق من بريدك الإلكتروني")}
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                {t(
                  "If an account exists for",
                  "إذا كان هناك حساب مسجل بالبريد",
                )}{" "}
                <span className="font-bold text-[#0b1320]">{email}</span>
                {t(
                  ", you will receive password reset instructions shortly.",
                  "، ستصلك تعليمات إعادة تعيين كلمة المرور قريباً.",
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                setEmail("");
              }}
              className="w-full rounded-full border border-slate-200 bg-white/90 hover:bg-slate-50 py-2 text-xs font-bold text-[#0b1320] transition cursor-pointer"
            >
              {t("Use a different email", "استخدام بريد إلكتروني آخر")}
            </button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-3.5">
            <div>
              <label className="block text-[11px] font-bold text-[#1e293b] mb-1">
                {t("Email Address", "البريد الإلكتروني")}
              </label>
              <div className="relative">
                <FaEnvelope size={13} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t("Enter your email address", "أدخل بريدك الإلكتروني")}
                  className="w-full rounded-xl border border-slate-200/90 bg-slate-50/70 pl-9 pr-3.5 py-2.5 sm:py-2 text-base sm:text-[13px] font-medium text-[#0b1320] placeholder:text-slate-400 outline-none focus:border-[#027C45] focus:bg-white focus:ring-2 focus:ring-[#027C45]/15 transition"
                />
              </div>
            </div>

            <button
              type="submit"
              className="group relative overflow-hidden w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#027C45] hover:bg-[#02693a] py-2.5 text-[13px] font-bold !text-white shadow-[0_10px_24px_-6px_rgba(2,124,69,0.5)] transition cursor-pointer"
            >
              <span>{t("Send Reset Link", "إرسال رابط الاستعادة")}</span>
              <FaChevronRight size={12} className="transition-transform group-hover:translate-x-0.5" />
            </button>
          </form>
        )}

        <div className="mt-4 pt-3.5 border-t border-slate-100 text-center text-[11px] font-medium text-slate-500">
          <Link href="/sign-in" className="inline-flex items-center gap-1 font-bold text-[#027C45] hover:underline">
            <FaChevronLeft size={10} />
            <span>{t("Back to Sign In", "العودة إلى تسجيل الدخول")}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
