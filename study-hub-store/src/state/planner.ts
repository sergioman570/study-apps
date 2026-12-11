import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { api, type PlanItem } from '@/lib/api';
import { useAccount } from '@/state/account';

// One shared copy of the signed-in account's planner (schedule, assignments, exams, grades).
type Snap = { token: string | null; items: PlanItem[] | null; error: unknown };
let snap: Snap = { token: null, items: null, error: null };
const subs = new Set<() => void>();
const set = (s: Partial<Snap>) => { snap = { ...snap, ...s }; subs.forEach((f) => f()); };
async function load(token: string) {
  set({ token });
  try { const r = await api.planner(token); if (snap.token === token) set({ items: r.items, error: null }); }
  catch (e) { if (snap.token === token) set({ error: e }); }
}
export function refreshPlanner() { if (snap.token) return load(snap.token); }
export function usePlanner() {
  const { token } = useAccount();
  const s = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => snap, () => snap);
  useEffect(() => {
    if (!token) { if (snap.token) set({ token: null, items: null, error: null }); return; }
    if (snap.token !== token || !snap.items) load(token);
  }, [token]);
  const refresh = useCallback(() => (token ? load(token) : undefined), [token]);
  return { items: token ? s.items : null, error: s.error, refresh };
}

// ---------- date helpers (local time) ----------
export const DAY = 86_400_000;
export const startOfDay = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const sameDay = (a: number, b: number) => startOfDay(a) === startOfDay(b);

/** Every occurrence of an item that falls inside [from, to). Weekly classes repeat until `until`. */
export function occurrences(items: PlanItem[], from: number, to: number) {
  const out: { item: PlanItem; at: number }[] = [];
  for (const it of items) {
    if (it.repeat !== 'weekly') { if (it.at >= from && it.at < to) out.push({ item: it, at: it.at }); continue; }
    const end = Math.min(to, it.until ?? to);
    // Step in local calendar weeks (setDate + 7) so a 3:30 PM class stays 3:30 PM across DST changes.
    const d = new Date(it.at);
    if (d.getTime() < from) d.setDate(d.getDate() + 7 * Math.max(0, Math.floor((from - d.getTime()) / (7 * DAY)) - 1));
    for (let guard = 0; d.getTime() < end && guard < 600; guard++, d.setDate(d.getDate() + 7)) if (d.getTime() >= from) out.push({ item: it, at: d.getTime() });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Weighted grade so far for one course: sum(score/outOf × weight) / sum(weight) over graded items. */
export function courseGrade(items: PlanItem[], course: string) {
  const graded = items.filter((i) => i.course === course && i.score !== null && i.outOf && i.kind !== 'class');
  const w = graded.reduce((n, i) => n + (i.weight ?? 0), 0);
  if (!graded.length) return null;
  if (!w) return { pct: graded.reduce((n, i) => n + i.score! / i.outOf!, 0) / graded.length, counted: 0, graded: graded.length };
  return { pct: graded.reduce((n, i) => n + (i.score! / i.outOf!) * (i.weight ?? 0), 0) / w, counted: w, graded: graded.length };
}

export const KIND_META: Record<PlanItem['kind'], { label: string; icon: 'school' | 'document-text' | 'alarm' | 'calendar'; tone: string }> = {
  class: { label: 'Class', icon: 'school', tone: 'indigo' },
  assignment: { label: 'Assignment', icon: 'document-text', tone: 'teal' },
  exam: { label: 'Exam', icon: 'alarm', tone: 'rose' },
  event: { label: 'Event', icon: 'calendar', tone: 'amber' },
};
export const fmtTime = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const fmtDay = (t: number) => new Date(t).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
export function countdown(t: number, now = Date.now()) {
  const d = Math.ceil((startOfDay(t) - startOfDay(now)) / DAY);
  return d <= 0 ? 'Today' : d === 1 ? 'Tomorrow' : `${d} days`;
}
