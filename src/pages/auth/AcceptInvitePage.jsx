import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
  UserCheck,
} from 'lucide-react';
import SnackExchangeLogo from '../../components/common/SnackExchangeLogo';
import { useToast } from '../../hooks/useToast';
import { acceptOwnerInvite, previewOwnerInvite } from '../../services/auth.service';

export default function AcceptInvitePage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const tokenFromUrl = searchParams.get('token') || '';
  const [token, setToken] = useState(tokenFromUrl);
  const [inviteInfo, setInviteInfo] = useState(null);
  const [checking, setChecking] = useState(Boolean(tokenFromUrl));
  const toast = useToast();

  const [form, setForm] = useState({
    name: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [acceptedMsg, setAcceptedMsg] = useState('');

  useEffect(() => {
    if (!tokenFromUrl) {
      setChecking(false);
      return;
    }
    let active = true;
    setChecking(true);
    previewOwnerInvite(tokenFromUrl)
      .then((res) => {
        if (!active) return;
        const inv = res.data.invite;
        setInviteInfo(inv);
        if (inv.name) {
          setForm((prev) => ({ ...prev, name: inv.name }));
        }
      })
      .catch((err) => {
        if (active) toast.error(err.message);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [tokenFromUrl]);

  const handleVerifyToken = async (e) => {
    e.preventDefault();
    if (!token.trim()) return;
    setChecking(true);
    try {
      const res = await previewOwnerInvite(token.trim());
      const inv = res.data.invite;
      setInviteInfo(inv);
      if (inv.name) setForm((prev) => ({ ...prev, name: inv.name }));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setChecking(false);
    }
  };

  const handleAccept = async (e) => {
    e.preventDefault();

    if (form.password !== form.confirmPassword) {
      toast.error('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await acceptOwnerInvite({
        token: token.trim(),
        name: form.name.trim(),
        phone: form.phone.trim(),
        password: form.password,
      });
      setAcceptedMsg(res.message);
      setTimeout(() => {
        navigate('/login', {
          replace: true,
          state: {
            invitedEmail: inviteInfo?.email,
            inviteAcceptedMessage: res.message,
          },
        });
      }, 1500);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F4FCF5] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#E5E7EB] shadow-xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-col items-center text-center">
          <SnackExchangeLogo showTagline badge="Invite" />
          <h1 className="mt-5 text-xl font-extrabold text-[#113819]">
            Accept Shop Owner Invitation
          </h1>
          <p className="text-xs text-[#6B7280] mt-1">
            Accept your Gmail invitation to unlock Shop Owner Sign In.
          </p>
        </div>

        {checking ? (
          <div className="py-8 flex flex-col items-center gap-3">
            <div className="h-7 w-7 rounded-full border-2 border-[#4CBB17] border-t-transparent animate-spin" />
            <p className="text-xs text-[#6B7280]">Checking your invite...</p>
          </div>
        ) : acceptedMsg ? (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-center space-y-2">
            <CheckCircle2 className="h-7 w-7 text-[#4CBB17] mx-auto" />
            <p className="text-sm font-bold text-emerald-900">{acceptedMsg}</p>
            <p className="text-xs text-emerald-700">Taking you to Sign In...</p>
          </div>
        ) : !inviteInfo ? (
          <form onSubmit={handleVerifyToken} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#113819] mb-1">
                Invite Code
              </label>
              <input
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste the invite code from your email..."
                className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 text-xs font-mono text-[#113819] focus:outline-none focus:border-[#4CBB17]"
              />
            </div>
            <button
              type="submit"
              className="w-full h-10 rounded-xl bg-gradient-to-r from-[#4CBB17] to-[#4CBB17] text-[#113819] text-xs font-bold cursor-pointer"
            >
              Check Invite
            </button>
          </form>
        ) : (
          <form onSubmit={handleAccept} className="space-y-3.5">
            <div className="rounded-xl bg-[#EAFCE2] border border-[#4CBB17]/25 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#4CBB17]">
                <ShieldCheck className="h-4 w-4" />
                <span>Invite Verified</span>
              </div>
              <p className="text-xs text-[#113819]">
                Invited Gmail: <strong className="font-mono">{inviteInfo.email}</strong>
              </p>
              {inviteInfo.invitedBy?.email && (
                <p className="text-[11px] text-[#6B7280]">
                  Invited by {inviteInfo.invitedBy.name} ({inviteInfo.invitedBy.email})
                </p>
              )}
              <p className="text-[11px] text-[#6B7280]">
                You will join as a <strong>Partner (View Only)</strong> until the Main Owner gives
                you full control.
              </p>
            </div>

            <div className="relative flex items-center">
              <Mail className="h-4 w-4 text-[#9CA3AF] absolute left-3.5 pointer-events-none" />
              <input
                type="email"
                value={inviteInfo.email}
                disabled
                className="w-full h-10 rounded-xl bg-gray-100 border border-[#E5E7EB] pl-10 pr-3.5 text-xs font-mono text-[#6B7280] cursor-not-allowed"
              />
            </div>

            <div className="relative flex items-center">
              <User className="h-4 w-4 text-[#9CA3AF] absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                required
                minLength={2}
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="Your Full Name"
                className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] pl-10 pr-3.5 text-sm text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
              />
            </div>

            <div className="relative flex items-center">
              <Phone className="h-4 w-4 text-[#9CA3AF] absolute left-3.5 pointer-events-none" />
              <input
                type="tel"
                required
                value={form.phone}
                onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                placeholder="Phone Number"
                className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] pl-10 pr-3.5 text-sm text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="relative flex items-center">
                <Lock className="h-4 w-4 text-[#9CA3AF] absolute left-3 pointer-events-none" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
                  placeholder="Set Password"
                  className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] pl-9 pr-3 text-sm text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
                />
              </div>
              <div className="relative flex items-center">
                <Lock className="h-4 w-4 text-[#9CA3AF] absolute left-3 pointer-events-none" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={form.confirmPassword}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, confirmPassword: e.target.value }))
                  }
                  placeholder="Confirm"
                  className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] pl-9 pr-3 text-sm text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-[#4CBB17] to-[#4CBB17] hover:brightness-95 text-[#113819] text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-60"
            >
              <UserCheck className="h-4 w-4" />
              <span>{submitting ? 'Activating Access...' : 'Accept Invitation & Activate'}</span>
            </button>
          </form>
        )}

        <div className="pt-2 border-t border-[#E5E7EB] text-center">
          <Link to="/login" className="text-xs font-bold text-[#4CBB17] hover:underline">
            ← Back to Shop Owner Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
