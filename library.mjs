import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLibrary } from './catalog.mjs';
export { entriesFor, publicAssets } from './catalog.mjs';

export const dataDirectory = process.env.AF_DATA_DIR
  ? resolve(process.env.AF_DATA_DIR)
  : fileURLToPath(new URL('./.private/', import.meta.url));

const catalog = JSON.parse(readFileSync(join(dataDirectory, 'catalog.json'), 'utf8'));
export const library = createLibrary(catalog);
export const { librarySections, room, openingArticleId, siteAssets, siteAssetAllowed, participantMediaAllowed } = library;
