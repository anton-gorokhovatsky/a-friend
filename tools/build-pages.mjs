import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { typesetText } from '../typography.mjs';
import { about, sections } from '../site/content.mjs';

const base = '/a-friend/';
const output = fileURLToPath(new URL('../_site/', import.meta.url));
const source = new URL('../site/', import.meta.url);
const assets = new URL('media/', source);
const homeSite = 'https://anton-gorokhovatsky.github.io/a-house/';
const href = path => base + path;
const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

function layout(title, active, body) {
  const links = [...sections, about].map(({ path, label }) =>
    `<li><a href="${href(path)}"${active === path ? ' aria-current="true"' : ''}>${escape(label)}</a></li>`
  ).join('');
  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escape(title)} — A–Friend</title>
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="${href('styles.css')}">
</head>
<body>
  <a class="skip" href="#content">К содержанию</a>
  <header class="masthead wrap">
    <a class="wordmark" href="${base}"${active === '' ? ' aria-current="page"' : ''}>A–Friend</a>
    <nav aria-label="Разделы A–Friend"><ul role="list">${links}</ul></nav>
  </header>
  <main class="wrap" id="content" tabindex="-1">
    ${typesetText(body)}
  </main>
  <footer class="footer wrap"><a href="${homeSite}">Сайт A–House</a></footer>
</body>
</html>
`;
}

function photo(photo, { thumbnail = false } = {}) {
  const image = `<img src="${href('media/editorial/' + photo.file)}"
    width="${photo.width}" height="${photo.height}" alt="${thumbnail ? '' : escape(photo.alt)}"
    ${thumbnail ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async">`;
  return thumbnail ? image : `<figure>${image}<figcaption>${escape(photo.credit)}</figcaption></figure>`;
}

const itemPath = (section, item) => section.path + item.id + '/';
const itemLink = (section, item) => `<a href="${href(itemPath(section, item))}">${escape(item.title)}</a>`;
const paragraphs = items => (items || []).map(text => `<p>${escape(text)}</p>`).join('');

function readingList(section) {
  return `<ul class="library-entries" role="list">
    ${section.items.map(item => `<li${item.photo ? ' class="library-entry-with-photo"' : ''}>
      ${item.photo ? photo(item.photo, { thumbnail: true }) : ''}
      <div>
        ${item.meta ? `<p class="note">${escape(item.meta)}</p>` : ''}
        <h2>${itemLink(section, item)}</h2>
        ${item.summary ? `<p>${escape(item.summary)}</p>` : ''}
      </div>
    </li>`).join('')}
  </ul>`;
}

function sectionPage(section) {
  return layout(section.title, section.path, `
  <section class="library-page">
    <header class="library-heading"><h1>${escape(section.title)}</h1></header>
    ${readingList(section)}
    ${section.source ? `<p class="issue-end"><a href="${escape(section.source)}">${escape(section.sourceLabel)}</a></p>` : ''}
  </section>`);
}

function detailPage(section, item) {
  return layout(item.title, section.path, `
  <article class="library-page library-article">
    <a class="guide-back" href="${href(section.path)}">${escape(section.title)}</a>
    <header class="library-heading">
      ${item.meta ? `<p class="note">${escape(item.meta)}</p>` : ''}
      <h1>${escape(item.title)}</h1>
      ${item.summary ? `<p class="intro">${escape(item.summary)}</p>` : ''}
    </header>
    ${item.photo ? photo(item.photo) : ''}
    ${item.paragraphs ? `<div class="library-prose prose">${paragraphs(item.paragraphs)}</div>` : ''}
    <p class="issue-end"><a href="${escape(item.source)}">${escape(item.sourceLabel)}</a></p>
  </article>`);
}

function homePage() {
  const [news, guides] = sections;
  const [lead, ...also] = news.items;
  return layout('Материалы', '', `
  <header class="simple-header account-heading"><h1>Материалы</h1></header>
  <article class="account-feature" aria-labelledby="featured-title">
    <div>
      <a class="account-section-label" href="${href(news.path)}">A–News</a>
      <h2 id="featured-title">${itemLink(news, lead)}</h2>
      <p>${escape(lead.summary)}</p>
    </div>
    ${photo(lead.photo)}
  </article>
  <section class="account-latest" aria-labelledby="more-news">
    <h2 id="more-news">Ещё в A–News</h2>
    <ul role="list">${also.map(item => `<li>${itemLink(news, item)}</li>`).join('')}</ul>
  </section>
  <section class="account-latest" aria-labelledby="more-guides">
    <h2 id="more-guides"><a href="${href(guides.path)}">Путеводители</a></h2>
    <ul role="list">${guides.items.map(item => `<li>${itemLink(guides, item)}</li>`).join('')}</ul>
  </section>`);
}

function aboutPage() {
  return layout(about.title, about.path, `
  <section class="library-page">
    <header class="library-heading">
      <h1>${escape(about.title)}</h1>
      <p class="intro">${escape(about.summary)}</p>
    </header>
    <div class="library-prose prose">
      ${paragraphs(about.paragraphs)}
      ${about.links.map(link => `<p><a href="${escape(link.href)}">${escape(link.label)}</a></p>`).join('')}
    </div>
  </section>`);
}

const pages = new Map([
  ['index.html', homePage()],
  [about.path + 'index.html', aboutPage()],
  ['404.html', layout('Страница не найдена', null, `
    <header class="simple-header">
      <h1>Страница не найдена</h1>
      <p class="intro"><a href="${base}">К материалам A–Friend</a></p>
    </header>`)]
]);
for (const section of sections) {
  pages.set(section.path + 'index.html', sectionPage(section));
  for (const item of section.items) pages.set(itemPath(section, item) + 'index.html', detailPage(section, item));
}

for (const [file, html] of pages) {
  const path = join(output, file);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, html);
}
const stylesheet = await readFile(new URL('../styles.css', import.meta.url), 'utf8');
await writeFile(join(output, 'styles.css'), stylesheet.replaceAll('url("/media/', 'url("./media/'));
await cp(assets, join(output, 'media'), { recursive: true });
console.log('Built ' + pages.size + ' pages.');
