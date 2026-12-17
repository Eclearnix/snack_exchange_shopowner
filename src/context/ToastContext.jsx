import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export const ToastContext = createContext(null);

const TOAST_DURATION_MS = 4000;
const MAX_TOASTS = 5;
const NOTIF_STORAGE_KEY = 'se_owner_notifications_v1';
const MAX_NOTIFICATIONS = 60;

const readStoredNotifications = () => {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const VARIANT_STYLES = {
  success: {
    title: 'Done',
    card: 'bg-white border-emerald-200 shadow-lg shadow-emerald-950/5',
    iconWrap: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    titleColor: 'text-emerald-800',
    bar: 'bg-emerald-500',
    Icon: CheckCircle2,
  },
  error: {
    title: 'Error',
    card: 'bg-white border-red-200 shadow-lg shadow-red-950/10',
    iconWrap: 'bg-red-50 text-red-600 border-red-100',
    titleColor: 'text-red-800',
    bar: 'bg-red-500',
    Icon: AlertCircle,
  },
  warning: {
    title: 'Notice',
    card: 'bg-white border-amber-200 shadow-lg shadow-amber-950/5',
    iconWrap: 'bg-amber-50 text-amber-600 border-amber-100',
    titleColor: 'text-amber-800',
    bar: 'bg-amber-500',
    Icon: AlertTriangle,
  },
  info: {
    title: 'Update',
    card: 'bg-white border-blue-200 shadow-lg shadow-blue-950/5',
    iconWrap: 'bg-blue-50 text-blue-600 border-blue-100',
    titleColor: 'text-blue-800',
    bar: 'bg-blue-500',
    Icon: Info,
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [notifications, setNotifications] = useState(() => readStoredNotifications());
  const timersRef = useRef(new Map());
  const counterRef = useRef(0);

  useEffect(() => {
    try {
      localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(notifications.slice(0, MAX_NOTIFICATIONS)));
    } catch {
      // ignore storage quota errors
    }
  }, [notifications]);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => (n.read ? n : { ...n, read: true })));
  }, []);

  const deleteNotification = useCallback((id) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const dropAllNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  const dismissToast = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (type, message, options = {}) => {
      const text = typeof message === 'string' ? message.trim() : String(message || '').trim();
      if (!text) return null;

      const variant = VARIANT_STYLES[type] ? type : 'info';
      const duration = Number(options.duration) > 0 ? Number(options.duration) : TOAST_DURATION_MS;
      const title = options.title || VARIANT_STYLES[variant].title;

      counterRef.current += 1;
      const id = `toast-${Date.now()}-${counterRef.current}`;

      setNotifications((prev) => {
        const latest = prev[0];
        if (
          latest &&
          latest.message === text &&
          latest.type === variant &&
          Date.now() - new Date(latest.createdAt).getTime() < 3000
        ) {
          return prev;
        }
        return [
          {
            id: `notif-${Date.now()}-${counterRef.current}`,
            type: variant,
            title,
            message: text,
            createdAt: new Date().toISOString(),
            read: false,
          },
          ...prev,
        ].slice(0, MAX_NOTIFICATIONS);
      });

      setToasts((prev) => {
        const duplicate = prev.find((item) => item.type === variant && item.message === text);
        if (duplicate) {
          const oldTimer = timersRef.current.get(duplicate.id);
          if (oldTimer) {
            clearTimeout(oldTimer);
            timersRef.current.delete(duplicate.id);
          }
        }
        const filtered = prev.filter((item) => !(item.type === variant && item.message === text));
        const next = [...filtered, { id, type: variant, title, message: text, duration }];
        if (next.length > MAX_TOASTS) {
          const evicted = next.slice(0, next.length - MAX_TOASTS);
          evicted.forEach((item) => {
            const oldTimer = timersRef.current.get(item.id);
            if (oldTimer) {
              clearTimeout(oldTimer);
              timersRef.current.delete(item.id);
            }
          });
          return next.slice(-MAX_TOASTS);
        }
        return next;
      });

      const timer = setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, duration);
      timersRef.current.set(id, timer);

      return id;
    },
    []
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const toast = useMemo(
    () => ({
      show: (message, options) => showToast(options?.type || 'info', message, options),
      success: (message, options) => showToast('success', message, options),
      error: (message, options) => showToast('error', message, options),
      warning: (message, options) => showToast('warning', message, options),
      info: (message, options) => showToast('info', message, options),
      dismiss: dismissToast,
    }),
    [showToast, dismissToast]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const value = useMemo(
    () => ({
      toast,
      showToast,
      dismissToast,
      notifications,
      unreadCount,
      markAllNotificationsRead,
      deleteNotification,
      dropAllNotifications,
    }),
    [
      toast,
      showToast,
      dismissToast,
      notifications,
      unreadCount,
      markAllNotificationsRead,
      deleteNotification,
      dropAllNotifications,
    ]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="fixed top-4 right-4 z-[100] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 pointer-events-none"
      >
        {toasts.map((item) => {
          const style = VARIANT_STYLES[item.type] || VARIANT_STYLES.info;
          const IconComponent = style.Icon;
          return (
            <div
              key={item.id}
              role={item.type === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto relative overflow-hidden rounded-xl border p-3.5 animate-toast-in ${style.card}`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${style.iconWrap}`}
                >
                  <IconComponent className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className={`text-xs font-bold uppercase tracking-wide ${style.titleColor}`}>
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-sm font-medium leading-snug text-gray-800 break-words">
                    {item.message}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(item.id)}
                  aria-label="Close message"
                  className="shrink-0 rounded-lg p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="absolute inset-x-0 bottom-0 h-1 bg-gray-100">
                <div
                  className={`h-full animate-toast-progress ${style.bar}`}
                  style={{ animationDuration: `${item.duration}ms` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
