import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

const WORKER = 'sw.js';
/** The folders of public/ without map files. */
const PUBLIC_FOLDERS = ['', 'icons/'];
/** Instructions for the host, not files it serves. */
const NOT_SERVED = new Set(['_headers']);

/**
 * Writes the list of the game's own files and a version into the service worker. Map files are
 * not among them: the service worker saves those as they are used.
 */
export function offlineFiles(): Plugin {
  let publicDir = '';
  return {
    name: 'offline-files',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      ({ publicDir } = config);
    },
    generateBundle(_, bundle) {
      const files = new Map<string, string | Uint8Array>();
      for (const [name, output] of Object.entries(bundle)) {
        if (name !== WORKER) files.set(name, output.type === 'chunk' ? output.code : output.source);
      }
      for (const folder of PUBLIC_FOLDERS) {
        for (const entry of readdirSync(join(publicDir, folder), { withFileTypes: true })) {
          if (entry.isFile() && !NOT_SERVED.has(entry.name)) {
            files.set(`${folder}${entry.name}`, readFileSync(join(publicDir, folder, entry.name)));
          }
        }
      }
      const names = [...files.keys()].sort();
      if (!names.includes('index.html')) this.error('index.html is missing from the offline files');
      const hash = createHash('sha256');
      for (const name of names) hash.update(name).update(files.get(name) ?? '');
      const worker = bundle[WORKER];
      if (worker?.type !== 'chunk') this.error(`${WORKER} was not built`);
      if (worker.imports.length > 0) this.error(`${WORKER} must not import other files`);
      worker.code = worker.code
        .replaceAll('__APP_FILES__', JSON.stringify(names))
        .replaceAll('__APP_VERSION__', JSON.stringify(hash.digest('hex').slice(0, 12)));
    },
  };
}
