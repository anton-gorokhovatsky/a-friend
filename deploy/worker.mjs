import { publicAssets } from '../catalog.mjs';
import { homeViewHeader, homeViewPath, homeVisitGap } from '../home-updates.mjs';
import { accessDenied, createPages, login } from '../pages.mjs';
import { checkRoomRequest, roomPath } from '../room-form.mjs';
import stylesheet from '../styles.css';
import { createGitHubLibrary } from './github-library.mjs';
import { handlePagesApi, pagesApiPrefix } from './pages-api.mjs';
import { createState } from './state.mjs';

const common = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'same-origin'
};
const types = {
  avif: 'image/avif', gif: 'image/gif', jpeg: 'image/jpeg', jpg: 'image/jpeg',
  mp4: 'video/mp4', pdf: 'application/pdf', png: 'image/png', svg: 'image/svg+xml',
  webm: 'video/webm', webp: 'image/webp', woff2: 'font/woff2'
};
const searchPath = '/account/search/';
const participantPrefix = '/account/media/';
let runtime;

function reply(status, body = null, headers = {}) {
  return new Response(body, { status, headers: { ...common, ...headers } });
}
function markup(request, status, body, headers = {}) {
  return reply(status, request.method === 'HEAD' ? null : body, { 'Content-Type': 'text/html; charset=utf-8', ...headers });
}
function redirect(location, cookie, status = 303) {
  const headers = { Location: location };
  if (cookie) headers['Set-Cookie'] = cookie;
  return reply(status, null, headers);
}

function accountDestination(value, pages) {
  const [path, query] = (value || '').split('?', 2);
  if (!pages.has(path)) return '/account/';
  if (path !== searchPath) return path;
  const terms = new URLSearchParams(query).get('q')?.trim().slice(0, 80);
  return terms ? searchPath + '?' + new URLSearchParams({ q: terms }) : searchPath;
}

async function readForm(request, max) {
  if (Number(request.headers.get('Content-Length') || 0) > max || !request.body) return;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let length = 0;
  let result = '';
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) return new URLSearchParams(result + decoder.decode());
    length += chunk.value.byteLength;
    if (length > max) {
      await reader.cancel();
      return;
    }
    result += decoder.decode(chunk.value, { stream: true });
  }
}

function rangeFor(value, size) {
  if (!value) return { start: 0, end: size - 1 };
  const pair = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!pair || (!pair[1] && !pair[2])) return;
  const start = pair[1] ? Number(pair[1]) : Math.max(0, size - Number(pair[2]));
  const end = pair[1] && pair[2] ? Math.min(Number(pair[2]), size - 1) : size - 1;
  if (Number.isSafeInteger(start) && Number.isSafeInteger(end) && start < size && start <= end) return { start, end };
}

async function serveFile(request, storage, name, publiclyVisible) {
  const file = await storage.find(name);
  if (!file) return reply(404);
  const requestedRange = request.headers.get('Range');
  const range = rangeFor(requestedRange, file.size);
  if (!range) return reply(416, null, { 'Accept-Ranges': 'bytes', 'Content-Range': 'bytes */' + file.size });
  const { start, end } = range;
  const headers = {
    'Accept-Ranges': 'bytes',
    'Content-Length': String(end - start + 1),
    'Content-Type': types[name.split('.').at(-1).toLowerCase()] || 'application/octet-stream'
  };
  if (requestedRange) headers['Content-Range'] = `bytes ${start}-${end}/${file.size}`;
  if (publiclyVisible) headers['Cache-Control'] = 'public, max-age=3600';
  const body = request.method === 'HEAD' ? null : (await storage.readRange(file, start, end)).body;
  return reply(requestedRange ? 206 : 200, body, headers);
}

async function handle(request, env, { requireSessionForMedia = false, homeViewInClient = false } = {}) {
  const address = new URL(request.url);
  const { pathname: path, searchParams, search } = address;
  const { method } = request;
  const cookie = request.headers.get('Cookie');
  if (path === '/styles.css' && (method === 'GET' || method === 'HEAD')) {
    return reply(200, method === 'HEAD' ? null : stylesheet, { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
  }
  if (method === 'POST' && request.headers.get('Origin') !== env.AF_PUBLIC_ORIGIN) return reply(403);
  if (method === 'POST' && !['/session/', '/logout/', roomPath, homeViewPath].includes(path)) return reply(405, null, { Allow: 'GET, HEAD' });
  if (!['GET', 'HEAD', 'POST'].includes(method)) return reply(405, null, { Allow: 'GET, HEAD' });
  if (path === '/') return redirect('/account/');

  const isMedia = path.startsWith(participantPrefix);
  const isSiteMedia = path.startsWith('/media/') || path.startsWith('/article-media/');
  const isPublicFont = publicAssets.has(path);
  const isAccount = path === '/account' || path.startsWith('/account/');
  if (method !== 'POST' && !isAccount && !isSiteMedia && !['/login/', '/login'].includes(path)) return reply(404);
  if (path === '/login') return redirect('/login/' + search, null, 308);

  runtime ||= { state: createState(env), storage: createGitHubLibrary(env) };
  const { state, storage } = runtime;
  const profile = await state.currentProfile(cookie);
  if (method === 'POST' && path === '/logout/') return redirect('/login/', await state.signOut(cookie));
  if (method === 'POST' && path === homeViewPath) {
    if (!profile) return reply(401);
    const form = await readForm(request, 96);
    const value = form?.get('viewedAt');
    const viewedAt = /^\d{13}$/.test(value || '') ? Number(value) : 0;
    const now = Date.now();
    if (viewedAt > now || now - viewedAt >= homeVisitGap) return reply(400);
    await state.home.record(profile.accountId, viewedAt);
    return reply(204);
  }
  if (!profile && (isMedia || isSiteMedia && (!isPublicFont || requireSessionForMedia))) return reply(404);
  if (isPublicFont) return serveFile(request, storage, 'assets' + path, true);

  if (path === '/login/' && !profile && !searchParams.get('next')) return markup(request, 200, login('/account/'));
  const library = await storage.getLibrary();
  const pages = createPages(library);
  if (method === 'POST' && path === '/session/') {
    const form = await readForm(request, 1024);
    if (!form) return reply(413);
    const next = accountDestination(form.get('next'), pages.accountPages);
    const username = (form.get('username') || '').trim().toLowerCase().slice(0, 48);
    const visitor = request.headers.get('CF-Connecting-IP') || 'unknown';
    const result = await state.signIn(username, form.get('password'), visitor, cookie);
    if (result.status === 200) return redirect(next, result.cookie);
    const message = result.status === 429 ? 'Слишком много попыток. Попробуйте через минуту.' : 'Проверьте логин и пароль.';
    const headers = result.retryAfter ? { 'Retry-After': String(result.retryAfter) } : {};
    return markup(request, result.status, login(next, { username, message }), headers);
  }
  if (isMedia) {
    const name = path.slice(participantPrefix.length);
    return library.participantMediaAllowed(name, profile) ? serveFile(request, storage, 'media/' + name, false) : reply(404);
  }
  if (isSiteMedia) {
    return library.siteAssetAllowed(path, profile) ? serveFile(request, storage, 'assets' + path, false) : reply(404);
  }
  if (path === '/login/') {
    const next = accountDestination(searchParams.get('next'), pages.accountPages);
    return profile ? redirect(next) : markup(request, 200, login(next));
  }
  if (!path.endsWith('/') && pages.accountPages.has(path + '/')) {
    return redirect(path + '/' + (path + '/' === searchPath ? search : ''), null, 308);
  }
  const page = pages.accountPages.get(path);
  if (!page) return reply(404);
  if (!profile) return redirect('/login/?' + new URLSearchParams({ next: path === searchPath ? path + search : path }));
  if (page.groups && !page.groups.includes(profile.group)) return markup(request, 403, accessDenied(profile, library));
  if (page.redirectTo) return redirect(page.redirectTo);
  if (path === '/account/' && method === 'GET') {
    const home = await state.home.read(profile.accountId, library).catch(error => {
      console.warn('Home updates unavailable', error.name);
    });
    // A Pages tab opened before the overview stylesheet still uses the four tiles.
    const showOverview = !homeViewInClient || searchParams.get('layout') === 'overview';
    const body = page.render(profile, searchParams, home, showOverview);
    if (!home) return markup(request, 200, body);
    if (!homeViewInClient) {
      await state.home.record(profile.accountId, home.now).catch(error => {
        console.warn('Home view could not be saved', error.name);
      });
    }
    return markup(request, 200, body, { [homeViewHeader]: String(home.now) });
  }
  if (path !== roomPath) return markup(request, 200, page.render(profile, searchParams));
  if (method === 'POST') {
    const form = await readForm(request, 6144);
    if (!form) return reply(413);
    const { fields, errors } = checkRoomRequest(form);
    if (Object.keys(errors).length) {
      const requests = await state.drafts.list(profile.accountId);
      return markup(request, 422, pages.roomPage(profile, { fields, errors, requests }));
    }
    await state.drafts.save(profile.accountId, fields);
    return redirect(roomPath + '?' + new URLSearchParams({ request: fields.id }) + '#request-status');
  }
  const requests = await state.drafts.list(profile.accountId);
  const saved = requests.find(record => record.id === searchParams.get('request'));
  return markup(request, 200, pages.roomPage(profile, { requests, saved }));
}

async function handleSafely(request, env, options) {
  try {
    return await handle(request, env, options);
  } catch (error) {
    console.error('Cabinet request failed', error.name);
    return reply(503, request.method === 'HEAD' ? null : 'Кабинет временно недоступен. Попробуйте ещё раз через минуту.', {
      'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '60'
    });
  }
}

export default {
  fetch(request, env) {
    const path = new URL(request.url).pathname;
    return path === pagesApiPrefix || path.startsWith(pagesApiPrefix + '/')
      ? handlePagesApi(request, env, handleSafely)
      : handleSafely(request, env);
  }
};
