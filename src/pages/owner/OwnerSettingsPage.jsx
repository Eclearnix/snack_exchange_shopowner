import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Boxes,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Megaphone,
  PauseCircle,
  PlayCircle,
  Printer,
  RefreshCw,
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
import {
  getShopSettings,
  updateCounterAccessPin,
  updateMenuCardTimings,
} from '../../services/settings.service';
import {
  getPollingSettings,
  POLL_INTERVAL_OPTIONS,
  savePollingSettings,
} from '../../utils/pollingSettings';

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
  const [menuCardMinutes, setMenuCardMinutes] = useState('5');
  const [savedMenuCardMinutes, setSavedMenuCardMinutes] = useState(5);
  const [savingMenuTimings, setSavingMenuTimings] = useState(false);
  const [pollSettings, setPollSettings] = useState(() => getPollingSettings());

  const handleTogglePolling = () => {
    const nextEnabled = !pollSettings.enabled;
    savePollingSettings({ enabled: nextEnabled, intervalMs: pollSettings.intervalMs });
    setPollSettings((prev) => ({ ...prev, enabled: nextEnabled }));
    toast.success(
      nextEnabled
        ? `Auto-Refresh enabled (every ${Math.round(pollSettings.intervalMs / 1000)}s).`
        : 'Auto-Refresh turned OFF. Use the Refresh button anytime to load latest data.'
    );
  };

  const handleChangePollInterval = (ms) => {
    savePollingSettings({ enabled: pollSettings.enabled, intervalMs: ms });
    setPollSettings((prev) => ({ ...prev, intervalMs: ms }));
    toast.success(`Auto-Refresh interval set to ${Math.round(ms / 1000)}s.`);
  };

  useEffect(() => {
    getShopSettings()
      .then((res) => {
        setPinEnabled(Boolean(res?.data?.settings?.counterPinEnabled));
        const mins = Number(res?.data?.settings?.menuCardDurationMin || 5);
        setSavedMenuCardMinutes(mins);
        setMenuCardMinutes(String(mins));
      })
      .catch(() => {});
  }, []);

  const handleSaveMenuTimings = async (e) => {
    e.preventDefault();
    const mins = Math.round(Number(menuCardMinutes));
    if (!Number.isFinite(mins) || mins < 1 || mins > 120) {
      toast.error('Please enter Menu Card timing between 1 and 120 minutes.');
      return;
    }
    setSavingMenuTimings(true);
    try {
      const res = await updateMenuCardTimings(mins);
      const updated = Number(res?.data?.settings?.menuCardDurationMin ?? mins);
      setSavedMenuCardMinutes(updated);
      setMenuCardMinutes(String(updated));
      toast.success(`Menu Card session timing saved (${updated} min).`);
    } catch (err) {
      toast.error(err.message || 'Could not save Menu Card timings.');
    } finally {
      setSavingMenuTimings(false);
    }
  };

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
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#0F172A]">
              Counter Person Product &amp; Stock Access
            </h2>
            <p className="text-xs text-[#475569]">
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
                  ? 'bg-[#ECFDF5] text-[#047857] border-[#047857]/40 hover:bg-[#A7F3D0]'
                  : 'bg-[#FAFAFC] text-[#475569] border-[#E2E8F0] hover:border-[#047857]/40 hover:text-[#0F172A]'
              }`}
            >
              {allowCounterProductManipulation ? (
                <>
                  <Unlock className="h-4 w-4 text-[#047857]" />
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
            <span className="px-3 py-1.5 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] text-xs font-semibold text-[#475569]">
              {allowCounterProductManipulation ? 'Counter Drinks: ON' : 'Counter Drinks: OFF'}
            </span>
          )}
        </div>

        {/* Counter 6-Digit Snack Exchange Password */}
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#ECFDF5] flex items-center justify-center">
                <KeyRound className="h-4 w-4 text-[#047857]" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">
                  Counter 6-Digit Snack Exchange Password
                </h2>
                <p className="text-xs text-[#475569]">
                  Counter staff must enter this 6-digit password after login or Google Sign-In to access the Counter Portal.
                </p>
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                pinEnabled
                  ? 'bg-[#ECFDF5] text-[#047857] border-[#047857]/30'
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
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none px-4 py-2.5 pr-10 text-sm font-mono font-bold tracking-[0.25em] text-[#0F172A]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPin((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A] cursor-pointer"
                  aria-label="Toggle 6-digit password visibility"
                >
                  {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <button
                type="submit"
                disabled={savingPin || pinInput.length !== 6}
                className="rounded-xl bg-[#047857] hover:brightness-95 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                {savingPin ? 'Saving...' : pinEnabled ? 'Update 6-Digit Password' : 'Set 6-Digit Password'}
              </button>
            </form>
          )}
        </div>

        {/* Menu Card Timings */}
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#ECFDF5] flex items-center justify-center">
                <Clock className="h-4 w-4 text-[#047857]" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">Menu Card Timings</h2>
                <p className="text-xs text-[#475569]">
                  Set how many minutes a QR-scanned Menu Card stays open before alerting (10s prior) and exiting automatically.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border bg-[#ECFDF5] text-[#047857] border-[#047857]/30">
              <Clock className="h-3.5 w-3.5" />
              Active: {savedMenuCardMinutes} {savedMenuCardMinutes === 1 ? 'min' : 'mins'}
            </span>
          </div>

          {isPrimaryOwner && (
            <form onSubmit={handleSaveMenuTimings} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="flex items-center gap-2 max-w-xs">
                <input
                  type="number"
                  min={1}
                  max={120}
                  step={1}
                  value={menuCardMinutes}
                  onChange={(e) => setMenuCardMinutes(e.target.value)}
                  placeholder="Minutes (e.g. 5)"
                  className="w-32 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none px-4 py-2.5 text-sm font-mono font-bold text-[#0F172A]"
                  required
                />
                <span className="text-xs font-bold text-[#475569]">minutes</span>
              </div>
              <button
                type="submit"
                disabled={savingMenuTimings}
                className="rounded-xl bg-[#047857] hover:brightness-95 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                {savingMenuTimings ? 'Saving...' : 'Save Menu Card Timing'}
              </button>
            </form>
          )}
        </div>

        {/* Live Auto-Refresh & API Data Saver */}
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#ECFDF5] flex items-center justify-center">
                <RefreshCw className="h-4 w-4 text-[#047857]" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">
                  Live Auto-Refresh (API Data Saver)
                </h2>
                <p className="text-xs text-[#475569]">
                  Control how often pages auto-refresh in the background. Automatically pauses when this tab is hidden.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleTogglePolling}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer shrink-0 ${
                pollSettings.enabled
                  ? 'bg-[#ECFDF5] text-[#047857] border-[#047857]/40 hover:bg-[#A7F3D0]'
                  : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
              }`}
            >
              {pollSettings.enabled ? (
                <>
                  <PauseCircle className="h-4 w-4" />
                  <span>Auto-Refresh: ON</span>
                </>
              ) : (
                <>
                  <PlayCircle className="h-4 w-4" />
                  <span>Auto-Refresh: OFF (Manual Only)</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#475569] mr-1">Refresh Interval:</span>
            {POLL_INTERVAL_OPTIONS.map((opt) => (
              <button
                key={opt.ms}
                type="button"
                disabled={!pollSettings.enabled}
                onClick={() => handleChangePollInterval(opt.ms)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  pollSettings.intervalMs === opt.ms
                    ? 'bg-[#047857] text-white border-[#047857]'
                    : 'bg-[#FAFAFC] text-[#475569] border-[#E2E8F0] hover:border-[#047857] hover:text-[#0F172A]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Quick Control Shortcuts */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Link
            to="/owner/advertisements"
            className="rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#047857] p-5 shadow-sm flex items-center justify-between gap-4 transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#ECFDF5] flex items-center justify-center">
                <Megaphone className="h-5 w-5 text-[#047857]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">Advertisements</h3>
                <p className="text-xs text-[#475569]">Upload up to 5 rotating images or 1 video for QR Menu Card</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#047857]" />
          </Link>

          <Link
            to="/owner/printer-settings"
            className="rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#047857] p-5 shadow-sm flex items-center justify-between gap-4 transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#ECFDF5] flex items-center justify-center">
                <Printer className="h-5 w-5 text-[#047857]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">Printer Devices &amp; Templates</h3>
                <p className="text-xs text-[#475569]">Connect Bluetooth printer &amp; customize receipt templates</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#047857]" />
          </Link>

          <Link
            to="/owner/price-manipulation"
            className="rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#047857] p-5 shadow-sm flex items-center justify-between gap-4 transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#ECFDF5] flex items-center justify-center">
                <SlidersHorizontal className="h-5 w-5 text-[#047857]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">Price &amp; Trigger Manipulation</h3>
                <p className="text-xs text-[#475569]">Adjust soda prices &amp; automatic rules</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#047857]" />
          </Link>

          <Link
            to="/owner/inventory"
            className="rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#047857] p-5 shadow-sm flex items-center justify-between gap-4 transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#ECFDF5] flex items-center justify-center">
                <Boxes className="h-5 w-5 text-[#047857]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">Product Stocks</h3>
                <p className="text-xs text-[#475569]">Manage 16 L soda tanks &amp; stock alerts</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#047857]" />
          </Link>

          <Link
            to="/owner/team"
            className="rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#047857] p-5 shadow-sm flex items-center justify-between gap-4 transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#ECFDF5] flex items-center justify-center">
                <Users className="h-5 w-5 text-[#047857]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">Helpers &amp; Access</h3>
                <p className="text-xs text-[#475569]">Manage partner &amp; staff invitations</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#047857]" />
          </Link>

          <Link
            to="/owner/profile"
            className="rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#047857] p-5 shadow-sm flex items-center justify-between gap-4 transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#ECFDF5] flex items-center justify-center">
                <UserCircle className="h-5 w-5 text-[#047857]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">My Profile</h3>
                <p className="text-xs text-[#475569]">Update account name, phone &amp; password</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#047857]" />
          </Link>
        </div>
      </div>
    </DashboardShell>
  );
}
