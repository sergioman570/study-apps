import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { api, ApiError, type Account } from '@/lib/api';
import { secure } from '@/lib/secure';

const TOKEN_KEY = 'acelab.session';
const ACCOUNT_KEY = 'acelab.session.account';

type Ctx = {
  ready: boolean;
  token: string | null;
  account: Account | null;
  /** Step 1: email a code (backend sends it; the app never sees mail keys). */
  requestCode: (email: string) => Promise<{ expiresMinutes: number; resendAfterSeconds: number }>;
  /** Step 2: the code signs in, creating the account the first time. */
  verifyCode: (email: string, code: string) => Promise<{ created: boolean }>;
  /** Ends this device's session. Saved work stays on the server and in this account's own local slot. */
  signOut: () => Promise<void>;
};

const AccountCtx = createContext<Ctx | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [account, setAccount] = useState<Account | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [t, a] = await Promise.all([secure.get(TOKEN_KEY), secure.get(ACCOUNT_KEY)]);
        if (t && a) { setToken(t); setAccount(JSON.parse(a)); }
      } catch {}
      setReady(true);
    })();
  }, []);

  // Refresh role/email when online; a revoked or expired session signs out.
  useEffect(() => {
    if (!token) return;
    api.me(token).then(({ account: fresh }) => {
      setAccount(fresh);
      secure.set(ACCOUNT_KEY, JSON.stringify(fresh)).catch(() => {});
    }).catch((e) => {
      if (e instanceof ApiError && e.status === 401) {
        setToken(null); setAccount(null);
        secure.del(TOKEN_KEY).catch(() => {}); secure.del(ACCOUNT_KEY).catch(() => {});
      }
    });
  }, [token]);

  const requestCode = useCallback(async (email: string) => {
    const r = await api.start(email);
    return { expiresMinutes: r.expiresMinutes, resendAfterSeconds: r.resendAfterSeconds };
  }, []);

  const verifyCode = useCallback(async (email: string, code: string) => {
    const r = await api.verify(email, code.trim());
    await secure.set(TOKEN_KEY, r.token);
    await secure.set(ACCOUNT_KEY, JSON.stringify(r.account));
    setToken(r.token); setAccount(r.account);
    return { created: r.created };
  }, []);

  const signOut = useCallback(async () => {
    const t = token;
    setToken(null); setAccount(null);
    await secure.del(TOKEN_KEY).catch(() => {});
    await secure.del(ACCOUNT_KEY).catch(() => {});
    if (t) api.signOut(t).catch(() => {});
  }, [token]);

  const value = useMemo(() => ({ ready, token, account, requestCode, verifyCode, signOut }), [ready, token, account, requestCode, verifyCode, signOut]);
  return <AccountCtx.Provider value={value}>{children}</AccountCtx.Provider>;
}

export function useAccount() {
  const c = useContext(AccountCtx);
  if (!c) throw new Error('useAccount outside AccountProvider');
  return c;
}
