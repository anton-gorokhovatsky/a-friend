import { pbkdf2, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { roles } from './profiles.mjs';

const derive = promisify(pbkdf2);
const sessionLifetime = 8 * 60 * 60;
const sessionCookie = 'a_friend_session';
const attemptWindow = 60 * 1000;
const maximumAttempts = 10;

export async function passwordHash(password, salt) {
  return derive(password, Buffer.from(salt, 'hex'), 600_000, 32, 'sha256');
}

function isAccount(record) {
  return record && /^[a-z0-9._-]{3,48}$/.test(record.username) &&
    Object.hasOwn(roles, record.group) &&
    /^[a-f0-9]{32}$/.test(record.salt) &&
    /^[a-f0-9]{64}$/.test(record.hash);
}

export async function openAuth(userFile, { secure = false, required = false } = {}) {
  let records = [];
  try {
    records = JSON.parse(await readFile(userFile, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT' || required) throw error;
  }
  if (!Array.isArray(records) || !records.every(isAccount)) {
    throw new Error('Invalid subscriber account configuration.');
  }
  if (required && !records.length) throw new Error('Configure at least one A–Friend account.');
  const accounts = new Map(records.map(record => [record.username, record]));
  if (accounts.size !== records.length) throw new Error('Subscriber usernames must be unique.');

  const sessions = new Map();
  const attempts = new Map();
  const dummy = { salt: randomBytes(16).toString('hex'), hash: randomBytes(32).toString('hex') };
  const attributes = 'Path=/; HttpOnly; SameSite=Lax' + (secure ? '; Secure' : '');

  function tokenFrom(cookieHeader) {
    const cookie = (cookieHeader || '').split(';').map(part => part.trim())
      .find(part => part.startsWith(sessionCookie + '='));
    return cookie?.slice(sessionCookie.length + 1);
  }

  function currentProfile(cookieHeader) {
    const token = tokenFrom(cookieHeader);
    const session = sessions.get(token);
    if (!session) return;
    if (session.expiresAt <= Date.now()) {
      sessions.delete(token);
      return;
    }
    return { accountId: session.accountId, group: session.group, subscription: roles[session.group] };
  }

  async function signIn(username, password, remoteAddress, previousCookie) {
    const now = Date.now();
    for (const [key, state] of attempts) {
      if (state.until <= now) attempts.delete(key);
    }
    const state = attempts.get(remoteAddress) || { tries: 0, until: now + attemptWindow };
    if (state.tries >= maximumAttempts) {
      return { status: 429, retryAfter: Math.ceil((state.until - now) / 1000) };
    }
    state.tries += 1;
    attempts.set(remoteAddress, state);

    const account = accounts.get(username);
    const check = account || dummy;
    const comparable = typeof password === 'string' && password.length <= 256 ? password : '';
    const submittedHash = await passwordHash(comparable, check.salt);
    if (!timingSafeEqual(submittedHash, Buffer.from(check.hash, 'hex')) || !account) return { status: 401 };

    sessions.delete(tokenFrom(previousCookie));
    for (const [token, session] of sessions) {
      if (session.expiresAt <= now) sessions.delete(token);
    }
    const token = randomBytes(32).toString('base64url');
    sessions.set(token, { accountId: account.username, group: account.group, expiresAt: now + sessionLifetime * 1000 });
    return { status: 200, cookie: `${sessionCookie}=${token}; Max-Age=${sessionLifetime}; ${attributes}` };
  }

  function signOut(cookieHeader) {
    sessions.delete(tokenFrom(cookieHeader));
    return `${sessionCookie}=; Max-Age=0; ${attributes}`;
  }

  return { currentProfile, signIn, signOut };
}
