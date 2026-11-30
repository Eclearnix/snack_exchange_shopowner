import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  User,
  UserPlus,
  Boxes,
  Zap,
} from 'lucide-react';
import SnackExchangeLogo from '../../components/common/SnackExchangeLogo';
import { useAuth } from '../../hooks/useAuth';

const REMEMBERED_OWNER_EMAIL_KEY = 'snack_exchange_owner_email';

export default function LoginPage({ initialMode = 'signin' }) {
  const { login, registerOwner } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const savedEmail = localStorage.getItem(REMEMBERED_OWNER_EMAIL_KEY) || '';

  const [mode, setMode] = useState(initialMode);
  const [formData, setFormData] = useState({
    email: savedEmail,
    password: '',
  });
  const [signUpData, setSignUpData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [rememberMe, setRememberMe] = useState(Boolean(savedEmail));
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setMode(initialMode);
    setError('');
  }, [initialMode]);

  const handleModeSwitch = (nextMode) => {
    setMode(nextMode);
    setError('');
    navigate(nextMode === 'signup' ? '/register' : '/login', { replace: true });
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSignUpChange = (e) => {
    const { name, value } = e.target;
    setSignUpData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      await login(formData);

      if (rememberMe) {
        localStorage.setItem(REMEMBERED_OWNER_EMAIL_KEY, formData.email);
      } else {
        localStorage.removeItem(REMEMBERED_OWNER_EMAIL_KEY);
      }

      const fromPath = location.state?.from?.pathname;
      const target = fromPath && fromPath.startsWith('/owner') ? fromPath : '/owner/dashboard';
      navigate(target, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUpSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (signUpData.password !== signUpData.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await registerOwner({
        name: signUpData.name.trim(),
        email: signUpData.email.trim(),
        phone: signUpData.phone.trim(),
        password: signUpData.password,
      });

      if (rememberMe) {
        localStorage.setItem(REMEMBERED_OWNER_EMAIL_KEY, signUpData.email.trim());
      }

      navigate('/owner/dashboard', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-white grid grid-cols-1 md:grid-cols-2 overflow-x-hidden">
      {/* Left Branded Violet Showcase Panel */}
      <section
        className="relative bg-gradient-to-br from-[#5B2BD6] via-[#6D3FE0] to-[#7C4DFF] text-white px-8 py-12 lg:px-14 lg:py-14 flex flex-col justify-between overflow-hidden"
        aria-label="Snack Exchange Shop Owner Control"
      >
        <div
          className="absolute -top-24 -left-24 h-72 w-72 rounded-full bg-white/10 blur-2xl pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute -bottom-28 right-0 h-80 w-80 rounded-full bg-[#1E1B4B]/25 blur-3xl pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-md">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-semibold tracking-wide mb-6">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Shop Owner &amp; Counter Console</span>
          </div>

          <h2 className="text-3xl lg:text-4xl font-extrabold leading-tight tracking-tight">
            Command Live Prices.
            <br />
            Manage Every Bottle.
          </h2>

          <p className="mt-4 text-sm lg:text-base text-white/90 leading-relaxed">
            Control dynamic demand thresholds, trigger instant Price Breaks, replenish bottle
            inventory, and fulfill counter pickups in real time.
          </p>

          <div className="w-16 h-1 rounded-full bg-white mt-6" />
        </div>

        <div className="relative z-10 mt-10 grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-w-lg">
          <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-4">
            <div className="flex items-center justify-between text-xs text-white/80 mb-2">
              <span className="font-semibold">Dynamic Pricing</span>
              <TrendingUp className="h-4 w-4 text-[#22C55E]" />
            </div>
            <p className="text-sm font-bold">Continuous Purchase Surge</p>
            <p className="text-xs text-white/75 mt-1">
              Auto-adjust steps, cooldowns, and instant manual overrides.
            </p>
          </div>

          <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-4">
            <div className="flex items-center justify-between text-xs text-white/80 mb-2">
              <span className="font-semibold">Price Breaks</span>
              <Zap className="h-4 w-4 text-amber-300" />
            </div>
            <p className="text-sm font-bold">One-Click Market Reset</p>
            <p className="text-xs text-white/75 mt-1">
              Broadcast real-time price breaks straight to Customer &amp; TV boards.
            </p>
          </div>

          <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-4">
            <div className="flex items-center justify-between text-xs text-white/80 mb-2">
              <span className="font-semibold">Stock = Demand</span>
              <Boxes className="h-4 w-4 text-white" />
            </div>
            <p className="text-sm font-bold">Atomic Bottle Ledger</p>
            <p className="text-xs text-white/75 mt-1">
              Low stock automatically signals High Demand across the exchange.
            </p>
          </div>

          <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-4">
            <div className="flex items-center justify-between text-xs text-white/80 mb-2">
              <span className="font-semibold">Rule Engine</span>
              <SlidersHorizontal className="h-4 w-4 text-white" />
            </div>
            <p className="text-sm font-bold">Per-Drink Guardrails</p>
            <p className="text-xs text-white/75 mt-1">
              Enforce min/max floors, stock thresholds, and counter collection codes.
            </p>
          </div>
        </div>
      </section>

      {/* Right White Auth Panel */}
      <section className="relative bg-white px-6 py-12 sm:px-10 flex flex-col items-center justify-center">
        <svg
          className="hidden md:block absolute top-0 -left-11 w-12 h-full pointer-events-none z-10"
          viewBox="0 0 48 540"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M48 0C16 110 6 210 18 320C28 410 38 480 48 540H48V0Z"
            fill="#FFFFFF"
          />
        </svg>

        <div className="absolute top-5 right-6 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#E5E7EB] shadow-sm text-xs font-semibold text-[#1E1B4B]">
          <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
          <span>Port 5174 • Owner Portal</span>
        </div>

        <div className="w-full max-w-sm">
          <div className="flex flex-col items-center text-center">
            <SnackExchangeLogo showTagline badge="Owner" />
          </div>

          {/* Sign In / Sign Up Mode Tabs */}
          <div className="mt-6 grid grid-cols-2 p-1 rounded-xl bg-[#F8F7FC] border border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => handleModeSwitch('signin')}
              className={`h-9 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                mode === 'signin'
                  ? 'bg-white text-[#6D3FE0] shadow-sm border border-[#E5E7EB]'
                  : 'text-[#6B7280] hover:text-[#1E1B4B]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('signup')}
              className={`h-9 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                mode === 'signup'
                  ? 'bg-white text-[#6D3FE0] shadow-sm border border-[#E5E7EB]'
                  : 'text-[#6B7280] hover:text-[#1E1B4B]'
              }`}
            >
              Sign Up
            </button>
          </div>

          <div className="mt-5 mb-4 text-center">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#1E1B4B]">
              {mode === 'signin' ? 'Sign In' : 'Owner Sign Up'}
            </h1>
            <p className="text-xs text-[#6B7280] mt-1">
              {mode === 'signin'
                ? 'Sign in with your Shop Owner or Admin account'
                : 'Create a Shop Owner account to manage your store'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 font-medium"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#EF4444]" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'signin' ? (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label htmlFor="email" className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                  Owner Email
                </label>
                <div className="relative flex items-center">
                  <Mail className="h-4 w-4 text-[#9CA3AF] absolute left-3.5 pointer-events-none" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="owner@snackexchange.local"
                    className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] pl-10 pr-3.5 text-sm text-[#1E1B4B] placeholder:text-[#9CA3AF] focus:outline-none focus:bg-white focus:border-[#6D3FE0] focus:ring-2 focus:ring-[#6D3FE0]/15 transition-all"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-xs font-semibold text-[#1E1B4B] mb-1"
                >
                  Password
                </label>
                <div className="relative flex items-center">
                  <Lock className="h-4 w-4 text-[#9CA3AF] absolute left-3.5 pointer-events-none" />
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="Enter your password"
                    className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] pl-10 pr-10 text-sm text-[#1E1B4B] placeholder:text-[#9CA3AF] focus:outline-none focus:bg-white focus:border-[#6D3FE0] focus:ring-2 focus:ring-[#6D3FE0]/15 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 p-1 text-[#9CA3AF] hover:text-[#1E1B4B] cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <label className="inline-flex items-center gap-2 text-xs text-[#6B7280] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#6D3FE0] cursor-pointer"
                  />
                  <span>Remember email</span>
                </label>

                <span className="text-[11px] text-[#6B7280]">Role: owner / admin</span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-[#6D3FE0] to-[#5B2BD6] hover:brightness-95 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md shadow-[#5B2BD6]/25 transition-all cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <span className="h-4 w-4 rounded-full border-2 border-white/35 border-t-white animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              <p className="text-center text-xs text-[#6B7280] pt-1">
                Need an owner account?{' '}
                <Link
                  to="/register"
                  onClick={(e) => {
                    e.preventDefault();
                    handleModeSwitch('signup');
                  }}
                  className="font-bold text-[#6D3FE0] hover:text-[#5B2BD6] hover:underline"
                >
                  Sign Up
                </Link>
              </p>
            </form>
          ) : (
            <form onSubmit={handleSignUpSubmit} className="space-y-3">
              <div className="relative flex items-center">
                <User className="h-4 w-4 text-[#9CA3AF] absolute left-3.5 pointer-events-none" />
                <input
                  name="name"
                  type="text"
                  required
                  minLength={2}
                  value={signUpData.name}
                  onChange={handleSignUpChange}
                  placeholder="Full Name"
                  className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] pl-10 pr-3.5 text-sm text-[#1E1B4B] placeholder:text-[#9CA3AF] focus:outline-none focus:bg-white focus:border-[#6D3FE0]"
                />
              </div>

              <div className="relative flex items-center">
                <Mail className="h-4 w-4 text-[#9CA3AF] absolute left-3.5 pointer-events-none" />
                <input
                  name="email"
                  type="email"
                  required
                  value={signUpData.email}
                  onChange={handleSignUpChange}
                  placeholder="Owner Email"
                  className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] pl-10 pr-3.5 text-sm text-[#1E1B4B] placeholder:text-[#9CA3AF] focus:outline-none focus:bg-white focus:border-[#6D3FE0]"
                />
              </div>

              <div className="relative flex items-center">
                <Phone className="h-4 w-4 text-[#9CA3AF] absolute left-3.5 pointer-events-none" />
                <input
                  name="phone"
                  type="tel"
                  required
                  value={signUpData.phone}
                  onChange={handleSignUpChange}
                  placeholder="Phone Number"
                  className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] pl-10 pr-3.5 text-sm text-[#1E1B4B] placeholder:text-[#9CA3AF] focus:outline-none focus:bg-white focus:border-[#6D3FE0]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="relative flex items-center">
                  <Lock className="h-4 w-4 text-[#9CA3AF] absolute left-3 pointer-events-none" />
                  <input
                    name="password"
                    type="password"
                    required
                    minLength={6}
                    value={signUpData.password}
                    onChange={handleSignUpChange}
                    placeholder="Password"
                    className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] pl-9 pr-3 text-sm text-[#1E1B4B] placeholder:text-[#9CA3AF] focus:outline-none focus:bg-white focus:border-[#6D3FE0]"
                  />
                </div>
                <div className="relative flex items-center">
                  <Lock className="h-4 w-4 text-[#9CA3AF] absolute left-3 pointer-events-none" />
                  <input
                    name="confirmPassword"
                    type="password"
                    required
                    minLength={6}
                    value={signUpData.confirmPassword}
                    onChange={handleSignUpChange}
                    placeholder="Confirm"
                    className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] pl-9 pr-3 text-sm text-[#1E1B4B] placeholder:text-[#9CA3AF] focus:outline-none focus:bg-white focus:border-[#6D3FE0]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-[#6D3FE0] to-[#5B2BD6] hover:brightness-95 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md shadow-[#5B2BD6]/25 transition-all cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <span className="h-4 w-4 rounded-full border-2 border-white/35 border-t-white animate-spin" />
                    <span>Creating Owner Account...</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    <span>Sign Up</span>
                  </>
                )}
              </button>

              <p className="text-center text-xs text-[#6B7280] pt-1">
                Already have an owner account?{' '}
                <Link
                  to="/login"
                  onClick={(e) => {
                    e.preventDefault();
                    handleModeSwitch('signin');
                  }}
                  className="font-bold text-[#6D3FE0] hover:text-[#5B2BD6] hover:underline"
                >
                  Sign In
                </Link>
              </p>
            </form>
          )}

          <div className="mt-5 rounded-xl bg-[#F8F7FC] border border-[#E5E7EB] p-3.5 text-center space-y-1">
            <p className="text-xs text-[#6B7280]">
              Shopping as a customer?{' '}
              <a
                href="http://localhost:5173/register"
                className="font-bold text-[#6D3FE0] hover:text-[#5B2BD6] hover:underline"
              >
                Customer Sign Up (5173)
              </a>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
