"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  BarChart3,
  CalendarDays,
  Eye,
  EyeOff,
  FileText,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";

type Mode = "login" | "forgot" | "reset";

const FEATURES = [
  { icon: Users, label: "Manage\nStudents" },
  { icon: GraduationCap, label: "Manage\nAdmissions" },
  { icon: Wallet, label: "Track\nFees" },
  { icon: BarChart3, label: "View\nResults" },
  { icon: CalendarDays, label: "Generate\nTimetable" },
  { icon: FileText, label: "Access\nReports" },
];

const DEMO_ACCOUNTS = [
  { label: "Super Admin", email: "admin@sgst.edu.pk", pass: "Admin@1234", badge: "Full Access" },
  { label: "Principal", email: "principal@sgst.edu.pk", pass: "Principal@1234", badge: "Academic" },
  { label: "Recripter", email: "recripter@sgst.edu.pk", pass: "Recripter@1234", badge: "Office" },
];

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [logo, setLogo] = useState("/branding/school-logo.png");
  const [schoolName, setSchoolName] = useState("Smart Grammar School Sub Campus Shapuk");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlToken = params.get("token");
    const id = urlToken
      ? setTimeout(() => {
          setToken(urlToken);
          setMode("reset");
        }, 0)
      : null;
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data) => {
        if (data.school?.logoUrl) setLogo(data.school.logoUrl);
        if (data.school?.name) setSchoolName(data.school.name);
        if (data.user) router.replace("/dashboard");
      })
      .catch(() => undefined);
    return () => {
      if (id !== null) clearTimeout(id);
    };
  }, [router]);

  async function submitCredentials(targetEmail: string, targetPassword: string) {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, password: targetPassword, remember }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Unable to sign in.");
      router.replace(data.redirectTo ?? "/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(event: React.FormEvent) {
    event.preventDefault();
    await submitCredentials(email, password);
  }

  async function handleForgot(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Unable to process the request.");
      setInfo(
        data.devResetPath
          ? `${data.message} Development link: ${window.location.origin}${data.devResetPath} — open it to set a new password.`
          : data.message,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to process the request.");
    } finally {
      setLoading(false);
    }
  }

  async function handleReset(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password: newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Unable to reset the password.");
      setInfo(data.message);
      setMode("login");
      setPassword("");
      setNewPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reset the password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen w-full flex-col overflow-hidden bg-white lg:flex-row">
      {/* LEFT BRAND PANEL */}
      <section className="relative flex w-full flex-col items-center justify-between overflow-hidden bg-[#011c6b] px-6 pt-10 pb-16 text-white lg:w-[52%] lg:px-10 lg:pt-12 lg:pb-20">
        {/* Deep royal gradient background */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 20% 15%, rgba(28, 78, 216, 0.55), transparent 48%), radial-gradient(circle at 80% 70%, rgba(1, 22, 88, 0.85), transparent 55%), linear-gradient(160deg, #00144d 0%, #01257a 48%, #041d63 100%)",
          }}
        />
        {/* Subtle dot grid top-left */}
        <div
          className="pointer-events-none absolute top-0 left-0 h-56 w-56 opacity-25"
          style={{
            backgroundImage: "radial-gradient(circle, rgba(255,255,255,0.65) 1.5px, transparent 1.5px)",
            backgroundSize: "16px 16px",
          }}
        />
        {/* Subtle curved highlight sweep */}
        <div className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-gold/10 blur-3xl" />

        {/* Content */}
        <div className="relative z-10 flex w-full max-w-md flex-col items-center text-center">
          <div className="relative mb-5 h-32 w-32 drop-shadow-[0_10px_28px_rgba(0,0,0,0.45)] sm:h-36 sm:w-36">
            <Image
              src={logo}
              alt={`${schoolName} logo`}
              width={144}
              height={144}
              priority
              className="h-full w-full object-contain"
            />
          </div>

          <h1 className="text-3xl leading-tight font-bold tracking-tight text-white drop-shadow-sm sm:text-4xl">
            Smart Grammar School
          </h1>
          <p className="mt-1 text-xl font-bold tracking-tight text-gold sm:text-2xl">Sub Campus Shapuk</p>

          {/* Tagline with flanking gold lines */}
          <div className="mt-4 flex w-full items-center justify-center gap-3">
            <span className="h-[1.5px] flex-1 bg-gradient-to-r from-transparent via-gold/80 to-gold" />
            <span className="text-xs font-medium tracking-[0.14em] text-white/95 italic sm:text-sm">
              Learn &bull; Create &bull; Innovate
            </span>
            <span className="h-[1.5px] flex-1 bg-gradient-to-l from-transparent via-gold/80 to-gold" />
          </div>

          {/* 3x2 frosted feature grid */}
          <div className="mt-8 grid w-full grid-cols-3 overflow-hidden rounded-2xl border border-white/25 bg-white/10 shadow-[0_14px_40px_rgba(1,12,51,0.35)] backdrop-blur-md">
            {FEATURES.map((feat, idx) => {
              const Icon = feat.icon;
              const rightBorder = idx % 3 !== 2 ? "border-r border-white/15" : "";
              const bottomBorder = idx < 3 ? "border-b border-white/15" : "";
              return (
                <div
                  key={feat.label}
                  className={`flex flex-col items-center justify-center gap-2 px-3 py-5 text-center transition hover:bg-white/10 ${rightBorder} ${bottomBorder}`}
                >
                  <Icon className="h-7 w-7 text-gold drop-shadow-sm" strokeWidth={1.9} />
                  <span className="text-[11px] leading-tight font-medium whitespace-pre-line text-white/95 sm:text-xs">
                    {feat.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom gold & navy sweeping wave */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-0">
          <svg viewBox="0 0 800 110" className="block h-18 w-full sm:h-22" preserveAspectRatio="none">
            <path d="M0,45 C220,10 520,85 800,35 L800,110 L0,110 Z" fill="#f4bf10" />
            <path d="M0,62 C250,25 530,98 800,56 L800,110 L0,110 Z" fill="#011658" />
          </svg>
        </div>

        <p className="relative z-10 mt-8 self-start text-sm font-medium text-white/95 italic drop-shadow-sm sm:text-base">
          Building a Better Future Together
        </p>

        {/* Smooth curved white divider separating left & right on desktop */}
        <svg
          viewBox="0 0 60 800"
          className="pointer-events-none absolute top-0 -right-px hidden h-full w-10 text-white lg:block"
          preserveAspectRatio="none"
        >
          <path d="M60,0 C12,240 8,560 60,800 L60,0 Z" fill="currentColor" />
        </svg>
      </section>

      {/* RIGHT LOGIN FORM PANEL */}
      <section className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-white px-6 py-12 sm:px-12">
        {/* Top-right diagonal navy & gold corner accent */}
        <svg
          viewBox="0 0 420 120"
          className="pointer-events-none absolute top-0 right-0 w-72 sm:w-96"
          preserveAspectRatio="none"
        >
          <path d="M40,0 Q260,30 420,95 L420,0 Z" fill="#f4bf10" />
          <path d="M130,0 Q300,20 420,76 L420,0 Z" fill="#011c6b" />
        </svg>

        {/* Bottom-right soft wave accent */}
        <svg
          viewBox="0 0 420 90"
          className="pointer-events-none absolute right-0 bottom-0 left-0 w-full opacity-55"
          preserveAspectRatio="none"
        >
          <path d="M0,75 C160,95 300,30 420,55 L420,90 L0,90 Z" fill="#e5edff" />
        </svg>

        {/* Faint school crest watermark */}
        <div className="pointer-events-none absolute top-1/2 -right-24 hidden h-80 w-80 -translate-y-1/2 opacity-[0.045] sm:block">
          <Image src={logo} alt="" width={320} height={320} className="h-full w-full object-contain" />
        </div>

        <div className="relative z-10 w-full max-w-md">
          <div className="text-center">
            <h2 className="text-3xl font-extrabold tracking-tight text-navy sm:text-[34px]">
              {mode === "login"
                ? "Welcome Back!"
                : mode === "forgot"
                  ? "Reset Password"
                  : "Set New Password"}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              {mode === "login"
                ? "Sign in to your school management portal"
                : mode === "forgot"
                  ? "Enter your registered email to receive a reset link"
                  : "Choose a strong new password for your account"}
            </p>
            <div className="mx-auto mt-4 h-[2px] w-44 rounded-full bg-gradient-to-r from-transparent via-gold to-transparent" />
          </div>

          {error && (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}
          {info && (
            <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm break-words text-emerald-800">
              {info}
            </div>
          )}

          {mode === "login" && (
            <form onSubmit={handleLogin} className="mt-7 space-y-4">
              {/* Email Input */}
              <div className="flex items-stretch overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition focus-within:border-navy focus-within:ring-2 focus-within:ring-navy/15">
                <span className="grid w-13 shrink-0 place-items-center border-r border-slate-200 bg-slate-50 text-navy">
                  <Mail className="h-5 w-5" />
                </span>
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email Address"
                  className="w-full bg-transparent px-4 py-3.5 text-sm text-ink outline-none placeholder:text-slate-400"
                />
              </div>

              {/* Password Input */}
              <div className="flex items-stretch overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition focus-within:border-navy focus-within:ring-2 focus-within:ring-navy/15">
                <span className="grid w-13 shrink-0 place-items-center border-r border-slate-200 bg-slate-50 text-navy">
                  <Lock className="h-5 w-5" />
                </span>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full bg-transparent px-4 py-3.5 text-sm text-ink outline-none placeholder:text-slate-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="px-3.5 text-slate-500 transition hover:text-navy"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>

              {/* Remember Me / Forgot Password */}
              <div className="flex items-center justify-between pt-1 text-sm">
                <label className="flex cursor-pointer items-center gap-2 text-ink">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 accent-[#011658]"
                  />
                  Remember Me
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMode("forgot");
                    setError(null);
                    setInfo(null);
                  }}
                  className="font-semibold text-navy hover:underline"
                >
                  Forgot Password?
                </button>
              </div>

              {/* Log In Button */}
              <button
                type="submit"
                disabled={loading}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border-b-[3px] border-gold bg-navy px-4 py-3.5 text-sm font-bold text-white shadow-[0_8px_22px_-6px_rgba(1,22,88,0.55)] transition hover:bg-navy-2 active:scale-[0.99] disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
                {loading ? "Signing in..." : "Log In"}
              </button>

              {/* OR divider */}
              <div className="flex items-center gap-3 py-1">
                <span className="h-px flex-1 bg-slate-200" />
                <span className="text-[11px] font-semibold tracking-wider text-slate-400">OR</span>
                <span className="h-px flex-1 bg-slate-200" />
              </div>

              {/* Register hint button matching reference */}
              <button
                type="button"
                onClick={() =>
                  setInfo("New staff accounts are created by the Super Admin inside User Management.")
                }
                className="flex w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-navy/80 bg-white px-4 py-3 text-sm font-semibold text-navy transition hover:bg-mist"
              >
                <UserPlus className="h-4 w-4" />
                Register New Account
              </button>
            </form>
          )}

          {mode === "forgot" && (
            <form onSubmit={handleForgot} className="mt-7 space-y-4">
              <div className="flex items-stretch overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition focus-within:border-navy focus-within:ring-2 focus-within:ring-navy/15">
                <span className="grid w-13 shrink-0 place-items-center border-r border-slate-200 bg-slate-50 text-navy">
                  <Mail className="h-5 w-5" />
                </span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Registered Email Address"
                  className="w-full bg-transparent px-4 py-3.5 text-sm text-ink outline-none placeholder:text-slate-400"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-b-[3px] border-gold bg-navy px-4 py-3.5 text-sm font-bold text-white transition hover:bg-navy-2 disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                Generate Reset Link
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                  setInfo(null);
                }}
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-navy transition hover:bg-mist"
              >
                Back to Log In
              </button>
            </form>
          )}

          {mode === "reset" && (
            <form onSubmit={handleReset} className="mt-7 space-y-4">
              <div className="flex items-stretch overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition focus-within:border-navy focus-within:ring-2 focus-within:ring-navy/15">
                <span className="grid w-13 shrink-0 place-items-center border-r border-slate-200 bg-slate-50 text-navy">
                  <Lock className="h-5 w-5" />
                </span>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New Password"
                  className="w-full bg-transparent px-4 py-3.5 text-sm text-ink outline-none placeholder:text-slate-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="px-3.5 text-slate-500 hover:text-navy"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-b-[3px] border-gold bg-navy px-4 py-3.5 text-sm font-bold text-white transition hover:bg-navy-2 disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                Update Password
              </button>
            </form>
          )}

          {/* Temporary Demo Accounts for testing all 3 dashboards */}
          <div className="mt-6 rounded-2xl border border-slate-200 bg-mist/70 p-3.5">
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-navy uppercase">
              <ShieldCheck className="h-3.5 w-3.5 text-gold" />
              Temporary Demo Accounts (Click to Sign In)
            </p>
            <div className="grid gap-1.5 sm:grid-cols-3">
              {DEMO_ACCOUNTS.map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setMode("login");
                    setEmail(acct.email);
                    setPassword(acct.pass);
                    void submitCredentials(acct.email, acct.pass);
                  }}
                  className="group rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-center transition hover:border-navy hover:bg-gold-soft/40 disabled:opacity-60"
                >
                  <p className="text-xs font-bold text-navy">{acct.label}</p>
                  <p className="mt-0.5 text-[10px] text-slate-500">{acct.badge}</p>
                </button>
              ))}
            </div>
          </div>

          <p className="mt-6 text-center text-xs text-slate-500">
            &copy; {new Date().getFullYear()} Smart Grammar School. All rights reserved.
          </p>
        </div>
      </section>
    </main>
  );
}
