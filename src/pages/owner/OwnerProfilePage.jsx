import { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Mail, Phone, ShieldCheck, User } from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import GoogleIcon from '../../components/common/GoogleIcon';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { changePassword, updateProfile } from '../../services/auth.service';
import { requestGoogleAccessToken } from '../../utils/googleAuth';

export default function OwnerProfilePage() {
  const { user, isPrimaryOwner, updateLocalUser } = useAuth();
  const toast = useToast();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [googleResetting, setGoogleResetting] = useState(false);

  useEffect(() => {
    setName(user?.name || '');
    setPhone(user?.phone || '');
  }, [user]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const response = await updateProfile({ name: name.trim(), phone: phone.trim() });
      updateLocalUser(response.data.user);
      toast.success('Shop Owner profile details updated.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();

    if (newPassword !== confirmPassword) {
      toast.error('New password and confirmation do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated successfully.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSetPasswordWithGoogle = async () => {
    if (!newPassword || newPassword.length < 6) {
      toast.error('Enter your desired New Password (at least 6 characters) first.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('New password and confirmation do not match.');
      return;
    }

    setGoogleResetting(true);
    try {
      const accessToken = await requestGoogleAccessToken();
      await changePassword({ accessToken, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('App password saved! You can now sign in with email & password.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setGoogleResetting(false);
    }
  };

  const memberSince = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
    : 'Active Account';

  return (
    <DashboardShell
      title="My Profile & Password"
      description="Update your name, phone number, or login password."
    >
      <div className="space-y-6">
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-[#047857] to-[#047857] text-white flex items-center justify-center text-xl font-extrabold shadow-sm overflow-hidden shrink-0">
              {user?.avatar ? (
                <img
                  src={user.avatar}
                  alt={user?.name || 'Profile'}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="h-full w-full object-cover"
                />
              ) : (
                (user?.name || 'O').slice(0, 1).toUpperCase()
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-extrabold text-[#0F172A]">{user?.name}</h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border ${isPrimaryOwner
                      ? 'bg-[#047857] text-white border-[#047857]'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}
                >
                  {isPrimaryOwner ? 'Main Owner' : 'Partner (View Only)'}
                </span>
              </div>
              <p className="text-xs text-[#475569] mt-0.5 flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-[#047857]" />
                {user?.email}
              </p>
            </div>
          </div>

          <div className="text-xs text-[#475569] bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl px-4 py-2.5">
            <span className="block text-[10px] uppercase font-semibold tracking-wider">
              Joined On
            </span>
            <span className="font-bold text-[#0F172A]">{memberSince}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleSaveProfile}
            className="rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-sm space-y-4"
          >
            <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
              <User className="h-4 w-4 text-[#047857]" />
              <h3 className="text-base font-bold text-[#0F172A]">Owner Details</h3>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Full Name
              </label>
              <div className="relative">
                <User className="h-4 w-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none pl-10 pr-4 py-2.5 text-sm text-[#0F172A]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Phone Number
              </label>
              <div className="relative">
                <Phone className="h-4 w-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none pl-10 pr-4 py-2.5 text-sm text-[#0F172A]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Email Address (Read-only)
              </label>
              <input
                type="email"
                value={user?.email || ''}
                disabled
                className="w-full rounded-xl bg-gray-100 border border-[#E2E8F0] px-4 py-2.5 text-sm text-[#475569] cursor-not-allowed"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full rounded-xl bg-gradient-to-r from-[#047857] to-[#047857] hover:brightness-95 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-all cursor-pointer disabled:opacity-60"
            >
              {savingProfile ? 'Saving Changes...' : 'Save Profile'}
            </button>
          </form>

          <form
            onSubmit={handleChangePassword}
            className="rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-sm space-y-4"
          >
            <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
              <ShieldCheck className="h-4 w-4 text-[#047857]" />
              <h3 className="text-base font-bold text-[#0F172A]">Set or Change App Password</h3>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Current Password{' '}
                <span className="font-normal text-[#475569]">(leave blank if verifying with Google)</span>
              </label>
              <div className="relative">
                <KeyRound className="h-4 w-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showCurrent ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none pl-10 pr-10 py-2.5 text-sm text-[#0F172A]"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A] cursor-pointer"
                >
                  {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                New Password
              </label>
              <div className="relative">
                <KeyRound className="h-4 w-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showNew ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none pl-10 pr-10 py-2.5 text-sm text-[#0F172A]"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A] cursor-pointer"
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none px-4 py-2.5 text-sm text-[#0F172A]"
              />
            </div>

            <button
              type="submit"
              disabled={savingPassword || googleResetting || !currentPassword}
              className="w-full rounded-xl bg-[#0F172A] hover:bg-[#047857] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              {savingPassword ? 'Updating Password...' : 'Update Password'}
            </button>

            <button
              type="button"
              disabled={savingPassword || googleResetting}
              onClick={handleSetPasswordWithGoogle}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white hover:bg-[#FAFAFC] border border-[#E2E8F0] hover:border-[#047857] px-4 py-2.5 text-sm font-bold text-[#0F172A] transition-colors cursor-pointer disabled:opacity-60"
            >
              <GoogleIcon className="h-4 w-4" />
              <span>
                {googleResetting
                  ? 'Verifying with Google...'
                  : 'Verify with Google & Set New Password'}
              </span>
            </button>
          </form>
        </div>
      </div>
    </DashboardShell>
  );
}
