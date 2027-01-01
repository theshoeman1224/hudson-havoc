const SCRIPT = 'sw.js';

/** The phone apps bring all files along. */
const isInApp = (): boolean => 'Capacitor' in window;

/** The map files this page has loaded so far. */
function loadedMapFiles(): string[] {
  const names = performance.getEntriesByType('resource').map(({ name }) => name);
  return [...new Set(names)].filter((name) => new URL(name).pathname.includes('/world/'));
}

/**
 * Saves the game for playing without a connection. Call it once the game runs, so that it does
 * not compete with the start. The game works the same when this fails.
 */
export async function enableOfflinePlay(): Promise<void> {
  if (!import.meta.env.PROD || isInApp() || !('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register(SCRIPT);
    const registration = await navigator.serviceWorker.ready;
    registration.active?.postMessage(loadedMapFiles());
    // Chromium may put off its own check for a new version for as long as the game is open.
    await registration.update();
  } catch (error) {
    // Private windows and some settings forbid it, and the update needs a connection.
    console.info('Offline play is not available:', error);
  }
}
