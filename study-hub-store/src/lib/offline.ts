import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Lesson } from '@/lib/api';

// Lessons you open are kept on this device so quizzes still work offline.
// Cleared on sign-out (private course material must not outlive the session).
const PREFIX = 'acelab.offline.lesson.';
const SEEN = 'acelab.offline.seen';
const SCORES = 'acelab.offline.scores';

export const offline = {
  async saveLesson(l: Lesson) { await AsyncStorage.setItem(PREFIX + l.id, JSON.stringify(l)).catch(() => {}); },
  async lesson(id: string): Promise<Lesson | null> {
    try { const s = await AsyncStorage.getItem(PREFIX + id); return s ? (JSON.parse(s) as Lesson) : null; } catch { return null; }
  },
  async markSeen(id: string) {
    const s = new Set(await offline.seen()); s.add(id);
    await AsyncStorage.setItem(SEEN, JSON.stringify([...s])).catch(() => {});
  },
  async seen(): Promise<string[]> {
    try { return JSON.parse((await AsyncStorage.getItem(SEEN)) ?? '[]'); } catch { return []; }
  },
  /** Score history per lesson: newest last, max 20 kept. */
  async addScore(id: string, right: number, total: number, timed: boolean) {
    const all = await offline.scores();
    const list = [...(all[id] ?? []), { right, total, timed, at: Date.now() }].slice(-20);
    await AsyncStorage.setItem(SCORES, JSON.stringify({ ...all, [id]: list })).catch(() => {});
  },
  async scores(): Promise<Record<string, { right: number; total: number; timed: boolean; at: number }[]>> {
    try { return JSON.parse((await AsyncStorage.getItem(SCORES)) ?? '{}'); } catch { return {}; }
  },
  async clear() {
    try {
      const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('acelab.offline.'));
      if (keys.length) await AsyncStorage.multiRemove(keys);
    } catch { /* nothing cached */ }
  },
};

export type QuizSet = { id: string; title: string; role: 'real' | 'help' | 'mock'; version: number | null; count: number | null; real: string | null; help: string | null; mocks: string[] };
export type LessonMeta = {
  badge?: 'REAL' | 'HELP' | 'MOCK' | 'PREP' | 'START';
  quizSet?: QuizSet;
  timer?: { perItem: number; goal: number | null; auto: boolean };
  game?: 'spot_the_mistake';
  links?: { title: string; id: string; note?: string }[];
};

/** Exam-pack lessons start with <!--acelab {json}-->. Returns the meta and the body without it. */
export function splitMeta(bodyMd: string): { meta: LessonMeta; body: string } {
  const m = bodyMd.match(/^<!--acelab (\{[\s\S]*?\})-->\n?/);
  if (!m) return { meta: {}, body: bodyMd };
  try { return { meta: JSON.parse(m[1]) as LessonMeta, body: bodyMd.slice(m[0].length) }; } catch { return { meta: {}, body: bodyMd.slice(m[0].length) }; }
}

/** Next mock to practise: the first one not opened yet after `current`, else the one after it. */
export function nextMock(set: QuizSet, current: string, seen: string[]) {
  const mocks = set.mocks;
  if (!mocks.length) return null;
  const at = mocks.indexOf(current);
  const order = [...mocks.slice(at + 1), ...mocks.slice(0, at + 1)].filter((x) => x !== current);
  return order.find((x) => !seen.includes(x)) ?? order[0] ?? null;
}
