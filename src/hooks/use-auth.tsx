import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiGet, apiPost } from "../lib/api";
import { clearAuthToken, getAuthToken, setAuthToken } from "../lib/auth-session";

export interface KeenUser {
  id: string;
  username: string;
  displayName: string | null;
}

interface AuthSessionPayload {
  token: string;
  user: KeenUser;
  expiresAt: string;
}

interface AuthContextType {
  user: KeenUser | null;
  loading: boolean;
  acceptSession: (session: AuthSessionPayload) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  acceptSession: () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<KeenUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (!getAuthToken()) {
      setLoading(false);
      return;
    }
    apiGet<{ user: KeenUser }>("/auth/me")
      .then(({ user: currentUser }) => { if (active) setUser(currentUser); })
      .catch(() => { clearAuthToken(); if (active) setUser(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const acceptSession = useCallback((session: AuthSessionPayload) => {
    setAuthToken(session.token);
    setUser(session.user);
  }, []);

  const signOut = useCallback(async () => {
    try { await apiPost("/auth/logout", {}); } catch { /* Always clear the local session. */ }
    clearAuthToken();
    setUser(null);
    window.location.href = "/login";
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, acceptSession, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
