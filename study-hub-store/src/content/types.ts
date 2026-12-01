export type Level = 'highschool' | 'college' | 'university';
export type Difficulty = 'starter' | 'standard' | 'exam';

type Base = { id: string; n?: number; difficulty: Difficulty; explain?: string };
export type McItem = Base & { type: 'mc'; q: string; options: string[]; answer: number };
export type TfItem = Base & { type: 'tf'; q: string; answer: boolean };
export type FibItem = Base & { type: 'fib'; q: string; accept: string[] };
export type CardItem = Base & { type: 'card'; front: string; back: string };
export type Item = McItem | TfItem | FibItem | CardItem;
export type Question = McItem | TfItem | FibItem;

export type Topic = {
  id: string;
  title: string;
  lecture?: { outline?: string[]; body_md?: string };
  mistakes_md?: string;
  items: Item[];
};

export type Pack = {
  packId: string;
  schema: 1;
  subject: string;
  family: string;
  level: Level;
  region?: string;
  version: string;
  qa: { status: 'CLEARED' | 'SAMPLE' | 'DRAFT'; by?: string; date?: string };
  sources: { title: string; url?: string; licence: string }[];
  topics: Topic[];
  extras?: { glossary?: { term: string; def: string }[]; cheatSheet_md?: string };
};

export const LEVEL_LABEL: Record<Level, string> = {
  highschool: 'High school',
  college: 'College',
  university: 'University',
};
