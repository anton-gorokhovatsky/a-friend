const entry = new URL('./', import.meta.url);
const server = new URL(document.querySelector('meta[name="af-api-origin"]').content);
const content = document.querySelector('#member-view');
const login = document.querySelector('.member-login');
const signIn = login.querySelector('form');
const loginError = document.createElement('p');
loginError.id = 'member-login-error';
loginError.className = 'access-error';
loginError.tabIndex = -1;
loginError.hidden = true;
signIn.querySelector('button').before(loginError);
const status = document.querySelector('.member-status');
const masthead = document.querySelector('.member-masthead');
const nav = document.querySelector('.member-nav');
const navLinks = Array.from(nav.querySelectorAll('a[data-route]'));
const calendarNavLinks = nav.querySelectorAll('[data-nav-calendar]');
const navDetails = nav.querySelector('.cabinet-nav-disclosure');
const navSummary = navDetails?.querySelector('summary');
const signOut = document.querySelector('.member-signout');

const footer = document.querySelector('.member-site > footer');

function sizeStickyRegions() {
  const pageStyle = document.documentElement.style;
  pageStyle.setProperty('--member-nav-height', nav.offsetHeight + 'px');
  pageStyle.setProperty('--member-footer-height', footer.offsetHeight + 'px');
}

const stickyRegionSizes = new ResizeObserver(sizeStickyRegions);
stickyRegionSizes.observe(nav);
stickyRegionSizes.observe(footer);

function fitNavigationPanel() {
  if (!navDetails?.open) return;
  const height = Math.max(0, innerHeight - nav.getBoundingClientRect().bottom);
  nav.style.setProperty('--cabinet-nav-panel-space', height + 'px');
}

navDetails?.addEventListener('toggle', fitNavigationPanel);
window.addEventListener('resize', fitNavigationPanel);
window.addEventListener('scroll', fitNavigationPanel, { passive: true });

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !navDetails?.open) return;
  event.preventDefault();
  navDetails.open = false;
  if (nav.contains(document.activeElement)) navSummary.focus({ preventScroll: true });
});

document.addEventListener('focusin', event => {
  if (navDetails?.open && !nav.contains(event.target)) navDetails.open = false;
});

document.addEventListener('click', event => {
  if (!navDetails?.open || navDetails.contains(event.target)) return;
  const restoreFocus = navDetails.contains(document.activeElement);
  navDetails.open = false;
  if (restoreFocus) navSummary.focus({ preventScroll: true });
});

const accountRoot = '/account/';
const comparisonRoute = '/account/benefits/#membership-current';
const sessionKey = 'a-friend.session';
const sessionPattern = /^[a-f0-9]{64}$/;
const sessionWorkerURL = new URL('session-worker.js', entry);
const sessionWorker = registerSessionWorker();
const allowedElements = new Set(
  'a article aside b blockquote br button caption dd details div dl dt em fieldset figcaption figure form h1 h2 h3 h4 h5 h6 header hr i img input label legend li nav ol p section small span strong sub summary sup table tbody td textarea th thead time tr ul video'.split(' ')
);
const formFields = new Set('date end format guests id q start'.split(' '));
const globalAttributes = new Set('class id lang role tabindex title'.split(' '));
const pressCoverPattern = /^https:\/\/anton-gorokhovatsky\.github\.io\/a-house\/media\/press\/[a-z0-9-]+-cover\.jpg$/i;
const assetPattern = /^\/(?:account\/media\/|media\/|article-media\/)(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.[a-z0-9]+$/i;

let session = '';
let sessionEndsDuringRestore;
let navigationRequest;
let cachedSessionCheck;
let currentRender;
let observer;
const assetUrls = new Set();
const guideDownloads = new WeakMap();

function registerSessionWorker() {
  if (!navigator.serviceWorker || !globalThis.crypto?.subtle || window !== window.top) return null;
  navigator.serviceWorker.addEventListener('message', handleSessionWorkerMessage);
  return navigator.serviceWorker.register(sessionWorkerURL, { updateViaCache: 'none' })
    .then(() => navigator.serviceWorker.ready)
    .then(registration => registration.scope === entry.href &&
      registration.active?.scriptURL === sessionWorkerURL.href ? registration.active : null)
    .catch(() => null);
}

function savedSession() {
  try {
    const token = sessionStorage.getItem(sessionKey);
    return sessionPattern.test(token ?? '') ? token : '';
  } catch {
    return '';
  }
}

function setSession(token) {
  session = token;
  try {
    if (token) sessionStorage.setItem(sessionKey, token);
    else sessionStorage.removeItem(sessionKey);
  } catch {
    // Keep using the session in this document when storage is disabled.
  }
}

function accountRoute(value) {
  if (!value?.startsWith('/account/')) return null;
  const url = new URL(value, entry);
  if (url.origin !== entry.origin || !/^\/account\/(?:[a-z0-9-]+\/)*$/.test(url.pathname)) return null;
  const parameters = new URLSearchParams();
  if (url.pathname === '/account/search/' && url.searchParams.has('q')) {
    parameters.set('q', url.searchParams.get('q').slice(0, 80));
  }
  if (url.pathname === '/account/room/' && /^[0-9a-f-]{36}$/.test(url.searchParams.get('request') || '')) {
    parameters.set('request', url.searchParams.get('request'));
  }
  const query = parameters.toString();
  if (url.pathname === '/account/membership/') return comparisonRoute;
  const benefitAnchor = url.pathname === '/account/benefits/' &&
    ['#membership-current', '#membership-plans-title', '#benefits-partners'].includes(url.hash);
  const pressAnchor = url.pathname === '/account/press/' && url.hash === '#press-articles-title';
  const keepAnchor = benefitAnchor || pressAnchor || url.hash === '#request-status';
  return url.pathname + (query ? '?' + query : '') + (keepAnchor ? url.hash : '');
}

function place(route) {
  return entry.href + (route === accountRoot ? '' : '#' + route.slice('/account'.length));
}

function requestedRoute() {
  if (location.hash.startsWith('#/')) return accountRoute('/account' + location.hash.slice(1)) || accountRoot;
  const path = location.pathname.slice(entry.pathname.length);
  if (path === 'about/') return '/account/benefits/';
  if (path === 'guides/saint-petersburg/') return '/account/guides/';
  return accountRoute(accountRoot + path + location.hash) || accountRoot;
}

function announce(message, focus = false) {
  status.textContent = message;
  status.hidden = !message;
  if (message && focus) status.focus();
}

function request(path, { method = 'GET', body, signal, sessionToken = session } = {}) {
  const address = new URL('/pages-api' + path, server);
  if (path === accountRoot && document.querySelector('meta[name="af-home-layout"]')?.content === 'overview') {
    address.searchParams.set('layout', 'overview');
  }
  return fetch(address, {
    method, body, signal, headers: sessionToken ? { Authorization: 'Bearer ' + sessionToken } : {},
    credentials: 'omit', cache: 'no-store', redirect: 'error'
  });
}

async function sessionFingerprint(token) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

function handleSessionWorkerMessage({ source, data, ports }) {
  if (source?.scriptURL !== sessionWorkerURL.href) return;
  if (data?.type === 'offer-session' && ports.length === 1) {
    const [port] = ports;
    port.postMessage(session);
    port.close();
  } else if (data?.type === 'session-ended' && typeof data.fingerprint === 'string' &&
             sessionPattern.test(data.fingerprint)) {
    sessionEndsDuringRestore?.add(data.fingerprint);
    if (!session) return;
    const previous = session;
    sessionFingerprint(previous).then(fingerprint => {
      if (session === previous && fingerprint === data.fingerprint) showLogin('Войдите снова, чтобы открыть кабинет.');
    }).catch(() => {});
  }
}

function receiveOnPort(port, timeout) {
  return new Promise(resolve => {
    const timer = setTimeout(finish, timeout);
    function finish(event) {
      clearTimeout(timer);
      port.close();
      resolve(event);
    }
    port.onmessage = finish;
  });
}

async function connectToSessionTabs() {
  let timer;
  try {
    const deadline = new Promise(resolve => { timer = setTimeout(resolve, 1500); });
    const worker = await Promise.race([sessionWorker, deadline]);
    if (!worker) return [];
    const pair = new MessageChannel();
    const response = receiveOnPort(pair.port1, 600);
    worker.postMessage({ type: 'connect-session' }, [pair.port2]);
    return (await response)?.ports || [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function findSharedSession(ended) {
  const ports = await connectToSessionTabs();
  const replies = await Promise.all(ports.map(port => receiveOnPort(port, 600)));
  const tokens = new Set(replies.map(event => event?.data)
    .filter(token => typeof token === 'string' && sessionPattern.test(token)));
  if (!tokens.size) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const checked = await Promise.all(Array.from(tokens, async token => {
      const fingerprint = await sessionFingerprint(token);
      if (ended.has(fingerprint)) return null;
      const response = await request(accountRoot, { method: 'HEAD', sessionToken: token, signal: controller.signal });
      if (response.status === 401 || ended.has(fingerprint)) return null;
      if (!response.ok) throw new Error('Session could not be checked');
      return { token, fingerprint };
    }));
    const active = checked.filter(candidate => candidate && !ended.has(candidate.fingerprint));
    return active.length === 1 ? active[0] : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

function clearLoginError() {
  loginError.textContent = '';
  loginError.hidden = true;
  signIn.elements.password.removeAttribute('aria-describedby');
}

function reportLoginError(message, checkCredentials = false) {
  announce('');
  loginError.textContent = message;
  loginError.hidden = false;
  if (checkCredentials) {
    const password = signIn.elements.password;
    password.setAttribute('aria-describedby', loginError.id);
    password.focus();
  } else loginError.focus();
}

function stopRender() {
  currentRender?.abort();
  currentRender = undefined;
  observer?.disconnect();
  for (const url of assetUrls) URL.revokeObjectURL(url);
  assetUrls.clear();
}

function showLogin(message = '') {
  navigationRequest?.abort();
  stopCachedSessionCheck();
  stopRender();
  clearLoginError();
  setSession('');
  content.replaceChildren();
  content.hidden = true;
  content.style.removeProperty('visibility');
  if (navDetails) navDetails.open = false;
  nav.hidden = true;
  signOut.hidden = true;
  login.hidden = false;
  document.title = 'Вход в A–Friend';
  announce(message);
  login.querySelector('h1').focus();
}

function endLocalSession(message) {
  const previous = session;
  showLogin(message);
  if (sessionWorker && previous) {
    Promise.all([sessionWorker, sessionFingerprint(previous)]).then(([worker, fingerprint]) => {
      worker?.postMessage({ type: 'end-session', fingerprint });
    }).catch(() => {});
  }
}

function stopCachedSessionCheck() {
  cachedSessionCheck?.abort();
  cachedSessionCheck = undefined;
}

async function checkCachedSession() {
  const previous = session;
  const controller = new AbortController();
  cachedSessionCheck = controller;
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await request(accountRoot, { method: 'HEAD', sessionToken: previous, signal: controller.signal });
    if (cachedSessionCheck !== controller || session !== previous) return;
    if (response.status === 401) {
      endLocalSession('Войдите снова, чтобы открыть кабинет.');
    } else if (response.ok) {
      content.style.removeProperty('visibility');
      const previous = history.state;
      const link = previous?.external ? navigationReturn(previous) : null;
      if (link) {
        link.focus({ preventScroll: true });
        restoreReturnScroll(link, previous);
      }
    } else {
      throw new Error('Session could not be checked');
    }
  } catch {
    if (cachedSessionCheck === controller && session === previous && content.style.visibility === 'hidden') {
      shellError('Не удалось проверить вход', requestedRoute(), 'Повторить проверку');
    }
  } finally {
    clearTimeout(timer);
    if (cachedSessionCheck === controller) cachedSessionCheck = undefined;
  }
}

function linkToAccount(element, route) {
  element.href = place(route);
  element.dataset.route = route;
}

function protectLink(element, href) {
  if (assetPattern.test(href)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = element.classList.contains('guide-download') ? 'member-file guide-download' : 'member-file';
    button.dataset.file = href;
    button.textContent = element.textContent;
    const message = document.createElement('span');
    message.className = 'member-file-status';
    message.setAttribute('role', 'status');
    const fragment = document.createDocumentFragment();
    fragment.append(button, message);
    return fragment;
  }
  const route = accountRoute(href);
  if (route) {
    linkToAccount(element, route);
  } else if (href?.startsWith('#') && /^#[\w-]+$/.test(href)) {
    element.setAttribute('href', href);
  } else if (/^(https:\/\/|mailto:|tel:)/i.test(href || '')) {
    element.href = href;
    element.rel = 'noreferrer';
  }
  return element;
}

function markAsset(element, source) {
  if (assetPattern.test(source || '')) element.dataset.memberAsset = source;
}

function copyNode(source) {
  if (source.nodeType === Node.TEXT_NODE) return document.createTextNode(source.data);
  const tag = source.localName;
  if (!allowedElements.has(tag)) return null;

  if (tag === 'input' || tag === 'textarea') {
    if (!formFields.has(source.getAttribute('name'))) return null;
  }
  const element = document.createElement(tag);
  for (const attr of source.attributes) {
    if (globalAttributes.has(attr.name) || /^aria-[a-z-]+$/.test(attr.name)) element.setAttribute(attr.name, attr.value);
  }
  if (tag === 'img' || tag === 'video') {
    const src = source.getAttribute('src');
    if (tag === 'img' && pressCoverPattern.test(src || '')) {
      element.loading = 'lazy';
      element.decoding = 'async';
      element.src = src;
    } else {
      markAsset(element, src);
    }
    for (const key of ['width', 'height']) {
      const size = source.getAttribute(key);
      if (/^[1-9]\d{0,3}$/.test(size || '')) element.setAttribute(key, size);
    }
    if (tag === 'img') {
      element.alt = source.getAttribute('alt') || '';
      if (element.width && element.height) {
        element.style.setProperty('--image-width', element.width + 'px');
        element.style.setProperty('--image-ratio', String(element.width / element.height));
      }
    } else {
      element.controls = true;
      element.playsInline = true;
      element.preload = 'none';
      if (element.width && element.height) {
        element.style.setProperty('--video-width', element.width + 'px');
        element.style.setProperty('--video-ratio', String(element.width / element.height));
      }
    }
  }
  if (tag === 'details') element.open = source.hasAttribute('open');
  if (tag === 'section' && element.classList.contains('guide-reader')) {
    const openingPage = source.getAttribute('data-opening-page');
    if (/^[1-9]\d{0,2}$/.test(openingPage || '')) element.dataset.openingPage = openingPage;
  }
  if (tag === 'form') {
    const route = source.getAttribute('action');
    if (!['/account/room/', '/account/search/'].includes(route)) return null;
    element.dataset.form = route;
    element.method = route === '/account/search/' ? 'get' : 'post';
  }
  if (tag === 'input' || tag === 'textarea' || tag === 'label' || tag === 'time') {
    for (const name of ['type', 'name', 'value', 'min', 'max', 'step', 'inputmode', 'required', 'maxlength', 'rows', 'for', 'datetime', 'placeholder']) {
      if (source.hasAttribute(name)) element.setAttribute(name, source.getAttribute(name));
    }
  }
  if (tag === 'button') element.type = source.type === 'submit' ? 'submit' : 'button';
  for (const child of source.childNodes) {
    const node = copyNode(child);
    if (node) element.append(node);
  }
  return tag === 'a' ? protectLink(element, source.getAttribute('href')) : element;
}

function linksTo(route, region) {
  const regions = region === 'masthead' ? [masthead, nav] : region === 'footer' ? [footer] : [content];
  return regions.flatMap(element => Array.from(element.querySelectorAll('a[href]')))
    .filter(link => (link.dataset.route || link.href) === route);
}

function returnPointFor(link, route) {
  let region = 'content';
  if (masthead.contains(link) || nav.contains(link)) region = 'masthead';
  else if (footer.contains(link)) region = 'footer';
  const index = linksTo(route, region).indexOf(link);
  return index < 0 ? null : { scrollY: window.scrollY, via: route, index, region };
}

function restoreReturnScroll(link, previous) {
  window.scrollTo(0, previous.scrollY);
  if (previous.external) link.scrollIntoView({ block: 'nearest' });
}

function updateNavigation(path, sourceNav) {
  const externalCalendar = Boolean(sourceNav?.querySelector('[data-nav-calendar="house"]'));
  for (const link of calendarNavLinks) {
    link.hidden = (link.dataset.navCalendar === 'house') !== externalCalendar;
  }
  const section = sourceNav?.querySelector('a[aria-current]')?.getAttribute('href');
  const current = navLinks.find(link => link.dataset.route === section) ||
    navLinks.find(link => link.dataset.route === path ||
      (link.dataset.route !== accountRoot && path.startsWith(link.dataset.route)));
  for (const link of navLinks) {
    if (!link.hidden && link.dataset.route === current?.dataset.route) {
      link.setAttribute('aria-current', link.dataset.route === path ? 'page' : 'location');
    } else link.removeAttribute('aria-current');
  }
  const offered = new Set(Array.from(sourceNav?.querySelectorAll('a[href]') ?? [], link => link.getAttribute('href')));
  for (const item of nav.querySelectorAll('[data-nav-plan]')) {
    item.hidden = !offered.has(item.querySelector('a').dataset.route);
  }
  nav.hidden = false;
  sizeStickyRegions();
}

function navigationReturn(previous) {
  if (navDetails) navDetails.open = false;
  if (!previous?.via) return;
  const matching = linksTo(previous.via, previous.region);
  let link = matching[previous.index];
  if (link && navDetails?.contains(link)) {
    navDetails.open = true;
  } else if (link && !link.getClientRects().length) {
    const insideMenu = matching.find(item => navDetails?.contains(item));
    if (insideMenu) {
      navDetails.open = true;
      link = insideMenu;
    }
  }
  if (navDetails?.open) fitNavigationPanel();
  return link?.getClientRects().length ? link : undefined;
}

function showCabinet(html, route, previous, showHeadingFocus = false) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const main = template.content.querySelector('main');
  if (!main?.querySelector('h1')) throw new Error('Cabinet page missing');
  const fragment = document.createDocumentFragment();
  for (const source of main.childNodes) {
    const node = copyNode(source);
    if (node) fragment.append(node);
  }
  const heading = fragment.querySelector('h1');
  if (!heading) throw new Error('Cabinet heading missing');
  const path = new URL(route, entry).pathname;
  const sourceNav = template.content.querySelector('.account-masthead nav');
  stopCachedSessionCheck();
  stopRender();
  currentRender = new AbortController();
  content.parentElement.dataset.view = path === accountRoot ? 'home' : path.split('/')[2];
  content.replaceChildren(fragment);
  content.style.removeProperty('visibility');
  login.hidden = true;
  content.hidden = false;
  updateNavigation(path, sourceNav);
  signOut.hidden = false;
  const pageTitle = template.content.querySelector('title')?.textContent;
  document.title = pageTitle || heading.textContent + ' — A–Friend';
  announce('');
  loadImages(content, currentRender.signal);
  if (path.startsWith('/account/guides/')) loadGuide(content, currentRender.signal);
  const returningTo = navigationReturn(previous);
  const fragmentId = new URL(route, entry).hash.slice(1);
  const destination = fragmentId && content.querySelector('#' + fragmentId);
  const target = content.querySelector('[aria-invalid="true"]') || returningTo || destination || heading;
  if (!target.matches('input, textarea, button, a[href]')) target.tabIndex = -1;
  if (target === heading && !showHeadingFocus) heading.classList.add('route-heading');
  target.focus({ preventScroll: true });
  if (target === returningTo) restoreReturnScroll(target, previous);
  else if (target === heading) window.scrollTo(0, 0);
  else if (target === destination && path === '/account/benefits/') {
    (target.closest('.membership-plans') || target).scrollIntoView({ block: 'start' });
  } else if (target === destination) target.scrollIntoView({ block: 'start' });
  else target.scrollIntoView({ block: 'nearest' });
}

async function fetchBlob(path, signal) {
  const response = await request(path, { signal });
  if (!response.ok) throw new Error('File unavailable');
  const blob = await response.blob();
  if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
  return blob;
}

function registerFile(blob) {
  const url = URL.createObjectURL(blob);
  assetUrls.add(url);
  return url;
}

async function loadGuide(root, signal) {
  const reader = root.querySelector('.guide-reader');
  const download = root.querySelector('button.guide-download[data-file]');
  if (!reader || !download || !/\.pdf$/i.test(download.dataset.file)) return;
  let loadingDocument;
  const loadDocument = () => {
    loadingDocument ??= fetchBlob(download.dataset.file, signal).catch(error => {
      loadingDocument = undefined;
      throw error;
    });
    return loadingDocument;
  };
  guideDownloads.set(download, loadDocument);
  reader.textContent = 'Загружаем путеводитель…';
  try {
    const { mountGuideReader } = await import('./guide-reader.js');
    if (!signal.aborted) {
      await mountGuideReader(reader, { loadDocument, signal, openingPage: Number(reader.dataset.openingPage) });
    }
  } catch {
    if (!signal.aborted) {
      const message = document.createElement('p');
      message.setAttribute('role', 'status');
      message.textContent = 'Просмотр недоступен. Путеводитель можно скачать.';
      reader.replaceChildren(message);
    }
  }
}

function loadImages(root, signal) {
  observer = new IntersectionObserver(entries => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      fetchBlob(target.dataset.memberAsset, signal).then(blob => {
        if (!signal.aborted && target.isConnected) target.src = registerFile(blob);
      }).catch(() => {});
    }
  }, { rootMargin: '200px' });
  for (const element of root.querySelectorAll('[data-member-asset]')) observer.observe(element);
}

function shellError(message, route, retryLabel) {
  stopRender();
  const panel = document.createElement('section');
  panel.className = 'library-page';
  const header = document.createElement('header');
  header.className = 'library-heading';
  const heading = document.createElement('h1');
  heading.textContent = message;
  heading.tabIndex = -1;
  header.append(heading);
  const actions = document.createElement('ul');
  actions.className = 'issue-end library-actions';
  actions.setAttribute('role', 'list');
  const links = retryLabel ? [[route, retryLabel], [accountRoot, 'На главную']] : [[accountRoot, 'На главную']];
  for (const [destination, label] of links) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.textContent = label;
    linkToAccount(link, destination);
    item.append(link);
    actions.append(item);
  }
  panel.append(header, actions);
  content.replaceChildren(panel);
  content.style.removeProperty('visibility');
  content.hidden = false;
  login.hidden = true;
  content.parentElement.dataset.view = '';
  document.title = message + ' — A–Friend';
  announce('');
  updateNavigation(new URL(route, entry).pathname);
  signOut.hidden = false;
  heading.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function acknowledgeHomeView(viewedAt) {
  const { signal } = currentRender;
  const token = session;
  let sent = false;
  function whenVisible() {
    if (document.visibilityState !== 'visible') return;
    requestAnimationFrame(() => {
      if (sent || signal.aborted || session !== token || document.visibilityState !== 'visible' ||
          content.hidden || content.style.visibility === 'hidden') return;
      sent = true;
      document.removeEventListener('visibilitychange', whenVisible);
      request('/account/home-view/', {
        method: 'POST', body: new URLSearchParams({ viewedAt }), signal, sessionToken: token
      }).catch(() => {});
    });
  }
  document.addEventListener('visibilitychange', whenVisible, { signal });
  whenVisible();
}

async function navigate(route, { push = false, previous, trigger, savedDraft = false, showHeadingFocus = false } = {}) {
  if (!session) return;
  const remember = push && location.href !== place(route);
  const returnPoint = remember && trigger ? returnPointFor(trigger, route) : null;
  navigationRequest?.abort();
  const controller = new AbortController();
  navigationRequest = controller;
  content.setAttribute('aria-busy', 'true');
  try {
    const response = await request(route, { signal: controller.signal });
    if (controller.signal.aborted) return;
    if (response.status === 401) {
      endLocalSession('Войдите снова, чтобы открыть кабинет.');
    } else if (response.status === 404 && !savedDraft) {
      shellError('Страница не найдена', route);
    } else {
      if (!response.ok && response.status !== 403) throw new Error('Request failed');
      const html = await response.text();
      if (controller.signal.aborted) return;
      showCabinet(html, route, previous, showHeadingFocus);
      const viewedAt = response.headers.get('X-A-Friend-Home-At');
      if (route === accountRoot && response.ok && viewedAt) acknowledgeHomeView(viewedAt);
    }
    if (remember) {
      history.replaceState(returnPoint, '');
      history.pushState(null, '', place(route));
    } else if (route === comparisonRoute && location.href !== place(route)) {
      history.replaceState(history.state, '', place(route));
    }
  } catch {
    if (controller.signal.aborted) return;
    if (savedDraft) shellError('Черновик сохранён', route, 'Открыть черновик');
    else if (!push) shellError('Страница временно недоступна', route, 'Повторить загрузку');
    else announce('Страница временно недоступна. Попробуйте открыть её снова.');
  } finally {
    if (navigationRequest === controller) {
      navigationRequest = undefined;
      content.removeAttribute('aria-busy');
    }
  }
}

async function openFile(button) {
  if (button.getAttribute('aria-disabled') === 'true') return;
  const controller = currentRender;
  const message = button.nextElementSibling;
  button.setAttribute('aria-disabled', 'true');
  message.textContent = 'Загружаем файл…';
  try {
    const loadDocument = guideDownloads.get(button);
    const blob = await (loadDocument ? loadDocument() : fetchBlob(button.dataset.file, controller.signal));
    if (controller.signal.aborted || !button.isConnected) return;
    const link = document.createElement('a');
    link.className = button.className;
    link.href = registerFile(blob);
    link.textContent = button.textContent;
    link.download = button.dataset.file.split('/').at(-1);
    const keepFocus = document.activeElement === button;
    button.replaceWith(link);
    message.textContent = '';
    if (keepFocus) link.focus({ preventScroll: true });
    link.click();
  } catch {
    if (!controller.signal.aborted) {
      button.removeAttribute('aria-disabled');
      message.textContent = 'Файл не загрузился. Повторите попытку.';
    }
  }
}

signIn.addEventListener('input', clearLoginError);
signIn.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = signIn.querySelector('button');
  submit.disabled = true;
  clearLoginError();
  announce('Выполняется вход…');
  const fields = new URLSearchParams(new FormData(signIn));
  try {
    const response = await request('/session/', { method: 'POST', body: fields });
    if (response.status === 401) return reportLoginError('Проверьте логин и пароль.', true);
    if (response.status === 429) return reportLoginError('Слишком много попыток. Попробуйте через минуту.');
    if (!response.ok) throw new Error('Sign-in failed');
    const body = await response.json();
    if (typeof body.session !== 'string' || !sessionPattern.test(body.session)) throw new Error('Invalid session');
    setSession(body.session);
    signIn.reset();
    await navigate(requestedRoute());
  } catch {
    reportLoginError('Вход временно недоступен. Попробуйте ещё раз.');
  } finally {
    signIn.elements.password.value = '';
    submit.disabled = false;
  }
});

signOut.addEventListener('click', () => {
  const previous = session;
  history.replaceState(null, '', entry.href);
  endLocalSession();
  request('/logout/', { method: 'POST', sessionToken: previous }).catch(() => {});
});

document.addEventListener('click', event => {
  const trigger = event.target.closest('a[href], button[data-file]');
  if (!trigger || event.defaultPrevented || !session) return;
  if (trigger.dataset.file) {
    event.preventDefault();
    openFile(trigger);
    return;
  }
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button > 0) return;
  if (!trigger.dataset.route) {
    if (/^https:\/\//i.test(trigger.getAttribute('href')) && !trigger.hasAttribute('download') &&
        (!trigger.target || trigger.target === '_self')) {
      const previous = returnPointFor(trigger, trigger.href);
      if (previous) history.replaceState({ ...previous, external: true }, '');
    }
    return;
  }
  event.preventDefault();
  navigate(trigger.dataset.route, { push: true, trigger, showHeadingFocus: event.detail === 0 });
});

content.addEventListener('submit', async event => {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  event.preventDefault();
  const fields = new URLSearchParams(new FormData(form));
  if (form.dataset.form === '/account/search/') {
    navigate(accountRoute('/account/search/?' + fields), { push: true });
    return;
  }
  const submit = form.querySelector('button[type="submit"]');
  const controller = currentRender;
  submit.disabled = true;
  try {
    const response = await request(form.dataset.form, { method: 'POST', body: fields, signal: controller.signal });
    if (controller.signal.aborted) return;
    if (response.status === 401) return endLocalSession('Войдите снова, чтобы сохранить запрос.');
    if (response.status === 422) {
      const html = await response.text();
      if (!controller.signal.aborted && !navigationRequest) showCabinet(html, form.dataset.form);
      return;
    }
    if (!response.ok) throw new Error('Request failed');
    const result = await response.json();
    const route = accountRoute(result.location);
    if (!route?.startsWith('/account/room/?')) throw new Error('Invalid draft destination');
    if (!controller.signal.aborted && !navigationRequest) {
      history.pushState(null, '', place(route));
      await navigate(route, { savedDraft: true });
    }
  } catch {
    if (!controller.signal.aborted) announce('Черновик не сохранился. Попробуйте ещё раз.', true);
  } finally {
    submit.disabled = false;
  }
});

document.querySelector('.skip').addEventListener('click', event => {
  const heading = (content.hidden ? login : content).querySelector('h1');
  if (!heading) return;
  event.preventDefault();
  heading.tabIndex = -1;
  heading.classList.remove('route-heading');
  heading.focus({ preventScroll: true });
  heading.scrollIntoView({ block: 'start' });
});
history.scrollRestoration = 'manual';
window.addEventListener('popstate', event => navigate(requestedRoute(), { previous: event.state }));
window.addEventListener('pagehide', event => {
  stopCachedSessionCheck();
  if (event.persisted && session && !content.hidden) {
    navigationRequest?.abort();
    content.style.visibility = 'hidden';
  }
});
window.addEventListener('pageshow', event => {
  if (event.persisted && session && content.style.visibility === 'hidden') checkCachedSession();
});
login.querySelector('h1').tabIndex = -1;
for (const control of signIn.elements) control.disabled = false;

async function restoreCabinet() {
  let token = savedSession();
  if (!token && !sessionWorker) return;
  login.hidden = true;
  announce('Открываю кабинет…');
  if (!token) {
    const ended = sessionEndsDuringRestore = new Set();
    const shared = await findSharedSession(ended);
    sessionEndsDuringRestore = undefined;
    if (shared && !ended.has(shared.fingerprint)) token = shared.token;
  }
  if (token) {
    setSession(token);
    const fromHistory = performance.getEntriesByType('navigation')[0]?.type === 'back_forward';
    const previous = fromHistory && history.state?.external ? history.state : undefined;
    navigate(requestedRoute(), { previous });
  } else {
    showLogin();
  }
}

restoreCabinet();
