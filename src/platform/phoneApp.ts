/** Whether this is the Android or iOS app instead of a browser. */
export const isPhoneApp = (): boolean => 'Capacitor' in window;

/**
 * Calls back when Android's Back button is pressed in the app. MainActivity.java sends the event,
 * and puts the app into the background unless `goBack` returns true.
 */
export function watchBackButton(goBack: () => boolean): void {
  window.addEventListener('backbutton', (event) => {
    if (goBack()) event.preventDefault();
  });
}
