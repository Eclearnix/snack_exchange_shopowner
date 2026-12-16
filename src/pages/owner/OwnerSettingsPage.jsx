import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Boxes,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Printer,
  ShieldCheck,
  SlidersHorizontal,
  Unlock,
  UserCircle,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import DashboardShell from '../../layouts/DashboardShell';
import ViewOnlyBanner from '../../components/common/ViewOnlyBanner';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import { getShopSettings, updateCounterAccessPin } from '../../services/settings.service';

export default function OwnerSettingsPage() {
  const { isPrimaryOwner } = useAuth();
  const toast = useToast();
  const {
    allowCounterProductManipulation,
    counterAccessToggling,
    toggleCounterProductManipulation,
  } = useSocket();

  const [pinEnabled, setPinEnabled] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [savingPin, setSavingPin] = useState(false);

  useEffect(() => {
    getShopSettings()
      .then((res) => {
        setPinEnabled(Boolean(res?.data?.settings?.counterPinEnabled));
      })
      .catch(() => {});
  }, []);

  const handleSavePin = async (e) => {
    e.preventDefault();
    const clean = pinInput.replace(/\D/g, '');
    if (!/^\d{6}$/.test(clean)) {
      toast.error('Please enter a valid 6-digit numeric password.');
      return;
    }
    setSavingPin(true);
    try {
      const res = await updateCounterAccessPin(clean);
      setPinEnabled(Boolean(res?.data?.settings?.counterPinEnabled ?? true));
      setPinInput('');
      toast.success('6-digit Snack Exchange counter password saved.');
    } catch (err) {
      toast.error(err.message || 'Could not save 6-digit password.');
    } finally {
      setSavingPin(false);
    }
  };

  return (
    <DashboardShell
      title="Settings & Controls"
      description="Manage Counter Portal permissions and shop owner controls."
    >
      {!isPrimaryOwner && <ViewOnlyBanner />}

      <div className="space-y-6">
        {/* Counter Portal Access Control */}
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-6 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#113819]">
              Counter Person Product &amp; Stock Access
            </h2>
            <p className="text-xs text-[#6B7280]">
              Allow or lock Manage Products and Product Stock tabs inside the Counter Portal.
            </p>
          </div>

          {isPrimaryOwner ? (
            <button
              type="button"
              disabled={counterAccessToggling}
              onClick={toggleCounterProductManipulation}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer disabled:opacity-60 shrink-0 ${
                allowCounterProductManipulation
                  ? 'bg-[#EAFCE2] text-[#4CBB17] border-[#4CBB17]/40 hover:bg-[#D2F5C4]'
                  : 'bg-[#FAFAFC] text-[#6B7280] border-[#E5E7EB] hover:border-[#4CBB17]/40 hover:text-[#113819]'
              }`}
            >
              {allowCounterProductManipulation ? (
                <>
                  <Unlock className="h-4 w-4 text-[#4CBB17]" />
                  <span>{counterAccessToggling ? 'Updating...' : 'Counter Drinks: ON'}</span>
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4" />
                  <span>{counterAccessToggling ? 'Updating...' : 'Counter Drinks: OFF'}</span>
                </>
              )}
            </button>
          ) : (
            <span className="px-3 py-1.5 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] text-xs font-semibold text-[#6B7280]">
              {allowCounterProductManipulation ? 'Counter Drinks: ON' : 'Counter Drinks: OFF'}
            </span>
          )}
        </div>

        {/* Counter 6-Digit Snack Exchange Password */}
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#EAFCE2] flex items-center justify-center">
                <KeyRound className="h-4 w-4 text-[#4CBB17]" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#113819]">
                  Counter 6-Digit Snack Exchange Password
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Counter staff must enter this 6-digit password after login or Google Sign-In to access the Counter Portal.
                </p>
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                pinEnabled
                  ? 'bg-[#EAFCE2] text-[#4CBB17] border-[#4CBB17]/30'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {pinEnabled ? '6-Digit Password Active' : 'Not Set Yet'}
            </span>
          </div>

          {isPrimaryOwner && (
            <form onSubmit={handleSavePin} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative flex-1 max-w-xs">
                <input
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={6}
                  pattern="\d{6}"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit password"
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] focus:border-[#4CBB17] focus:bg-white focus:outline-none px-4 py-2.5 pr-10 text-sm font-mono font-bold tracking-[0.25em] text-[#113819]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPin((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#113819] cursor-pointer"
                  aria-label="Toggle 6-digit password visibility"
                >
                  {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <button
                type="submit"
                disabled={savingPin || pinInput.length !== 6}
                className="rounded-xl bg-[#4CBB17] hover:brightness-95 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                {savingPin ? 'Saving...' : pinEnabled ? 'Update 6-Digit Password' : 'Set 6-Digit Password'}
              </button>
            </form>
          )}
        </div>

        {/* Quick Control Shortcuts */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Link
            to="/owner/printer-settings"
            className="rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#4CBB17] p-5 shadow-sm flex items-center justify-between gap-4 transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#EAFCE2] flex items-center justify-center">
                <Printer className="h-5 w-5 text-[#4CBB17]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#113819]">Printer Devices &amp; Templates</h3>
                <p className="text-xs text-[#6B7280]">Connect Bluetooth printer &amp; customize receipt templates</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#4CBB17]" />
          </Link>

          <Link
            to="/owner/price-manipulation"
            className="rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#4CBB17] p-5 shadow-sm flex items-center justify-between gap-4 transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#EAFCE2] flex items-center justify-center">
                <SlidersHorizontal className="h-5 w-5 text-[#4CBB17]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#113819]">Price &amp; Trigger Manipulation</h3>
                <p className="text-xs text-[#6B7280]">Adjust soda prices &amp; automatic rules</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#4CBB17]" />
          </Link>

          <Link
            to="/owner/inventory"
            className="rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#4CBB17] p-5 shadow-sm flex items-center justify-between gap-4 transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#EAFCE2] flex items-center justify-center">
                <Boxes className="h-5 w-5 text-[#4CBB17]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#113819]">Product Stocks</h3>
                <p className="text-xs text-[#6B7280]">Manage 16 L soda tanks &amp; stock alerts</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#4CBB17]" />
          </Link>

          <Link
            to="/owner/team"
            className="rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#4CBB17] p-5 shadow-sm flex items-center justify-between gap-4 transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#EAFCE2] flex items-center justify-center">
                <Users className="h-5 w-5 text-[#4CBB17]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#113819]">Helpers &amp; Access</h3>
                <p className="text-xs text-[#6B7280]">Manage partner &amp; staff invitations</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#4CBB17]" />
          </Link>

          <Link
            to="/owner/profile"
            className="rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#4CBB17] p-5 shadow-sm flex items-center justify-between gap-4 transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#EAFCE2] flex items-center justify-center">
                <UserCircle className="h-5 w-5 text-[#4CBB17]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#113819]">My Profile</h3>
                <p className="text-xs text-[#6B7280]">Update account name, phone &amp; password</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#4CBB17]" />
          </Link>
        </div>
      </div>
    </DashboardShell>
  );
}
