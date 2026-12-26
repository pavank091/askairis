import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "../api/client.js";

const AuthContext = createContext(null);

const ACCOUNTS_KEY = "ragbot_accounts";
const ACTIVE_ID_KEY = "ragbot_active_account";
const TOKEN_KEY = "ragbot_token";
export const MAX_ACCOUNTS = 2;

function loadStoredAccounts() {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((a) => a && typeof a.token === "string" && a.id)
      .slice(0, MAX_ACCOUNTS);
  } catch {
    return [];
  }
}

function persistAccounts(accounts, activeId) {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
    if (activeId) {
      localStorage.setItem(ACTIVE_ID_KEY, activeId);
      const active = accounts.find((a) => a.id === activeId);
      if (active?.token) {
        localStorage.setItem(TOKEN_KEY, active.token);
      } else {
        localStorage.removeItem(TOKEN_KEY);
      }
    } else {
      localStorage.removeItem(ACTIVE_ID_KEY);
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function toAccountEntry(user, token) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    profile: user.profile || { bio: "", phone: "", organization: "", location: "" },
    token,
  };
}

export function AuthProvider({ children }) {
  const [accounts, setAccounts] = useState([]);
  const [user, setUser] = useState(null);
  const [usage, setUsage] = useState(null);
  const [loading, setLoading] = useState(true);

  const applyActiveAccount = useCallback((nextAccounts, nextActiveId, nextUser = null, nextUsage = null) => {
    setAccounts(nextAccounts);
    persistAccounts(nextAccounts, nextActiveId);
    setUser(nextUser);
    if (nextUsage !== null) setUsage(nextUsage);
  }, []);

  const refreshMe = useCallback(async (overrideToken = null) => {
    const headers = overrideToken ? { Authorization: `Bearer ${overrideToken}` } : undefined;
    const res = await api.get("/auth/me", headers ? { headers } : undefined);
    return { user: res.data.user, usage: res.data.usage || null };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      let stored = loadStoredAccounts();
      const legacyToken = localStorage.getItem(TOKEN_KEY);
      const savedActiveId = localStorage.getItem(ACTIVE_ID_KEY);

      // Smoothly migrate single-account localStorage session to multi-account store
      if (stored.length === 0 && legacyToken) {
        try {
          const { user: fetchedUser, usage: fetchedUsage } = await refreshMe(legacyToken);
          if (cancelled) return;
          const entry = toAccountEntry(fetchedUser, legacyToken);
          applyActiveAccount([entry], entry.id, fetchedUser, fetchedUsage);
        } catch {
          if (!cancelled) applyActiveAccount([], null, null, null);
        } finally {
          if (!cancelled) setLoading(false);
        }
        return;
      }

      if (stored.length === 0) {
        if (!cancelled) setLoading(false);
        return;
      }

      const active = stored.find((a) => a.id === savedActiveId) || stored[0];
      persistAccounts(stored, active.id);

      try {
        const { user: fetchedUser, usage: fetchedUsage } = await refreshMe(active.token);
        if (cancelled) return;
        const updatedList = stored.map((a) =>
          a.id === active.id ? toAccountEntry(fetchedUser, active.token) : a
        );
        applyActiveAccount(updatedList, fetchedUser.id, fetchedUser, fetchedUsage);
      } catch {
        if (cancelled) return;
        const remaining = stored.filter((a) => a.id !== active.id);
        if (remaining.length > 0) {
          const fallback = remaining[0];
          persistAccounts(remaining, fallback.id);
          try {
            const { user: fbUser, usage: fbUsage } = await refreshMe(fallback.token);
            if (!cancelled) {
              const updatedRem = remaining.map((a) =>
                a.id === fallback.id ? toAccountEntry(fbUser, fallback.token) : a
              );
              applyActiveAccount(updatedRem, fbUser.id, fbUser, fbUsage);
            }
          } catch {
            if (!cancelled) applyActiveAccount([], null, null, null);
          }
        } else {
          applyActiveAccount([], null, null, null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    bootstrap();
    return () => {
      cancelled = true;
    };
  }, [applyActiveAccount, refreshMe]);

  const removeAccount = useCallback(
    async (accountId) => {
      const remaining = accounts.filter((a) => a.id !== accountId);
      if (remaining.length === 0) {
        applyActiveAccount([], null, null, null);
        return;
      }

      if (user?.id !== accountId) {
        applyActiveAccount(remaining, user?.id || remaining[0].id, user, usage);
        return;
      }

      const next = remaining[0];
      persistAccounts(remaining, next.id);
      setAccounts(remaining);
      setUser({
        id: next.id,
        name: next.name,
        email: next.email,
        profile: next.profile || { bio: "", phone: "", organization: "", location: "" },
      });
      setUsage(null);

      try {
        const { user: refreshedUser, usage: refreshedUsage } = await refreshMe(next.token);
        const synced = remaining.map((a) =>
          a.id === next.id ? toAccountEntry(refreshedUser, next.token) : a
        );
        applyActiveAccount(synced, refreshedUser.id, refreshedUser, refreshedUsage);
      } catch {
        applyActiveAccount([], null, null, null);
      }
    },
    [accounts, applyActiveAccount, refreshMe, usage, user]
  );

  const logout = useCallback(() => {
    if (user?.id) {
      removeAccount(user.id);
    } else {
      applyActiveAccount([], null, null, null);
    }
  }, [applyActiveAccount, removeAccount, user]);

  useEffect(() => {
    const onUnauthorized = () => {
      if (user?.id) {
        removeAccount(user.id);
      } else {
        applyActiveAccount([], null, null, null);
      }
    };
    window.addEventListener("ragbot:unauthorized", onUnauthorized);
    return () => window.removeEventListener("ragbot:unauthorized", onUnauthorized);
  }, [applyActiveAccount, removeAccount, user]);

  const upsertAccountFromAuth = (nextUser, nextToken, nextUsage) => {
    const existingIdx = accounts.findIndex((a) => a.id === nextUser.id || a.email === nextUser.email);
    const entry = toAccountEntry(nextUser, nextToken);

    let updated;
    if (existingIdx !== -1) {
      updated = accounts.map((a, idx) => (idx === existingIdx ? entry : a));
    } else {
      if (accounts.length >= MAX_ACCOUNTS) {
        throw new Error(
          `Maximum ${MAX_ACCOUNTS} accounts can be saved in this browser. Remove one account from your profile menu first.`
        );
      }
      updated = [...accounts, entry];
    }

    applyActiveAccount(updated, entry.id, nextUser, nextUsage || null);
    return nextUser;
  };

  const login = async (email, password) => {
    const alreadyExists = accounts.some(
      (a) => a.email.toLowerCase() === String(email || "").trim().toLowerCase()
    );
    if (!alreadyExists && accounts.length >= MAX_ACCOUNTS) {
      throw new Error(
        `Maximum ${MAX_ACCOUNTS} accounts allowed. Remove an existing account from your profile menu first.`
      );
    }
    const res = await api.post("/auth/login", { email, password });
    return upsertAccountFromAuth(res.data.user, res.data.token, res.data.usage);
  };

  const register = async (name, email, password) => {
    const alreadyExists = accounts.some(
      (a) => a.email.toLowerCase() === String(email || "").trim().toLowerCase()
    );
    if (!alreadyExists && accounts.length >= MAX_ACCOUNTS) {
      throw new Error(
        `Maximum ${MAX_ACCOUNTS} accounts allowed. Remove an existing account from your profile menu first.`
      );
    }
    const res = await api.post("/auth/register", { name, email, password });
    return upsertAccountFromAuth(res.data.user, res.data.token, res.data.usage);
  };

  const switchAccount = async (accountId) => {
    if (accountId === user?.id) return;
    const target = accounts.find((a) => a.id === accountId);
    if (!target) return;

    persistAccounts(accounts, target.id);
    setUser({
      id: target.id,
      name: target.name,
      email: target.email,
      profile: target.profile || { bio: "", phone: "", organization: "", location: "" },
    });
    setUsage(null);

    try {
      const { user: fetchedUser, usage: fetchedUsage } = await refreshMe(target.token);
      const updated = accounts.map((a) =>
        a.id === target.id ? toAccountEntry(fetchedUser, target.token) : a
      );
      applyActiveAccount(updated, fetchedUser.id, fetchedUser, fetchedUsage);
    } catch {
      await removeAccount(target.id);
      throw new Error("Session expired for that account. Please sign in again.");
    }
  };

  const updateProfile = async (payload) => {
    const res = await api.patch("/auth/profile", payload);
    const updatedUser = res.data.user;
    const updatedUsage = res.data.usage || usage;
    const updatedList = accounts.map((a) =>
      a.id === updatedUser.id ? toAccountEntry(updatedUser, a.token) : a
    );
    applyActiveAccount(updatedList, updatedUser.id, updatedUser, updatedUsage);
    return updatedUser;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        usage,
        setUsage,
        accounts,
        canAddAccount: accounts.length < MAX_ACCOUNTS,
        loading,
        login,
        register,
        switchAccount,
        removeAccount,
        updateProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
