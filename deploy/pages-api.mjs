import { benefitsPath, legacyMembershipPath } from '../navigation.mjs';
import { homeViewHeader, homeViewPath } from '../home-updates.mjs';
import { roomPath } from '../room-form.mjs';

export const pagesApiPrefix = '/pages-api';

const sessionPath = '/session/';
const logoutPath = '/logout/';
const sessionName = 'a_friend_session';
const sessionCookie = new RegExp('^' + sessionName + '=([a-f0-9]{64})(?=;|$)');
const allowedHeaders = ['authorization', 'content-type', 'range'];
const mediaPrefixes = ['/account/media/', '/media/', '/article-media/'];

function configuredOrigin(value) {
  try {
    const url = new URL(value);
    return value === url.origin && ['http:', 'https:'].includes(url.protocol) ? value : null;
  } catch {
    return null;
  }
}

function routesFor(path) {
  const media = mediaPrefixes.some(prefix => path.startsWith(prefix));
  const readable = media || path === '/account' || (path.startsWith('/account/') && path !== homeViewPath);
  const writable = [sessionPath, logoutPath, roomPath, homeViewPath].includes(path);
  const methods = readable ? ['GET', 'HEAD'] : [];
  if (writable) methods.push('POST');
  return { media, methods };
}

function withCors(response, origin, preflight = false) {
  const headers = new Headers(response.headers);
  headers.delete('Set-Cookie');
  headers.delete('Access-Control-Allow-Credentials');
  headers.set('Cache-Control', 'private, no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.append('Vary', preflight ? 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers' : 'Origin');
  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin);
    if (!preflight) headers.set('Access-Control-Expose-Headers', 'Accept-Ranges, Content-Range, Retry-After, ' + homeViewHeader);
  }
  return new Response(response.body, { status: response.status, headers });
}

function preflightResponse(request, methods) {
  const requestedMethod = request.headers.get('Access-Control-Request-Method');
  const requestedHeaders = request.headers.get('Access-Control-Request-Headers');
  if (!methods.includes(requestedMethod) ||
      requestedHeaders && requestedHeaders.split(',').some(name => !allowedHeaders.includes(name.trim().toLowerCase()))) {
    return new Response(null, { status: 403 });
  }
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Methods': methods.join(', '),
      'Access-Control-Allow-Headers': allowedHeaders.join(', ')
    }
  });
}

function nativeRequest(request, address, path, token, nativeOrigin) {
  const headers = new Headers();
  for (const name of ['Content-Length', 'Content-Type', 'Range', 'CF-Connecting-IP']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (token) headers.set('Cookie', sessionName + '=' + token);
  if (request.method === 'POST' && nativeOrigin) headers.set('Origin', nativeOrigin);
  const url = new URL(path + address.search, address.origin);
  return new Request(url, {
    method: request.method,
    headers,
    body: request.method === 'POST' ? request.body : null,
    duplex: 'half',
    redirect: 'manual'
  });
}

function pagesResponse(response, address, path, method) {
  if (response.status < 300 || response.status >= 400) {
    const headers = new Headers(response.headers);
    headers.delete('Location');
    return new Response(response.body, { status: response.status, headers });
  }

  let target;
  try {
    const location = response.headers.get('Location');
    if (!location) return new Response(null, { status: 502 });
    target = new URL(location, address.origin);
  } catch {
    return new Response(null, { status: 502 });
  }
  if (target.origin !== address.origin || target.username || target.password) {
    return new Response(null, { status: 502 });
  }

  if (method === 'POST' && response.status === 303) {
    if (path === sessionPath && target.pathname.startsWith('/account/')) {
      const session = sessionCookie.exec(response.headers.get('Set-Cookie') || '')?.[1];
      return session ? Response.json({ session }) : new Response(null, { status: 502 });
    }
    if (path === logoutPath && target.pathname === '/login/') {
      return new Response(null, { status: 204 });
    }
    if (path === roomPath && target.pathname === roomPath) {
      return Response.json({ location: target.pathname + target.search + target.hash });
    }
  }
  if (target.pathname === '/login/') return new Response(null, { status: 401 });
  if (response.status === 308 && (method === 'GET' || method === 'HEAD') &&
      target.pathname === path + '/' && routesFor(target.pathname).methods.includes(method)) {
    return new Response(null, {
      status: 308,
      headers: { Location: pagesApiPrefix + target.pathname + target.search + target.hash }
    });
  }
  return new Response(null, { status: 502 });
}

export async function handlePagesApi(request, env, handle) {
  const address = new URL(request.url);
  const path = address.pathname.slice(pagesApiPrefix.length);
  const { media, methods } = routesFor(path);
  const origin = configuredOrigin(env.AF_PAGES_ORIGIN);
  if (!origin || request.headers.get('Origin') !== origin) {
    const status = media && (request.method === 'GET' || request.method === 'HEAD') ? 404 : 403;
    return withCors(new Response(null, { status }), null);
  }

  if (!methods.length) return withCors(new Response(null, { status: 404 }), origin);
  if (request.method === 'OPTIONS') return withCors(preflightResponse(request, methods), origin, true);
  if (!methods.includes(request.method)) {
    return withCors(new Response(null, { status: 405, headers: { Allow: [...methods, 'OPTIONS'].join(', ') } }), origin);
  }

  const token = /^Bearer ([a-f0-9]{64})$/i.exec(request.headers.get('Authorization') || '')?.[1].toLowerCase();
  if (path !== sessionPath && !token) {
    return withCors(new Response(null, { status: media ? 404 : 401 }), origin);
  }

  const nativePath = path === legacyMembershipPath ? benefitsPath : path;
  const response = await handle(nativeRequest(request, address, nativePath, token, env.AF_PUBLIC_ORIGIN), env, {
    requireSessionForMedia: true,
    homeViewInClient: true
  });
  return withCors(pagesResponse(response, address, path, request.method), origin);
}
