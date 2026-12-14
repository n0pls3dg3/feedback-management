import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { findDemoAccount } from '../src/data/demoAccounts.js';

export const COOKIE = 'feedback_review_session';
const TTL = 8 * 60 * 60;
export function configured(env) {
  return Boolean(env.DATABASE_URL && env.MVP_REVIEW_PASSWORD?.length >= 12 && env.MVP_SESSION_SECRET?.length >= 32);
}
export function passwordMatches(password, expected) {
  const hash = (value) => createHash('sha256').update(String(value || '')).digest();
  return typeof password === 'string' && timingSafeEqual(hash(password), hash(expected));
}
function signature(value, env) {
  return createHmac('sha256', env.MVP_SESSION_SECRET).update(value).digest('base64url');
}
export function createSession(username, env, now = Date.now()) {
  const value = Buffer.from(JSON.stringify({ username, expires: Math.floor(now / 1000) + TTL })).toString('base64url');
  return `${value}.${signature(value, env)}`;
}
export function readSession(request, env, now = Date.now()) {
  try {
    const value = (request.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    if (!value || value.length > 1024 || !env.MVP_SESSION_SECRET) return null;
    const [payload, signed, extra] = value.split('.');
    const expected = signature(payload, env);
    if (extra || !signed || signed.length !== expected.length || !timingSafeEqual(Buffer.from(signed), Buffer.from(expected))) return null;
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!Number.isInteger(session.expires) || session.expires <= Math.floor(now / 1000)) return null;
    return findDemoAccount(session.username);
  } catch { return null; }
}
export function sessionCookie(token, secure = true) {
  return `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${token ? TTL : 0}${secure ? '; Secure' : ''}`;
}
export function sameOrigin(request) {
  try {
    if (request.headers['sec-fetch-site'] === 'cross-site') return false;
    if (!request.headers.origin) return true;
    const origin = new URL(request.headers.origin);
    return ['http:', 'https:'].includes(origin.protocol) && origin.host === request.headers.host;
  } catch { return false; }
}
