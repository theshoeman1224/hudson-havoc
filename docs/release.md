# Releasing

## Website

```sh
npm run check     # every quality gate
npm run deploy    # builds and publishes to https://hudson-havoc.pages.dev
npm run smoke     # checks the published version like a first visitor, also without a connection
```

`npm run smoke -- <address>` checks another address. To go back to an earlier version, use **Rollback** on the deployment in the Cloudflare
dashboard, or check out the earlier commit and deploy it.

## Android

Needs Node.js 24 and Android Studio (or its SDK with platform 37, and a JDK 21).

```sh
npm run app:android    # android/app/build/outputs/apk/debug/app-debug.apk
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

GitHub also keeps the result of every build for 14 days: **Actions → Phone apps → hudson-scooter-debug-apk**. Test builds are
signed with a throwaway key, so uninstall the old one before installing a build from another computer.

For a store, raise `versionCode` and `versionName` in `android/app/build.gradle`, run `npm run app:sync`, and let Android Studio
create the signed bundle (**Build → Generate Signed App Bundle**). Keep the signing key and its passwords out of this repository and
in a safe place: without them the app cannot be updated.

## iOS

Needs a Mac with Xcode 27 and Node.js 24. Run `npm run app:sync`, open `ios/App/App.xcodeproj`, choose your team under **Signing &
Capabilities**, and run it on a phone. A free Apple account is enough for your own phone; TestFlight and the App Store need the
paid developer program. Without a Mac, GitHub builds the app for the simulator and keeps screenshots: **Actions → Phone apps**.

## Icons and native projects

`public/icons/icon.svg` is the source of all icons; `node tools/render-icons.mjs` redraws them. After a Capacitor update, follow its
migration guide and refresh Android's lock files as described in `android/build.gradle`.

## Store requirements

Reviewed on 2026-12-31. Rules change; check again before submitting.

| Requirement | State |
|---|---|
| Google Play: new apps must target Android 16 (API 36) or higher | Met: targets API 37 |
| App Store: built with Xcode 26 or later | Met by the GitHub build (Xcode 27) |
| Both: a link to a privacy policy, in the app and in the store | Ready: `/about`, linked in the pause menu |
| App Store 4.2: more than a repackaged website | Likely fine: a complete game that works offline. Apple decides |
| App Store 5.2, and Play's counterpart: only content you may use | Own art and sound. Map credits are in the game, as the ODbL requires |
| App Store: reasons for using certain system functions (privacy manifest) | To check when uploading; the app itself uses none, Capacitor declares its own |
| Google Play: data safety and content rating forms | Open. The answer is that no data is collected or shared |
| Signing, developer accounts, screenshots, descriptions, age rating | Open; these need the owner |

Before a store release, also decide:

- **Names.** The game uses the name of a real town. It shows no business names or logos, and `/about` says that it is fiction.
- **The start.** Every ride starts in the driveway of a real house. Consider whether that is fine in a store.
