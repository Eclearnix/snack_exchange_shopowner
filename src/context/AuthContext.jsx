import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { ALLOWED_OWNER_ROLES, TOKEN_STORAGE_KEY } from '../services/api';
import { getCurrentUser, loginUser, registerOwnerAccount } from '../services/auth.service';

export const AuthContext = createContext(null);

const CUSTOMER_REJECT_MESSAGE =
  'This portal is strictly for Shop Owners. Please use the Customer Portal at http://localhost:5173 for customer accounts.';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)));

  const persistSession = useCallback((nextToken, nextUser) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const hydrateSession = useCallback(async () => {
    const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!storedToken) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const response = await getCurrentUser();
      const fetchedUser = response.data.user;
      if (!ALLOWED_OWNER_ROLES.includes(fetchedUser?.role)) {
        logout();
        return;
      }
      setUser(fetchedUser);
      setToken(storedToken);
    } catch {
      logout();
    } finally {
      setLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    hydrateSession();
  }, [hydrateSession]);

  const login = useCallback(
    async (credentials) => {
      const response = await loginUser(credentials);
      const { token: accessToken, user: loggedInUser } = response.data;

      if (loggedInUser?.role === 'customer') {
        throw new Error(CUSTOMER_REJECT_MESSAGE);
      }

      if (!ALLOWED_OWNER_ROLES.includes(loggedInUser?.role)) {
        throw new Error(
          'Access denied. Only Shop Owner or Admin oversight accounts can sign in here.'
        );
      }

      persistSession(accessToken, loggedInUser);
      return loggedInUser;
    },
    [persistSession]
  );

  const registerOwner = useCallback(
    async (payload) => {
      const response = await registerOwnerAccount(payload);
      const { token: accessToken, user: createdUser } = response.data;
      persistSession(accessToken, createdUser);
      return createdUser;
    },
    [persistSession]
  );

  const updateLocalUser = useCallback((nextUser) => {
    setUser(nextUser);
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isAuthenticated: Boolean(user && token && ALLOWED_OWNER_ROLES.includes(user.role)),
      login,
      registerOwner,
      logout,
      refreshUser: hydrateSession,
      updateLocalUser,
    }),
    [user, token, loading, login, registerOwner, logout, hydrateSession, updateLocalUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
