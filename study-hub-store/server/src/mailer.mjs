// Sign-in code mail. Backend only. The Resend key is a Worker secret and never
// leaves this file; the Expo app has no key and cannot send mail.
//
// MAIL_MODE:
//   off    (default) refuse every send
//   stub   fixtures/tests: record to an in-memory outbox, never deliver
//   resend deliver through Resend with the published template

export const outbox = []; // stub mode only

export class MailRefused extends Error {
  constructor(reason) { super(`mail refused: ${reason}`); this.reason = reason; }
}

/**
 * Validate before anything leaves the server. The template must never fall
 * back to default values, so both variables are required and exact.
 */
export function buildSignInMail({ to, code, expiresMinutes, serverTtlMinutes }) {
  if (typeof to !== 'string' || !to.includes('@')) throw new MailRefused('bad-recipient');
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw new MailRefused('bad-code');
  if (typeof expiresMinutes !== 'number' || !Number.isInteger(expiresMinutes) || expiresMinutes < 1 || expiresMinutes > 60) {
    throw new MailRefused('bad-expiry');
  }
  if (expiresMinutes !== serverTtlMinutes) throw new MailRefused('expiry-mismatch');
  return { to, variables: { CODE: code, EXPIRES_MINUTES: expiresMinutes } };
}

export async function sendSignInCode(env, msg, { fetchImpl = fetch, idempotencyKey } = {}) {
  const mode = env.MAIL_MODE ?? 'off';
  if (mode === 'stub') {
    outbox.push(structuredClone(msg));
    return { delivered: false, stub: true };
  }
  if (mode !== 'resend') throw new MailRefused('mail-off');
  const { RESEND_API_KEY, MAIL_FROM, MAIL_TEMPLATE } = env;
  if (!RESEND_API_KEY || !MAIL_FROM || !MAIL_TEMPLATE) throw new MailRefused('not-configured');
  const res = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    body: JSON.stringify({ from: MAIL_FROM, to: [msg.to], template: { id: MAIL_TEMPLATE, variables: msg.variables } }),
  });
  if (!res.ok) throw new MailRefused(`provider-${res.status}`);
  return { delivered: true };
}
