import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { api, ApiError } from '@/lib/api';
import { afterPull, slotKey, type SyncMeta } from '@/lib/sync';
import { useAccount } from '@/state/account';

// Progress lives in one local slot per account (plus a guest slot). When signed
// in, the slot is also saved to the account on the server so it restores on
// another device. Nothing from one account's slot is ever read into another.

type ItemStat = { seen: number; right: number; last: number };
type Progress = {
  items: Record<string, ItemStat>;
  streak: { days: number; lastDay: string | null };
};
type State = Progress & {
  adsRemoved: boolean;
  onboarded: boolean;
  sync: SyncMeta;
};

const EMPTY: State = { items: {}, adsRemoved: false, streak: { days: 0, lastDay: null }, onboarded: false, sync: { revision: 0, dirty: false } };

export type SyncStatus = 'local' | 'saving' | 'saved' | 'offline';

type Ctx = State & {
  ready: boolean;
  syncStatus: SyncStatus;
  record: (itemId: string, correct: boolean) => void;
  setAdsRemoved: (v: boolean) => void;
  setOnboarded: () => void;
  resetProgress: () => void;
  saveNow: () => Promise<void>;
};

const StoreCtx = createContext<Ctx | null>(null);

const today = () => new Date().toISOString().slice(0, 10);
const yesterday = () => new Date(Date.now() - 864e5).toISOString().slice(0, 10);
const progressOf = (s: State): Progress => ({ items: s.items, streak: s.streak });

export function StoreProvider({ children }: { children: ReactNode }) {
  const { account, token, ready: accountReady } = useAccount();
  const accountId = account?.id ?? null;
  const key = slotKey(accountId);
  const [state, setState] = useState<State>(EMPTY);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);
  const pushing = useRef(false);

  // Load this account's slot whenever the signed-in account changes.
  useEffect(() => {
    if (!accountReady) return;
    let live = true;
    AsyncStorage.getItem(key)
      .then((raw) => { if (live) setState(raw ? { ...EMPTY, ...JSON.parse(raw) } : EMPTY); })
      .catch(() => { if (live) setState(EMPTY); })
      .finally(() => { if (live) setLoadedKey(key); });
    return () => { live = false; };
  }, [key, accountReady]);

  const ready = loadedKey === key;

  useEffect(() => {
    if (ready) AsyncStorage.setItem(key, JSON.stringify(state)).catch(() => {});
  }, [state, ready, key]);

  const push = useCallback(async () => {
    if (!token || pushing.current) return;
    const s = stateRef.current;
    if (!s.sync.dirty) return;
    pushing.current = true;
    setSyncStatus('saving');
    try {
      const r = await api.putSave(token, s.sync.revision, progressOf(s));
      setState((cur) => ({ ...cur, sync: { revision: r.revision, dirty: cur !== s } }));
      setSyncStatus('saved');
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        // A newer save exists (other device, or this is an older install): keep it.
        const cur = e.body?.current;
        if (cur?.data) setState((x) => ({ ...x, ...cur.data, sync: { revision: cur.revision, dirty: false } }));
        setSyncStatus('saved');
      } else setSyncStatus('offline');
    } finally {
      pushing.current = false;
    }
  }, [token]);

  // Pull once per sign-in: restores work on a new device.
  useEffect(() => {
    if (!ready || !token) return;
    let live = true;
    api.getSave<Progress>(token).then((remote) => {
      if (!live) return;
      const d = afterPull({ data: progressOf(stateRef.current), sync: stateRef.current.sync }, remote);
      if (d.take === 'remote' && remote.data) {
        setState((x) => ({ ...x, ...remote.data!, sync: { revision: remote.revision, dirty: false } }));
        setSyncStatus('saved');
      } else if (d.push) push();
      else setSyncStatus('saved');
    }).catch(() => { if (live) setSyncStatus('offline'); });
    return () => { live = false; };
  }, [ready, token, push]);

  // Save shortly after changes while signed in.
  useEffect(() => {
    if (!ready || !token || !state.sync.dirty) return;
    const t = setTimeout(push, 1500);
    return () => clearTimeout(t);
  }, [state, ready, token, push]);

  const record = useCallback((itemId: string, correct: boolean) => {
    setState((s) => {
      const prev = s.items[itemId] ?? { seen: 0, right: 0, last: 0 };
      const d = today();
      const streak =
        s.streak.lastDay === d ? s.streak
        : s.streak.lastDay === yesterday() ? { days: s.streak.days + 1, lastDay: d }
        : { days: 1, lastDay: d };
      return {
        ...s,
        streak,
        items: { ...s.items, [itemId]: { seen: prev.seen + 1, right: prev.right + (correct ? 1 : 0), last: Date.now() } },
        sync: { ...s.sync, dirty: true },
      };
    });
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      ...state,
      ready,
      syncStatus: token ? syncStatus : 'local',
      record,
      saveNow: push,
      setAdsRemoved: (v) => setState((s) => ({ ...s, adsRemoved: v })),
      setOnboarded: () => setState((s) => ({ ...s, onboarded: true })),
      resetProgress: () => setState((s) => ({ ...EMPTY, adsRemoved: s.adsRemoved, onboarded: true, sync: { revision: s.sync.revision, dirty: true } })),
    }),
    [state, ready, syncStatus, token, record, push],
  );

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('useStore outside StoreProvider');
  return c;
}

/** Share of questions answered right at least once. */
export function mastery(items: Record<string, ItemStat>, ids: string[]) {
  if (!ids.length) return 0;
  return ids.filter((id) => (items[id]?.right ?? 0) > 0).length / ids.length;
}
