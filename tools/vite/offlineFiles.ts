import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

const WORKER = 'sw.js';
/** The folders of public/ without map files. */
const PUBLIC_FOLDERS = ['', 'icons/'];
/** For the host, not for the game. */
const NOT_SERVED = new Set(['_headers', '404.html']);

type Content = string | Uint8Array;

function readPublicFiles(publicDir: string): [string, Content][] {
  return PUBLIC_FOLDERS.flatMap((folder) =>
    readdirSync(join(publicDir, folder), { withFileTypes: true })
      .filter((entry) => entry.isFile() && !NOT_SERVED.has(entry.name))
      .map((entry): [string, Content] => [
        `${folder}${entry.name}`,
        readFileSync(join(publicDir, folder, entry.name)),
      ]),
  );
}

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
      const { [WORKER]: worker, ...game } = bundle;
      if (worker?.type !== 'chunk') this.error(`${WORKER} was not built`);
      if (worker.imports.length > 0) this.error(`${WORKER} must not import other files`);
      const files = [
        ...Object.entries(game).map(([name, output]): [string, Content] => [
          name,
          output.type === 'chunk' ? output.code : output.source,
        ]),
        ...readPublicFiles(publicDir),
      ].sort(([a], [b]) => (a < b ? -1 : 1));
      const names = files.map(([name]) => name);
      if (!names.includes('index.html')) this.error('index.html is missing from the offline files');
      const hash = createHash('sha256');
      for (const [name, content] of files) hash.update(name).update(content);
      worker.code = worker.code
        .replaceAll('__APP_FILES__', JSON.stringify(names))
        .replaceAll('__APP_VERSION__', JSON.stringify(hash.digest('hex').slice(0, 12)));
    },
  };
}
