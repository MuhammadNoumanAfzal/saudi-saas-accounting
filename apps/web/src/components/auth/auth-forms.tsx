import { useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { ArrowRight, Check, Eye, EyeOff, Lock, Mail, User, AlertCircle } from "lucide-react";
import { useLocalAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/utils";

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
      setError(res.error || "Invalid email or password.");
      return;
    }
    setLocation("/finance");
  };

  return (
    <div className="w-full max-w-[440px] rounded-3xl border border-[#dceae3] bg-white p-7 sm:p-8 shadow-[0_20px_50px_-15px_rgba(7,31,25,0.12)]">
      <div className="text-center mb-6">
        <img
          src="/kb-daftar-logo.png"
          alt="KB Daftar"
          className="mx-auto h-12 w-12 rounded-2xl shadow-md mb-3"
        />
        <h2 className="text-2xl font-black tracking-tight text-[#0b1320]">
          {t("Sign in to KB Daftar", "تسجيل الدخول إلى KB Daftar")}
        </h2>
        <p className="mt-1 text-xs font-medium text-[#475569]">
          {t("Access your ZATCA & SOCPA accounting workspace", "ادخل إلى مساحة عملك المحاسبية المعتمدة")}
        </p>
      </div>

      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
          <AlertCircle size={15} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-[#0b1320] mb-1.5">
            {t("Email Address", "البريد الإلكتروني")}
          </label>
          <div className="relative">
            <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.sa"
              className="w-full rounded-xl border border-[#d6e4de] bg-[#fbfdfc] pl-10 pr-4 py-2.5 text-sm font-medium text-[#0b1320] outline-none focus:border-[#0e7c55] focus:bg-white transition"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#0b1320] mb-1.5">
            {t("Password", "كلمة المرور")}
          </label>
          <div className="relative">
            <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type={showPw ? "text" : "password"}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-[#d6e4de] bg-[#fbfdfc] pl-10 pr-10 py-2.5 text-sm font-medium text-[#0b1320] outline-none focus:border-[#0e7c55] focus:bg-white transition"
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0e7c55] cursor-pointer"
              aria-label="Toggle password visibility"
            >
              {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="group relative overflow-hidden w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0a6847] via-[#0e8a5f] to-[#085a3e] py-3 text-sm font-bold !text-white shadow-lg shadow-[#0e7c55]/25 hover:brightness-110 disabled:opacity-60 transition cursor-pointer"
        >
          <span>{submitting ? t("Signing in...", "جاري الدخول...") : t("Sign In", "تسجيل الدخول")}</span>
          <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
        </button>
      </form>

      <div className="mt-6 pt-5 border-t border-[#edf3f0] text-center text-xs font-medium text-[#475569]">
        {t("Don't have an account?", "ليس لديك حساب بعد؟")}{" "}
        <Link href="/sign-up" className="font-extrabold text-[#0e7c55] hover:underline">
          {t("Create Free Account", "إنشاء حساب مجاني")}
        </Link>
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
      setError(res.error || "Unable to create account.");
      return;
    }
    setLocation("/finance");
  };

  return (
    <div className="w-full max-w-[460px] rounded-3xl border border-[#dceae3] bg-white p-7 sm:p-8 shadow-[0_20px_50px_-15px_rgba(7,31,25,0.12)]">
      <div className="text-center mb-5">
        <img
          src="/kb-daftar-logo.png"
          alt="KB Daftar"
          className="mx-auto h-12 w-12 rounded-2xl shadow-md mb-3"
        />
        <h2 className="text-2xl font-black tracking-tight text-[#0b1320]">
          {t("Create your KB Daftar account", "أنشئ حسابك في KB Daftar")}
        </h2>
        <p className="mt-1 text-xs font-medium text-[#475569]">
          {t("Instant access — no OTP delay", "دخول فوري وسريع بدون تعقيد")}
        </p>
      </div>

      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
          <AlertCircle size={15} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-3.5">
        <div>
          <label className="block text-xs font-bold text-[#0b1320] mb-1">
            {t("Full Name", "الاسم الكامل")}
          </label>
          <div className="relative">
            <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              required
              minLength={2}
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={t("Muhammad Al-Rashid", "محمد الراشد")}
              className="w-full rounded-xl border border-[#d6e4de] bg-[#fbfdfc] pl-10 pr-4 py-2.5 text-sm font-medium text-[#0b1320] outline-none focus:border-[#0e7c55] focus:bg-white transition"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#0b1320] mb-1">
            {t("Work Email", "البريد الإلكتروني")}
          </label>
          <div className="relative">
            <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.sa"
              className="w-full rounded-xl border border-[#d6e4de] bg-[#fbfdfc] pl-10 pr-4 py-2.5 text-sm font-medium text-[#0b1320] outline-none focus:border-[#0e7c55] focus:bg-white transition"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#0b1320] mb-1">
            {t("Password", "كلمة المرور")}
          </label>
          <div className="relative">
            <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type={showPw ? "text" : "password"}
              required
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 8 chars (A-z, 0-9, !@#$)"
              className="w-full rounded-xl border border-[#d6e4de] bg-[#fbfdfc] pl-10 pr-10 py-2.5 text-sm font-medium text-[#0b1320] outline-none focus:border-[#0e7c55] focus:bg-white transition"
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0e7c55] cursor-pointer"
            >
              {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {/* Live Password Strength Checklist */}
          <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px] font-semibold">
            {[
              { ok: rules.length, label: t("8+ characters", "8 أحرف على الأقل") },
              { ok: rules.letter, label: t("1 Letter (A-Z)", "حرف واحد") },
              { ok: rules.number, label: t("1 Number (0-9)", "رقم واحد") },
              { ok: rules.symbol, label: t("1 Symbol (!@#$)", "رمز خاص (!@#$)") },
            ].map((r, i) => (
              <div
                key={i}
                className={`flex items-center gap-1.5 ${r.ok ? "text-[#0e7c55]" : "text-slate-400"}`}
              >
                <span
                  className={`flex h-3.5 w-3.5 items-center justify-center rounded-full ${
                    r.ok ? "bg-[#0e7c55] text-white" : "bg-slate-200 text-slate-400"
                  }`}
                >
                  <Check size={9} />
                </span>
                <span>{r.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#0b1320] mb-1">
            {t("Confirm Password", "تأكيد كلمة المرور")}
          </label>
          <div className="relative">
            <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type={showConfirm ? "text" : "password"}
              required
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              className="w-full rounded-xl border border-[#d6e4de] bg-[#fbfdfc] pl-10 pr-10 py-2.5 text-sm font-medium text-[#0b1320] outline-none focus:border-[#0e7c55] focus:bg-white transition"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0e7c55] cursor-pointer"
            >
              {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {confirmPassword.length > 0 && (
            <div
              className={`mt-1 text-[11px] font-bold ${
                passwordsMatch ? "text-[#0e7c55]" : "text-red-600"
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
          className="group relative overflow-hidden w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0a6847] via-[#0e8a5f] to-[#085a3e] py-3 text-sm font-bold !text-white shadow-lg shadow-[#0e7c55]/25 hover:brightness-110 disabled:opacity-50 transition cursor-pointer mt-2"
        >
          <span>
            {submitting
              ? t("Creating Workspace...", "جاري إنشاء الحساب...")
              : t("Create Free Account", "إنشاء حساب مجاني")}
          </span>
          <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
        </button>
      </form>

      <div className="mt-5 pt-4 border-t border-[#edf3f0] text-center text-xs font-medium text-[#475569]">
        {t("Already have an account?", "لديك حساب بالفعل؟")}{" "}
        <Link href="/sign-in" className="font-extrabold text-[#0e7c55] hover:underline">
          {t("Sign In", "تسجيل الدخول")}
        </Link>
      </div>
    </div>
  );
}
