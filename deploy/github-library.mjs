import { createLibrary } from '../catalog.mjs';
import { partnerPhotoArchive, partnerPhotoFiles } from '../partner-gallery.mjs';

const cdnHosts = new Set(['release-assets.githubusercontent.com', 'objects.githubusercontent.com', 'github-releases.githubusercontent.com']);
const fileName = /^(?:catalog\.json|(?:assets|media)\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.[a-z0-9]+)$/i;
const hex = buffer => Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2, '0')).join('');

export function createGitHubLibrary(env) {
  const repository = env.AF_GITHUB_REPO;
  const indexId = env.AF_LIBRARY_INDEX;
  const archiveId = env.AF_LIBRARY_ARCHIVE;
  if (!/^[a-z0-9-]+\/[a-z0-9-]+$/i.test(repository || '') || !/^\d+$/.test(indexId || '') ||
      !/^\d+$/.test(archiveId || '') || !env.AF_GITHUB_READ_TOKEN || !/^[a-f0-9]{64}$/.test(env.AF_INDEX_SHA256 || '')) {
    throw new Error('Missing private GitHub library configuration');
  }
  let manifest;
  let library;
  const archiveUrls = new Map();

  function accountFetch(id, range) {
    const headers = {
      Accept: 'application/octet-stream',
      Authorization: 'Bearer ' + env.AF_GITHUB_READ_TOKEN,
      'User-Agent': 'A-Friend-cabinet',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (range) headers.Range = range;
    return fetch(`https://api.github.com/repos/${repository}/releases/assets/${id}`, { headers, redirect: 'manual' });
  }

  function downloadAddress(response) {
    const url = new URL(response.headers.get('Location') || '');
    if (url.protocol !== 'https:' || url.username || url.password || url.port || !cdnHosts.has(url.hostname)) {
      throw new Error('Unexpected GitHub asset destination');
    }
    return url;
  }

  function cdnFetch(url, range) {
    return fetch(url.href, { redirect: 'manual', headers: range ? { Range: range } : {} });
  }

  async function getManifest() {
    if (manifest) return manifest;
    let response = await accountFetch(indexId);
    if (response.status === 302) response = await cdnFetch(downloadAddress(response));
    if (!response.ok || Number(response.headers.get('Content-Length') || 0) > 1024 * 1024) {
      await response.body?.cancel();
      throw new Error('Library index is unavailable');
    }
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength > 1024 * 1024 || hex(await crypto.subtle.digest('SHA-256', bytes)) !== env.AF_INDEX_SHA256) {
      throw new Error('Library index does not match the published release');
    }
    const index = JSON.parse(new TextDecoder().decode(bytes));
    if (index.version !== 1 || !Number.isSafeInteger(index.bytes) || index.bytes < 1 || !index.files ||
        !Object.hasOwn(index.files, 'catalog.json')) throw new Error('Invalid library index');
    for (const [name, item] of Object.entries(index.files)) {
      if (!fileName.test(name) || !Number.isSafeInteger(item.offset) || item.offset < 0 || !Number.isSafeInteger(item.size) ||
          item.size < 1 || item.offset + item.size > index.bytes || !/^[a-f0-9]{64}$/.test(item.sha256)) {
        throw new Error('Invalid library file reference');
      }
    }
    manifest = index;
    return manifest;
  }

  async function readRange(file, start, end) {
    const { archive: { id, bytes }, offset } = file;
    const from = offset + start;
    const to = offset + end;
    const range = `bytes=${from}-${to}`;
    const archiveUrl = archiveUrls.get(id);
    let response;
    if (archiveUrl) {
      response = await cdnFetch(archiveUrl, range);
      if ([401, 403, 404].includes(response.status)) {
        await response.body?.cancel();
        archiveUrls.delete(id);
        response = undefined;
      }
    }
    if (!response) {
      response = await accountFetch(id, range);
      if (response.status === 302) {
        const address = downloadAddress(response);
        response = await cdnFetch(address, range);
        if (response.status === 206) archiveUrls.set(id, address);
      }
    }
    if (response.status !== 206 || response.headers.get('Content-Range') !== `bytes ${from}-${to}/${bytes}` ||
        Number(response.headers.get('Content-Length')) !== to - from + 1 || !response.body) {
      await response.body?.cancel();
      throw new Error('GitHub did not serve the requested file range');
    }
    return response;
  }

  async function find(name) {
    const photo = partnerPhotoFiles.get(name);
    if (photo) return { ...photo, archive: partnerPhotoArchive };
    const { files, bytes } = await getManifest();
    return Object.hasOwn(files, name) ? { ...files[name], archive: { id: archiveId, bytes } } : undefined;
  }

  async function getLibrary() {
    if (library) return library;
    const file = await find('catalog.json');
    if (file.size > 2 * 1024 * 1024) throw new Error('Library catalogue exceeds its size limit');
    const response = await readRange(file, 0, file.size - 1);
    const bytes = await response.arrayBuffer();
    if (hex(await crypto.subtle.digest('SHA-256', bytes)) !== file.sha256) throw new Error('Invalid library catalogue');
    library = createLibrary(JSON.parse(new TextDecoder().decode(bytes)));
    return library;
  }

  return { find, readRange, getLibrary };
}
