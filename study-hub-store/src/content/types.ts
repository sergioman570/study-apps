export type Level = 'highschool' | 'college' | 'university';
export type PackLevel = Level | 'all';
export type Difficulty = 'starter' | 'standard' | 'exam';

type Base = { id: string; n?: number; difficulty: Difficulty; explain?: string };
export type McItem = Base & { type: 'mc'; q: string; options: string[]; answer: number };
export type TfItem = Base & { type: 'tf'; q: string; answer: boolean };
export type FibItem = Base & { type: 'fib'; q: string; accept: string[] };
export type CardItem = Base & { type: 'card'; front: string; back: string };
export type Item = McItem | TfItem | FibItem | CardItem;
export type Question = McItem | TfItem | FibItem;

/** Open question the student answers in their head, then checks against the key. */
export type SelfCheck = { id: string; q: string; key: string };

export type Topic = {
  id: string;
  n?: number;
  title: string;
  level?: Level;
  overview_md?: string;
  lecture?: { outline?: string[]; body_md?: string };
  check?: SelfCheck[];
  assignment?: SelfCheck[];
  mistakes_md?: string;
  items: Item[];
};

export type Activity = { id: string; n: number; title: string; topic?: number; body_md: string; marking_md: string };
export type Game = { id: string; n: number; title: string; body_md: string; answers_md: string };
export type WorkedExample = { id: string; n: number; title: string; topic?: number; body_md: string };
export type Exam = {
  mc: McItem[];
  tf: TfItem[];
  written: { n: number; q: string; marks?: number; key: string }[];
  grading_md?: string;
};

export type Pack = {
  packId: string;
  schema: 1;
  subject: string;
  family: string;
  level: PackLevel;
  region?: string;
  version: string;
  qa: { status: 'CLEARED' | 'SAMPLE' | 'DRAFT'; by?: string; date?: string };
  sources: { title: string; url?: string; licence: string }[];
  topics: Topic[];
  activities?: Activity[];
  games?: Game[];
  extras?: {
    glossary?: { term: string; def: string; example?: string }[];
    cheatSheet_md?: string;
    workedExamples?: WorkedExample[];
    studyGuide_md?: string;
    exam?: Exam;
  };
};

export const LEVEL_LABEL: Record<PackLevel, string> = {
  highschool: 'High school',
  college: 'College',
  university: 'University',
  all: 'All levels',
};
