import { useContext, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Info,
  Trash2,
  X,
} from 'lucide-react';
import { ToastContext } from '../../context/ToastContext';

const ICON_CONFIG = {
  error: { Icon: AlertCircle, wrap: 'bg-red-50 text-red-600 border-red-200' },
  warning: { Icon: AlertTriangle, wrap: 'bg-amber-50 text-amber-600 border-amber-200' },
  success: { Icon: CheckCircle2, wrap: 'bg-emerald-50 text-[#047857] border-emerald-200' },
  info: { Icon: Info, wrap: 'bg-slate-100 text-[#0F172A] border-slate-200' },
};

export default function NotificationBell({ className = '' }) {
  const {
    notifications = [],
    unreadCount = 0,
    markAllNotificationsRead,
    deleteNotification,
    dropAllNotifications,
  } = useContext(ToastContext) || {};
  const [open, setOpen] = useState(false);

  const handleOpen = () => {
    setOpen(true);
    markAllNotificationsRead?.();
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        aria-label="Open notifications"
        className={`relative inline-flex items-center justify-center h-9 w-9 rounded-xl bg-white hover:bg-[#ECFDF5] border border-[#E2E8F0] hover:border-[#047857]/40 text-[#0F172A] transition-colors cursor-pointer shrink-0 ${className}`}
      >
        <Bell className="h-4 w-4 text-[#047857]" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-extrabold flex items-center justify-center shadow-sm">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex justify-end bg-[#0F172A]/50 backdrop-blur-md"
            onClick={() => setOpen(false)}
          >
            <div
              className="w-full max-w-md h-full bg-white border-l border-[#E2E8F0] shadow-2xl flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="px-4 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#047857]" />
                <h2 className="text-sm font-extrabold text-[#0F172A]">
                  Notifications ({notifications.length})
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={() => dropAllNotifications?.()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] hover:bg-red-100 border border-[#FECACA] text-[11px] font-extrabold text-[#DC2626] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Drop All</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close notifications"
                  className="p-1.5 rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-slate-200/60 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {notifications.length === 0 ? (
                <div className="py-16 text-center space-y-2">
                  <Bell className="h-8 w-8 text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-[#0F172A]">No notifications yet</p>
                  <p className="text-xs text-[#475569] px-6">
                    Low stock alerts, expired items, product updates, and printer connections will appear here.
                  </p>
                </div>
              ) : (
                notifications.map((n) => {
                  const cfg = ICON_CONFIG[n.type] || ICON_CONFIG.info;
                  const Icon = cfg.Icon;
                  return (
                    <div
                      key={n.id}
                      className="rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] p-3 flex items-start gap-2.5"
                    >
                      <div
                        className={`mt-0.5 h-7 w-7 rounded-lg border flex items-center justify-center shrink-0 ${cfg.wrap}`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-extrabold text-[#0F172A] truncate">
                            {n.title}
                          </p>
                          <span className="text-[10px] text-[#64748B] shrink-0">
                            {n.createdAt
                              ? new Date(n.createdAt).toLocaleTimeString('en-IN', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : ''}
                          </span>
                        </div>
                        <p className="text-xs text-[#475569] mt-0.5 break-words">{n.message}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteNotification?.(n.id)}
                        aria-label="Delete notification"
                        title="Delete notification"
                        className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#DC2626] hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
          </div>,
          document.body
        )}
    </>
  );
}
