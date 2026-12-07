import { cabinetNavigation } from '../navigation.mjs';
import { copyFile, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = '/a-friend/';
const output = fileURLToPath(new URL('../_site/', import.meta.url));
const assets = new URL('../site/', import.meta.url);
const service = new URL(process.env.AF_PAGES_API_ORIGIN || 'https://a-friend-cabinet.anton-gorokhovatsky.chatgpt.site');
if (service.href !== service.origin + '/' ||
    (service.protocol !== 'https:' && !(service.protocol === 'http:' && service.hostname === '127.0.0.1'))) {
  throw new Error('AF_PAGES_API_ORIGIN must be the cabinet HTTPS origin.');
}

const html = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <meta name="robots" content="noindex, nofollow">
  <meta name="af-api-origin" content="${service.origin}">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; font-src 'self' blob: data:; connect-src 'self' ${service.origin}; img-src 'self' blob: data:; media-src blob:; base-uri 'none'; form-action 'none'">
  <title>Вход в A–Friend</title>
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="${base}styles.css">
  <link rel="stylesheet" href="${base}member.css">
  <link rel="stylesheet" href="${base}guide-reader.css">
  <script type="module" src="${base}member.js"></script>
</head>
<body class="member-site">
  <a class="skip" href="#content">К содержанию</a>
  <header class="masthead member-masthead wrap">
    <a class="wordmark" href="${base}" data-route="/account/">A–Friend</a>
    <button class="member-signout" type="button" hidden>Выйти</button>
  </header>
  <nav class="member-nav" aria-label="Разделы A–Friend" hidden>
    <div class="wrap">
      <ul role="list">
        ${cabinetNavigation.map(([route, label]) => {
          const section = route.slice('/account/'.length);
          const href = section ? base + '#/' + section : base;
          return `<li><a href="${href}" data-route="${route}">${label}</a></li>`;
        }).join('\n        ')}
      </ul>
    </div>
  </nav>
  <main id="content" class="member-content wrap">
    <section class="member-login" aria-labelledby="entry-heading">
      <header>
        <h1 id="entry-heading">Вход в A–Friend</h1>
        <p class="member-description">Гиды, привилегии и издания A–House доступны по подписке.</p>
      </header>
      <form class="sign-in" method="post" aria-label="Вход">
        <label class="sign-in-field">
          <span>Логин</span>
          <input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="48" required disabled>
        </label>
        <label class="sign-in-field">
          <span>Пароль</span>
          <input name="password" type="password" autocomplete="current-password" maxlength="256" required disabled>
        </label>
        <button class="action" type="submit" disabled>Войти</button>
      </form>
      <noscript><p>Для входа включите JavaScript в браузере.</p></noscript>
    </section>
    <p class="member-status" role="status" tabindex="-1" hidden></p>
    <div id="member-view" hidden></div>
  </main>
  <footer class="footer wrap"><a href="https://anton-gorokhovatsky.github.io/a-house/">Сайт A–House</a></footer>
</body>
</html>
`;

await rm(output, { recursive: true, force: true });
const entries = [
  'index.html', '404.html', 'about/index.html', 'benefits/index.html', 'guides/index.html',
  'guides/saint-petersburg/index.html', 'guides/tokyo/index.html', 'guides/suzdal/index.html',
  'calendar/index.html', 'calendar/archaeology-of-the-future/index.html',
  'news/index.html', 'news/design-museum-gent/index.html', 'news/sculpt/index.html'
];
for (const name of entries) {
  const path = join(output, name);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, html);
}
await copyFile(new URL('member.mjs', assets), join(output, 'member.js'));
await copyFile(new URL('member.css', assets), join(output, 'member.css'));
await copyFile(new URL('guide-reader.mjs', assets), join(output, 'guide-reader.js'));
await copyFile(new URL('guide-reader.css', assets), join(output, 'guide-reader.css'));
const pdfjs = new URL('../node_modules/pdfjs-dist/', import.meta.url);
const pdfOutput = join(output, 'pdfjs');
await mkdir(pdfOutput);
for (const [source, destination] of [
  ['legacy/build/pdf.min.mjs', 'pdf.mjs'],
  ['legacy/build/pdf.worker.min.mjs', 'pdf.worker.mjs'],
  ['legacy/web/pdf_viewer.mjs', 'pdf_viewer.mjs'],
  ['legacy/web/pdf_viewer.css', 'pdf_viewer.css'],
  ['legacy/web/images', 'images'],
  ['cmaps', 'cmaps'],
  ['standard_fonts', 'standard_fonts'],
  ['wasm', 'wasm'],
  ['iccs', 'iccs'],
  ['LICENSE', 'LICENSE']
]) {
  await cp(new URL(source, pdfjs), join(pdfOutput, destination), { recursive: true });
}
const stylesheet = await readFile(new URL('../styles.css', import.meta.url), 'utf8');
await writeFile(join(output, 'styles.css'), stylesheet.replaceAll('url("/media/', 'url("./media/'));
const fontDirectory = join(output, 'media', 'fonts');
await mkdir(fontDirectory, { recursive: true });
for (const font of ['apercu-condensed-pro-medium.woff2', 'apercu-pro-regular.woff2', 'times-new-roman-cyr-condensed.woff2']) {
  await copyFile(new URL('media/fonts/' + font, assets), join(fontDirectory, font));
}
console.log('Built the A–Friend cabinet and guide reader.');
