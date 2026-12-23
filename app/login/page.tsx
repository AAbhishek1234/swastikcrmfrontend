'use client';

import React, { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import Image from 'next/image';
import { Lock, User as UserIcon, Eye, EyeOff, ArrowRight, CalendarDays, UsersRound, BarChart3 } from 'lucide-react';
import { toast } from 'sonner';
import { loginUser, clearError } from '../../lib/store/slices/authSlice';
import { RootState, AppDispatch } from '../../lib/store/store';
import { Spinner } from '../../components/ui';
import { DEVICE_BLOCKED_KEY, LAPTOP_ONLY_MESSAGE } from '../../lib/device';

type FieldErrors = { username?: string; password?: string };

// The login screen always uses the light brand look, whatever theme the app is set to.
// Heading weights are set inline: theme.css styles h1–h6 outside a CSS layer, which beats font-bold.
const NAVY = '#0B1F4F';

const FEATURES = [
  { icon: CalendarDays, label: ['Manage', 'Appointments'] },
  { icon: UsersRound, label: ['Track', 'Patients'] },
  { icon: BarChart3, label: ['Enquiry', 'Reports'] },
];

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const dispatch = useDispatch<AppDispatch>();
  const { isAuthenticated, loading, error } = useSelector((state: RootState) => state.auth);

  useEffect(() => { dispatch(clearError()); }, [dispatch]);
  // "?expired=1" is only a signal for proxy.ts to clear the old cookie; by now it has done its job.
  useEffect(() => { if (window.location.search) window.history.replaceState(null, '', '/login'); }, []);
  // Signed out because a sales executive opened the CRM outside the office network
  useEffect(() => {
    if (!sessionStorage.getItem('crm-network-blocked')) return;
    sessionStorage.removeItem('crm-network-blocked');
    toast.error('The CRM can only be used from the office network. Connect to the office WiFi and sign in again.', { duration: 10000 });
  }, []);
  // Signed out because an agent opened the CRM on a phone or tablet
  useEffect(() => {
    if (!sessionStorage.getItem(DEVICE_BLOCKED_KEY)) return;
    sessionStorage.removeItem(DEVICE_BLOCKED_KEY);
    toast.error(LAPTOP_ONLY_MESSAGE, { duration: 10000 });
  }, []);
  // Full page load, not router.push: the client router may hold a "/dashboard → /login" redirect it
  // cached while signed out (proxy.ts), and would replay it instead of asking the server again.
  useEffect(() => { if (isAuthenticated) window.location.replace('/dashboard'); }, [isAuthenticated]);

  const validate = (): boolean => {
    const e: FieldErrors = {};
    if (!username.trim()) e.username = 'Username is required';
    else if (username.trim().length < 3) e.username = 'Minimum 3 characters';
    if (!password) e.password = 'Password is required';
    else if (password.length < 6) e.password = 'Minimum 6 characters';
    setFieldErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    dispatch(clearError());
    if (!validate()) return;
    try {
      await dispatch(loginUser({ username, password })).unwrap();
      toast.success('Logged in successfully');
      // The effect above navigates once isAuthenticated flips.
    } catch (err: unknown) {
      const msg = typeof err === 'string' ? err : 'Login failed. Please check credentials.';
      // The device message (agent on a phone or tablet) stays up longer so it can be read
      toast.error(msg, msg === LAPTOP_ONLY_MESSAGE ? { duration: 10000 } : undefined);
    }
  };

  // Desktop (lg+) is laid out on the reference design's 1754×897 canvas. `--u` is one design pixel,
  // scaled so the whole canvas always fits the window: same proportions everywhere, never a scrollbar.
  // Below lg (phones, tablets) only the logo and the sign-in card are shown, stacked.
  const u = (n: number) => `calc(${n}*var(--u))`;
  const inputCls = (bad?: string) =>
    `w-full h-[52px] lg:h-[calc(63*var(--u))] pl-12 lg:pl-[calc(78*var(--u))] pr-4 rounded-xl lg:rounded-[calc(13*var(--u))] bg-[#F2F5FD] border text-[15px] lg:text-[calc(19*var(--u))] placeholder:text-[#7B86A3] focus:outline-none focus:bg-white focus:ring-4 disabled:opacity-60 transition ${
      bad ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/10' : 'border-[#D5DDEE] focus:border-[#0A5BB5] focus:ring-[#0A5BB5]/10'
    }`;
  const fieldIcon = 'w-5 h-5 lg:w-[calc(24*var(--u))] lg:h-[calc(24*var(--u))] absolute left-4 lg:left-[calc(29*var(--u))] top-1/2 -translate-y-1/2 text-[#4A5675]';
  const labelCls = 'text-[13px] lg:text-[calc(15*var(--u))] font-bold uppercase tracking-[0.08em]';

  return (
    <div className="relative min-h-[100dvh] lg:h-[100dvh] overflow-hidden font-sans flex items-center justify-center"
      style={{ color: NAVY, background: 'linear-gradient(125deg, #E4EEFD 0%, #DCE8FC 38%, #E8F1FF 62%, #DCE9FC 100%)', ['--u' as string]: 'min(calc(100vw / 1754), calc(100dvh / 897))' }}>
      {/* ── Background decoration ── */}
      <svg className="pointer-events-none absolute inset-0 w-full h-full" viewBox="0 0 1754 897" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="lg-green" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#A6E27C" />
            <stop offset="1" stopColor="#3FAE4E" />
          </linearGradient>
          <linearGradient id="lg-blue" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#7FB4F5" stopOpacity="0.2" />
            <stop offset="1" stopColor="#2F7BE0" />
          </linearGradient>
          <linearGradient id="lg-bgreen" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#B9E89A" stopOpacity="0" />
            <stop offset="1" stopColor="#6CCB52" />
          </linearGradient>
        </defs>
        <path d="M0 330 C 380 230, 760 520, 1180 420 S 1754 260, 1754 260 L1754 0 L0 0 Z" fill="#FFFFFF" opacity="0.35" />
        <path d="M0 620 C 420 520, 820 760, 1300 640 S 1754 520, 1754 520 L1754 897 L0 897 Z" fill="#FFFFFF" opacity="0.28" />
        <path d="M1530 0 C 1600 60, 1680 140, 1754 170 L1754 0 Z" fill="url(#lg-green)" />
        <path d="M1470 0 C 1560 90, 1650 170, 1754 230 L1754 200 C 1660 150, 1590 80, 1530 0 Z" fill="#FFFFFF" opacity="0.75" />
        <path d="M1050 897 C 1300 830, 1550 760, 1754 740 L1754 897 Z" fill="url(#lg-bgreen)" opacity="0.85" />
        <path d="M1240 897 C 1420 850, 1600 800, 1754 790 L1754 897 Z" fill="url(#lg-blue)" />
        <path d="M1000 897 C 1250 820, 1520 770, 1754 760" stroke="#FFFFFF" strokeWidth="3" fill="none" opacity="0.8" />
      </svg>
      <Image src="/brand/login-leaf.png" alt="" loading="eager" width={300} height={297} aria-hidden="true"
        className="pointer-events-none select-none absolute -left-6 bottom-0 w-40 sm:w-52 lg:w-[calc(300*var(--u))] opacity-90" />

      {/* ── Stage: the 1754×897 canvas on desktop, a stacked column on smaller screens ── */}
      <div className="relative z-10 w-full max-w-[520px] lg:max-w-none px-5 py-8 lg:p-0 flex flex-col items-center gap-6 lg:block lg:w-[calc(1754*var(--u))] lg:h-[calc(897*var(--u))]">
        {/* Left: brand */}
        <section className="flex flex-col items-center text-center lg:items-start lg:text-left lg:absolute lg:left-[calc(243*var(--u))] lg:top-[calc(85*var(--u))]">
          <Image src="/brand/swastik-logo.png" alt="Swastik Health Tech — Better Vision. Better Life." width={691} height={247}
            className="w-44 sm:w-52 h-auto lg:w-[calc(350*var(--u))]" loading="eager" />

          <h1 className="hidden lg:block lg:mt-[calc(58*var(--u))] font-heading text-[31px] leading-[1.2] sm:text-[36px] lg:text-[calc(56*var(--u))] lg:leading-[calc(66*var(--u))] tracking-[-0.01em]"
            style={{ color: NAVY, fontWeight: 600 }}>
            Patient Enquiry &amp;<br />
            Appointment{' '}
            <span className="inline-block rounded-full bg-[#D6F3C4] px-3 lg:px-[calc(14*var(--u))] text-[#174D12]" style={{ fontWeight: 700 }}>CRM</span>
          </h1>

          <ul className="hidden lg:flex lg:mt-[calc(32*var(--u))] items-center">
            {FEATURES.map(({ icon: Icon, label }, i) => (
              <li key={label[1]} className="flex items-center">
                {i > 0 && <span className="w-px self-stretch my-3 lg:my-[calc(14*var(--u))] bg-[#B8C6DE]" aria-hidden="true" />}
                <span className="flex flex-col items-center w-[118px] sm:w-[132px] lg:w-[calc(162*var(--u))]">
                  <Icon className="w-8 h-8 lg:w-[calc(36*var(--u))] lg:h-[calc(36*var(--u))] text-[#2E9E3E]" strokeWidth={1.7} />
                  <span className="mt-2 lg:mt-[calc(12*var(--u))] text-sm sm:text-[15px] lg:text-[calc(19*var(--u))] leading-tight font-medium text-center" style={{ color: NAVY }}>
                    {label[0]}<br />{label[1]}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* 3D eye illustration (desktop only), placed where the reference has it */}
        <Image src="/brand/login-eye.png" alt="" loading="eager" width={560} height={320} aria-hidden="true"
          className="hidden lg:block absolute select-none pointer-events-none"
          style={{ left: u(230), top: u(548), width: u(560), height: u(320) }} />

        {/* Right: sign-in card */}
        <section className="relative w-full lg:absolute lg:left-[calc(868*var(--u))] lg:top-[calc(133*var(--u))] lg:w-[calc(690*var(--u))]">
          <div className="relative overflow-hidden rounded-[28px] lg:rounded-[calc(56*var(--u))] border-2 border-white/90 bg-white/75 backdrop-blur-xl px-6 pt-10 pb-8 sm:px-9 lg:px-[calc(66*var(--u))] lg:pt-[calc(67*var(--u))] lg:pb-[calc(67*var(--u))] shadow-[0_40px_80px_-30px_rgba(23,84,190,0.45),0_0_0_1px_rgba(255,255,255,0.6)_inset]">
            {/* green corner swoosh */}
            <svg className="absolute top-0 left-0 w-44 h-20 lg:w-[calc(250*var(--u))] lg:h-[calc(100*var(--u))] pointer-events-none" viewBox="0 0 280 110" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id="lg-card" x1="0" y1="1" x2="1" y2="0">
                  <stop offset="0" stopColor="#B9EC8F" />
                  <stop offset="0.6" stopColor="#5CC94B" />
                  <stop offset="1" stopColor="#3DAE45" stopOpacity="0.9" />
                </linearGradient>
              </defs>
              <path d="M0 110 L0 42 C 0 18, 18 0, 42 0 L 240 0 C 170 8, 80 20, 30 60 C 14 74, 6 92, 0 110 Z" fill="url(#lg-card)" />
            </svg>
            {/* faint medical cross */}
            <div className="absolute top-7 right-7 w-12 h-12 lg:top-[calc(42*var(--u))] lg:right-[calc(42*var(--u))] lg:w-[calc(80*var(--u))] lg:h-[calc(80*var(--u))] pointer-events-none opacity-80" aria-hidden="true">
              <span className="absolute left-1/3 top-0 w-1/3 h-full rounded-lg bg-gradient-to-b from-[#CFE5FF] to-[#E3EFFF]" />
              <span className="absolute top-1/3 left-0 h-1/3 w-full rounded-lg bg-gradient-to-r from-[#CFE5FF] to-[#E3EFFF]" />
            </div>

            <div className="relative">
              <div className="lg:pl-[calc(12*var(--u))]">
                <h2 className="font-heading text-[30px] leading-tight lg:text-[calc(44*var(--u))] lg:leading-[calc(52*var(--u))]" style={{ color: NAVY, fontWeight: 700 }}>Welcome Back</h2>
                <div className="mt-2 h-1 w-12 lg:mt-[calc(11*var(--u))] lg:h-[calc(4*var(--u))] lg:w-[calc(58*var(--u))] rounded-full bg-gradient-to-r from-[#2E9E3E] to-[#7BD35F]" />
                <p className="mt-3 text-[15px] lg:mt-[calc(12*var(--u))] lg:text-[calc(20*var(--u))] lg:leading-[calc(28*var(--u))]" style={{ color: '#1E2F5C' }}>Sign in to access your Swastik Health Tech CRM</p>
              </div>

              {error && (
                <div className="mt-4 lg:mt-[calc(16*var(--u))] p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-sm">{error}</div>
              )}

              <form onSubmit={handleSubmit} noValidate className="mt-6 lg:mt-[calc(39*var(--u))]">
                {/* Username */}
                <div>
                  <label htmlFor="username" className={`block mb-2 lg:mb-[calc(11*var(--u))] lg:pl-[calc(6*var(--u))] ${labelCls}`} style={{ color: NAVY }}>
                    Username <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <UserIcon className={fieldIcon} />
                    <input id="username" type="text" autoComplete="username" placeholder="e.g. admin" value={username}
                      onChange={(e) => { setUsername(e.target.value); setFieldErrors((p) => ({ ...p, username: undefined })); }}
                      disabled={loading} className={inputCls(fieldErrors.username)} style={{ color: NAVY }} />
                  </div>
                  {fieldErrors.username && <p className="mt-1.5 text-xs text-rose-500">{fieldErrors.username}</p>}
                </div>

                {/* Password */}
                <div className="mt-5 lg:mt-[calc(29*var(--u))]">
                  <div className="flex justify-between items-center mb-2 lg:mb-[calc(11*var(--u))] lg:pl-[calc(6*var(--u))]">
                    <label htmlFor="password" className={labelCls} style={{ color: NAVY }}>
                      Password <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-sm lg:text-[calc(17*var(--u))] font-medium text-[#0A4FC2] hover:underline cursor-help" title="Ask your administrator to reset it from the Team page">
                      Forgot Password?
                    </span>
                  </div>
                  <div className="relative">
                    <Lock className={fieldIcon} />
                    <input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter secure password" value={password}
                      onChange={(e) => { setPassword(e.target.value); setFieldErrors((p) => ({ ...p, password: undefined })); }}
                      disabled={loading} className={`${inputCls(fieldErrors.password)} pr-12 lg:pr-[calc(64*var(--u))]`} style={{ color: NAVY }} />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} disabled={loading}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 lg:right-[calc(22*var(--u))] top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#4A5675] hover:text-[#0A5BB5] cursor-pointer">
                      {showPassword ? <EyeOff className="w-5 h-5 lg:w-[calc(24*var(--u))] lg:h-[calc(24*var(--u))]" /> : <Eye className="w-5 h-5 lg:w-[calc(24*var(--u))] lg:h-[calc(24*var(--u))]" />}
                    </button>
                  </div>
                  {fieldErrors.password && <p className="mt-1.5 text-xs text-rose-500">{fieldErrors.password}</p>}
                </div>

                <div className="mt-7 lg:mt-[calc(43*var(--u))] lg:px-[calc(10*var(--u))]">
                  <button type="submit" disabled={loading}
                    className="w-full h-14 lg:h-[calc(70*var(--u))] rounded-full text-white text-lg lg:text-[calc(23*var(--u))] font-semibold flex items-center justify-center gap-2.5 lg:gap-[calc(14*var(--u))] cursor-pointer transition hover:brightness-110 hover:-translate-y-px active:translate-y-0 disabled:opacity-70 disabled:cursor-wait shadow-[0_14px_28px_-12px_rgba(1,73,164,0.6)]"
                    style={{ background: 'linear-gradient(90deg, #0346A3 0%, #0A55B0 45%, #1F7F8A 72%, #45BB57 100%)' }}>
                    {loading ? (
                      <><Spinner size={7} color="#fff" />Authenticating...</>
                    ) : (
                      <>Secure Sign In <ArrowRight className="w-5 h-5 lg:w-[calc(26*var(--u))] lg:h-[calc(26*var(--u))]" /></>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
