import { benefitsPath, cabinetAbout, cabinetNavigation, comparisonPath, externalLinkMark, houseCalendarUrl, legacyMembershipPath, plansPath, renderCabinetFooter, renderCabinetNavigation } from './navigation.mjs';
import { typesetText } from './typography.mjs';
import { entriesFor } from './catalog.mjs';
import { canShowHomeEntry, homeUpdates } from './home-updates.mjs';
import { roomDateMinimum, roomPath } from './room-form.mjs';

const escape = text => String(text).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const paragraphs = texts => texts.map(text => `<p>${escape(text)}</p>`).join('\n');

const clubUrl = 'https://ahouseproject.com/club';
const houseCalendarLabel = `Календарь событий <span class="external-link-ending">A–House${externalLinkMark}</span>`;

function picture(photo, { eager = false, thumbnail = false } = {}) {
  const src = photo.src || '/media/' + photo.file;
  return `<img src="${escape(src)}" width="${photo.width}" height="${photo.height}"
    alt="${thumbnail ? '' : escape(photo.alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
}

function figure(photo, options) {
  const caption = photo.caption || photo.credit;
  return `<figure>${picture(photo, options)}${caption ? `<figcaption>${escape(caption)}</figcaption>` : ''}</figure>`;
}

function page(title, selected, body, { profile, library, now } = {}) {
  const calendar = library?.librarySections.find(section => section.id === 'calendar');
  const externalCalendar = profile && library && (!calendar ||
    !upcomingCalendarItems(calendar, entriesFor(calendar, profile), now).length);
  const nav = profile ? renderCabinetNavigation({
    selected, showPlans: profile.group === 'friend', includeSearch: true, externalCalendar
  }) : '';
  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>${escape(title)} — A–Friend</title>
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="/styles.css">
</head>
<body>
  <a class="skip" href="#content">К содержанию</a>
  <header class="masthead wrap${profile ? ' account-masthead' : ''}">
    <a class="wordmark" href="${profile ? '/account/' : '/'}">A–Friend</a>
    ${profile ? `<a class="account-profile-link" href="/account/profile/"${selected === '/account/profile/' ? ' aria-current="page"' : ''}>Профиль</a>` : ''}
    ${nav ? `<nav class="cabinet-navigation" aria-label="Разделы A–Friend">${nav}</nav>` : ''}
  </header>
  <main class="wrap" id="content" tabindex="-1">${profile ? typesetText(body) : body}</main>
  ${renderCabinetFooter()}
</body>
</html>`;
}

function readableDocuments(item, profile, library) {
  return (item.documents || []).filter(file => !file.asset || library.participantMediaAllowed(file.asset, profile));
}

const documentUrl = file => file.asset ? '/account/media/' + file.asset : '/media/' + file.path;

function documentLinks(item, profile, library, label) {
  const documents = readableDocuments(item, profile, library);
  if (!documents.length) return '';
  return `<ul class="sources" aria-label="Издание" role="list">
    ${documents.map(file => `<li><a href="${escape(documentUrl(file))}">${escape(label || file.label)} · PDF</a></li>`).join('')}
  </ul>`;
}

function readGuide(item, profile, library) {
  const guide = item.guide;
  const back = '/account/guides/';
  const [original, ...additional] = readableDocuments(item, profile, library);
  return page(item.title, back, `
  <article class="guide-detail">
    <a class="guide-back" href="${back}">Все путеводители</a>
    <header class="guide-header">
      <h1>${escape(item.title)}</h1>
      ${item.summary ? `<p class="intro">${escape(item.summary)}</p>` : ''}
      ${original ? `<div class="guide-edition">
        <p class="note">${escape(['Полный путеводитель', itemMetadata(item)].filter(Boolean).join(' · '))}</p>
        <a class="guide-download" href="${escape(documentUrl(original))}" download>Скачать PDF</a>
      </div>` : ''}
    </header>
    ${guide ? `<details class="guide-excerpt"${original ? '' : ' open'}>
      <summary>${escape(guide.city)} · фрагмент статьи</summary>
      <div class="guide-body">
        <p>${escape(guide.summary)}</p>
        <p class="note guide-credit">${escape(guide.credit)}</p>
        ${guide.places.map(place => `<section>
          <h2>${escape(place.title)}</h2>
          <p>${escape(place.text)}</p>
        </section>`).join('\n')}
        <p class="issue-end"><a href="${escape(guide.source)}">Читать статью на сайте A–News</a></p>
      </div>
    </details>` : ''}
    ${original ? `<section class="guide-reader" aria-label="Просмотр PDF"${item.openingPage ? ` data-opening-page="${escape(item.openingPage)}"` : ''}></section>` : ''}
    ${additional.length ? documentLinks({ documents: additional }, profile, library) : ''}
  </article>`, { profile, library });
}

export function login(next, { username = '', message = '' } = {}) {
  return page('Вход в A–Friend', '/login/', `
  <div class="access-layout">
    <header>
      <h1>Вход в A–Friend</h1>
    </header>
    <form class="sign-in" action="/session/" method="post" aria-label="Вход">
      <input type="hidden" name="next" value="${escape(next)}">
      ${message ? `<p class="access-error" role="alert" tabindex="-1" autofocus>${escape(message)}</p>` : ''}
      <label class="sign-in-field">
        <span>Логин</span>
        <input name="username" value="${escape(username)}" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="48" required>
      </label>
      <label class="sign-in-field">
        <span>Пароль</span>
        <input type="password" name="password" autocomplete="current-password" maxlength="256" required>
      </label>
      <button class="action" type="submit">Войти</button>
    </form>
  </div>`);
}

export function accessDenied(profile, library) {
  return page('Доступ к материалу', '', `
  <header class="simple-header account-message">
    <h1>Доступ к материалу</h1>
    <p class="intro">Этот материал недоступен с подпиской ${escape(profile.subscription)}.</p>
    <a class="action" href="/account/">На главную</a>
  </header>`, { profile, library });
}

const sectionUrl = section => '/account/' + section.id + '/';
const itemUrl = (section, item) => item.href || (item.id ? sectionUrl(section) + item.id + '/' : '');
const calendarPath = '/account/calendar/';
const calendarTitle = cabinetNavigation.find(([url]) => url === calendarPath)[1];
const sectionTitle = section => section.id === 'calendar' ? calendarTitle : section.title;
const fullDate = new Intl.DateTimeFormat('ru', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
});
const monthDate = new Intl.DateTimeFormat('ru', {
  month: 'long', year: 'numeric', timeZone: 'UTC'
});
const dayDate = new Intl.DateTimeFormat('ru', {
  day: 'numeric', month: 'long', timeZone: 'UTC'
});

function catalogDate(value, formatter = fullDate) {
  if (!/^\d{4}-\d{2}(?:-\d{2})?$/.test(value || '')) return '';
  const monthOnly = value.length === 7;
  const isoDay = monthOnly ? value + '-01' : value;
  const date = new Date(isoDay + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== isoDay) return '';
  return (monthOnly ? monthDate : formatter).format(date);
}

function itemMetadata(item) {
  return [catalogDate(item.date), item.meta].filter(Boolean).join(' · ');
}

function libraryList(section, profile, titleTag = 'h2', items = entriesFor(section, profile)) {
  const available = items.filter(item => itemUrl(section, item));
  if (!available.length) return `<p class="library-empty">${escape(section.empty || 'Здесь пока нет материалов.')}</p>`;
  return `<ul class="library-entries${section.id === 'guides' ? ' guide-catalog' : ''}" role="list">
    ${available.map(item => {
      const href = itemUrl(section, item);
      const meta = section.id === 'guides' && item.documents?.length
        ? ['PDF', itemMetadata(item)].filter(Boolean).join(' · ')
        : itemMetadata(item);
      const title = `<a href="${escape(href)}">${escape(item.title)}</a>`;
      const heading = `<${titleTag}>${title}</${titleTag}>`;
      const note = meta ? `<p class="note">${escape(meta)}</p>` : '';
      const summary = item.summary;
      return `<li${item.photo ? ' class="library-entry-with-photo"' : ''}>
        ${item.photo ? picture(item.photo, { thumbnail: true }) : ''}
        <div>
          ${section.id === 'guides' ? heading : note + heading}
          ${summary ? `<p>${escape(summary)}</p>` : ''}
          ${section.id === 'guides' ? note : ''}
        </div>
      </li>`;
    }).join('\n')}
  </ul>`;
}

function publicationText(value) {
  // Keep the typographer's groups on a line when they fit. An ordinary
  // space inside the group gives an overlong pair somewhere to wrap.
  const [caption, source] = value.split(/[ \u00a0]+(?=\|[ \u00a0]+A[–-][\p{L}]+$)/u);
  const wrapped = typesetText(escape(caption)).split(/(<[^>]+>)/g).map(part => part.startsWith('<')
    ? part
    : part.replace(/[^\s]+(?:\u00a0[^\s]+)+/gu, words =>
      '<span class="wrap-group">' + words.replaceAll('\u00a0', '&#32;') + '</span>')
  ).join('').replace(/(?<![\p{L}>])A–Travel(?![\p{L}<])/gu, '<span class="project-name">$&</span>');
  return source ? wrapped + ' <span class="project-name">' + escape(source) + '</span>' : wrapped;
}

function publicationCards(section, items, listClass, titleTag, { accessLabel } = {}) {
  return `<ul class="${listClass}" role="list">
    ${items.map((item, index) => {
      const titleId = 'publication-' + (item.id || listClass + '-' + index);
      const meta = [itemMetadata(item), accessLabel].filter(Boolean).join(' · ');
      return `<li><a class="publication-card" href="${escape(itemUrl(section, item))}" aria-labelledby="${escape(titleId)}">
        ${item.photo ? `<figure class="publication-cover">${picture(item.photo, { thumbnail: true })}</figure>` : ''}
        <div class="publication-copy">
          <${titleTag} class="publication-title" id="${escape(titleId)}">${publicationText(item.title)}</${titleTag}>
          ${meta ? `<p class="note">${publicationText(meta)}</p>` : ''}
          ${item.summary ? `<p class="publication-summary">${publicationText(item.summary)}</p>` : ''}
        </div>
      </a></li>`;
    }).join('')}
  </ul>`;
}

const newsPath = '/account/news/';
const newsModes = [
  { id: 'focus', path: newsPath, title: 'В фокусе' },
  { id: 'by-date', path: newsPath + 'by-date/', title: 'По дате' },
  { id: 'grid', path: newsPath + 'grid/', title: 'Плитка' }
];
const focusHighlights = ['bilbao', 'badaevsky-design', 'vyksa-residency'];

function newsMetadata(item, published = catalogDate(item.date)) {
  if (!published && !item.meta) return '';
  const date = published ? `<time datetime="${escape(item.date)}">${escape(published)}</time>` : '';
  const rubric = item.meta ? `<span>${escape(item.meta)}</span>` : '';
  return `<p class="note news-meta">${[date, rubric].filter(Boolean).join(' ')}</p>`;
}

function newsCard(section, item, { published, lead = false } = {}) {
  const rubric = item.meta;
  const rubricPrefix = rubric + ':';
  const subject = rubric && item.title.startsWith(rubricPrefix)
    ? item.title.slice(rubricPrefix.length).trimStart()
    : '';
  const headline = subject ? subject.charAt(0).toLocaleUpperCase('ru') + subject.slice(1) : item.title;
  const metadata = newsMetadata(item, published);
  const headingId = item.id ? `news-title-${escape(item.id)}` : '';
  const heading = `<h2${headingId ? ` id="${headingId}"` : ''}>${publicationText(headline)}</h2>`;
  const linkName = subject ? `aria-label="${escape(item.title)}"`
    : headingId ? `aria-labelledby="${headingId}"` : '';
  const photo = item.photo ? `<figure class="news-photo">${picture(item.photo, { eager: lead, thumbnail: true })}</figure>` : '';
  const copy = `<div class="news-copy">
    ${heading}${metadata}
    ${lead && item.summary ? `<p class="news-dek">${publicationText(item.summary)}</p>` : ''}
  </div>`;
  return `<a class="news-card${lead ? ' news-lead' : ''}" href="${escape(itemUrl(section, item))}" ${linkName}>
    ${lead ? copy + photo : photo + copy}
  </a>`;
}

function newsTimeline(section, articles) {
  const days = new Map();
  for (const article of articles) {
    const date = catalogDate(article.date) ? article.date : '';
    if (!days.has(date)) days.set(date, []);
    days.get(date).push(article);
  }
  return `<div class="news-timeline">${Array.from(days, ([date, group]) => {
    const dayId = 'news-day-' + (date || 'undated');
    const label = date ? `<time datetime="${escape(date)}">${escape(catalogDate(date))}</time>` : 'Дата не указана';
    const shortDate = group.length > 1 ? catalogDate(date, dayDate) : '';
    return `<section class="news-day" aria-labelledby="${dayId}">
      <p class="note news-day-title" id="${dayId}">${label}</p>
      <ul class="news-day-items" role="list">${group.map((article, index) => `<li>${newsCard(section, article, {
        published: index ? shortDate : ''
      })}</li>`).join('')}</ul>
    </section>`;
  }).join('')}</div>`;
}

function newsFocus(section, articles, openingArticleId) {
  const lead = articles.find(item => item.id === openingArticleId) || articles[0];
  const highlights = focusHighlights.map(id => articles.find(item => item.id === id))
    .filter(item => item && item !== lead);
  const featured = [lead, ...highlights];
  const ordered = [...featured, ...articles.filter(item => !featured.includes(item))];
  return `<ul class="news-focus-list" role="list">${ordered.map((item, index) =>
    `<li>${newsCard(section, item, { lead: index === 0 })}</li>`).join('')}</ul>`;
}

const newestFirst = (left, right) => (right.date || '').localeCompare(left.date || '');

function newsSection(section, profile, library, mode = newsModes[0]) {
  const articles = entriesFor(section, profile).filter(item => itemUrl(section, item))
    .sort(newestFirst);
  let content = '<p class="library-empty">Здесь пока нет публикаций.</p>';
  if (articles.length) {
    if (mode.id === 'by-date') content = newsTimeline(section, articles);
    else if (mode.id === 'grid') content = `<ul class="news-grid" role="list">${articles.map(article =>
      `<li>${newsCard(section, article)}</li>`).join('')}</ul>`;
    else content = newsFocus(section, articles, library.openingArticleId);
  }
  return page('A–News', newsPath, `
    <div class="library-page news-page">
      <header class="library-heading catalog-heading">
        <h1>A–News</h1>
        <p class="intro">${escape(section.description)}</p>
      </header>
      <nav class="news-modes" aria-label="Вид A–News">
        <ul role="list">${newsModes.map(view => `<li><a href="${view.path}"${mode === view ? ' aria-current="page"' : ''}>${view.title}</a></li>`).join('')}</ul>
      </nav>
      ${content}
    </div>`, { profile, library });
}

function curatorialList(section, items, profile, library) {
  const publications = items.filter(item => itemUrl(section, item) && (
    item.href || item.html || item.paragraphs?.length || item.source || item.readingLinks?.length ||
    readableDocuments(item, profile, library).length ||
    item.videos?.some(video => library.participantMediaAllowed(video.asset, profile))
  ));
  if (!publications.length) return `<p class="library-empty">${escape(section.empty || 'Здесь пока нет материалов.')}</p>`;
  return publicationCards(section, publications, 'curatorial-grid', 'h2');
}

function pressList(section, items, profile, library) {
  const editions = [];
  const articles = [];
  for (const item of items) {
    if (!itemUrl(section, item)) continue;
    if (readableDocuments(item, profile, library).length) editions.push(item);
    else if (item.readingLinks?.length || item.html || item.paragraphs?.length) articles.push(item);
  }
  if (!editions.length && !articles.length) {
    return `<p class="library-empty">${escape(section.empty || 'Здесь пока нет материалов.')}</p>`;
  }

  return `
    ${editions.length && articles.length ? `<a class="press-articles-link" href="${sectionUrl(section)}#press-articles-title">Статьи из выпусков</a>` : ''}
    ${editions.length ? `<section class="press-archive" aria-labelledby="press-archive-title">
      <h2 class="press-group-title" id="press-archive-title">Выпуски целиком</h2>
      ${publicationCards(section, editions, 'press-editions', 'h3')}
    </section>` : ''}
    ${articles.length ? `<section class="press-articles" aria-labelledby="press-articles-title">
      <h2 class="press-group-title" id="press-articles-title">Статьи из выпусков</h2>
      ${publicationCards(section, articles, 'press-article-list', 'h3', {
        accessLabel: 'Доступны отдельные материалы'
      })}
    </section>` : ''}`;
}

function membershipComparison() {
  return `
  <div class="membership-comparison">
    <section aria-labelledby="membership-current">
      <h2 id="membership-current">Уже есть в A–Friend</h2>
      <ul role="list">
        <li>Путеводители A–Guide, новости A–News и издания A–Press</li>
        <li>Кураторские подборки, эфиры и записи</li>
        <li>Афиша, приглашения на выставки и привилегии партнёров</li>
      </ul>
    </section>
    <section aria-labelledby="membership-next">
      <h2 id="membership-next">Преимущества A–Friend+</h2>
      <ul role="list">
        <li>Возможность бронировать пространства Дома A–House</li>
        <li>Экскурсия с куратором или участником выставки и печатный каталог A–Fest</li>
        <li>Приглашение на летний предпоказ нового Дома</li>
      </ul>
    </section>
  </div>`;
}

function membershipPlans() {
  return `
  <section class="membership-plans" aria-labelledby="membership-plans-status membership-plans-title"
    aria-describedby="membership-plans-note">
    <p class="note" id="membership-plans-status">В планах</p>
    <h2 id="membership-plans-title">A–Friend в 2027 году</h2>
    <p class="membership-plans-note" id="membership-plans-note">Расписание и условия участия уточняются.</p>
    <dl class="membership-plan-list">
      <div>
        <dt>A–School</dt>
        <dd>Четыре тематических цикла и 16 лекций. Порядок записи, места для подписчиков и состав архива лекций ещё уточняются.</dd>
      </div>
      <div>
        <dt>A–Fest</dt>
        <dd>Выставка и открытая программа с лекциями, дискуссиями, экскурсиями и воркшопами. Условия участия по подписке ещё уточняются.</dd>
      </div>
      <div>
        <dt>Экскурсии A–Index</dt>
        <dd>Шесть групповых экскурсий по объектам и проектам участников A–Index.</dd>
      </div>
      <div>
        <dt>A–Guide</dt>
        <dd>Редакция рассматривает четыре новых путеводителя в PDF.</dd>
      </div>
      <div>
        <dt>A–Press и A–Digest</dt>
        <dd>Еженедельный дайджест и доступ к цифровым версиям газет за пять дней до выхода печатных выпусков.</dd>
      </div>
      <div>
        <dt>Новые предложения партнёров</dt>
        <dd>Программа с участием A–Index. Состав и условия предстоит определить.</dd>
      </div>
    </dl>
  </section>`;
}

function partnerOfferCopy(item) {
  const [opening, ...otherTerms] = item.paragraphs || [];
  const [benefit, ...instructions] = (opening || item.summary || '')
    .split(/(?<=\.)\s+(?=Для\s+получения\s+скидки(?:\s|$))/u);
  return { benefit, terms: [...instructions, ...otherTerms] };
}

function partnerOffers(section, items) {
  const offers = items.filter(item => itemUrl(section, item));
  if (!offers.length) return `<p class="library-empty">${escape(section.empty || 'Здесь пока нет предложений.')}</p>`;
  return `<ul class="benefits-list" role="list">
    ${offers.map((item, index) => {
      const { benefit } = partnerOfferCopy(item);
      const titleId = escape('benefit-' + (item.id || index));
      const summaryId = titleId + '-summary';
      const photos = item.photos || [];
      return `<li><a class="benefit-card publication-card" href="${escape(itemUrl(section, item))}" aria-labelledby="${titleId}"${benefit ? ` aria-describedby="${summaryId}"` : ''}>
        ${photos.length ? `<span class="benefit-media${item.squarePhotoPreview ? ' benefit-media-square' : ''}" aria-hidden="true">
          ${photos.slice(0, 2).map((photo, index) => {
            const position = ['upper', 'lower'].includes(photo.focus) ? ' benefit-image-' + photo.focus : '';
            return `<span class="benefit-image${index ? ' benefit-image-hover' : ''}${position}">
              ${picture(photo, { thumbnail: true })}
            </span>`;
          }).join('')}
        </span>` : ''}
        <div class="benefit-copy">
          <h3 class="publication-title" id="${titleId}">${escape(item.title)}</h3>
          ${benefit ? `<p class="benefits-summary" id="${summaryId}">${escape(benefit)}</p>` : ''}
        </div>
      </a></li>`;
    }).join('')}
  </ul>`;
}

function upcomingCalendarItems(section, items, now = Date.now()) {
  return items.filter(item => itemUrl(section, item) && canShowHomeEntry(section, item, now))
    .sort((left, right) => newestFirst(right, left));
}

function librarySection(section, profile, library) {
  const now = Date.now();
  const benefits = section.id === 'benefits';
  const calendar = section.id === 'calendar';
  const catalogHeading = calendar || section.id === 'guides' ? ' catalog-heading' : '';
  const showMembershipPlans = benefits && profile.group === 'friend';
  const items = entriesFor(section, profile);
  const title = sectionTitle(section);
  let intro = benefits ? '' : section.description;
  let listing;
  if (section.id === 'curatorial') {
    intro = 'Подборки редакции A–House.';
    listing = curatorialList(section, items, profile, library);
  } else if (section.id === 'press') {
    listing = pressList(section, items, profile, library);
  } else if (calendar) {
    const current = upcomingCalendarItems(section, items, now);
    const archived = items.filter(item => item.archived);
    if (!current.length) intro = 'Ближайших событий в A–Friend пока нет.';
    const currentListing = current.length ? libraryList(section, profile, 'h2', current) : `
      <div class="offer-actions">
        <a href="${houseCalendarUrl}"><span>${houseCalendarLabel}</span></a>
      </div>`;
    listing = `${currentListing}
      ${archived.length ? `<section class="calendar-archive" aria-labelledby="archive-title">
        <h2 id="archive-title">Архив афиши</h2>
        ${libraryList(section, profile, 'h3', archived)}
      </section>` : ''}`;
  } else if (benefits) {
    listing = `<section class="benefits-partners" aria-labelledby="benefits-partners">
      <h2 id="benefits-partners">Предложения партнёров</h2>
      ${partnerOffers(section, items)}
    </section>
    <section class="library-related benefits-services" aria-labelledby="house-services">
      <h2 id="house-services">В Доме A–House</h2>
      <a class="publication-card" href="${roomPath}" aria-labelledby="room-service-title" aria-describedby="room-service-summary">
        <h3 class="publication-title" id="room-service-title">Переговорная Mantera</h3>
        <p class="benefits-summary" id="room-service-summary">Подготовить черновик запроса на встречу.</p>
      </a>
      <div class="offer-actions">
        <a href="${clubUrl}"><span>Клуб <span class="external-link-ending">A–House${externalLinkMark}</span></span></a>
      </div>
    </section>
    ${membershipComparison()}
    ${showMembershipPlans ? membershipPlans() : ''}`;
  } else {
    listing = libraryList(section, profile);
  }
  return page(title, sectionUrl(section), `
  <div class="library-page${calendar ? ' calendar-page' : ''}">
    <header class="${benefits ? 'benefits-heading' : 'library-heading'}${catalogHeading}">
      <h1>${escape(title)}</h1>
      ${intro ? `<p class="intro">${publicationText(intro)}</p>` : ''}
    </header>
    ${listing}
  </div>`, { profile, library, now });
}

function renderRoom(profile, library, { fields = { id: crypto.randomUUID() }, errors = {}, requests = [], saved } = {}) {
  const { room } = library;
  const firstError = Object.keys(errors)[0];
  const fieldState = (name, hintId) => {
    const error = errors[name];
    const description = [error && `room-error-${name}`, hintId].filter(Boolean).join(' ');
    return `${error ? ' aria-invalid="true"' : ''}${description ? ` aria-describedby="${description}"` : ''}${firstError === name ? ' autofocus' : ''}`;
  };
  const input = (name, label, attributes, hint) => {
    const hintId = hint && `room-hint-${name}`;
    return `<div class="room-field">
      <label for="room-field-${name}">${label}</label>
      <input id="room-field-${name}" name="${name}" value="${escape(fields[name] || '')}" ${attributes} required${fieldState(name, hintId)}>
      ${errors[name] ? `<span class="room-field-error" id="room-error-${name}">${escape(errors[name])}</span>` : ''}
      ${hint ? `<p class="note" id="${hintId}">${publicationText(hint)}</p>` : ''}
    </div>`;
  };
  const date = value => fullDate.format(new Date(value + 'T12:00:00Z'));
  return page('Переговорная Mantera', '/account/benefits/', `
  <div class="library-page room-page">
    <a class="guide-back" href="/account/benefits/">Привилегии</a>
    <header class="library-heading">
      <h1>Переговорная Mantera</h1>
      <p class="intro">Большой Афанасьевский переулок, 14, третий этаж.</p>
    </header>
    <div class="room-layout">
      <section class="room-request" aria-labelledby="room-request-title">
        ${saved ? `
          <div class="room-receipt" id="request-status" tabindex="-1">
            <h2 id="room-request-title">Черновик сохранён</h2>
            <p>${date(saved.date)}, ${escape(saved.start)}–${escape(saved.end)}</p>
            <a href="${roomPath}">Новый запрос</a>
          </div>` : `
          <h2 id="room-request-title">Запросить дату</h2>
          <form method="post" action="${roomPath}" class="room-form">
            <input type="hidden" name="id" value="${escape(fields.id)}">
            ${firstError ? '<p class="room-field-error" role="alert">Проверьте выделенные поля.</p>' : ''}
            ${input('date', 'Желаемая дата', `type="date" min="${roomDateMinimum()}"`)}
            <fieldset>
              <legend>Время в Москве</legend>
              <div class="room-times">
                ${input('start', 'Начало', 'type="time"')}
                ${input('end', 'Окончание', 'type="time"')}
              </div>
            </fieldset>
            ${input('guests', 'Сколько будет гостей', 'type="number" min="1" step="1" inputmode="numeric"', room.equipment)}
            <div class="room-field">
              <label for="room-field-format">Формат встречи</label>
              <textarea id="room-field-format" name="format" rows="3" maxlength="400" required${fieldState('format')}>${escape(fields.format || '')}</textarea>
              ${errors.format ? `<span class="room-field-error" id="room-error-format">${escape(errors.format)}</span>` : ''}
            </div>
            <button type="submit" class="action">Сохранить черновик</button>
          </form>`}
      </section>
      <div class="room-details">
        <p>${escape(room.summary)}</p>
        <details>
          <summary>План этажа</summary>
          ${figure(room.photo)}
        </details>
      </div>
    </div>
    ${requests.length ? `
      <section class="library-related room-history" aria-labelledby="room-history-title">
        <h2 id="room-history-title">Мои запросы</h2>
        <ul class="library-entries" role="list">
          ${requests.map(request => `<li><div>
            <h3>${date(request.date)}, ${escape(request.start)}–${escape(request.end)}</h3>
            <p>${escape(request.format)}</p>
            <p class="note">Черновик</p>
          </div></li>`).join('')}
        </ul>
      </section>` : ''}
  </div>`, { profile, library });
}

function partnerOffer(section, item, profile, library) {
  const back = sectionUrl(section);
  const { benefit, terms } = partnerOfferCopy(item);
  const originalInstruction = 'Для получения скидки предъявите экран приложения A-House.';
  const presentsScreen = terms.includes(originalInstruction);
  const offerTerms = terms.filter(term => term !== originalInstruction);
  const actions = [
    item.source && { href: item.source, label: item.sourceLabel || 'Сайт партнёра' },
    ...(item.readingLinks || [])
  ].filter(Boolean);
  const photos = item.photos || [];
  return page(item.title, back, `
  <article class="library-page offer-page">
    <a class="guide-back" href="${back}">${escape(sectionTitle(section))}</a>
    <div class="offer-layout">
      <div class="offer-copy">
        <header class="offer-heading">
          <h1>${escape(item.title)}</h1>
          ${benefit ? `<p class="intro">${publicationText(benefit)}</p>` : ''}
        </header>
        ${presentsScreen || offerTerms.length ? `<section class="offer-terms" aria-labelledby="offer-terms">
          <h2 id="offer-terms">Условия</h2>
          ${presentsScreen ? `<div class="offer-presentation">
            <p>Покажите этот экран сотруднику партнёра.</p>
            <p class="note">Подписка ${escape(profile.subscription)}</p>
          </div>` : ''}
          ${paragraphs(offerTerms)}
        </section>` : ''}
        ${actions.length ? `<ul class="offer-actions" role="list">
          ${actions.map(action => `<li><a href="${escape(action.href)}">${escape(action.label)}</a></li>`).join('')}
        </ul>` : ''}
      </div>
      ${photos.length ? `<div class="offer-gallery">
        ${photos.map((photo, index) => `<figure>
          ${picture(photo, { eager: index === 0 })}
          <figcaption class="note">
            <a href="${escape(photo.source)}">${escape(photo.caption)}</a>
            ${photo.credit ? `<span class="offer-photo-credit">${escape(photo.credit)}</span>` : ''}
          </figcaption>
        </figure>`).join('')}
      </div>` : ''}
    </div>
  </article>`, { profile, library });
}

function libraryItem(section, item, profile, library) {
  if (section.id === 'guides') return readGuide(item, profile, library);
  if (section.id === 'benefits') return partnerOffer(section, item, profile, library);
  const news = section.id === 'news';
  const meta = itemMetadata(item);
  const metadata = news ? newsMetadata(item) : (meta ? `<p class="note">${escape(meta)}</p>` : '');
  const press = section.id === 'press';
  const actionsAbovePhoto = press || (news && item.source && !item.html && !item.paragraphs?.length);
  const documents = documentLinks(item, profile, library, press ? 'Скачать выпуск' : undefined);
  const videos = (item.videos || []).filter(video => library.participantMediaAllowed(video.asset, profile));
  const actions = [
    item.membershipConfirmation && { href: '/account/profile/', label: 'Статус подписки' },
    item.source && { href: item.source, label: item.sourceLabel || 'Публикация на сайте A–News' },
    ...(item.readingLinks || [])
  ].filter(Boolean);
  const readingActions = actions.length ? `<ul class="${actionsAbovePhoto ? '' : 'issue-end '}library-actions" role="list">
    ${actions.map(action => `<li><a href="${escape(action.href)}">${escape(action.label)}</a></li>`).join('')}
  </ul>` : '';
  const archiveEvent = section.id === 'calendar' && item.archived;
  const articleClass = news ? ' news-article' : archiveEvent ? ' calendar-event-archive' : '';
  return page(item.title, sectionUrl(section), `
  <article class="library-page library-article${articleClass}">
    <a class="guide-back" href="${sectionUrl(section)}">${escape(sectionTitle(section))}</a>
    <header class="library-heading">
      ${metadata}
      <h1>${escape(item.title)}</h1>
      ${item.summary ? `<p class="intro">${escape(item.summary)}</p>` : ''}
    </header>
    ${actionsAbovePhoto && (documents || readingActions) ? `<div class="library-intro-actions">${documents}${readingActions}</div>` : ''}
    ${item.photo ? figure(item.photo, { eager: true }) : ''}
    ${item.html || item.paragraphs ? `<div class="library-prose prose">${item.html || paragraphs(item.paragraphs)}</div>` : ''}
    ${videos.length ? `<div class="library-videos">
      ${videos.map(video => {
        const dimensions = video.width && video.height ? ` width="${video.width}" height="${video.height}"` : '';
        return `<video controls playsinline preload="metadata" src="/account/media/${escape(video.asset)}"${dimensions}
          aria-label="${escape(item.title + '. ' + video.label)}"></video>`;
      }).join('')}
    </div>` : ''}
    ${actionsAbovePhoto ? '' : documents + readingActions}
  </article>`, { profile, library });
}

function homeUpdateList(updates) {
  if (!updates.length) return '';
  const rows = updates.map(({ section, item, label }) => {
    const title = section.id === 'press' && item.meta && !item.title.startsWith(item.meta)
      ? item.meta + ' · ' + item.title : item.title;
    const date = section.id === 'calendar' ? catalogDate(item.date, dayDate) : '';
    const offer = section.id === 'benefits' ? partnerOfferCopy(item).benefit : '';
    const detail = date || offer;
    return `<li><a class="home-update" href="${escape(itemUrl(section, item))}">
      <span class="home-update-kind">${label}</span>
      <span><span class="home-update-title">${publicationText(title)}</span>${detail
        ? ` <span class="home-update-detail">${publicationText('· ' + detail)}</span>` : ''}</span>
    </a></li>`;
  }).join('');
  return `<section class="home-updates" aria-labelledby="home-updates-title">
    <header class="home-updates-heading"><h2 id="home-updates-title">Что нового</h2></header>
    <ul role="list">${rows}</ul>
  </section>`;
}

const homeSections = [
  ['guides', 'Все путеводители'],
  ['press', 'Все выпуски'],
  ['news', 'Все новости'],
  ['library', 'Вся библиотека'],
  ['calendar', 'Открыть афишу'],
  ['benefits', 'Все привилегии'],
  ['curatorial', 'Все подборки'],
  ['on-air', 'Открыть On Air'],
  ['school', 'Все записи'],
  ['gallery', 'Все выставки'],
  ['about', cabinetAbout.link]
];

function homePreviewItem(section, item, index, photo) {
  const sectionId = section.id;
  const href = itemUrl(section, item);
  const titleId = 'home-' + sectionId + '-item-' + index;
  const meta = {
    press: item.meta || catalogDate(item.date),
    news: catalogDate(item.date, dayDate),
    calendar: [item.archived && 'Из архива', itemMetadata(item)].filter(Boolean).join(' · '),
    'on-air': item.meta
  }[sectionId];
  const summary = sectionId === 'benefits' ? partnerOfferCopy(item).benefit
    : ['press', 'news', 'calendar'].includes(sectionId) ? '' : item.summary;
  const content = `
    ${photo ? `<span class="home-preview-media">${picture(photo, { thumbnail: true })}</span>` : ''}
    <div class="home-preview-copy">
      ${meta && sectionId !== 'press' ? `<p class="note">${publicationText(meta)}</p>` : ''}
      <h3 id="${titleId}">${publicationText(item.title)}</h3>
      ${meta && sectionId === 'press' ? `<p class="note">${publicationText(meta)}</p>` : ''}
      ${summary ? `<p class="home-preview-description">${publicationText(summary)}</p>` : ''}
    </div>`;
  return href.startsWith('/account/')
    ? `<li><a class="home-preview-material" href="${escape(href)}" aria-labelledby="${titleId}">${content}</a></li>`
    : `<li><div class="home-preview-material">${content}</div></li>`;
}

function homePreview(section, label, profile, library, now) {
  const id = section.id;
  const href = sectionUrl(section);
  const title = cabinetNavigation.find(([path]) => path === href)?.[1] || sectionTitle(section);
  const available = entriesFor(section, profile).filter(item => itemUrl(section, item));
  let selection = available;
  let description = '';
  let collectionDescription = '';
  let empty = section.empty || 'Здесь пока нет материалов.';

  if (id === 'press') {
    selection = available.filter(item => readableDocuments(item, profile, library).length);
    collectionDescription = 'Полные выпуски газет и журналов A–House.';
    empty = 'Полных выпусков пока нет.';
  } else if (id === 'news') {
    const focus = available.find(item => item.id === library.openingArticleId);
    selection = available.filter(item => item !== focus).sort(newestFirst);
    if (focus) selection.unshift(focus);
  } else if (id === 'calendar') {
    selection = upcomingCalendarItems(section, available, now);
  } else if (id === 'benefits') {
    const active = available.filter(item => canShowHomeEntry(section, item, now));
    const featured = ['richter', 'moh'].map(partner => active.find(item => item.id === partner)).filter(Boolean);
    selection = [...featured, ...active.filter(item => !featured.includes(item))];
    empty = 'Сейчас нет действующих предложений.';
  } else if (id === 'about') {
    selection = [];
    description = cabinetAbout.description;
  } else if (id === 'library') {
    const [first, second] = available;
    const different = available.slice(1).find(item => item.summary !== first?.summary);
    selection = [first, different || second].filter(Boolean);
    description = section.description;
  } else if (['on-air', 'school', 'curatorial'].includes(id)) {
    description = section.description;
  }

  const items = selection.slice(0, 2).map((item, index) => {
    const photo = id === 'benefits' ? item.photos?.[0]
      : id === 'press' || (!index && ['guides', 'news', 'gallery', 'curatorial'].includes(id)) ? item.photo : null;
    return homePreviewItem(section, item, index, photo);
  }).join('');
  const body = id === 'calendar' && !items
    ? `<a class="home-preview-material" href="${houseCalendarUrl}">
        <div class="home-preview-copy"><h3>${houseCalendarLabel}</h3></div>
      </a>`
    : `${id === 'about' ? '' : items ? `<ul class="home-preview-items" role="list">${items}</ul>`
          : description === empty ? '' : `<p class="home-preview-description">${publicationText(empty)}</p>`}
        ${items && collectionDescription ? `<p class="home-preview-description">${publicationText(collectionDescription)}</p>` : ''}
        <a class="home-preview-more" href="${href}"><span>${publicationText(label)}</span></a>`;
  return `<section class="home-preview home-preview-${id}" aria-labelledby="home-preview-${id}">
    <header class="home-preview-heading">
      <h2 id="home-preview-${id}">${publicationText(title)}</h2>
      ${description ? `<p class="home-preview-description">${publicationText(description)}</p>` : ''}
    </header>
    <div class="home-preview-body">${body}</div>
  </section>`;
}

function homeTiles(profile, library, updates) {
  const { librarySections, openingArticleId } = library;
  const featured = ['guides', 'benefits', 'news', 'calendar'];
  const sections = new Map(librarySections.map(section => [section.id, section]));
  const itemsIn = id => sections.has(id) ? entriesFor(sections.get(id), profile) : [];
  const articles = itemsIn('news');
  const guides = itemsIn('guides');
  const gallery = itemsIn('gallery');
  const guideCount = guides.length;
  const guideLabel = { one: 'путеводитель', few: 'путеводителя', many: 'путеводителей' };
  const photos = {
    guides: guides.find(item => item.photo)?.photo,
    benefits: articles.find(item => item.id === 'joser')?.photo,
    news: (articles.find(item => item.id === openingArticleId) || articles.find(item => item.photo))?.photo,
    calendar: gallery.find(item => item.id === 'architecture-2')?.photo
  };
  const notes = {
    guides: guideCount ? guideCount + ' ' + guideLabel[new Intl.PluralRules('ru').select(guideCount)] : 'Гиды по городам',
    benefits: 'Предложения партнёров',
    news: 'Архитектура и дизайн',
    calendar: 'События A–House'
  };
  const tiles = featured.filter(id => sections.has(id)).map(id => {
    const section = sections.get(id);
    const href = sectionUrl(section);
    const title = cabinetNavigation.find(([path]) => path === href)[1];
    return `<li>
      <a class="home-tile" href="${href}">
        <span class="home-tile-media">${photos[id] ? picture(photos[id], { thumbnail: true }) : ''}</span>
        <span class="home-tile-title">${escape(title)}</span>
        <span class="home-tile-note">${escape(notes[id])}</span>
      </a>
    </li>`;
  }).join('');
  const otherSections = librarySections.filter(section => !featured.includes(section.id));
  const subscriptionLinks = profile.group === 'friend' && sections.has('benefits') ? `
    <li><a href="${plansPath}">Планы A–Friend на 2027 год</a></li>
    <li><a href="${comparisonPath}">A–Friend и A–Friend+</a></li>` : '';
  return `
      <ul class="home-tiles" aria-label="Основные разделы" role="list">${tiles}</ul>
      ${updates}
      <section class="home-more" aria-labelledby="home-more-title">
        <h2 id="home-more-title">Другие разделы</h2>
        <ul role="list">${subscriptionLinks}${otherSections.map(section =>
          `<li><a href="${sectionUrl(section)}">${escape(section.title)}</a></li>`).join('')}</ul>
      </section>`;
}

function accountHome(profile, library, home, showOverview = true) {
  const now = home?.now ?? Date.now();
  const updates = homeUpdateList(homeUpdates(library, profile, home));
  let content = updates;
  if (showOverview) {
    const sections = new Map(library.librarySections.map(section => [section.id, section]));
    const previews = homeSections.filter(([id]) => sections.has(id)).map(([id, label]) =>
      homePreview(sections.get(id), label, profile, library, now)).join('');
    content += `<div class="home-overview">${previews}</div>`;
  } else {
    content = homeTiles(profile, library, updates);
  }
  return page('Главная', '/account/', `
    <div class="cabinet-home">
      <header class="simple-header account-heading">
        <h1>${publicationText('В подписке')}</h1>
      </header>
      ${content}
    </div>`, { profile, library, now });
}

function accountSearch(profile, params, library) {
  const { librarySections } = library;
  const query = (params.get('q') || '').trim().slice(0, 80);
  const normalize = value => value.toLocaleLowerCase('ru').replaceAll('ё', 'е');
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const matches = words.length ? librarySections.flatMap(section => {
    const items = entriesFor(section, profile).filter(item => {
      const text = normalize([item.title, item.summary, section.title].filter(Boolean).join(' '));
      return itemUrl(section, item) && words.every(word => text.includes(word));
    });
    return items.map(item => ({ item, section }));
  }) : [];
  return page('Поиск', '/account/search/', `
  <div class="library-page">
    <header class="library-heading"><h1>Поиск</h1></header>
    <form class="account-search" action="/account/search/" method="get" role="search">
      <label for="account-query">Название материала, города или рубрики</label>
      <input id="account-query" name="q" type="search" value="${escape(query)}" maxlength="80" required>
      <button class="action" type="submit">Найти</button>
    </form>
    ${query && !matches.length ? '<p class="library-empty">По этому запросу ничего не нашлось.</p>' : ''}
    ${matches.length ? `<ul class="library-entries" aria-label="Результаты поиска" role="list">
      ${matches.map(({ item, section }) => `<li><div>
        <p class="note">${escape(sectionTitle(section))}</p>
        <h2><a href="${escape(itemUrl(section, item))}">${escape(item.title)}</a></h2>
        ${section.id === 'library' && item.href && item.summary ? `<p>${escape(item.summary)}</p>` : ''}
      </div></li>`).join('')}
    </ul>` : ''}
  </div>`, { profile, library });
}

function accountProfile(profile, library) {
  return page('Профиль', '/account/profile/', `
  <div class="library-page">
    <header class="library-heading"><h1>Профиль</h1></header>
    <dl class="profile-subscription"><dt>Подписка</dt><dd>${escape(profile.subscription)}</dd></dl>
    <form method="post" action="/logout/"><button class="action" type="submit">Выйти</button></form>
  </div>`, { profile, library });
}

function calendarFavorites(profile, library) {
  return page('Избранное', calendarPath, `
  <div class="library-page">
    <a class="guide-back" href="${calendarPath}">${escape(calendarTitle)}</a>
    <header class="library-heading">
      <h1>Избранное</h1>
      <p class="intro">Сохранение событий в веб-афише пока недоступно.</p>
    </header>
  </div>`, { profile, library });
}

export function createPages(library) {
  const { librarySections } = library;
  const news = librarySections.find(section => section.id === 'news');
  const roomPage = (profile, options) => renderRoom(profile, library, options);
  const accountPages = new Map([
    ['/account/', { render: (profile, _params, home, showOverview) => accountHome(profile, library, home, showOverview) }],
    ['/account/search/', { render: (profile, params) => accountSearch(profile, params, library) }],
    ['/account/profile/', { render: profile => accountProfile(profile, library) }],
    [legacyMembershipPath, { redirectTo: comparisonPath }],
    [roomPath, { render: roomPage }],
    ['/account/calendar/favorites/', { render: profile => calendarFavorites(profile, library) }],
    ...librarySections.filter(section => section !== news)
      .map(section => [sectionUrl(section), { render: profile => librarySection(section, profile, library) }]),
    ...(news ? newsModes.map(mode => [mode.path, { render: profile => newsSection(news, profile, library, mode) }]) : []),
    ...librarySections.flatMap(section => section.items
      .filter(item => item.id)
      .map(item => [itemUrl(section, item), {
        groups: item.groups, render: profile => libraryItem(section, item, profile, library)
      }]))
  ]);
  return { accountPages, roomPage };
}
