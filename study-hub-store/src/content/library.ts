import { ALL_PACKS } from './packs';
import type { Item, Pack, Question } from './types';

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

export const isQuestion = (i: Item): i is Question => i.type !== 'card';
export const countQuestions = (items: Item[]) => items.filter(isQuestion).length;
