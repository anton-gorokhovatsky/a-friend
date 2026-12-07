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
const nav = masthead.querySelector('.member-nav');
const navLinks = Array.from(nav.querySelectorAll('a'));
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
let navigationRequest;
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
    ['#membership-plans-title', '#membership-current', '#benefits-partners'].includes(url.hash);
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

function showLogin(message = '', { keepSession = false } = {}) {
  navigationRequest?.abort();
  stopRender();
  clearLoginError();
  if (!keepSession) setSession('');
  content.replaceChildren();
  content.hidden = true;
  nav.hidden = true;
  signOut.hidden = true;
  login.hidden = false;
  document.title = 'Вход в A–Friend';
  announce(message);
  login.querySelector('h1').focus();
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
  if (element.classList.contains('guide-cover')) {
    const image = element.querySelector('img[width][height]');
    if (image) {
      const width = Number(image.getAttribute('width'));
      const height = Number(image.getAttribute('height'));
      element.style.setProperty('--cover-width', width + 'px');
      element.style.setProperty('--cover-ratio', String(width / height));
    }
  }
  return tag === 'a' ? protectLink(element, source.getAttribute('href')) : element;
}

function linksTo(route, region) {
  const within = region === 'masthead' ? masthead : content;
  return Array.from(within.querySelectorAll('a[data-route]')).filter(link => link.dataset.route === route);
}

function updateNavigation(path, section) {
  const current = navLinks.find(link => link.dataset.route === section) ||
    navLinks.find(link => link.dataset.route === path ||
      (link.dataset.route !== accountRoot && path.startsWith(link.dataset.route)));
  for (const link of navLinks) {
    if (link === current) link.setAttribute('aria-current', link.dataset.route === path ? 'page' : 'location');
    else link.removeAttribute('aria-current');
  }
  nav.hidden = false;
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
  const section = template.content.querySelector('.account-masthead nav a[aria-current]')?.getAttribute('href');
  stopRender();
  currentRender = new AbortController();
  content.parentElement.dataset.view = path === accountRoot ? 'home' : path.split('/')[2];
  content.replaceChildren(fragment);
  login.hidden = true;
  content.hidden = false;
  updateNavigation(path, section);
  signOut.hidden = false;
  const pageTitle = template.content.querySelector('title')?.textContent;
  document.title = pageTitle || heading.textContent + ' — A–Friend';
  announce('');
  loadImages(content, currentRender.signal);
  const returningTo = previous?.via && linksTo(previous.via, previous.region)[previous.index];
  const fragmentId = new URL(route, entry).hash.slice(1);
  const destination = fragmentId && content.querySelector('#' + fragmentId);
  const target = content.querySelector('[aria-invalid="true"]') || returningTo || destination || heading;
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

async function navigate(route, { push = false, previous, trigger, savedDraft = false } = {}) {
  if (!session) return;
  const remember = push && location.href !== place(route);
  const region = trigger && masthead.contains(trigger) ? 'masthead' : 'content';
  const index = remember && trigger ? linksTo(route, region).indexOf(trigger) : -1;
  const returnPoint = index < 0 ? null : { scrollY: window.scrollY, via: route, index, region };
  navigationRequest?.abort();
  const controller = new AbortController();
  navigationRequest = controller;
  content.setAttribute('aria-busy', 'true');
  try {
    const response = await request(route, { signal: controller.signal });
    if (controller.signal.aborted) return;
    if (response.status === 401) {
      showLogin('Войдите снова, чтобы открыть кабинет.');
    } else if (response.status === 404 && !savedDraft) {
      shellError('Страница не найдена', route);
    } else {
      if (!response.ok && response.status !== 403) throw new Error('Request failed');
      const html = await response.text();
      if (controller.signal.aborted) return;
      showCabinet(html, route, previous);
    }
    if (remember) {
      history.replaceState(returnPoint, '');
      history.pushState(null, '', place(route));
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
    const url = await fetchFile(button.dataset.file, controller.signal);
    if (!button.isConnected) return;
    const link = document.createElement('a');
    link.className = 'member-file';
    link.href = url;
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
