import { mkdir, writeFile } from 'node:fs/promises';

const address = new URL(process.env.AF_LOGIN_URL || '');
if (address.protocol !== 'https:' || address.username || address.password ||
    address.pathname !== '/login/' || address.search || address.hash) {
  throw new Error('AF_LOGIN_URL must be an HTTPS address ending in /login/.');
}

const href = address.href.replaceAll('&', '&amp;').replaceAll('"', '&quot;');

await mkdir('_site', { recursive: true });
await writeFile('_site/index.html', [
  '<!doctype html>',
  '<html lang="ru">',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  '<meta name="robots" content="noindex, nofollow">',
  '<meta name="referrer" content="no-referrer">',
  '<meta http-equiv="refresh" content="0;url=' + href + '">',
  '<title>Вход в A–Friend</title>',
  '<main><h1>A–Friend</h1>',
  '<p><a href="' + href + '">Открыть вход в кабинет</a></p></main>',
  '</html>',
  ''
].join('\n'));
