const entry = new URL('./', import.meta.url);
const server = new URL(document.querySelector('meta[name="af-api-origin"]').content);
const content = document.querySelector('#member-view');
const login = document.querySelector('.member-login');
const signIn = login.querySelector('form');
const status = document.querySelector('.member-status');
const nav = document.querySelector('.member-nav');
const signOut = document.querySelector('.member-signout');

const accountRoot = '/account/';
const sessionKey = 'a-friend.session';
const sessionPattern = /^[a-f0-9]{64}$/;
const allowedElements = new Set(
  'a article aside b blockquote br button caption dd details div dl dt em fieldset figcaption figure form h1 h2 h3 h4 h5 h6 header hr i img input label legend li nav ol p section small span strong sub summary sup table tbody td textarea th thead time tr ul video'.split(' ')
);
const formFields = new Set('date end format guests id q start'.split(' '));
const globalAttributes = new Set('class id lang role tabindex title'.split(' '));
const assetPattern = /^\/(?:account\/media\/|media\/|article-media\/)(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.[a-z0-9]+$/i;

let session = '';
let currentRender;
let observer;
const assetUrls = new Set();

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
    // When storage is disabled, the session is available for this page only.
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
  const benefitAnchor = url.pathname === '/account/benefits/' &&
    ['#membership-plans-title', '#membership-current'].includes(url.hash);
  return url.pathname + (query ? '?' + query : '') + (benefitAnchor || url.hash === '#request-status' ? url.hash : '');
}

function place(route) {
  return entry.href + (route === accountRoot ? '' : '#' + route.slice('/account'.length));
}

function requestedRoute() {
  if (location.hash.startsWith('#/')) return accountRoute('/account' + location.hash.slice(1)) || accountRoot;
  const path = location.pathname.slice(entry.pathname.length);
  if (path === 'about/') return '/account/benefits/';
  if (path === 'guides/saint-petersburg/') return '/account/guides/';
  return accountRoute(accountRoot + path) || accountRoot;
}

function announce(message, focus = false) {
  status.textContent = message;
  status.hidden = !message;
  if (message && focus) status.focus();
}

function request(path, { method = 'GET', body, signal, sessionToken = session } = {}) {
  const address = new URL('/pages-api' + path, server);
  return fetch(address, {
    method, body, signal, headers: sessionToken ? { Authorization: 'Bearer ' + sessionToken } : {},
    credentials: 'omit', cache: 'no-store', redirect: 'error'
  });
}

function stopRender() {
  currentRender?.abort();
  observer?.disconnect();
  for (const url of assetUrls) URL.revokeObjectURL(url);
  assetUrls.clear();
}

function showLogin(message = '', { keepSession = false } = {}) {
  stopRender();
  if (!keepSession) setSession('');
  content.replaceChildren();
  content.hidden = true;
  nav.hidden = true;
  signOut.hidden = true;
  login.hidden = false;
  document.title = 'Вход в A–Friend';
  announce(message, true);
  if (!message) login.querySelector('h1').focus();
}

function linkToAccount(element, route) {
  element.href = place(route);
  element.dataset.route = route;
}

function protectLink(element, href) {
  if (assetPattern.test(href)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'member-file';
    button.dataset.file = href;
    button.textContent = element.textContent;
    return button;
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
    markAsset(element, source.getAttribute('src'));
    if (tag === 'img') {
      element.alt = source.getAttribute('alt') || '';
      for (const key of ['width', 'height']) {
        const size = source.getAttribute(key);
        if (/^[1-9]\d{0,3}$/.test(size || '')) element.setAttribute(key, size);
      }
    } else {
      element.controls = true;
      element.playsInline = true;
      element.preload = 'none';
    }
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

function linksTo(route) {
  return Array.from(content.querySelectorAll('a[data-route]')).filter(link => link.dataset.route === route);
}

function showCabinet(html, route, previous) {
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
  content.parentElement.dataset.view = path === accountRoot ? 'home' : path.split('/')[2];
  content.replaceChildren(fragment);
  login.hidden = true;
  content.hidden = false;
  nav.hidden = false;
  signOut.hidden = false;
  for (const link of nav.querySelectorAll('a')) {
    const destination = link.dataset.route;
    const current = destination === accountRoot ? path === accountRoot : path.startsWith(destination);
    if (current) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
  const pageTitle = template.content.querySelector('title')?.textContent;
  document.title = path === accountRoot && pageTitle ? pageTitle : heading.textContent + ' — A–Friend';
  announce('');
  loadImages(content, currentRender.signal);
  const returningTo = previous?.via && linksTo(previous.via)[previous.index];
  const fragmentId = new URL(route, entry).hash.slice(1);
  const destination = fragmentId && content.querySelector('#' + fragmentId);
  const target = content.querySelector('[aria-invalid="true"]') || destination || returningTo || heading;
  if (!target.matches('input, textarea, button, a[href]')) target.tabIndex = -1;
  target.focus({ preventScroll: true });
  if (target === returningTo) window.scrollTo(0, previous.scrollY);
  else if (target === heading) window.scrollTo(0, 0);
  else if (target === destination && path === '/account/benefits/') {
    (target.closest('.membership-plans') || target).scrollIntoView({ block: 'start' });
  } else target.scrollIntoView({ block: 'nearest' });
}

async function fetchFile(path, signal) {
  const response = await request(path, { signal });
  if (!response.ok) throw new Error('File unavailable');
  const blob = await response.blob();
  if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
  const url = URL.createObjectURL(blob);
  assetUrls.add(url);
  return url;
}

function loadImages(root, signal) {
  observer = new IntersectionObserver(entries => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      fetchFile(target.dataset.memberAsset, signal).then(url => {
        if (!signal.aborted && target.isConnected) target.src = url;
      }).catch(() => {});
    }
  }, { rootMargin: '200px' });
  for (const element of root.querySelectorAll('[data-member-asset]')) observer.observe(element);
}

function shellError(message, route) {
  const panel = document.createElement('section');
  panel.className = 'library-page';
  const heading = document.createElement('h1');
  heading.textContent = message;
  heading.tabIndex = -1;
  const link = document.createElement('a');
  link.textContent = 'К материалам';
  linkToAccount(link, accountRoot);
  panel.append(heading, link);
  content.replaceChildren(panel);
  content.hidden = false;
  login.hidden = true;
  content.parentElement.dataset.view = '';
  document.title = message + ' — A–Friend';
  announce('');
  heading.focus();
  if (route !== accountRoot) nav.hidden = false;
  signOut.hidden = false;
}

async function navigate(route, { push = false, previous, trigger } = {}) {
  if (!session) return;
  if (push && location.href !== place(route)) {
    const index = trigger ? linksTo(route).indexOf(trigger) : -1;
    const returnPoint = index < 0 ? null : { scrollY: window.scrollY, via: route, index };
    history.replaceState(returnPoint, '');
    history.pushState(null, '', place(route));
  }
  stopRender();
  const controller = new AbortController();
  currentRender = controller;
  content.setAttribute('aria-busy', 'true');
  try {
    const response = await request(route, { signal: controller.signal });
    if (controller.signal.aborted) return;
    if (response.status === 401) return showLogin('Войдите снова, чтобы открыть материалы.');
    if (response.status === 404) return shellError('Страница не найдена', route);
    if (!response.ok && response.status !== 403) throw new Error('Request failed');
    const html = await response.text();
    if (!controller.signal.aborted) showCabinet(html, route, previous);
  } catch {
    if (controller.signal.aborted) return;
    if (content.hidden) {
      showLogin('Кабинет временно недоступен. Обновите страницу, чтобы повторить попытку.', { keepSession: true });
    } else {
      announce('Страница временно недоступна. Попробуйте открыть её снова.', true);
    }
  } finally {
    if (currentRender === controller) content.removeAttribute('aria-busy');
  }
}

async function openFile(button) {
  const controller = currentRender;
  button.disabled = true;
  const previous = button.textContent;
  button.textContent = 'Загрузка…';
  try {
    const url = await fetchFile(button.dataset.file, controller.signal);
    if (!button.isConnected) return;
    const link = document.createElement('a');
    link.href = url;
    link.textContent = previous;
    link.download = button.dataset.file.split('/').at(-1);
    button.replaceWith(link);
    link.focus({ preventScroll: true });
    link.click();
  } catch {
    if (!controller.signal.aborted) {
      button.disabled = false;
      button.textContent = previous;
      announce('Файл недоступен. Попробуйте загрузить его ещё раз.', true);
    }
  }
}

signIn.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = signIn.querySelector('button');
  submit.disabled = true;
  announce('Выполняется вход…');
  const fields = new URLSearchParams(new FormData(signIn));
  try {
    const response = await request('/session/', { method: 'POST', body: fields });
    if (response.status === 401) return announce('Проверьте логин и пароль.', true);
    if (response.status === 429) return announce('Слишком много попыток. Попробуйте через минуту.', true);
    if (!response.ok) throw new Error('Sign-in failed');
    const body = await response.json();
    if (typeof body.session !== 'string' || !sessionPattern.test(body.session)) throw new Error('Invalid session');
    setSession(body.session);
    signIn.reset();
    await navigate(requestedRoute());
  } catch {
    announce('Вход временно недоступен. Попробуйте ещё раз.', true);
  } finally {
    signIn.elements.password.value = '';
    submit.disabled = false;
  }
});

signOut.addEventListener('click', () => {
  const previous = session;
  history.replaceState(null, '', entry.href);
  showLogin();
  request('/logout/', { method: 'POST', sessionToken: previous }).catch(() => {});
});

document.addEventListener('click', event => {
  const trigger = event.target.closest('a[data-route], button[data-file]');
  if (!trigger || event.defaultPrevented || !session) return;
  if (trigger.dataset.file) {
    event.preventDefault();
    openFile(trigger);
    return;
  }
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button > 0) return;
  event.preventDefault();
  navigate(trigger.dataset.route, { push: true, trigger });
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
    if (response.status === 401) return showLogin('Войдите снова, чтобы сохранить запрос.');
    if (response.status === 422) {
      const html = await response.text();
      if (!controller.signal.aborted) showCabinet(html, form.dataset.form);
      return;
    }
    if (!response.ok) throw new Error('Request failed');
    const result = await response.json();
    const route = accountRoute(result.location);
    if (!route?.startsWith('/account/room/?')) throw new Error('Invalid draft destination');
    if (!controller.signal.aborted) await navigate(route, { push: true });
  } catch {
    if (!controller.signal.aborted) announce('Черновик не сохранился. Попробуйте ещё раз.', true);
  } finally {
    submit.disabled = false;
  }
});

document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  document.querySelector('#content').focus();
});
history.scrollRestoration = 'manual';
window.addEventListener('popstate', event => navigate(requestedRoute(), { previous: event.state }));
login.querySelector('h1').tabIndex = -1;
for (const control of signIn.elements) control.disabled = false;

session = savedSession();
if (session) {
  login.hidden = true;
  announce('Открываю кабинет…');
  navigate(requestedRoute());
}
