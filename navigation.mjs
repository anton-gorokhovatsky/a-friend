import { typesetText } from './typography.mjs';

export const benefitsPath = '/account/benefits/';
export const houseCalendarUrl = 'https://anton-gorokhovatsky.github.io/a-house/calendar/';
export const legacyMembershipPath = '/account/membership/';

export const comparisonPath = benefitsPath + '#membership-current';
export const plansPath = benefitsPath + '#membership-plans-title';

const destinations = {
  home: ['/account/', 'Главная'],
  guides: ['/account/guides/', 'Гиды'],
  news: ['/account/news/', 'A–News'],
  press: ['/account/press/', 'A–Press'],
  library: ['/account/library/', 'A–Library'],
  calendar: ['/account/calendar/', 'Афиша'],
  benefits: [benefitsPath, 'Привилегии'],
  curatorial: ['/account/curatorial/', 'A–Curatorial'],
  onAir: ['/account/on-air/', 'On Air'],
  school: ['/account/school/', 'A–School'],
  gallery: ['/account/gallery/', 'A–Gallery'],
  plans: [plansPath, 'Планы A–Friend на 2027 год'],
  comparison: [comparisonPath, 'A–Friend и A–Friend+'],
  about: ['/account/about/', 'О проекте'],
  search: ['/account/search/', 'Поиск']
};

const primary = ['home', 'guides', 'benefits', 'news', 'press', 'library', 'calendar'];
const compact = new Set(['guides', 'news', 'press', 'library']);
const subscription = new Set(['plans', 'comparison']);
const sections = [
  ['Читать', ['guides', 'news', 'press', 'library', 'curatorial']],
  ['События и записи', ['calendar', 'onAir', 'school', 'gallery']],
  ['Подписка', ['benefits', 'plans', 'comparison', 'about']]
];

export const cabinetNavigation = primary.map(key => destinations[key]);

function cabinetHref(route, base) {
  const relative = route.slice('/account/'.length);
  return base ? base + (relative ? '#/' + relative : '') : route;
}

export function renderCabinetNavigation({
  base = '', selected = '', showPlans = false, includeSearch = false, externalCalendar = false
} = {}) {
  const link = key => {
    const [route, label] = destinations[key];
    const href = cabinetHref(route, base);
    const clientRoute = base ? ` data-route="${route}"` : '';
    const current = selected === route ? ' aria-current="true"' : '';
    const calendar = key === 'calendar';
    const calendarMarker = calendar && base ? ' data-nav-calendar="friend"' : '';
    const internal = `<a href="${href}"${clientRoute}${current}${calendarMarker}><span>${typesetText(label)}</span></a>`;
    if (!calendar) return internal;
    const external = `<a href="${houseCalendarUrl}" data-nav-calendar="house" rel="noreferrer"${base ? ' hidden' : ''}>
      <span>Афиша на сайте <span class="external-link-ending">A–House${externalLinkMark}</span></span></a>`;
    return base ? internal + external : externalCalendar ? external : internal;
  };
  const groupLinks = keys => keys.map(key => {
    if (subscription.has(key) && !base && !showPlans) return '';
    const plans = subscription.has(key) && base ? ' data-nav-plan hidden' : '';
    return `<li${plans}>${link(key)}</li>`;
  }).join('');
  return `<ul class="cabinet-nav-rail" role="list">
    ${primary.map(key => `<li${compact.has(key) ? '' : ' class="cabinet-nav-wide"'}>${link(key)}</li>`).join('')}
    <li>
      <details class="cabinet-nav-disclosure">
        <summary>Все разделы</summary>
        <div class="cabinet-nav-panel">
          <div class="wrap cabinet-nav-panel-inner">
            <ul class="cabinet-nav-shortcuts" role="list">
              <li class="cabinet-nav-compact">${link('home')}</li>
              ${includeSearch ? `<li>${link('search')}</li>` : ''}
            </ul>
            <div class="cabinet-nav-groups">
              ${sections.map(([title, keys]) => `<section aria-label="${title}">
                <h2>${title}</h2>
                <ul role="list">${groupLinks(keys)}</ul>
              </section>`).join('')}
            </div>
          </div>
        </div>
      </details>
    </li>
  </ul>`;
}

export const externalLinkMark = '<span class="external-link-mark" aria-hidden="true"></span>';

export const cabinetAbout = {
  description: 'A–Friend — приложение A–House об архитектуре и дизайне.',
  link: 'О проекте A–House'
};

export function renderCabinetFooter({ base = '' } = {}) {
  const [about] = destinations.about;
  const clientRoute = base ? ` data-route="${about}"` : '';
  return `<footer class="footer wrap">
  <p class="cabinet-footer-description">${typesetText(cabinetAbout.description)}</p>
  <div class="cabinet-footer-links">
    <a class="cabinet-footer-about" href="${cabinetHref(about, base)}"${clientRoute}>${typesetText(cabinetAbout.link)}</a>
    <a href="https://anton-gorokhovatsky.github.io/a-house/">
      <span>Сайт <span class="external-link-ending">A–House${externalLinkMark}</span></span>
    </a>
  </div>
</footer>`;
}
