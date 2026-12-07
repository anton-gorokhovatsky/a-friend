import { withCatalogSources } from './catalog-sources.mjs';

export const publicAssets = new Set([
  '/media/fonts/times-new-roman-cyr-condensed.woff2',
  '/media/fonts/apercu-condensed-pro-medium.woff2',
  '/media/fonts/apercu-pro-regular.woff2'
]);

export function createLibrary(catalog) {
  if (catalog.version !== 1 || !Array.isArray(catalog.sections) || !catalog.room?.photo) {
    throw new Error('Invalid A–Friend catalog.');
  }
  const librarySections = withCatalogSources(catalog.sections);
  const room = catalog.room;
  const news = librarySections.find(section => section.id === 'news');
  const openingArticleId = catalog.openingArticleId;
  if (!news?.items.find(item => item.id === openingArticleId)?.photo) throw new Error('The featured A–News article is missing.');

  const validCabinetAsset = /^\/(?:media|article-media)\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.[a-z0-9]+$/i;
  const participantMedia = new Map();
  const siteAssets = new Map();

  function addSiteAsset(path, groups) {
    if (!validCabinetAsset.test(path)) throw new Error('Invalid cabinet asset path: ' + path);
    const existing = siteAssets.get(path);
    if (existing === null) return;
    siteAssets.set(path, groups ? new Set([...(existing || []), ...groups]) : null);
  }

  for (const path of publicAssets) addSiteAsset(path);
  addSiteAsset('/media/' + room.photo.file);

  for (const { items } of librarySections) {
    for (const item of items) {
      if (item.photo?.file) addSiteAsset('/media/' + item.photo.file, item.groups);
      for (const photo of item.photos || []) addSiteAsset('/media/' + photo.file, item.groups);
      if (item.photo?.src?.startsWith('/article-media/')) addSiteAsset(item.photo.src, item.groups);
      for (const [, path] of (item.html || '').matchAll(/(?:src|href)="(\/(?:media|article-media)\/[^"#?]+)"/g)) {
        addSiteAsset(path, item.groups);
      }
      for (const file of item.documents || []) {
        if (file.path) addSiteAsset('/media/' + file.path, item.groups);
      }
      for (const { asset } of [...(item.documents || []), ...(item.videos || [])]) {
        if (!/^[a-z0-9-]+\.(?:pdf|mp4|webm)$/.test(asset || '')) continue;
        const groups = participantMedia.get(asset) || new Set();
        for (const group of item.groups || ['friend']) groups.add(group);
        participantMedia.set(asset, groups);
      }
    }
  }
  function siteAssetAllowed(path, profile) {
    const groups = siteAssets.get(path);
    return groups === null || groups?.has(profile.group) || false;
  }

  function participantMediaAllowed(asset, profile) {
    return participantMedia.get(asset)?.has(profile.group) || false;
  }

  return { librarySections, room, openingArticleId, siteAssets, siteAssetAllowed, participantMediaAllowed };
}

export function entriesFor(section, profile) {
  return section.items.filter(item => !item.groups || item.groups.includes(profile.group));
}
