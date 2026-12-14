import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { ALLOWED_OWNER_ROLES, TOKEN_STORAGE_KEY } from '../services/api';
import { getCurrentUser, loginUser, loginWithGoogleToken } from '../services/auth.service';

export const AuthContext = createContext(null);

const CUSTOMER_PORTAL_URL = (
  import.meta.env.VITE_CUSTOMER_PORTAL_URL || 'http://localhost:5173'
).replace(/\/+$/, '');

const CUSTOMER_REJECT_MESSAGE =
  `This Gmail belongs to a Counter Person account, not a Shop Owner. Ask the Main Owner to invite you, or sign in on the Counter Portal (${CUSTOMER_PORTAL_URL}).`;

const AUTO_OPEN_LIVE_DASHBOARD_KEY = 'snack_exchange_auto_open_live_analytics';

const readAutoOpenLiveDashboard = () => {
  try {
    return localStorage.getItem(AUTO_OPEN_LIVE_DASHBOARD_KEY) === 'true';
  } catch {
    return false;
  }
};

const isAuthorizedOwner = (u) => {
  if (!u || !ALLOWED_OWNER_ROLES.includes(u.role)) return false;
  if (u.role === 'admin') return true;
  return Boolean(u.ownerInviteAccepted || u.isPrimaryOwner);
};

const assertAuthorizedOwner = (u) => {
  if (u?.role === 'customer') {
    throw new Error(CUSTOMER_REJECT_MESSAGE);
  }
  if (!isAuthorizedOwner(u)) {
    throw new Error(
      'Access restricted. Only authorized Shop Owners or accepted Gmail invitees can sign in.'
    );
  }
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)));
  const [showPostLoginMenu, setShowPostLoginMenu] = useState(false);
  const [autoOpenLiveDashboard, setAutoOpenState] = useState(() => readAutoOpenLiveDashboard());

  const persistSession = useCallback((nextToken, nextUser) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
    setShowPostLoginMenu(false);
  }, []);

  const dismissPostLoginMenu = useCallback(() => {
    setShowPostLoginMenu(false);
  }, []);

  const setAutoOpenLiveDashboard = useCallback((enabled) => {
    const next = Boolean(enabled);
    try {
      localStorage.setItem(AUTO_OPEN_LIVE_DASHBOARD_KEY, next ? 'true' : 'false');
    } catch {
      // Ignore storage errors
    }
    setAutoOpenState(next);
  }, []);

  const hydrateSession = useCallback(
    async ({ silent = false } = {}) => {
      const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
      if (!storedToken) {
        setLoading(false);
        return;
      }

      if (!silent) {
        setLoading(true);
      }
      try {
        const response = await getCurrentUser();
        const fetchedUser = response.data.user;
        if (!isAuthorizedOwner(fetchedUser)) {
          logout();
          return;
        }
        setUser(fetchedUser);
        setToken(storedToken);
      } catch (err) {
        if (err?.status === 401 || err?.status === 403) {
          logout();
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [logout]
  );

  const refreshUser = useCallback(() => hydrateSession({ silent: true }), [hydrateSession]);

  useEffect(() => {
    hydrateSession();
  }, [hydrateSession]);

  useEffect(() => {
    const handleUnauthorized = () => {
      logout();
    };
    window.addEventListener('snack-exchange:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('snack-exchange:unauthorized', handleUnauthorized);
    };
  }, [logout]);

  const completeOwnerAuth = useCallback(
    (response) => {
      const { token: accessToken, user: loggedInUser } = response.data;
      assertAuthorizedOwner(loggedInUser);
      persistSession(accessToken, loggedInUser);
      setShowPostLoginMenu(!readAutoOpenLiveDashboard());
      return loggedInUser;
    },
    [persistSession]
  );

  const login = useCallback(
    async (credentials) => {
      const response = await loginUser(credentials);
      return completeOwnerAuth(response);
    },
    [completeOwnerAuth]
  );

  const loginWithGoogle = useCallback(
    async (tokenPayload) => {
      const response = await loginWithGoogleToken(tokenPayload);
      return completeOwnerAuth(response);
    },
    [completeOwnerAuth]
  );

  const updateLocalUser = useCallback((nextUser) => {
    setUser(nextUser);
  }, []);

  const isPrimaryOwner = Boolean(
    user && (user.role === 'admin' || user.isPrimaryOwner === true)
  );

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isAuthenticated: Boolean(user && token && isAuthorizedOwner(user)),
      isPrimaryOwner,
      showPostLoginMenu,
      dismissPostLoginMenu,
      autoOpenLiveDashboard,
      setAutoOpenLiveDashboard,
      login,
      loginWithGoogle,
      logout,
      refreshUser,
      updateLocalUser,
    }),
    [
      user,
      token,
      loading,
      isPrimaryOwner,
      showPostLoginMenu,
      dismissPostLoginMenu,
      autoOpenLiveDashboard,
      setAutoOpenLiveDashboard,
      login,
      loginWithGoogle,
      logout,
      refreshUser,
      updateLocalUser,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
