import type { LessonRow } from '@/lib/api';

// Groups a course's lessons into the sections Sam sees on a class page, in study order.
export const SECTIONS = [
  { key: 'start', title: 'Start here', icon: 'flag' },
  { key: 'quizzes', title: 'Real quizzes · Help mode · Mocks', icon: 'ribbon' },
  { key: 'final', title: 'Final exam prep', icon: 'school' },
  { key: 'prep', title: 'Exam prep sets', icon: 'alarm' },
  { key: 'cheat', title: 'Cheat sheets', icon: 'document-text' },
  { key: 'examples', title: 'Worked examples', icon: 'bulb' },
  { key: 'lessons', title: 'Lessons', icon: 'book' },
  { key: 'terminal', title: 'Terminal challenges', icon: 'terminal' },
  { key: 'bank', title: 'Question bank', icon: 'help-circle' },
  { key: 'cards', title: 'Flashcards & glossary', icon: 'albums' },
  { key: 'videos', title: 'Videos', icon: 'play-circle' },
] as const;
export type SectionKey = (typeof SECTIONS)[number]['key'];

export function sectionOf(l: Pick<LessonRow, 'title' | 'position'>): SectionKey {
  const t = l.title;
  if (/^Start here/i.test(t)) return 'start';
  if (/ — (REAL|HELP)\b| — Mock version/i.test(t)) return 'quizzes';
  if (/cheat sheet/i.test(t)) return 'cheat';
  if (l.position < 0) return 'final';
  if (/^Exam prep ·/i.test(t)) return 'prep';
  if (/^Worked examples/i.test(t)) return 'examples';
  if (/^Terminal challenges/i.test(t)) return 'terminal';
  if (/^Question bank/i.test(t)) return 'bank';
  if (/^(Flashcards|Glossary)/i.test(t)) return 'cards';
  if (/^Videos/i.test(t)) return 'videos';
  return 'lessons';
}

export function groupLessons<T extends Pick<LessonRow, 'title' | 'position'>>(lessons: T[]) {
  const by = new Map<SectionKey, T[]>();
  for (const l of lessons) { const k = sectionOf(l); by.set(k, [...(by.get(k) ?? []), l]); }
  return SECTIONS.filter((s) => by.has(s.key)).map((s) => ({ ...s, lessons: by.get(s.key)! }));
}
