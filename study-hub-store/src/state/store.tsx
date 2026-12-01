import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

// Everything lives on the device. Nothing is sent anywhere (see privacy policy).
const KEY = 'studyhub.v1';

type ItemStat = { seen: number; right: number; last: number };
type State = {
  items: Record<string, ItemStat>;
  adsRemoved: boolean;
  streak: { days: number; lastDay: string | null };
  onboarded: boolean;
};

const EMPTY: State = { items: {}, adsRemoved: false, streak: { days: 0, lastDay: null }, onboarded: false };

type Ctx = State & {
  ready: boolean;
  record: (itemId: string, correct: boolean) => void;
  setAdsRemoved: (v: boolean) => void;
  setOnboarded: () => void;
  resetProgress: () => void;
};

const StoreCtx = createContext<Ctx | null>(null);

const today = () => new Date().toISOString().slice(0, 10);
const yesterday = () => new Date(Date.now() - 864e5).toISOString().slice(0, 10);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(EMPTY);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => raw && setState({ ...EMPTY, ...JSON.parse(raw) }))
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  }, [state, ready]);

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
      };
    });
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      ...state,
      ready,
      record,
      setAdsRemoved: (v) => setState((s) => ({ ...s, adsRemoved: v })),
      setOnboarded: () => setState((s) => ({ ...s, onboarded: true })),
      resetProgress: () => setState((s) => ({ ...EMPTY, adsRemoved: s.adsRemoved, onboarded: true })),
    }),
    [state, ready, record],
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
