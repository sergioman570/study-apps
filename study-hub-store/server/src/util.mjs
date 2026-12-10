const enc = new TextEncoder();

export async function sha256Hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 6-digit code as a STRING so leading zeroes survive ("004211"). */
export function newCode() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return String(n).padStart(6, '0');
}

export function newToken() {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function newId(prefix) {
  return `${prefix}_${newToken().slice(0, 20)}`;
}

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/;
export function normalizeEmail(raw) {
  if (typeof raw !== 'string') return null;
  const e = raw.trim().toLowerCase();
  return e.length <= 254 && EMAIL_RE.test(e) ? e : null;
}

/** "learner.one@example.test" -> "le***@ex***.test" (admin views never see full emails). */
export function maskEmail(e) {
  const [user, domain] = e.split('@');
  const dot = domain.lastIndexOf('.');
  const host = domain.slice(0, dot);
  return `${user.slice(0, 2)}***@${host.slice(0, 2)}***${domain.slice(dot)}`;
}
