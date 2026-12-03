import { ALL_PACKS } from './packs';
import type { Item, Level, Pack, Question, Topic } from './types';

// Production builds only ever show QA-cleared packs. Preview/dev builds also
// show SAMPLE packs so the import can be tested before QA finishes.
const channel = process.env.EXPO_PUBLIC_CHANNEL ?? 'development';
export const IS_RELEASE = channel === 'production';

export const PACKS: Pack[] = ALL_PACKS.filter((p) => p.qa.status === 'CLEARED' || (!IS_RELEASE && p.qa.status === 'SAMPLE'));

export function getPack(id: string | undefined) {
  return PACKS.find((p) => p.packId === id);
}

export function getTopic(packId: string | undefined, topicId: string | undefined) {
  const pack = getPack(packId);
  return { pack, topic: pack?.topics.find((t) => t.id === topicId) };
}

export function subjects() {
  const map = new Map<string, { subject: string; family: string; packs: Pack[] }>();
  for (const p of PACKS) {
    const s = map.get(p.subject) ?? { subject: p.subject, family: p.family, packs: [] };
    s.packs.push(p);
    map.set(p.subject, s);
  }
  return [...map.values()].sort((a, b) => a.family.localeCompare(b.family) || a.subject.localeCompare(b.subject));
}

export const LEVEL_ORDER: Level[] = ['highschool', 'college', 'university'];

/** Topics grouped by level, in learning order. Topics without a level go first. */
export function topicsByLevel(pack: Pack) {
  const groups: { level: Level | null; topics: Topic[] }[] = [];
  const none = pack.topics.filter((t) => !t.level);
  if (none.length) groups.push({ level: null, topics: none });
  for (const l of LEVEL_ORDER) {
    const ts = pack.topics.filter((t) => t.level === l);
    if (ts.length) groups.push({ level: l, topics: ts });
  }
  return groups;
}

export const isQuestion = (i: Item): i is Question => i.type !== 'card';
export const questionIds = (topics: Topic[]) => topics.flatMap((t) => t.items.filter(isQuestion).map((i) => i.id));

export type Tool = 'glossary' | 'cheatsheet' | 'examples' | 'guide' | 'activities' | 'games' | 'exam';
export const TOOL_LABEL: Record<Tool, string> = {
  exam: 'Mock exam',
  glossary: 'Glossary',
  cheatsheet: 'Night-before cheat sheet',
  examples: 'Worked examples',
  guide: 'Study guide',
  activities: 'Activities',
  games: 'Games',
};

export function toolsFor(p: Pack): Tool[] {
  const e = p.extras ?? {};
  const has: Record<Tool, boolean> = {
    exam: !!e.exam?.mc.length,
    glossary: !!e.glossary?.length,
    cheatsheet: !!e.cheatSheet_md,
    examples: !!e.workedExamples?.length,
    guide: !!e.studyGuide_md,
    activities: !!p.activities?.length,
    games: !!p.games?.length,
  };
  return (Object.keys(TOOL_LABEL) as Tool[]).filter((t) => has[t]);
}
