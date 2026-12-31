import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, onSessionLost } from "../api";
import type { User } from "../types";

type LoginOutcome = { error: string } | { mfaToken: string } | { user: User };

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<LoginOutcome>;
  /** These resolve to an error message, or null on success. */
  loginMfa: (mfaToken: string, code: string) => Promise<string | null>;
  register: (name: string, email: string, password: string) => Promise<string | null>;
  logout: () => Promise<string | null>;
  refreshUser: () => Promise<void>;
  sessionExpired: boolean;
}

const AuthCtx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    // v1 kept a long-lived token here.
    localStorage.removeItem("sv_session");
    onSessionLost(() => {
      setUser(null);
      setSessionExpired(true);
    });
    void api.restore().then((res) => {
      if (res.ok) setUser(res.data.user);
      setLoading(false);
    });
  }, []);

  const signedIn = (next: User) => {
    setSessionExpired(false);
    setUser(next);
  };

  const login: AuthState["login"] = async (email, password) => {
    const res = await api.login(email, password);
    if (!res.ok) return { error: res.error.message };
    if ("user" in res.data) signedIn(res.data.user);
    return res.data;
  };

  const loginMfa: AuthState["loginMfa"] = async (mfaToken, code) => {
    const res = await api.loginMfa(mfaToken, code);
    if (!res.ok) return res.error.message;
    signedIn(res.data.user);
    return null;
  };

  const register: AuthState["register"] = async (name, email, password) => {
    const res = await api.register(name, email, password);
    if (!res.ok) return res.error.message;
    signedIn(res.data.user);
    return null;
  };

  const logout = async () => {
    const res = await api.logout();
    // If the request failed the session is still live, so don't pretend otherwise.
    if (!res.ok) return res.error.message;
    setSessionExpired(false);
    setUser(null);
    return null;
  };

  const refreshUser = async () => {
    const res = await api.me();
    if (res.ok) setUser(res.data);
  };

  return (
    <AuthCtx.Provider
      value={{ user, loading, login, loginMfa, register, logout, refreshUser, sessionExpired }}
    >
      {children}
    </AuthCtx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
