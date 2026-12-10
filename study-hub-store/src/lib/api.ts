// Talks to the Ace Lab API (server/). The app holds a session token only:
// no mail key, no admin secret. Base URL comes from the EAS build profile.
import { Platform } from 'react-native';

// On the web build the API is served from the same origin (/v1), so no URL is needed.
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');
export const ACCOUNTS_ENABLED = API_URL !== '' || Platform.OS === 'web';

export type Role = 'owner' | 'admin' | 'member';
export type Account = { id: string; email: string; role: Role };
export type ClassRow = { id: string; title: string; summary: string; visibility: 'shared' | 'private'; lessonCount: number; enrolled: boolean };
export type LessonRow = { id: string; title: string; position: number; packId: string | null; topicId: string | null; done: boolean };
export type LessonItem = { id: string; type: 'mc' | 'tf'; q: string; options?: string[]; answer: number | boolean; explain?: string };
export type Lesson = { id: string; classId: string; title: string; bodyMd: string; packId: string | null; topicId: string | null; items: LessonItem[]; done: boolean };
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
  'too-many-for-email': 'Too many codes for this email. Try again in an hour.',
  'too-many-for-ip': 'Too many tries from this network. Try again later.',
  'bad-code': 'Enter the 6-digit code from the email.',
  'wrong-code': 'That code isn’t right.',
  'no-code': 'Ask for a new code.',
  'code-expired': 'That code expired. Ask for a new one.',
  'too-many-attempts': 'Too many wrong tries. Ask for a new code.',
  'not-enrolled': 'Add this class first.',
  network: 'No connection. Check your internet and try again.',
};
export const messageFor = (e: unknown) =>
  e instanceof ApiError ? MESSAGES[e.code] ?? 'Something went wrong. Try again.' : MESSAGES.network;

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

export const api = {
  start: (email: string) => req<{ ok: true; expiresMinutes: number; resendAfterSeconds: number }>('POST', '/v1/auth/start', null, { email }),
  verify: (email: string, code: string) => req<{ token: string; created: boolean; account: Account }>('POST', '/v1/auth/verify', null, { email, code }),
  me: (t: string) => req<{ account: Account }>('GET', '/v1/me', t),
  signOut: (t: string) => req<{ ok: true }>('POST', '/v1/auth/signout', t),
  classes: (t: string) => req<{ classes: ClassRow[] }>('GET', '/v1/classes', t),
  enroll: (t: string, id: string) => req<{ ok: true }>('POST', `/v1/classes/${encodeURIComponent(id)}/enroll`, t),
  classDetail: (t: string, id: string) => req<{ class: Omit<ClassRow, 'lessonCount' | 'enrolled'>; lessons: LessonRow[] }>('GET', `/v1/classes/${encodeURIComponent(id)}`, t),
  lesson: (t: string, id: string) => req<{ lesson: Lesson }>('GET', `/v1/lessons/${encodeURIComponent(id)}`, t),
  complete: (t: string, id: string) => req<{ ok: true }>('POST', `/v1/lessons/${encodeURIComponent(id)}/complete`, t),
  getSave: <T>(t: string) => req<Save<T>>('GET', '/v1/saves', t),
  putSave: <T>(t: string, baseRevision: number, data: T) => req<{ revision: number; updatedAt: number }>('PUT', '/v1/saves', t, { baseRevision, data }),
  adminAccounts: (t: string) => req<{ accounts: { id: string; email: string; role: Role; createdAt: number }[] }>('GET', '/v1/admin/accounts', t),
  grant: (t: string, accountId: string, role: 'admin' | 'member') => req<{ ok: true }>('POST', '/v1/admin/grant', t, { accountId, role }),
};
