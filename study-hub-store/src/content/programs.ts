import type { IconName } from '@/components/ui';
import type { Level } from './schools';

// Programs drive recommendations: their tags are matched against class tags.
export type Program = { name: string; levels: Level[]; tags: string; icon: IconName; tone: string };

const P = (name: string, levels: Level[], tags: string, icon: IconName, tone: string): Program => ({ name, levels, tags, icon, tone });
const HE: Level[] = ['college', 'university'];

export const PROGRAMS: Program[] = [
  P('Computer Systems Technician – Networking', ['college'], 'it networking linux windows cyber cst support cert career', 'git-network', 'indigo'),
  P('Computer Programming / Software Development', HE, 'it programming python cs career', 'code-slash', 'blue'),
  P('Cybersecurity', HE, 'it cyber security networking linux cert career', 'shield-checkmark', 'purple'),
  P('Computer Science', ['university'], 'it cs programming math', 'hardware-chip', 'indigo'),
  P('IT Support / Help Desk', ['college'], 'it support windows networking career', 'construct', 'teal'),
  P('Cloud & DevOps', HE, 'it cloud devops linux cert', 'cloud', 'blue'),
  P('Business Administration', HE, 'business accounting economics career', 'briefcase', 'amber'),
  P('Accounting & Finance', HE, 'business accounting math economics', 'calculator', 'green'),
  P('Marketing & Communications', HE, 'business english writing career', 'megaphone', 'pink'),
  P('Nursing / Practical Nursing', HE, 'health biology chemistry psychology', 'medkit', 'rose'),
  P('Health Sciences', HE, 'health biology chemistry', 'fitness', 'rose'),
  P('Engineering', ['university'], 'engineering math physics', 'cog', 'slate'),
  P('Engineering Technology / Trades', ['college'], 'trades engineering math physics', 'hammer', 'amber'),
  P('Psychology', HE, 'psychology sociology social', 'happy', 'pink'),
  P('Social Sciences / Social Work', HE, 'sociology psychology civics social history', 'people', 'teal'),
  P('Police / Justice Studies', ['college'], 'civics law sociology psychology', 'shield', 'blue'),
  P('Early Childhood Education', ['college'], 'psychology education english', 'school', 'green'),
  P('Arts & Humanities', HE, 'english history geography arts', 'color-palette', 'purple'),
  P('Graphic Design / Media', HE, 'design arts', 'brush', 'pink'),
  P('Sciences (Biology, Chemistry, Physics)', ['university'], 'biology chemistry physics math', 'flask', 'green'),
  P('General Arts & Science', ['college'], 'english math civics history', 'library', 'indigo'),
  P('Grade 9', ['highschool'], 'highschool english math science civics geography', 'school', 'blue'),
  P('Grade 10', ['highschool'], 'highschool english math science civics history careers', 'school', 'blue'),
  P('Grade 11', ['highschool'], 'highschool english math biology chemistry physics', 'school', 'blue'),
  P('Grade 12', ['highschool'], 'highschool english math biology chemistry physics career', 'school', 'blue'),
];

export function searchPrograms(q: string, level?: Level | ''): Program[] {
  const k = q.trim().toLowerCase();
  const pool = level && level !== 'other' ? PROGRAMS.filter((p) => p.levels.includes(level)) : PROGRAMS;
  return (k ? pool.filter((p) => p.name.toLowerCase().includes(k) || p.tags.includes(k)) : pool).slice(0, 20);
}

export function programTags(name: string): string {
  const p = PROGRAMS.find((x) => x.name === name);
  if (p) return p.tags;
  return name.toLowerCase().replace(/[^a-z0-9 ]/g, ' '); // own program: its words become tags
}

/** Score a class for a learner: shared tags, plus a nudge for their level. */
export function scoreClass(cls: { tags: string; level: string; subject: string }, tags: string, level: string): number {
  const want = new Set(tags.split(/\s+/).filter(Boolean));
  const have = `${cls.tags} ${cls.subject.toLowerCase()}`.split(/\s+/).filter(Boolean);
  let s = 0;
  for (const t of have) if (want.has(t)) s += 2;
  if (level && cls.level === level) s += 1;
  return s;
}
