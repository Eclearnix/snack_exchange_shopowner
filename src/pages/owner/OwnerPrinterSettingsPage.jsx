import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bluetooth,
  CheckCircle2,
  Copy,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import DashboardShell from '../../layouts/DashboardShell';
import ViewOnlyBanner from '../../components/common/ViewOnlyBanner';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { getShopSettings, updatePrinterTemplate } from '../../services/settings.service';
import {
  connectBluetoothPrinter,
  disconnectBluetoothPrinter,
  formatReceiptForEscPos,
  getConnectedBluetoothPrinter,
  isBluetoothSupported,
  printEscPosText,
} from '../../utils/bluetoothPrinter';

const makeDefaultTemplate = (overrides = {}) => ({
  id: 'default',
  name: 'Default Counter Receipt',
  storeName: 'SNACK EXCHANGE',
  address: 'Snack Exchange, Meena food court, Thudiyalur Main road, Saravanampatty',
  phone: '',
  gstin: '',
  headerNote: '',
  footerNote: 'Thank you for buying from Snack Exchange!',
  paperWidth: '2 inch',
  align: 'center',
  fontSize: 'md',
  itemLabel: 'Item',
  qtyLabel: 'Qty',
  rateLabel: 'Rate',
  amountLabel: 'Amt',
  totalLabel: 'TOTAL BILL',
  tokenLabel: 'TOKEN NO',
  showToken: true,
  showDate: true,
  showMode: true,
  showPayment: true,
  showCustomer: true,
  showBilledBy: true,
  showTotalQty: true,
  showSettlement: true,
  showDividers: true,
  printerDeviceName: '',
  ...overrides,
});

export default function OwnerPrinterSettingsPage() {
  const { isPrimaryOwner } = useAuth();
  const toast = useToast();

  const [templates, setTemplates] = useState([makeDefaultTemplate()]);
  const [activeId, setActiveId] = useState('default');
  const [editingId, setEditingId] = useState('default');
  const [draft, setDraft] = useState(makeDefaultTemplate());
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [btDeviceName, setBtDeviceName] = useState(() => getConnectedBluetoothPrinter());
  const [btBusy, setBtBusy] = useState(false);

  useEffect(() => {
    getShopSettings()
      .then((res) => {
        const s = res?.data?.settings;
        const list =
          Array.isArray(s?.printerTemplates) && s.printerTemplates.length > 0
            ? s.printerTemplates.map((t) => makeDefaultTemplate(t))
            : [makeDefaultTemplate(s?.printerTemplate || {})];
        const actId = s?.activePrinterTemplateId || list[0].id;
        const activeTpl = list.find((t) => t.id === actId) || list[0];
        setTemplates(list);
        setActiveId(activeTpl.id);
        setEditingId(activeTpl.id);
        setDraft(activeTpl);
        if (!getConnectedBluetoothPrinter() && activeTpl.printerDeviceName) {
          setBtDeviceName(activeTpl.printerDeviceName);
        }
      })
      .catch(() => {});
  }, []);

  const selectTemplateForEdit = (tpl) => {
    setEditingId(tpl.id);
    setDraft(makeDefaultTemplate(tpl));
  };

  const persistTemplates = async (nextList, nextActiveId, successMsg) => {
    setSavingTemplate(true);
    try {
      const res = await updatePrinterTemplate({
        printerTemplates: nextList,
        activePrinterTemplateId: nextActiveId,
      });
      const s = res?.data?.settings;
      if (s?.printerTemplates?.length) {
        const savedList = s.printerTemplates.map((t) => makeDefaultTemplate(t));
        setTemplates(savedList);
        const savedActive = s.activePrinterTemplateId || nextActiveId;
        setActiveId(savedActive);
        const current = savedList.find((t) => t.id === editingId) || savedList[0];
        setEditingId(current.id);
        setDraft(current);
      } else {
        setTemplates(nextList);
        setActiveId(nextActiveId);
      }
      if (successMsg) toast.success(successMsg);
    } catch (err) {
      toast.error(err.message || 'Could not save printer template.');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleCreateTemplate = () => {
    const newId = `tpl-${Date.now()}`;
    const newTpl = makeDefaultTemplate({
      id: newId,
      name: `Custom Template ${templates.length + 1}`,
      printerDeviceName: btDeviceName || '',
    });
    const nextList = [...templates, newTpl];
    setTemplates(nextList);
    setEditingId(newId);
    setDraft(newTpl);
  };

  const handleDuplicateTemplate = (tpl) => {
    const newId = `tpl-${Date.now()}`;
    const copy = makeDefaultTemplate({
      ...tpl,
      id: newId,
      name: `${tpl.name} (Copy)`,
    });
    const nextList = [...templates, copy];
    setTemplates(nextList);
    setEditingId(newId);
    setDraft(copy);
  };

  const handleDeleteTemplate = async (tplId) => {
    if (templates.length <= 1) {
      toast.error('At least one printer template must remain.');
      return;
    }
    const nextList = templates.filter((t) => t.id !== tplId);
    const nextActiveId = activeId === tplId ? nextList[0].id : activeId;
    if (editingId === tplId) {
      setEditingId(nextList[0].id);
      setDraft(nextList[0]);
    }
    await persistTemplates(nextList, nextActiveId, 'Printer template deleted.');
  };

  const handleSetActiveTemplate = async (tplId) => {
    const nextList = templates.map((t) => (t.id === editingId ? makeDefaultTemplate(draft) : t));
    await persistTemplates(nextList, tplId, 'Active Counter receipt template updated.');
  };

  const handleSaveTemplate = async (e) => {
    e.preventDefault();
    const updatedDraft = makeDefaultTemplate({ ...draft, printerDeviceName: btDeviceName || draft.printerDeviceName });
    const exists = templates.some((t) => t.id === updatedDraft.id);
    const nextList = exists
      ? templates.map((t) => (t.id === updatedDraft.id ? updatedDraft : t))
      : [...templates, updatedDraft];
    await persistTemplates(nextList, activeId, 'Template saved!');
  };

  const handleConnectBluetooth = async () => {
    setBtBusy(true);
    try {
      const name = await connectBluetoothPrinter();
      setBtDeviceName(name);
      const updated = { ...draft, printerDeviceName: name };
      setDraft(updated);
      const nextList = templates.map((t) => ({ ...t, printerDeviceName: name }));
      if (isPrimaryOwner) {
        await persistTemplates(nextList, activeId, `Connected Bluetooth printer: ${name}`);
      } else {
        toast.success(`Connected Bluetooth printer: ${name}`);
      }
    } catch (err) {
      toast.error(err.message || 'Could not connect Bluetooth printer.');
    } finally {
      setBtBusy(false);
    }
  };

  const handleDisconnectBluetooth = async () => {
    disconnectBluetoothPrinter();
    setBtDeviceName('');
    setDraft((d) => ({ ...d, printerDeviceName: '' }));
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
      await printEscPosText(formatReceiptForEscPos(sampleOrder, draft));
      toast.success('Test receipt sent to Bluetooth printer!');
    } catch (err) {
      toast.error(err.message || 'Test print failed.');
    } finally {
      setBtBusy(false);
    }
  };

  const previewFontClass =
    draft.fontSize === 'sm' ? 'text-[10px]' : draft.fontSize === 'lg' ? 'text-[13px]' : 'text-[11px]';

  return (
    <DashboardShell
      title="Printer Devices & Templates"
      description="Create your own thermal receipt templates, choose the active template for Counter, and connect a Bluetooth printer."
      actions={
        <Link
          to="/owner/settings"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#047857] text-xs font-bold text-[#0F172A] shadow-sm"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-[#047857]" />
          <span>Back to Settings</span>
        </Link>
      }
    >
      {!isPrimaryOwner && <ViewOnlyBanner />}

      <div className="space-y-6">
        {/* Bluetooth Printer Connection */}
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
              <Bluetooth className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#0F172A]">
                {btDeviceName ? `Paired Printer: ${btDeviceName}` : 'No Bluetooth Printer Connected'}
              </p>
              <p className="text-xs text-[#475569]">
                {isBluetoothSupported()
                  ? 'Pair any 2 inch / 3 inch BLE thermal ESC/POS printer in Chrome or Edge.'
                  : 'Use Chrome or Edge for direct Bluetooth printing, or Print / Save PDF.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={btBusy}
              onClick={handleConnectBluetooth}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-gray-50 border border-[#E2E8F0] text-xs font-bold text-[#0F172A] cursor-pointer disabled:opacity-50"
                >
                  <Printer className="h-3.5 w-3.5 text-[#047857]" />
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

        {/* Saved Templates Strip (Create, Switch, Duplicate, Set Active, Delete) */}
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">Your Printer Templates</h2>
              <p className="text-xs text-[#475569]">
                Create custom templates below and click <strong>Use for Counter</strong> to lock it for Counter billing.
              </p>
            </div>
            {isPrimaryOwner && (
              <button
                type="button"
                onClick={handleCreateTemplate}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#047857] hover:brightness-95 text-xs font-bold text-white shadow-sm cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Custom Template</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {templates.map((tpl) => {
              const isSelected = tpl.id === editingId;
              const isActive = tpl.id === activeId;
              return (
                <div
                  key={tpl.id}
                  onClick={() => selectTemplateForEdit(tpl)}
                  className={`rounded-xl border p-3.5 cursor-pointer transition-all space-y-2 ${
                    isSelected
                      ? 'border-[#047857] bg-[#F1F5F9] ring-1 ring-[#047857]/30'
                      : 'border-[#E2E8F0] bg-[#FAFAFC] hover:border-[#047857]/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#0F172A] truncate">{tpl.name}</p>
                      <p className="text-[11px] text-[#475569]">
                        {tpl.paperWidth === '58mm' ? '2 inch' : tpl.paperWidth === '80mm' ? '3 inch' : tpl.paperWidth} • {tpl.align === 'left' ? 'Left aligned' : 'Centered'}
                      </p>
                    </div>
                    {isActive && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#047857] border border-[#047857]/30 text-[10px] font-bold shrink-0">
                        <CheckCircle2 className="h-3 w-3" />
                        Active
                      </span>
                    )}
                  </div>

                  {isPrimaryOwner && (
                    <div
                      className="flex flex-wrap items-center gap-1.5 pt-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {!isActive && (
                        <button
                          type="button"
                          disabled={savingTemplate}
                          onClick={() => handleSetActiveTemplate(tpl.id)}
                          className="px-2.5 py-1 rounded-lg bg-[#047857] text-white text-[10px] font-bold cursor-pointer hover:brightness-95"
                        >
                          Use for Counter
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDuplicateTemplate(tpl)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-[#E2E8F0] text-[10px] font-semibold text-[#0F172A] cursor-pointer hover:bg-gray-50"
                      >
                        <Copy className="h-3 w-3" />
                        Duplicate
                      </button>
                      {templates.length > 1 && (
                        <button
                          type="button"
                          disabled={savingTemplate}
                          onClick={() => handleDeleteTemplate(tpl.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-50 border border-red-200 text-[10px] font-semibold text-[#EF4444] cursor-pointer hover:bg-red-100"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Custom Template Builder + Live Preview */}
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form onSubmit={handleSaveTemplate} className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#475569] mb-1">
                    Template Name
                  </label>
                  <input
                    type="text"
                    disabled={!isPrimaryOwner}
                    value={draft.name}
                    onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                    required
                    className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none px-3 py-2 text-xs font-bold text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#475569] mb-1">
                    Paper Width
                  </label>
                  <div className="flex gap-2">
                    {['2 inch', '3 inch'].map((w) => {
                      const normalized =
                        draft.paperWidth === '58mm'
                          ? '2 inch'
                          : draft.paperWidth === '80mm'
                            ? '3 inch'
                            : draft.paperWidth;
                      return (
                        <button
                          key={w}
                          type="button"
                          disabled={!isPrimaryOwner}
                          onClick={() => setDraft((p) => ({ ...p, paperWidth: w }))}
                          className={`flex-1 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                            normalized === w
                              ? 'bg-[#ECFDF5] border-[#047857] text-[#0F172A]'
                              : 'bg-[#FAFAFC] border-[#E2E8F0] text-[#475569]'
                          }`}
                        >
                          {w}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#475569] mb-1">
                    Header Alignment
                  </label>
                  <div className="flex gap-2">
                    {[
                      ['center', 'Center'],
                      ['left', 'Left'],
                    ].map(([val, lbl]) => (
                      <button
                        key={val}
                        type="button"
                        disabled={!isPrimaryOwner}
                        onClick={() => setDraft((p) => ({ ...p, align: val }))}
                        className={`flex-1 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                          draft.align === val
                            ? 'bg-[#ECFDF5] border-[#047857] text-[#0F172A]'
                            : 'bg-[#FAFAFC] border-[#E2E8F0] text-[#475569]'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#475569] mb-1">
                    Receipt Font Size
                  </label>
                  <div className="flex gap-2">
                    {[
                      ['sm', 'Small'],
                      ['md', 'Normal'],
                      ['lg', 'Large'],
                    ].map(([val, lbl]) => (
                      <button
                        key={val}
                        type="button"
                        disabled={!isPrimaryOwner}
                        onClick={() => setDraft((p) => ({ ...p, fontSize: val }))}
                        className={`flex-1 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                          draft.fontSize === val
                            ? 'bg-[#ECFDF5] border-[#047857] text-[#0F172A]'
                            : 'bg-[#FAFAFC] border-[#E2E8F0] text-[#475569]'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#475569] mb-1">
                  Store Title
                </label>
                <input
                  type="text"
                  disabled={!isPrimaryOwner}
                  value={draft.storeName}
                  onChange={(e) => setDraft((p) => ({ ...p, storeName: e.target.value }))}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none px-3 py-2 text-xs font-semibold text-[#0F172A]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#475569] mb-1">
                  Store Address
                </label>
                <textarea
                  rows={2}
                  disabled={!isPrimaryOwner}
                  value={draft.address}
                  onChange={(e) => setDraft((p) => ({ ...p, address: e.target.value }))}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#475569] mb-1">
                    Phone (Optional)
                  </label>
                  <input
                    type="text"
                    disabled={!isPrimaryOwner}
                    value={draft.phone}
                    onChange={(e) => setDraft((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="e.g. +91 98765 43210"
                    className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none px-3 py-2 text-xs text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#475569] mb-1">
                    GSTIN (Optional)
                  </label>
                  <input
                    type="text"
                    disabled={!isPrimaryOwner}
                    value={draft.gstin}
                    onChange={(e) => setDraft((p) => ({ ...p, gstin: e.target.value }))}
                    placeholder="e.g. 33AAAAA0000A1Z5"
                    className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none px-3 py-2 text-xs text-[#0F172A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {[
                  ['itemLabel', 'Item Column Label'],
                  ['qtyLabel', 'Qty Column Label'],
                  ['rateLabel', 'Rate Column Label'],
                  ['amountLabel', 'Amount Label'],
                  ['totalLabel', 'Total Label'],
                  ['tokenLabel', 'Token Label'],
                ].map(([key, label]) => (
                  <div key={key}>
                    <label className="block text-[10px] font-bold uppercase text-[#475569] mb-1">
                      {label}
                    </label>
                    <input
                      type="text"
                      disabled={!isPrimaryOwner}
                      value={draft[key]}
                      onChange={(e) => setDraft((p) => ({ ...p, [key]: e.target.value }))}
                      className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none px-2.5 py-1.5 text-xs text-[#0F172A]"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#475569] mb-1">
                    Header Note (Optional)
                  </label>
                  <input
                    type="text"
                    disabled={!isPrimaryOwner}
                    value={draft.headerNote}
                    onChange={(e) => setDraft((p) => ({ ...p, headerNote: e.target.value }))}
                    placeholder="Optional top banner"
                    className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none px-3 py-2 text-xs text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#475569] mb-1">
                    Footer Message
                  </label>
                  <input
                    type="text"
                    disabled={!isPrimaryOwner}
                    value={draft.footerNote}
                    onChange={(e) => setDraft((p) => ({ ...p, footerNote: e.target.value }))}
                    className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none px-3 py-2 text-xs text-[#0F172A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#475569] mb-1.5">
                  Visible Fields &amp; Style
                </label>
                <div className="flex flex-wrap gap-2">
                  {[
                    ['showToken', 'Token No'],
                    ['showDate', 'Date & Time'],
                    ['showMode', 'Walk-in / Online'],
                    ['showPayment', 'Payment Mode'],
                    ['showCustomer', 'Customer Name'],
                    ['showBilledBy', 'Billed By'],
                    ['showTotalQty', 'Total Qty'],
                    ['showSettlement', 'Settlement'],
                    ['showDividers', 'Dashed Lines'],
                  ].map(([key, label]) => (
                    <label
                      key={key}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] text-xs font-semibold text-[#0F172A] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        disabled={!isPrimaryOwner}
                        checked={Boolean(draft[key])}
                        onChange={(e) => setDraft((p) => ({ ...p, [key]: e.target.checked }))}
                        className="accent-[#047857]"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {isPrimaryOwner && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={savingTemplate}
                    onClick={() => handleSetActiveTemplate(editingId)}
                    className="rounded-xl bg-[#047857] hover:brightness-95 px-5 py-2.5 text-xs font-bold text-white shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    {savingTemplate ? 'Saving...' : 'Save & Use for Counter'}
                  </button>
                  {editingId !== activeId && (
                    <button
                      type="submit"
                      disabled={savingTemplate}
                      className="rounded-xl bg-white hover:bg-gray-50 border border-[#E2E8F0] px-4 py-2.5 text-xs font-bold text-[#0F172A] cursor-pointer disabled:opacity-50"
                    >
                      Save Draft Only
                    </button>
                  )}
                </div>
              )}
            </form>

            {/* Live Receipt Preview */}
            <div className="lg:col-span-5 rounded-2xl bg-[#F1F5F9] border border-[#E2E8F0] p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#475569] mb-3 text-center">
                Live Preview ({draft.name} • {draft.paperWidth === '58mm' ? '2 inch' : draft.paperWidth === '80mm' ? '3 inch' : draft.paperWidth})
              </p>
              <div
                className={`mx-auto rounded-xl bg-white border border-[#E2E8F0] p-4 font-mono ${previewFontClass} space-y-3 shadow-sm ${
                  draft.paperWidth === '2 inch' || draft.paperWidth === '58mm'
                    ? 'max-w-[240px]'
                    : 'max-w-[320px]'
                }`}
              >
                <div
                  className={`${draft.align === 'left' ? 'text-left' : 'text-center'} ${
                    draft.showDividers ? 'border-b border-dashed border-gray-300 pb-3' : 'pb-2'
                  }`}
                >
                  <p className="text-sm font-extrabold font-sans text-[#0F172A]">
                    {draft.storeName || 'SNACK EXCHANGE'}
                  </p>
                  {draft.address && (
                    <p className="text-[10px] text-[#4B5563] mt-0.5 leading-relaxed">
                      {draft.address}
                    </p>
                  )}
                  {(draft.phone || draft.gstin) && (
                    <p className="text-[10px] text-[#475569] mt-0.5">
                      {[draft.phone ? `Ph: ${draft.phone}` : '', draft.gstin ? `GSTIN: ${draft.gstin}` : '']
                        .filter(Boolean)
                        .join(' • ')}
                    </p>
                  )}
                  {draft.headerNote && (
                    <p className="text-[10px] text-[#475569] mt-0.5">{draft.headerNote}</p>
                  )}
                </div>

                <div
                  className={`grid grid-cols-2 gap-1 text-[10px] ${
                    draft.showDividers ? 'border-b border-dashed border-gray-300 pb-2' : 'pb-1'
                  }`}
                >
                  <span>BILL: SX-2026-001</span>
                  {draft.showToken && (
                    <span className="text-right font-bold text-[#047857]">
                      {draft.tokenLabel}: #1E805D
                    </span>
                  )}
                  {draft.showDate && (
                    <span className="col-span-2 text-[#475569]">16/12/2026, 7:15 am</span>
                  )}
                  {draft.showMode && <span>Walk-in Customer</span>}
                  {draft.showPayment && <span className="text-right font-bold">CASH</span>}
                  {draft.showCustomer && (
                    <span className="col-span-2 text-[#475569]">Cust: Walk-in Customer</span>
                  )}
                  {draft.showBilledBy && (
                    <span className="col-span-2 text-[#475569]">Billed by: Counter Staff</span>
                  )}
                </div>

                <div
                  className={`space-y-1 text-[10px] ${
                    draft.showDividers ? 'border-b border-dashed border-gray-300 pb-2' : 'pb-1'
                  }`}
                >
                  <div className="grid grid-cols-12 uppercase text-[#475569] text-[9px]">
                    <span className="col-span-6">{draft.itemLabel}</span>
                    <span className="col-span-2 text-center">{draft.qtyLabel}</span>
                    <span className="col-span-2 text-right">{draft.rateLabel}</span>
                    <span className="col-span-2 text-right">{draft.amountLabel}</span>
                  </div>
                  <div className="grid grid-cols-12 font-bold text-[#0F172A]">
                    <span className="col-span-6 truncate">Chicken Pizza</span>
                    <span className="col-span-2 text-center">1</span>
                    <span className="col-span-2 text-right text-[#475569]">₹199</span>
                    <span className="col-span-2 text-right">₹199</span>
                  </div>
                </div>

                {draft.showTotalQty && (
                  <div className="flex justify-between text-[10px] text-[#475569]">
                    <span>Total Qty</span>
                    <span>1</span>
                  </div>
                )}
                {draft.showSettlement && (
                  <div className="flex justify-between text-[10px] text-[#475569]">
                    <span>Settlement</span>
                    <span>Paid at Counter</span>
                  </div>
                )}

                <div className="flex justify-between text-xs font-extrabold text-[#0F172A]">
                  <span>{draft.totalLabel}</span>
                  <span className="text-[#047857]">₹199</span>
                </div>

                <p className="text-center text-[10px] text-[#475569] pt-1">
                  {draft.footerNote || 'Thank you for buying from Snack Exchange!'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
