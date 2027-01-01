# M8 measured baseline

Measured 2026-12-31 on desktop, in an Android emulator and in an iOS simulator. None of these predicts a real phone; phone
results belong in [mobile-verification.md](mobile-verification.md).

## Sizes

| What | Size |
|---|---|
| Files of the game itself, saved for offline play | 50 files, 4.2 MB, or 1.4 MB with gzip |
| Map pieces saved for offline play | At most 150, about 8 MB |
| Android app, optimized | 7.1 MB, with the whole town |
| Android app for testing | 11.7 MB |

The game rides as before; see [m7-baseline.md](m7-baseline.md) for frame times.

## Website: automated checks

`tests/e2e/offline.spec.ts` runs in Chromium, Firefox and WebKit against a server that the test switches off or updates, and that redirects like
Cloudflare Pages:

- Names, colors and icon sizes for installing are right.
- After one visit, the game opens in town with its map, credits and info page while the server is off.
- A new version appears with the next visit, works without a connection afterwards, and removes the files of the old one.
- A second visit asks only for what may have changed. Chromium and Firefox do not download anything twice on the first visit either;
  WebKit downloads the game's own files once more for offline use.

Two problems were found this way. Chromium puts off looking for a new version while the game is open, so the game now asks for it at
every start. A host's redirect from `index.html` would have broken offline play on the real website only, so files are saved without it.

`npm run smoke` checks the published website; its results belong in the [roadmap](../../ROADMAP.md).

## Android app

Built here and by GitHub. Checked by hand in an emulator with Android 17 (1280 x 2856, WebView 145), both as a test build and, more briefly, as
an optimized build signed with a throwaway key:

- Starts in town in full screen, upright and sideways. The stick, Jump and the menus work by touch.
- Back pauses a ride, closes the outfits, and then leaves without losing the ride. Home pauses too.
- The outfit is remembered after the app was closed.
- It cannot reach the network, and links open in the phone's browser.

Android shows its own "Viewing full screen" tip once, which needs a tap.

## iOS app

Built by GitHub with Xcode 27 for the simulator and started there (iPhone 18 Pro). Two screenshots show the rider standing at the start in
town, with the controls, score and credits clear of the notch. Nobody rode it: touch, sound, rotation and speed were not checked.

That copy drew at half the resolution and without traffic. With the normal settings, GitHub's Mac stopped responding twice after the
simulator step began. The likely reason is that it draws without a graphics chip, but this was not proven, so the first run on a real
iPhone should include the performance test.

## Not checked

Any real phone with these builds, installing from a phone's browser, sound in the apps, and everything that needs a store account.
