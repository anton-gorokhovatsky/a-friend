import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { isIP } from 'node:net';
import { extname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { openAuth } from './auth.mjs';
import { dataDirectory, library, publicAssets, siteAssets, siteAssetAllowed, participantMediaAllowed } from './library.mjs';
import { createPages, accessDenied, login } from './pages.mjs';
import { previousHomeView } from './home-updates.mjs';
import { checkRoomRequest, openRoomRequests, roomPath } from './room-requests.mjs';

const { accountPages, roomPage } = createPages(library);
const homeViews = new Map();
const files = new Map([
  ['/styles.css', new URL('./styles.css', import.meta.url)],
  ...Array.from(siteAssets.keys(), route => [route, join(dataDirectory, 'assets', route.slice(1))])
]);

const types = {
  '.css': 'text/css; charset=utf-8',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.webm': 'video/webm'
};

const publicOrigin = process.env.AF_PUBLIC_ORIGIN && new URL(process.env.AF_PUBLIC_ORIGIN).origin;
const behindCloudflare = process.env.AF_CLOUDFLARE_TUNNEL === '1';
const auth = await openAuth(process.env.AF_USERS_FILE || join(dataDirectory, 'accounts.json'), {
  secure: publicOrigin?.startsWith('https://'), required: true
});
const roomRequests = openRoomRequests(process.env.AF_ROOM_REQUESTS_DIR || join(dataDirectory, 'room-requests'));
const participantMediaPrefix = '/account/media/';

function mediaRange(header, size) {
  if (!header) return { start: 0, end: size - 1 };
  const parsed = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!parsed || (!parsed[1] && !parsed[2])) return undefined;
  const start = parsed[1] ? Number(parsed[1]) : Math.max(0, size - Number(parsed[2]));
  const end = parsed[1] && parsed[2] ? Math.min(Number(parsed[2]), size - 1) : size - 1;
  return Number.isSafeInteger(start) && Number.isSafeInteger(end) &&
    start < size && start <= end ? { start, end } : undefined;
}

async function serveFile(request, response, file, contentType, cacheControl) {
  const info = await stat(file).catch(error => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  if (!info?.isFile() || !info.size) {
    response.writeHead(404, { 'Cache-Control': 'no-store' }).end();
    return;
  }
  const range = mediaRange(request.headers.range, info.size);
  const headers = { 'Cache-Control': cacheControl, 'Accept-Ranges': 'bytes' };
  if (!range) {
    response.writeHead(416, { ...headers, 'Content-Range': 'bytes */' + info.size }).end();
    return;
  }
  if (request.headers.range) headers['Content-Range'] = `bytes ${range.start}-${range.end}/${info.size}`;
  response.writeHead(request.headers.range ? 206 : 200, {
    ...headers,
    'Content-Type': contentType,
    'Content-Length': range.end - range.start + 1
  });
  if (request.method === 'HEAD') response.end();
  else await pipeline(createReadStream(file, range), response);
}

function redirect(response, location, cookie) {
  response.setHeader('Cache-Control', 'no-store');
  if (cookie) response.setHeader('Set-Cookie', cookie);
  response.writeHead(303, { Location: location }).end();
}

function html(request, response, status, render) {
  const body = request.method === 'HEAD' ? undefined : render();
  response.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  response.end(body);
}

const searchPath = '/account/search/';

function loginDestination(value) {
  const [path, query] = (value || '').split('?', 2);
  if (!accountPages.has(path)) return '/account/';
  if (path !== searchPath) return path;
  const terms = new URLSearchParams(query).get('q')?.trim().slice(0, 80);
  return terms ? searchPath + '?' + new URLSearchParams({ q: terms }) : searchPath;
}

async function readForm(request, response, limit) {
  if (Number(request.headers['content-length']) > limit) {
    response.writeHead(413).end();
    return;
  }
  request.setEncoding('utf8');
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > limit) {
      response.writeHead(413).end();
      return;
    }
  }
  return new URLSearchParams(body);
}

async function submit(request, response, path, profile) {
  const origin = request.headers.origin;
  if (origin && origin !== (publicOrigin || 'http://' + request.headers.host)) {
    response.writeHead(403).end();
    return;
  }
  if (path === '/logout/') {
    redirect(response, '/login/', auth.signOut(request.headers.cookie));
    return;
  }
  if (path === roomPath) {
    if (!profile) {
      redirect(response, '/login/?' + new URLSearchParams({ next: roomPath }));
      return;
    }
    const form = await readForm(request, response, 6144);
    if (!form) return;
    const { fields, errors } = checkRoomRequest(form);
    if (Object.keys(errors).length) {
      const requests = await roomRequests.list(profile.accountId);
      html(request, response, 422, () => roomPage(profile, { fields, errors, requests }));
      return;
    }
    await roomRequests.save(profile.accountId, fields);
    redirect(response, roomPath + '?' + new URLSearchParams({ request: fields.id }) + '#request-status');
    return;
  }

  const form = await readForm(request, response, 1024);
  if (!form) return;
  const destination = loginDestination(form.get('next'));
  const username = (form.get('username') || '').trim().toLowerCase().slice(0, 48);
  const visitor = request.headers['cf-connecting-ip'];
  const address = behindCloudflare && typeof visitor === 'string' && isIP(visitor)
    ? visitor
    : request.socket.remoteAddress;
  const result = await auth.signIn(username, form.get('password'), address, request.headers.cookie);
  if (result.status !== 200) {
    const message = result.status === 429
      ? 'Слишком много попыток. Попробуйте через минуту.'
      : 'Проверьте логин и пароль.';
    if (result.retryAfter) response.setHeader('Retry-After', result.retryAfter);
    html(request, response, result.status, () => login(destination, { username, message }));
    return;
  }
  redirect(response, destination, result.cookie);
}

const server = createServer(async (request, response) => {
  const profile = auth.currentProfile(request.headers.cookie);
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Robots-Tag', 'noindex, nofollow');
  response.setHeader('Referrer-Policy', 'same-origin');
  try {
    const { pathname: path, searchParams } = new URL(request.url, 'http://127.0.0.1');
    if (request.method === 'POST' && ['/session/', '/logout/', roomPath].includes(path)) {
      await submit(request, response, path, profile);
      return;
    }
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    if (path === '/') {
      redirect(response, '/account/');
      return;
    }
    if (!path.endsWith('/') && (accountPages.has(path + '/') || path === '/login')) {
      const location = path + '/';
      const query = searchParams.toString();
      response.writeHead(308, { Location: location === searchPath && query ? location + '?' + query : location }).end();
      return;
    }

    if (path.startsWith(participantMediaPrefix)) {
      const name = path.slice(participantMediaPrefix.length);
      if (!profile || !participantMediaAllowed(name, profile)) {
        response.writeHead(404, { 'Cache-Control': 'no-store' }).end();
        return;
      }
      await serveFile(request, response, join(dataDirectory, 'media', name), types[extname(name)], 'private, no-store');
      return;
    }

    const accountPage = accountPages.get(path);
    const asset = files.get(path);
    const publicAsset = path === '/styles.css' || publicAssets.has(path);
    if (path === '/login/') {
      const destination = loginDestination(searchParams.get('next'));
      if (profile) redirect(response, destination);
      else html(request, response, 200, () => login(destination));
    } else if (accountPage && !profile) {
      const destination = loginDestination(path === searchPath ? request.url : path);
      redirect(response, '/login/?' + new URLSearchParams({ next: destination }));
    } else if (accountPage?.groups && !accountPage.groups.includes(profile.group)) {
      html(request, response, 403, () => accessDenied(profile, library));
    } else if (accountPage?.redirectTo) {
      redirect(response, accountPage.redirectTo);
    } else if (path === roomPath) {
      const requests = await roomRequests.list(profile.accountId);
      const saved = requests.find(record => record.id === searchParams.get('request'));
      html(request, response, 200, () => roomPage(profile, { requests, saved }));
    } else if (path === '/account/' && request.method === 'GET') {
      const now = Date.now();
      const previous = previousHomeView(homeViews.get(profile.accountId), now);
      const body = accountPage.render(profile, searchParams, { previous, now });
      homeViews.set(profile.accountId, { previous, viewedAt: now });
      html(request, response, 200, () => body);
    } else if (accountPage) {
      html(request, response, 200, () => accountPage.render(profile, searchParams));
    } else if (asset && (publicAsset || profile && siteAssetAllowed(path, profile))) {
      await serveFile(request, response, asset, types[extname(path)] || 'application/octet-stream',
        publicAsset ? 'public, max-age=3600' : 'private, no-store');
    } else {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(request.method === 'HEAD' ? undefined : 'Страница не найдена.');
    }
  } catch (error) {
    if (response.destroyed) return;
    console.error(error);
    if (!response.headersSent) response.writeHead(500);
    response.end();
  }
});

const port = Number(process.env.AF_PILOT_PORT || 45912);
server.listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${server.address().port}/`));
