# 0012: An installable website, and phone apps that bring everything along

Date: 2026-12-31. Status: accepted for M8. Stores, signing, prices and the app's public identity are for the user to decide.

## Context

The game should open fast, work on a bad connection, and be available as an Android and iOS app, without a server of its own, without
collecting data, and without a second code base.

## Decision

1. **The website stays on Cloudflare Pages** as static files. Search engines are still asked to leave it out.
2. **A small service worker of our own** makes it installable and playable offline. It saves all files of the game itself (about 4 MB) and
   the 150 map pieces used last (about 8 MB), not the whole map.
   - The page and the map's manifest come from the network first, so a connected player always gets the newest version.
   - Everything with a hash in its name comes from storage first.
   - A new version is downloaded in the background and replaces the old one when the game is next opened without a page of
     the old version around. Nothing reloads by itself during a ride.
   - The build writes the file list and a version into `sw.js` (`tools/vite/offlineFiles.ts`), so nobody has to maintain them.
3. **Capacitor 9 wraps the same build** as Android and iOS apps, in `android/` and `ios/`. It was planned from the start because the
   game is a web page already. It adds one runtime package and no plugins.
4. **The apps bring all files along**, 7 MB for Android. They need no network: the Android app does not even ask for permission
   to use it, and its settings are left out of cloud backups.
5. **Android's Back button** closes a page, then pauses, then leaves. `MainActivity` sends it to the page as an event.
6. **Both apps are built by GitHub** whenever they change, and the iOS app is started in a simulator, because there is no Mac here.
7. **One page for privacy, credits and licenses** (`/about`), linked in the pause menu. Both stores require such a link.

## Alternatives

- *Workbox or a Vite PWA plugin*: more features and a larger dependency tree than 200 lines need.
- *Saving the whole map*: 15 MB nobody asked for, against the plan in ARCHITECTURE.md.
- *Asking "Update now?"*: an interruption without a benefit, since connected players get the new version anyway.
- *A Trusted Web Activity for Android*: smaller, but needs the website, and has no counterpart on iOS.
- *Apps that load the website*: always current, but a repackaged website, which Apple rejects, and useless offline.

## Consequences

- Publishing the website does not update the apps; they need a new build.
- The Capacitor command needs Node.js 24. Everything else still works with 22.
- The app id `app.hudsonhavoc.game` cannot change after the first store release. Decide before.
