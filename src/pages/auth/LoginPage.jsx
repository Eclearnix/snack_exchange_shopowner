import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Boxes,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  Zap,
} from 'lucide-react';
import GoogleIcon from '../../components/common/GoogleIcon';
import SnackExchangeLogo from '../../components/common/SnackExchangeLogo';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import api from '../../services/api';
import { requestGoogleAccessToken } from '../../utils/googleAuth';

const REMEMBERED_OWNER_EMAIL_KEY = 'snack_exchange_owner_email';

export default function LoginPage() {
  const { login, loginWithGoogle, autoOpenLiveDashboard } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const invitedEmailFromState = location.state?.invitedEmail || '';
  const toast = useToast();
  const acceptedBannerFromState = location.state?.inviteAcceptedMessage || '';

  useEffect(() => {
    if (acceptedBannerFromState) {
      toast.success(acceptedBannerFromState);
    }
  }, [acceptedBannerFromState, toast]);
  const savedEmail = invitedEmailFromState || localStorage.getItem(REMEMBERED_OWNER_EMAIL_KEY) || '';

  const [formData, setFormData] = useState({
    email: savedEmail,
    password: '',
  });
  const [rememberMe, setRememberMe] = useState(Boolean(savedEmail));
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  const getPostLoginTarget = () => {
    const fromPath = location.state?.from?.pathname;
    if (
      fromPath &&
      fromPath.startsWith('/owner') &&
      fromPath !== '/owner/live-market' &&
      fromPath !== '/owner/tv' &&
      fromPath !== '/owner/welcome'
    ) {
      return fromPath;
    }
    return '/owner/dashboard';
  };

  useEffect(() => {
    if (invitedEmailFromState) {
      setFormData((prev) => ({ ...prev, email: invitedEmailFromState }));
    }
  }, [invitedEmailFromState]);

  // Wake any sleeping cloud API server while the user is on the login page
  useEffect(() => {
    api.get('/health').catch(() => null);
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      await login(formData);

      if (rememberMe) {
        localStorage.setItem(REMEMBERED_OWNER_EMAIL_KEY, formData.email);
      } else {
        localStorage.removeItem(REMEMBERED_OWNER_EMAIL_KEY);
      }

      navigate(getPostLoginTarget(), { replace: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleSubmitting(true);

    try {
      const accessToken = await requestGoogleAccessToken();
      await loginWithGoogle({ accessToken });
      navigate(getPostLoginTarget(), { replace: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-white grid grid-cols-1 md:grid-cols-2 overflow-x-hidden">
      {/* Left Branded Violet Showcase Panel */}
      <section
        className="relative bg-gradient-to-br from-[#047857] via-[#047857] to-[#3E9E12] text-white px-8 py-12 lg:px-14 lg:py-14 flex flex-col justify-between overflow-hidden"
        aria-label="Snack Exchange Shop Owner Control"
      >
        <div
          className="absolute -top-24 -left-24 h-72 w-72 rounded-full bg-white/10 blur-2xl pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute -bottom-28 right-0 h-80 w-80 rounded-full bg-[#0F172A]/25 blur-3xl pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-md">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-semibold tracking-wide mb-6">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Shop Owner Login</span>
          </div>

          <h2 className="text-3xl lg:text-4xl font-extrabold leading-tight tracking-tight">
            Simple Drink Prices.
            <br />
            Easy Shop Control.
          </h2>

          <p className="mt-4 text-sm lg:text-base text-white/90 leading-relaxed">
            Built for shop owners to see orders, manage 16 L soda tanks (250 ml servings), and
            change drink prices easily in one place.
          </p>

          <div className="w-16 h-1 rounded-full bg-white mt-6" />
        </div>

        <div className="relative z-10 mt-10 grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-w-lg">
          <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-4">
            <div className="flex items-center justify-between text-xs text-white/80 mb-2">
              <span className="font-semibold">Easy Prices</span>
              <TrendingUp className="h-4 w-4 text-[#047857]" />
            </div>
            <p className="text-sm font-bold">Price Up or Down Fast</p>
            <p className="text-xs text-white/75 mt-1">
              Make any drink higher or lower in one tap when your shop gets busy or quiet.
            </p>
          </div>

          <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-4">
            <div className="flex items-center justify-between text-xs text-white/80 mb-2">
              <span className="font-semibold">Price Triggers</span>
              <Zap className="h-4 w-4 text-amber-300" />
            </div>
            <p className="text-sm font-bold">Automatic Price Rules</p>
            <p className="text-xs text-white/75 mt-1">
              Pick simple lowest and highest limits and let prices update by themselves.
            </p>
          </div>

          <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-4">
            <div className="flex items-center justify-between text-xs text-white/80 mb-2">
              <span className="font-semibold">Invited Owners</span>
              <Boxes className="h-4 w-4 text-white" />
            </div>
            <p className="text-sm font-bold">Safe Gmail Login</p>
            <p className="text-xs text-white/75 mt-1">
              Only authorized and invited Gmail accounts can open your shop screen.
            </p>
          </div>

          <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-4">
            <div className="flex items-center justify-between text-xs text-white/80 mb-2">
              <span className="font-semibold">Owner Control</span>
              <SlidersHorizontal className="h-4 w-4 text-white" />
            </div>
            <p className="text-sm font-bold">Main Owner vs View Only</p>
            <p className="text-xs text-white/75 mt-1">
              Main Owner controls drinks, prices &amp; stock; partners can view safely.
            </p>
          </div>
        </div>
      </section>

      {/* Right White Sign-In Panel */}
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

        <div className="absolute top-5 right-6 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#E2E8F0] shadow-sm text-xs font-semibold text-[#0F172A]">
          <span className="h-2 w-2 rounded-full bg-[#047857]" />
          <span>Invited Owners Only</span>
        </div>

        <div className="w-full max-w-sm">
          <div className="flex flex-col items-center text-center">
            <SnackExchangeLogo showTagline badge="Owner" />
          </div>

          <div className="mt-7 mb-5 text-center">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">Sign In</h1>
            <p className="text-xs text-[#475569] mt-1">
              Authorized Shop Owner accounts only
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label htmlFor="email" className="block text-xs font-semibold text-[#0F172A] mb-1">
                Authorized Email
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
                  placeholder="Enter your authorized email"
                  className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] pl-10 pr-3.5 text-sm text-[#0F172A] placeholder:text-[#9CA3AF] focus:outline-none focus:bg-white focus:border-[#047857] focus:ring-2 focus:ring-[#047857]/15 transition-all"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-[#0F172A] mb-1"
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
                  className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] pl-10 pr-10 text-sm text-[#0F172A] placeholder:text-[#9CA3AF] focus:outline-none focus:bg-white focus:border-[#047857] focus:ring-2 focus:ring-[#047857]/15 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 p-1 text-[#9CA3AF] hover:text-[#0F172A] cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-0.5">
              <label className="inline-flex items-center gap-2 text-xs text-[#475569] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#047857] cursor-pointer"
                />
                <span>Remember email</span>
              </label>

              <Link
                to="/accept-invite"
                className="text-[11px] font-bold text-[#047857] hover:underline"
              >
                Accept Invite
              </Link>
            </div>

            <button
              type="submit"
              disabled={submitting || googleSubmitting}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-[#047857] to-[#047857] hover:brightness-95 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md shadow-[#047857]/25 transition-all cursor-pointer disabled:opacity-60"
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
          </form>

          <div className="my-4 flex items-center gap-3 text-[11px] font-semibold text-[#9CA3AF] uppercase tracking-wider">
            <span className="h-px flex-1 bg-[#E2E8F0]" />
            <span>or</span>
            <span className="h-px flex-1 bg-[#E2E8F0]" />
          </div>

          <button
            type="button"
            disabled={submitting || googleSubmitting}
            onClick={handleGoogleSignIn}
            className="w-full h-11 rounded-xl bg-white hover:bg-[#FAFAFC] border border-[#E2E8F0] hover:border-[#047857]/45 text-[#0F172A] text-sm font-bold inline-flex items-center justify-center gap-2.5 shadow-sm transition-all cursor-pointer disabled:opacity-60"
          >
            <GoogleIcon size={18} />
            <span>{googleSubmitting ? 'Connecting to Google...' : 'Continue with Google'}</span>
          </button>

          <div className="mt-6 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] p-3.5 text-center">
            <p className="text-xs text-[#475569]">
              Working at the billing counter?{' '}
              <a
                href={`${(import.meta.env.VITE_CUSTOMER_PORTAL_URL || 'http://localhost:5173').replace(/\/+$/, '')}/login`}
                className="font-bold text-[#047857] hover:text-[#047857] hover:underline"
              >
                Open Counter Portal
              </a>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
