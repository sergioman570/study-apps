// Talks to the Ace Lab API (server/). The app holds a session token only:
// no mail key, no admin secret. Base URL comes from the EAS build profile.
import { Platform } from 'react-native';

// On the web build the API is served from the same origin (/v1), so no URL is needed.
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');
export const ACCOUNTS_ENABLED = API_URL !== '' || Platform.OS === 'web';

export type Role = 'owner' | 'admin' | 'member';
export type Account = { id: string; email: string; role: Role };
export type Profile = { displayName: string; school: string; program: string; level: '' | 'highschool' | 'college' | 'university' | 'other'; updatedAt?: number };
export type Access = 'public' | 'code' | 'draft' | 'personal';
export type PlanKind = 'class' | 'assignment' | 'exam' | 'event';
export type PlanItem = {
  id: string; kind: PlanKind; course: string; title: string; at: number; endAt: number | null; repeat: '' | 'weekly'; until: number | null;
  location: string; weight: number | null; score: number | null; outOf: number | null; done: boolean; notes: string; extId?: string | null;
};
export type PlanInput = Omit<PlanItem, 'id' | 'extId'>;
export type ClassInfo = {
  id: string; title: string; summary: string; visibility: 'shared' | 'private'; access: Access;
  subject: string; family: string; level: string; tags: string; status: 'CLEARED' | 'DRAFT'; icon: string; itemCount: number; mine: boolean; joinCode?: string;
};
export type ClassRow = ClassInfo & { lessonCount: number; doneCount: number; enrolled: boolean };
export type LessonRow = { id: string; title: string; position: number; packId: string | null; topicId: string | null; itemCount: number; done: boolean };
export type LessonItem =
  | { id: string; type: 'mc'; q: string; options: string[]; answer: number; explain?: string; hint?: string; help?: string; wrong?: Record<string, string>; ref?: string; qnum?: number; fromQ?: number }
  | { id: string; type: 'tf'; q: string; answer: boolean; explain?: string }
  | { id: string; type: 'multi'; q: string; options: string[]; answers: number[]; explain?: string }
  | { id: string; type: 'input'; q: string; accept: string[]; explain?: string }
  | { id: string; type: 'open'; q: string; answer: string; explain?: string }
  | { id: string; type: 'card'; front: string; back: string };
export type Lesson = { id: string; classId: string; title: string; bodyMd: string; packId: string | null; topicId: string | null; items: LessonItem[]; done: boolean; prevId: string | null; nextId: string | null };
export type VaultEntry = { key: string; source: string | null; importedAt: number; size?: number; data?: string };
export type Save<T> = { revision: number; data: T | null; updatedAt: number | null };

export class ApiError extends Error {
  constructor(public status: number, public code: string, public body: any) { super(code); }
}

const MESSAGES: Record<string, string> = {
  'bad-email': 'That email doesn’t look right.',
  'mail-off': 'Sign-in email is not switched on yet.',
  'mail-failed': 'We couldn’t send the email. Try again in a minute.',
  'resend-too-soon': 'A code was just sent. Wait a moment before asking again.',
  'daily-cap': 'Sign-in email is busy today. Try again later.',
  'monthly-cap': 'Sign-in email is busy. Try again later.',
  'too-many-for-email': 'Lots of codes were sent to this email. If you have one, tap “I already have a code”. Otherwise try again in an hour.',
  'too-many-for-ip': 'Too many tries from this network. Try again later.',
  'bad-code': 'Enter the 6-digit code from the email.',
  'wrong-code': 'That code is incorrect. Check the newest email and try again.',
  'no-code': 'Ask for a new code.',
  'code-expired': 'That code expired. Ask for a new one.',
  'too-many-attempts': 'Too many wrong tries. Ask for a new code.',
  'not-enrolled': 'Add this class first.',
  'bad-planner-item': 'Check the name, kind and date.',
  'planner-full': 'Your planner is full. Remove some old items first.',
  'no-item': 'That item is gone. Pull down to refresh.',
  'no-join-code': 'No class has that code. Check it and try again.',
  'bad-join-code': 'Class codes are 4 to 12 letters and numbers.',
  'too-many-joins': 'Too many tries. Wait a bit and try again.',
  'bad-title': 'Give it a title.',
  'bad-items': 'One of the cards or questions is missing something.',
  'too-many-classes': 'You’ve reached the class limit.',
  'too-many-lessons': 'This class is full.',
  'not-configured': 'Accounts aren’t switched on in this build.',
  network: 'No connection. Check your internet and try again.',
  'email-taken': 'Another account already uses that email.',
  'bad-ticket': 'Add a short title (3+ letters) and a few details.',
  'too-many-tickets': 'Thanks! You’ve sent a lot today. Try again a bit later.',
  suspended: 'This account is paused. Contact The Ops Desk if you think this is a mistake.',
};
export const messageFor = (e: unknown) => {
  const code = e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : 'network';
  return MESSAGES[code] ?? (code === 'server' ? 'Ace Lab had a hiccup. Try again in a minute.' : 'Something went wrong. Try again.');
};

async function req<T>(method: string, path: string, token?: string | null, body?: unknown): Promise<T> {
  if (!ACCOUNTS_ENABLED) throw new ApiError(0, 'not-configured', null);
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'network', null);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data?.error ?? 'server', data);
  return data as T;
}

export type AccountCard = { id: string; name: string; email: string; role: Role; school: string; program: string; createdAt: number; lastSeenAt: number | null; classCount: number; openTickets: number; suspended: boolean };
export type TicketKind = 'idea' | 'bug' | 'complaint' | 'question' | 'other';
export type TicketStatus = 'open' | 'in_progress' | 'done';
export type Ticket = { id: string; kind: TicketKind; title: string; details: string; replyOk: boolean; status: TicketStatus; reply: string; appVersion: string; platform: string; createdAt: number; updatedAt: number };

export const api = {
  start: (email: string) => req<{ ok: true; expiresMinutes: number; resendAfterSeconds: number }>('POST', '/v1/auth/start', null, { email }),
  verify: (email: string, code: string) => req<{ token: string; created: boolean; account: Account }>('POST', '/v1/auth/verify', null, { email, code }),
  me: (t: string) => req<{ account: Account; profile: Profile | null }>('GET', '/v1/me', t),
  putProfile: (t: string, p: Omit<Profile, 'updatedAt'>) => req<{ profile: Profile }>('PUT', '/v1/me/profile', t, p),
  join: (t: string, code: string) => req<{ ok: true; classId: string }>('POST', '/v1/classes/join', t, { code }),
  leave: (t: string, id: string) => req<{ ok: true }>('POST', `/v1/classes/${encodeURIComponent(id)}/leave`, t),
  createClass: (t: string, c: { title: string; summary?: string; subject?: string; level?: string; tags?: string; icon?: string }) => req<{ classId: string }>('POST', '/v1/my/classes', t, c),
  addLesson: (t: string, classId: string, l: { title: string; bodyMd: string; items: Omit<LessonItem, 'id'>[] }) => req<{ lessonId: string }>('POST', `/v1/my/classes/${encodeURIComponent(classId)}/lessons`, t, l),
  editLesson: (t: string, lessonId: string, l: { title: string; bodyMd: string; items: Omit<LessonItem, 'id'>[] }) => req<{ ok: true }>('PUT', `/v1/my/lessons/${encodeURIComponent(lessonId)}`, t, l),
  classAccess: (t: string, classId: string, access: 'public' | 'code' | 'draft', newCode?: boolean) => req<{ ok: true; joinCode: string | null }>('POST', '/v1/admin/class-access', t, { classId, access, newCode }),
  vault: (t: string) => req<{ entries: VaultEntry[] }>('GET', '/v1/owner/vault', t),
  vaultEntry: (t: string, key: string) => req<{ entry: VaultEntry }>('GET', `/v1/owner/vault/${encodeURIComponent(key)}`, t),
  planner: (t: string) => req<{ items: PlanItem[] }>('GET', '/v1/planner', t),
  addPlan: (t: string, x: PlanInput) => req<{ id: string }>('POST', '/v1/planner', t, x),
  editPlan: (t: string, id: string, x: PlanInput) => req<{ id: string }>('PUT', `/v1/planner/${encodeURIComponent(id)}`, t, x),
  deletePlan: (t: string, id: string) => req<{ ok: true }>('DELETE', `/v1/planner/${encodeURIComponent(id)}`, t),
  signOut: (t: string) => req<{ ok: true }>('POST', '/v1/auth/signout', t),
  classes: (t: string) => req<{ classes: ClassRow[] }>('GET', '/v1/classes', t),
  enroll: (t: string, id: string) => req<{ ok: true }>('POST', `/v1/classes/${encodeURIComponent(id)}/enroll`, t),
  classDetail: (t: string, id: string) => req<{ class: ClassInfo; lessons: LessonRow[] }>('GET', `/v1/classes/${encodeURIComponent(id)}`, t),
  lesson: (t: string, id: string) => req<{ lesson: Lesson }>('GET', `/v1/lessons/${encodeURIComponent(id)}`, t),
  complete: (t: string, id: string) => req<{ ok: true }>('POST', `/v1/lessons/${encodeURIComponent(id)}/complete`, t),
  getSave: <T>(t: string) => req<Save<T>>('GET', '/v1/saves', t),
  putSave: <T>(t: string, baseRevision: number, data: T) => req<{ revision: number; updatedAt: number }>('PUT', '/v1/saves', t, { baseRevision, data }),
  adminAccounts: (t: string) => req<{ accounts: AccountCard[] }>('GET', '/v1/admin/accounts', t),
  adminAccount: (t: string, id: string) => req<{ account: AccountCard & { devices: number; note?: string }; classes: { id: string; title: string; code: string; personal: boolean }[]; tickets: Ticket[] }>('GET', `/v1/admin/accounts/${encodeURIComponent(id)}`, t),
  adminAction: (t: string, id: string, action: 'suspend' | 'restore' | 'signout' | 'note' | 'email', note?: string, email?: string) => req<{ ok: true }>('POST', `/v1/admin/accounts/${encodeURIComponent(id)}/action`, t, { action, note, email }),
  sendTicket: (t: string, x: { kind: TicketKind; title: string; details: string; replyOk: boolean; appVersion: string; platform: string; website?: string }) => req<{ ticket: Ticket }>('POST', '/v1/tickets', t, x),
  myTickets: (t: string) => req<{ tickets: Ticket[] }>('GET', '/v1/tickets', t),
  adminTickets: (t: string) => req<{ tickets: (Ticket & { accountId: string; email: string })[] }>('GET', '/v1/admin/tickets', t),
  updateTicket: (t: string, id: string, x: { status?: TicketStatus; reply?: string }) => req<{ ok: true }>('PATCH', `/v1/admin/tickets/${encodeURIComponent(id)}`, t, x),
  grant: (t: string, accountId: string, role: 'admin' | 'member') => req<{ ok: true }>('POST', '/v1/admin/grant', t, { accountId, role }),
};
