import type { FibItem } from '@/content/types';

export function shuffle<T>(arr: T[], rand: () => number = Math.random): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Keep in sync with tools/lib/validate.mjs normalizeAnswer. */
export function normalizeAnswer(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function checkFib(item: FibItem, input: string) {
  const v = normalizeAnswer(input);
  return v.length > 0 && item.accept.some((a) => normalizeAnswer(a) === v);
}

/** Options in random order (Grinch's drafts put most correct answers at A). */
export function shuffledOptions(options: string[], answer: number) {
  const order = shuffle(options.map((_, i) => i));
  return { options: order.map((i) => options[i]), answer: order.indexOf(answer) };
}
