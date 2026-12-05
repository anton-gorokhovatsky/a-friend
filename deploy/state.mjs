import { roles } from '../profiles.mjs';

const text = new TextEncoder();
const sessionName = 'a_friend_session';
const duration = 8 * 60 * 60;
const cookieAttributes = 'Path=/; HttpOnly; SameSite=Lax; Secure';
const bytes = hex => Uint8Array.from(hex.match(/../g), part => Number.parseInt(part, 16));
const hex = value => Array.from(new Uint8Array(value), byte => byte.toString(16).padStart(2, '0')).join('');
const hash = async value => hex(await crypto.subtle.digest('SHA-256', text.encode(value)));
const random = length => hex(crypto.getRandomValues(new Uint8Array(length)));

export async function verifier(password, salt, pepper) {
  const seed = await crypto.subtle.importKey('raw', bytes(pepper), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const derived = await crypto.subtle.sign('HMAC', seed, text.encode(password));
  const key = await crypto.subtle.importKey('raw', derived, 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: bytes(salt), iterations: 100_000, hash: 'SHA-256' }, key, 256));
}

function equal(a, b) {
  const left = bytes(a);
  const right = bytes(b);
  if (typeof crypto.subtle.timingSafeEqual === 'function') return crypto.subtle.timingSafeEqual(left, right);
  let diff = 0;
  for (let i = 0; i < 32; i += 1) diff |= left[i] ^ right[i];
  return diff === 0;
}

export function createState(env) {
  const db = env.DB;
  const pepper = env.AF_PASSWORD_PEPPER;
  const records = JSON.parse(env.AF_ACCOUNTS || 'null');
  if (!db || !/^[a-f0-9]{64}$/.test(pepper || '') || !Array.isArray(records) || records.length === 0 ||
      !records.every(x => /^[a-z0-9._-]{3,48}$/.test(x.username) && Object.hasOwn(roles, x.group) &&
      /^[a-f0-9]{32}$/.test(x.salt) && /^[a-f0-9]{64}$/.test(x.hash))) throw new Error('Missing cloud account configuration');
  const accounts = new Map(records.map(row => [row.username, row]));
  if (accounts.size !== records.length) throw new Error('Duplicate subscriber usernames');

  function tokenFrom(header) {
    return (header || '').match(/(?:^|;\s*)a_friend_session=([a-f0-9]{64})(?=;|$)/)?.[1];
  }

  async function currentProfile(header) {
    const token = tokenFrom(header);
    if (!token) return;
    const item = await db.prepare('select username from sessions where token = ? and expires_at > ?')
      .bind(await hash(token), Date.now()).first();
    const row = item && accounts.get(item.username);
    if (row) return { accountId: row.username, group: row.group, subscription: roles[row.group] };
  }

  async function signOut(header) {
    const token = tokenFrom(header);
    if (token) await db.prepare('delete from sessions where token = ?').bind(await hash(token)).run();
    return `${sessionName}=; Max-Age=0; ${cookieAttributes}`;
  }

  async function signIn(username, password, visitor, previous) {
    const now = Date.now();
    const client = await hash(pepper + ':' + visitor);
    const limit = await db.prepare(`insert into login_attempts (client, tries, expires_at) values (?, 1, ?)
      on conflict (client) do update set
        tries = case when expires_at <= ? then 1 else min(tries + 1, 11) end,
        expires_at = case when expires_at <= ? then excluded.expires_at else expires_at end
      returning tries, expires_at`).bind(client, now + 60_000, now, now).first();
    if (limit.tries > 10) return { status: 429, retryAfter: Math.ceil((limit.expires_at - now) / 1000) };
    if (limit.tries === 1) {
      await db.batch([
        db.prepare('delete from sessions where expires_at <= ?').bind(now),
        db.prepare('delete from login_attempts where expires_at <= ?').bind(now)
      ]);
    }
    const row = accounts.get(username);
    const check = row || { salt: pepper.slice(0, 32), hash: '0'.repeat(64) };
    const candidate = typeof password === 'string' && password.length <= 256 ? password : '';
    if (!equal(await verifier(candidate, check.salt, pepper), check.hash) || !row) return { status: 401 };
    await signOut(previous);
    const token = random(32);
    await db.prepare('insert into sessions (token, username, expires_at) values (?, ?, ?)')
      .bind(await hash(token), username, now + duration * 1000).run();
    return { status: 200, cookie: `${sessionName}=${token}; Max-Age=${duration}; ${cookieAttributes}` };
  }

  const drafts = {
    async list(account) {
      const entries = await db.prepare('select record from room_drafts where account = ? order by created_at desc')
        .bind(account).all();
      return entries.results.map(row => JSON.parse(row.record));
    },
    async save(account, fields) {
      const createdAt = new Date().toISOString();
      await db.prepare('insert or ignore into room_drafts (account, id, created_at, record) values (?, ?, ?, ?)')
        .bind(account, fields.id, createdAt, JSON.stringify({ ...fields, createdAt })).run();
    }
  };

  return { currentProfile, signIn, signOut, drafts };
}
