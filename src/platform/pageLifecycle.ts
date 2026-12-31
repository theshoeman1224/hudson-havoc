export interface PageLifecycleHandlers {
  /** The page went to the background: app switch, tab change or screen lock. */
  readonly onHidden: () => void;
  /** Held input can no longer be trusted, e.g. a key-up may have gone to another window. */
  readonly onInputInterrupted: () => void;
}

/** Watches for interruptions from outside the game. Returns a function that stops watching. */
export function watchPageLifecycle(handlers: PageLifecycleHandlers): () => void {
  const listeners = new AbortController();
  const { signal } = listeners;
  document.addEventListener(
    'visibilitychange',
    () => {
      handlers.onInputInterrupted();
      if (document.visibilityState === 'hidden') {
        handlers.onHidden();
      }
    },
    { signal },
  );
  window.addEventListener('blur', handlers.onInputInterrupted, { signal });
  window.addEventListener('orientationchange', handlers.onInputInterrupted, { signal });
  return () => {
    listeners.abort();
  };
}
