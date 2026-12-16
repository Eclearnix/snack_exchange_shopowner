import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bluetooth,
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
import {
  getShopSettings,
  updateCounterAccessPin,
  updatePrinterTemplate,
} from '../../services/settings.service';
import {
  connectBluetoothPrinter,
  disconnectBluetoothPrinter,
  formatReceiptForEscPos,
  getConnectedBluetoothPrinter,
  isBluetoothSupported,
  printEscPosText,
} from '../../utils/bluetoothPrinter';

const DEFAULT_PRINTER_TEMPLATE = {
  storeName: 'SNACK EXCHANGE',
  address: 'Snack Exchange, Meena food court, Thudiyalur Main road, Saravanampatty',
  phone: '',
  gstin: '',
  headerNote: '',
  footerNote: 'Thank you for buying from Snack Exchange!',
  paperWidth: '80mm',
  showToken: true,
  showMode: true,
  showPayment: true,
  showCustomer: true,
  showBilledBy: true,
  printerDeviceName: '',
};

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

  const [printerTemplate, setPrinterTemplate] = useState(DEFAULT_PRINTER_TEMPLATE);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [btDeviceName, setBtDeviceName] = useState(() => getConnectedBluetoothPrinter());
  const [btBusy, setBtBusy] = useState(false);

  useEffect(() => {
    getShopSettings()
      .then((res) => {
        const s = res?.data?.settings;
        setPinEnabled(Boolean(s?.counterPinEnabled));
        if (s?.printerTemplate) {
          setPrinterTemplate({ ...DEFAULT_PRINTER_TEMPLATE, ...s.printerTemplate });
          if (!getConnectedBluetoothPrinter() && s.printerTemplate.printerDeviceName) {
            setBtDeviceName(s.printerTemplate.printerDeviceName);
          }
        }
      })
      .catch(() => {});
  }, []);

  const handleConnectBluetooth = async () => {
    setBtBusy(true);
    try {
      const name = await connectBluetoothPrinter();
      setBtDeviceName(name);
      const next = { ...printerTemplate, printerDeviceName: name };
      setPrinterTemplate(next);
      if (isPrimaryOwner) {
        await updatePrinterTemplate(next).catch(() => {});
      }
      toast.success(`Connected Bluetooth printer: ${name}`);
    } catch (err) {
      toast.error(err.message || 'Could not connect Bluetooth printer.');
    } finally {
      setBtBusy(false);
    }
  };

  const handleDisconnectBluetooth = async () => {
    disconnectBluetoothPrinter();
    setBtDeviceName('');
    const next = { ...printerTemplate, printerDeviceName: '' };
    setPrinterTemplate(next);
    if (isPrimaryOwner) {
      await updatePrinterTemplate(next).catch(() => {});
    }
    toast.info('Bluetooth printer disconnected.');
  };

  const handleTestBluetoothPrint = async () => {
    setBtBusy(true);
    try {
      const sampleOrder = {
        billNumber: 'SX-TEST-001',
        collectionCode: 'T01',
        fulfillmentMode: 'walk_in',
        paymentMethod: 'upi',
        customerName: 'Walk-in Customer',
        items: [{ productName: 'Chicken Tikka Pizza - Single', quantity: 1, lineTotal: 199 }],
        totalAmount: 199,
      };
      await printEscPosText(formatReceiptForEscPos(sampleOrder, printerTemplate));
      toast.success('Test receipt sent to Bluetooth printer!');
    } catch (err) {
      toast.error(err.message || 'Test print failed.');
    } finally {
      setBtBusy(false);
    }
  };

  const handleSaveTemplate = async (e) => {
    e.preventDefault();
    setSavingTemplate(true);
    try {
      const res = await updatePrinterTemplate(printerTemplate);
      if (res?.data?.settings?.printerTemplate) {
        setPrinterTemplate({ ...DEFAULT_PRINTER_TEMPLATE, ...res.data.settings.printerTemplate });
      }
      toast.success('Printer template saved and locked for Counter Portal.');
    } catch (err) {
      toast.error(err.message || 'Could not save printer template.');
    } finally {
      setSavingTemplate(false);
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

        {/* Printer Devices & Templates (Zoho POS-style Editor + Bluetooth Printer) */}
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-6 shadow-sm space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#EAFCE2] flex items-center justify-center">
                <Printer className="h-4 w-4 text-[#4CBB17]" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#113819]">
                  Printer Devices &amp; Templates
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Connect your Bluetooth thermal printer and design the fixed Counter receipt template. Counter staff print with this template and cannot modify it.
                </p>
              </div>
            </div>
          </div>

          {/* Bluetooth Printer Connection */}
          <div className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
                <Bluetooth className="h-4 w-4 text-blue-600" />
              </div>
              <div>
                <p className="text-xs font-bold text-[#113819]">
                  {btDeviceName ? `Paired Printer: ${btDeviceName}` : 'No Bluetooth Printer Connected'}
                </p>
                <p className="text-[11px] text-[#6B7280]">
                  {isBluetoothSupported()
                    ? 'Supports 58mm / 80mm BLE thermal ESC/POS printers via Chrome/Edge.'
                    : 'Use Chrome or Edge for direct Bluetooth printing, or Print / Save PDF.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={btBusy}
                onClick={handleConnectBluetooth}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                <Bluetooth className="h-3.5 w-3.5" />
                <span>{btBusy ? 'Connecting...' : btDeviceName ? 'Reconnect Printer' : 'Connect Bluetooth'}</span>
              </button>
              {btDeviceName && (
                <>
                  <button
                    type="button"
                    disabled={btBusy}
                    onClick={handleTestBluetoothPrint}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-gray-50 border border-[#E5E7EB] text-xs font-bold text-[#113819] cursor-pointer disabled:opacity-50"
                  >
                    <Printer className="h-3.5 w-3.5 text-[#4CBB17]" />
                    <span>Test Print</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDisconnectBluetooth}
                    className="px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-bold text-[#EF4444] cursor-pointer"
                  >
                    Disconnect
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Receipt Template Editor + Live Thermal Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form onSubmit={handleSaveTemplate} className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#6B7280] mb-1">
                    Paper Width
                  </label>
                  <div className="flex gap-2">
                    {['58mm', '80mm'].map((w) => (
                      <button
                        key={w}
                        type="button"
                        disabled={!isPrimaryOwner}
                        onClick={() => setPrinterTemplate((p) => ({ ...p, paperWidth: w }))}
                        className={`flex-1 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                          printerTemplate.paperWidth === w
                            ? 'bg-[#EAFCE2] border-[#4CBB17] text-[#113819]'
                            : 'bg-[#FAFAFC] border-[#E5E7EB] text-[#6B7280]'
                        }`}
                      >
                        {w} Thermal
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#6B7280] mb-1">
                    Store Title
                  </label>
                  <input
                    type="text"
                    disabled={!isPrimaryOwner}
                    value={printerTemplate.storeName}
                    onChange={(e) => setPrinterTemplate((p) => ({ ...p, storeName: e.target.value }))}
                    className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] focus:border-[#4CBB17] focus:bg-white focus:outline-none px-3 py-2 text-xs font-semibold text-[#113819]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#6B7280] mb-1">
                  Store Address
                </label>
                <textarea
                  rows={2}
                  disabled={!isPrimaryOwner}
                  value={printerTemplate.address}
                  onChange={(e) => setPrinterTemplate((p) => ({ ...p, address: e.target.value }))}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] focus:border-[#4CBB17] focus:bg-white focus:outline-none px-3 py-2 text-xs text-[#113819]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#6B7280] mb-1">
                    Phone (Optional)
                  </label>
                  <input
                    type="text"
                    disabled={!isPrimaryOwner}
                    value={printerTemplate.phone}
                    onChange={(e) => setPrinterTemplate((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="e.g. +91 98765 43210"
                    className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] focus:border-[#4CBB17] focus:bg-white focus:outline-none px-3 py-2 text-xs text-[#113819]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#6B7280] mb-1">
                    GSTIN (Optional)
                  </label>
                  <input
                    type="text"
                    disabled={!isPrimaryOwner}
                    value={printerTemplate.gstin}
                    onChange={(e) => setPrinterTemplate((p) => ({ ...p, gstin: e.target.value }))}
                    placeholder="e.g. 33AAAAA0000A1Z5"
                    className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] focus:border-[#4CBB17] focus:bg-white focus:outline-none px-3 py-2 text-xs text-[#113819]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#6B7280] mb-1">
                    Header Note (Optional)
                  </label>
                  <input
                    type="text"
                    disabled={!isPrimaryOwner}
                    value={printerTemplate.headerNote}
                    onChange={(e) => setPrinterTemplate((p) => ({ ...p, headerNote: e.target.value }))}
                    placeholder="Optional top banner"
                    className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] focus:border-[#4CBB17] focus:bg-white focus:outline-none px-3 py-2 text-xs text-[#113819]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#6B7280] mb-1">
                    Footer Message
                  </label>
                  <input
                    type="text"
                    disabled={!isPrimaryOwner}
                    value={printerTemplate.footerNote}
                    onChange={(e) => setPrinterTemplate((p) => ({ ...p, footerNote: e.target.value }))}
                    className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] focus:border-[#4CBB17] focus:bg-white focus:outline-none px-3 py-2 text-xs text-[#113819]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#6B7280] mb-1.5">
                  Visible Fields on Counter Receipt
                </label>
                <div className="flex flex-wrap gap-2">
                  {[
                    ['showToken', 'Token No'],
                    ['showMode', 'Walk-in / Online'],
                    ['showPayment', 'Payment Mode'],
                    ['showCustomer', 'Customer Name'],
                    ['showBilledBy', 'Billed By'],
                  ].map(([key, label]) => (
                    <label
                      key={key}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] text-xs font-semibold text-[#113819] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        disabled={!isPrimaryOwner}
                        checked={Boolean(printerTemplate[key])}
                        onChange={(e) =>
                          setPrinterTemplate((p) => ({ ...p, [key]: e.target.checked }))
                        }
                        className="accent-[#4CBB17]"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {isPrimaryOwner && (
                <button
                  type="submit"
                  disabled={savingTemplate}
                  className="rounded-xl bg-[#4CBB17] hover:brightness-95 px-5 py-2.5 text-xs font-bold text-white shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {savingTemplate ? 'Saving Template...' : 'Save & Lock Printer Template'}
                </button>
              )}
            </form>

            {/* Live Receipt Preview */}
            <div className="lg:col-span-5 rounded-2xl bg-[#F4FCF5] border border-[#E5E7EB] p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280] mb-3 text-center">
                Live Receipt Preview ({printerTemplate.paperWidth})
              </p>
              <div
                className={`mx-auto rounded-xl bg-white border border-[#E5E7EB] p-4 font-mono text-[11px] space-y-3 shadow-sm ${
                  printerTemplate.paperWidth === '58mm' ? 'max-w-[230px]' : 'max-w-[310px]'
                }`}
              >
                <div className="text-center border-b border-dashed border-gray-300 pb-3">
                  <p className="text-sm font-extrabold font-sans text-[#113819]">
                    {printerTemplate.storeName || 'SNACK EXCHANGE'}
                  </p>
                  {printerTemplate.address && (
                    <p className="text-[10px] text-[#4B5563] mt-0.5 leading-relaxed">
                      {printerTemplate.address}
                    </p>
                  )}
                  {(printerTemplate.phone || printerTemplate.gstin) && (
                    <p className="text-[10px] text-[#6B7280] mt-0.5">
                      {[printerTemplate.phone ? `Ph: ${printerTemplate.phone}` : '', printerTemplate.gstin ? `GSTIN: ${printerTemplate.gstin}` : '']
                        .filter(Boolean)
                        .join(' • ')}
                    </p>
                  )}
                  {printerTemplate.headerNote && (
                    <p className="text-[10px] text-[#6B7280] mt-0.5">{printerTemplate.headerNote}</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1 text-[10px] border-b border-dashed border-gray-300 pb-2">
                  <span>BILL: SX-2026-001</span>
                  {printerTemplate.showToken && (
                    <span className="text-right font-bold text-[#4CBB17]">#1E805D</span>
                  )}
                  {printerTemplate.showMode && <span>Walk-in Customer</span>}
                  {printerTemplate.showPayment && <span className="text-right font-bold">CASH</span>}
                  {printerTemplate.showCustomer && (
                    <span className="col-span-2 text-[#6B7280]">Cust: Walk-in Customer</span>
                  )}
                  {printerTemplate.showBilledBy && (
                    <span className="col-span-2 text-[#6B7280]">Billed by: Counter Staff</span>
                  )}
                </div>

                <div className="space-y-1 border-b border-dashed border-gray-300 pb-2 text-[10px]">
                  <div className="flex justify-between font-bold text-[#113819]">
                    <span>Chicken Pizza - Single x1</span>
                    <span>₹199</span>
                  </div>
                </div>

                <div className="flex justify-between text-xs font-extrabold text-[#113819]">
                  <span>TOTAL BILL</span>
                  <span className="text-[#4CBB17]">₹199</span>
                </div>

                <p className="text-center text-[10px] text-[#6B7280] pt-1">
                  {printerTemplate.footerNote || 'Thank you for buying from Snack Exchange!'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Control Shortcuts */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
