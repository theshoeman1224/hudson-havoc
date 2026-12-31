/** Reports page visibility changes. Returns a function that stops listening. */
export function watchPageVisibility(onChange: (visible: boolean) => void): () => void {
  const listener = (): void => {
    onChange(document.visibilityState === 'visible');
  };
  document.addEventListener('visibilitychange', listener);
  return () => {
    document.removeEventListener('visibilitychange', listener);
  };
}
