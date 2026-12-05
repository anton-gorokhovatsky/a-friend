import { createHash, randomUUID } from 'node:crypto';
import { link, mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { roomRequestIdPattern } from './room-form.mjs';
export * from './room-form.mjs';

export function openRoomRequests(directory = fileURLToPath(new URL('./.private/room-requests/', import.meta.url))) {
  function accountDirectory(accountId) {
    return join(directory, createHash('sha256').update(accountId).digest('hex'));
  }

  async function list(accountId) {
    const root = accountDirectory(accountId);
    let names;
    try {
      names = await readdir(root);
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
    const paths = names.filter(name => name.endsWith('.json') && roomRequestIdPattern.test(name.slice(0, -5)));
    const records = await Promise.all(paths.map(async name => JSON.parse(await readFile(join(root, name), 'utf8'))));
    return records.sort((first, second) => second.createdAt.localeCompare(first.createdAt));
  }

  async function save(accountId, fields) {
    const root = accountDirectory(accountId);
    const path = join(root, fields.id + '.json');
    const temporary = join(root, '.' + randomUUID());
    await mkdir(root, { recursive: true, mode: 0o700 });
    await writeFile(temporary, JSON.stringify({ ...fields, createdAt: new Date().toISOString() }), {
      flag: 'wx',
      mode: 0o600
    });
    try {
      await link(temporary, path);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    } finally {
      await unlink(temporary);
    }
  }

  return { list, save };
}
