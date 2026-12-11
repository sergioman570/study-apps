import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { api, type ClassRow } from '@/lib/api';
import { useAccount } from '@/state/account';

// One shared copy of the class list for every screen, refreshed on demand.
type Snap = { token: string | null; classes: ClassRow[] | null; error: unknown; loading: boolean };
let snap: Snap = { token: null, classes: null, error: null, loading: false };
const subs = new Set<() => void>();
const set = (s: Partial<Snap>) => { snap = { ...snap, ...s }; subs.forEach((f) => f()); };

async function load(token: string) {
  set({ loading: true, token });
  try {
    const r = await api.classes(token);
    if (snap.token === token) set({ classes: oneClassPerCourse(r.classes), error: null, loading: false });
  } catch (e) {
    if (snap.token === token) set({ error: e, loading: false });
  }
}

export function refreshClasses() {
  if (snap.token) return load(snap.token);
}

export function useClasses() {
  const { token } = useAccount();
  const s = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => snap, () => snap);
  useEffect(() => {
    if (!token) { if (snap.token) set({ token: null, classes: null, error: null }); return; }
    if (snap.token !== token || (!snap.classes && !snap.loading)) load(token);
  }, [token]);
  const refresh = useCallback(() => (token ? load(token) : undefined), [token]);
  return { classes: token ? s.classes : null, error: s.error, loading: s.loading, refresh };
}

export const pct = (c: Pick<ClassRow, 'doneCount' | 'lessonCount'>) => (c.lessonCount ? c.doneCount / c.lessonCount : 0);

const FAMILY_TONE: Record<string, string> = {
  'Computer Science & IT': 'indigo', Math: 'blue', Mathematics: 'blue', English: 'pink', Sciences: 'green', Science: 'green',
  Business: 'amber', 'Social Sciences': 'teal', Health: 'rose', Arts: 'purple', Trades: 'amber', 'Academic Skills': 'slate', Languages: 'pink',
};
const CODE_TONE: Record<string, string> = { CST8182: 'blue', CST8207: 'green', CST8202: 'indigo', ENL1004: 'pink', DSN2003: 'purple' };
/** A course code like "CST8182" when the class has one. */
export const codeOf = (c: { subject?: string }) => (/^[A-Z]{3}\d{4}$/.test(c.subject ?? '') ? c.subject : undefined);
export const toneFor = (c: { family?: string; access?: string; subject?: string }) =>
  CODE_TONE[c.subject ?? ''] ?? (c.access === 'personal' ? 'purple' : FAMILY_TONE[c.family ?? ''] ?? 'purple');

/**
 * One card per course: when you have your own (personal) class for a course code, the shared
 * code-joined copy of the same course is hidden; its questions already live inside your class.
 */
export function oneClassPerCourse(list: ClassRow[]) {
  const own = new Set(list.filter((c) => c.access === 'personal' && c.enrolled && codeOf(c)).map((c) => codeOf(c)));
  return list.filter((c) => c.access === 'personal' || !codeOf(c) || !own.has(codeOf(c)));
}
