import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import {
  Shield,
  Lock,
  User,
  Mail,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  ShieldCheck,
  History,
  Moon,
  Sun,
  ArrowRight,
  Fingerprint,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { getAuthErrorMessage } from '../api/auth';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { login, register, isAuthenticated } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // If already authenticated, redirect to dashboard
  useEffect(() => {
    if (isAuthenticated) {
      const from = (location.state as { from?: { pathname: string } })?.from?.pathname || '/dashboard';
      navigate(from, { replace: true });
    }
  }, [isAuthenticated, navigate, location.state]);

  // Session expired notice
  useEffect(() => {
    if (searchParams.get('session_expired')) {
      setErrorMsg('Your session has expired or is invalid. Please sign in again.');
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsLoading(true);

    try {
      if (mode === 'login') {
        await login({ username, password });
        navigate('/dashboard', { replace: true });
      } else {
        // Register Investigator
        if (!email.trim()) {
          setErrorMsg('Email address is required for registration.');
          setIsLoading(false);
          return;
        }
        await register({ username, email, password });
        setSuccessMsg('Investigator account created successfully! You can now sign in.');
        setMode('login');
        setPassword('');
      }
    } catch (err: unknown) {
      setErrorMsg(getAuthErrorMessage(err, 'An error occurred during authentication.'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="sv-login-shell flex min-h-screen items-center justify-center p-4 text-slate-900 selection:bg-blue-600 selection:text-white dark:text-slate-100 sm:p-8">
      <div aria-hidden="true" className="sv-login-cyber-bg" />
      <div className="sv-login-window">
        <div className="sv-login-chrome">
          <span className="sv-login-window-title">SECUREVAULT <span>/</span> AUTHENTICATION PORTAL</span>
          <div className="sv-login-chrome-actions">
            <span className="sv-login-encryption-label"><ShieldCheck className="h-3 w-3" /> ENCRYPTED</span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
              title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
              className="sv-login-theme-toggle inline-flex h-8 w-8 items-center justify-center rounded-lg transition"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="sv-login-layout">
      <section className="sv-login-visual relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:px-12 lg:py-10 xl:px-16">
        <div aria-hidden="true" className="sv-login-grid absolute inset-0" />
        <div aria-hidden="true" className="sv-login-orbit sv-login-orbit-one absolute -right-36 top-8 h-[34rem] w-[34rem] rounded-full" />
        <div aria-hidden="true" className="sv-login-orbit sv-login-orbit-two absolute -right-12 top-32 h-[26rem] w-[26rem] rounded-full" />
        <div aria-hidden="true" className="sv-login-orbit sv-login-orbit-three absolute right-16 top-56 h-[14rem] w-[14rem] rounded-full" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="sv-login-brand-mark flex h-12 w-12 items-center justify-center rounded-2xl">
            <Shield className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="sv-login-brand-name text-xl font-bold tracking-tight">SecureVault</span>
              <span className="sv-login-version rounded-md border border-blue-400/30 bg-blue-500/15 px-2 py-0.5 text-[10px] font-bold text-blue-200">2.0</span>
            </div>
            <p className="sv-login-brand-caption mt-0.5 text-xs text-slate-400">Digital Evidence Management</p>
          </div>
        </div>

        <div className="relative z-10 my-auto max-w-2xl py-16">
          <div className="sv-login-eyebrow mb-6 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em]">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]" />
            Digital evidence integrity
          </div>
          <h1 className="max-w-xl text-4xl font-bold leading-[1.12] tracking-tight text-white xl:text-5xl">
            Every detail matters.
            <span className="mt-2 block bg-gradient-to-r from-blue-300 to-cyan-200 bg-clip-text text-transparent">
              Every record accountable.
            </span>
          </h1>
          <p className="sv-login-description mt-6 max-w-xl text-sm leading-7 text-slate-300">
            A secure workspace for preserving digital evidence, verifying integrity, and maintaining a transparent chain of custody.
          </p>

          <div className="sv-login-flow mt-9 max-w-xl rounded-2xl p-4 sm:p-5">
            <p className="mb-4 text-[9px] font-bold uppercase tracking-[0.2em] text-blue-100/60">Evidence integrity workflow</p>
            <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-2">
              <div className="sv-login-flow-step">
                <span className="sv-login-flow-index">01</span>
                <strong>Evidence</strong>
                <small>Encrypted ingest</small>
              </div>
              <ArrowRight className="h-4 w-4 text-blue-200/50" />
              <div className="sv-login-flow-step">
                <span className="sv-login-flow-index">02</span>
                <strong>Fingerprint</strong>
                <small>SHA-256 digest</small>
              </div>
              <ArrowRight className="h-4 w-4 text-blue-200/50" />
              <div className="sv-login-flow-step">
                <span className="sv-login-flow-index">03</span>
                <strong>Custody</strong>
                <small>Auditable record</small>
              </div>
            </div>
          </div>

          <div className="mt-3 grid max-w-xl grid-cols-2 gap-3">
            <div className="sv-login-proof-card rounded-2xl p-4">
              <div className="sv-login-proof-title flex items-center gap-2 text-sm font-semibold text-white">
                <Lock className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />
                Encrypted at rest
              </div>
              <p className="sv-login-proof-copy mt-2 text-xs leading-5 text-slate-400">Protected evidence files with authenticated encryption.</p>
            </div>
            <div className="sv-login-proof-card rounded-2xl p-4">
              <div className="sv-login-proof-title flex items-center gap-2 text-sm font-semibold text-white">
                <Fingerprint className="h-4 w-4 text-blue-700 dark:text-blue-300" />
                SHA-256 integrity
              </div>
              <p className="sv-login-proof-copy mt-2 text-xs leading-5 text-slate-400">Verify every artifact against its original fingerprint.</p>
            </div>
            <div className="sv-login-proof-card rounded-2xl p-4">
              <div className="sv-login-proof-title flex items-center gap-2 text-sm font-semibold text-white">
                <ShieldCheck className="h-4 w-4 text-indigo-700 dark:text-violet-300" />
                Controlled access
              </div>
              <p className="sv-login-proof-copy mt-2 text-xs leading-5 text-slate-400">Role-based access for investigators and administrators.</p>
            </div>
            <div className="sv-login-proof-card rounded-2xl p-4">
              <div className="sv-login-proof-title flex items-center gap-2 text-sm font-semibold text-white">
                <History className="h-4 w-4 text-amber-700 dark:text-amber-300" />
                Audit-ready trail
              </div>
              <p className="sv-login-proof-copy mt-2 text-xs leading-5 text-slate-400">Traceable activity across the evidence lifecycle.</p>
            </div>
          </div>
        </div>

        <div className="sv-login-footer relative z-10 flex items-center justify-between border-t border-white/10 pt-5 text-[11px] text-slate-500">
          <span>SecureVault 2.0</span>
          <span className="font-mono tracking-wide">FORENSIC INTEGRITY SYSTEM</span>
        </div>
      </section>

      <main className="sv-login-stage relative flex min-h-0 items-center justify-center overflow-hidden px-5 py-20 sm:px-8 lg:px-10 lg:py-12">
        <div aria-hidden="true" className="sv-login-light sv-login-light-blue pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full blur-3xl" />
        <div aria-hidden="true" className="sv-login-light sv-login-light-violet pointer-events-none absolute -bottom-28 -left-24 h-80 w-80 rounded-full blur-3xl" />

        <div className="relative z-10 w-full max-w-[460px]">
          <div className="sv-login-mobile-brand mb-7 flex items-center justify-center gap-3 lg:hidden">
            <div className="sv-login-brand-mark flex h-11 w-11 items-center justify-center rounded-2xl text-blue-600">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">SecureVault</span>
                <span className="rounded-md bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">2.0</span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Digital Evidence Management</p>
            </div>
          </div>

          <div className="sv-login-card relative rounded-[1.75rem] p-6 sm:p-9">
            <div className="sv-login-card-heading mb-7">
              <div className="mb-4 flex items-center justify-between gap-3">
                <p className="sv-login-card-kicker inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em]">
                  <KeyRound className="h-3.5 w-3.5" />
                  Secure sign-in
                </p>
                <span className="sv-login-access-label hidden items-center gap-1.5 text-[10px] font-semibold sm:inline-flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Authorized access
                </span>
              </div>
              <h2 className="text-[1.75rem] font-bold tracking-tight text-slate-900 dark:text-white">
                {mode === 'login' ? 'Welcome back' : 'Create your account'}
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                {mode === 'login'
                  ? 'Sign in to continue to your secure evidence workspace.'
                  : 'Register as an investigator to request access to SecureVault.'}
              </p>
            </div>

            <div className="sv-login-mode-switch mb-7 grid grid-cols-2 rounded-xl p-1">
              <button
                type="button"
                aria-pressed={mode === 'login'}
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                }}
                className={`rounded-lg px-3 py-2.5 text-sm font-semibold transition-all ${
                  mode === 'login'
                    ? 'is-active'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                aria-pressed={mode === 'register'}
                onClick={() => {
                  setMode('register');
                  setErrorMsg(null);
                }}
                className={`rounded-lg px-3 py-2.5 text-sm font-semibold transition-all ${
                  mode === 'register'
                    ? 'is-active'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                Register
              </button>
            </div>

            {errorMsg && (
              <div role="alert" className="mb-5 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="font-medium">{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div role="status" className="mb-5 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="font-medium">{successMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label htmlFor="username" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                  {mode === 'login' ? 'Username or email' : 'Username'}
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    minLength={3}
                    maxLength={50}
                    pattern="[a-zA-Z0-9_.\x2D]+"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={mode === 'login' ? 'Enter your username or email' : 'Choose a username'}
                    className="sv-login-field h-12 w-full rounded-xl border pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 dark:text-white"
                  />
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label htmlFor="email" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Official email address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      minLength={5}
                      maxLength={100}
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@agency.gov"
                      className="sv-login-field h-12 w-full rounded-xl border pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 dark:text-white"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="password" className="mb-2 flex items-center justify-between text-sm font-semibold text-slate-700 dark:text-slate-200">
                  <span>Password</span>
                  {mode === 'register' && <span className="text-[11px] font-medium text-slate-400">8-72 characters</span>}
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    minLength={mode === 'register' ? 8 : undefined}
                    maxLength={mode === 'register' ? 72 : undefined}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="sv-login-field h-12 w-full rounded-xl border pl-11 pr-12 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="sv-login-submit mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white transition focus:outline-none focus:ring-4 focus:ring-blue-500/25 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isLoading ? (
                  <LoadingSpinner size="sm" />
                ) : (
                  <>
                    <span>{mode === 'login' ? 'Sign in securely' : 'Create investigator account'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-7 flex items-center justify-center gap-2 border-t border-slate-100 pt-5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <ShieldAlert className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Protected access for authorized personnel</span>
            </div>
          </div>

          <p className="mt-5 text-center text-[11px] text-slate-400 dark:text-slate-500">
            SecureVault 2.0 <span className="mx-1.5">•</span> Digital Evidence Management
          </p>
        </div>
      </main>
        </div>
      </div>
    </div>
  );
};
