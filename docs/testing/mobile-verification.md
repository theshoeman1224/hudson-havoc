# Mobile verification: M0

**Status: partly verified.** On 2026-12-31 the user reported that the hosted page works on their physical phone.
The phone model, browser, measurements and individual checklist results were not recorded, so performance and the
second platform (Android or iPhone) are still open. Emulated phone viewports and desktop WebKit are not evidence of
phone performance, touch behavior or iOS compatibility.

## Connect a phone

The simplest route is https://hudson-havoc.pages.dev, which `npm run deploy` updates.

To test an unpublished build, run `npm run build`, then use one of these:

- **Android over USB (not exposed to the network):** enable USB debugging, run `npm run preview` and
  `adb reverse tcp:4173 tcp:4173`, then open `http://localhost:4173` on the phone.
- **iPhone, or Android over Wi-Fi:** run `npm run preview:lan` on a trusted network and open the printed Network
  address. Stop the server afterwards. The computer's firewall may need to allow port 4173.

## Checklist

Repeat on one Android phone (Chrome) and one iPhone (Safari).

1. The scene appears and bodies fall onto the ramp. Note any error message.
2. One-finger drag orbits and pinch zooms, without scrolling or zooming the page.
3. Rotate the phone both ways. The scene fills the screen and the panel avoids the notch.
4. Switch to another app for 30 seconds and return. The scene resumes without a jump.
5. Tap **Restart scene** ten times. It restarts each time.
6. For `?bodies=60`, `?bodies=200` and `?bodies=500`: restart, wait 6 seconds and record the panel values.
7. Leave `?bodies=200` open for 10 minutes. Record the values again and note heat, reloads or crashes.

If FPS is below 30, repeat with `?dpr=1`. A large gain means the limit is pixel fill rate; little change points to
CPU or physics cost.

## Results

| Date | Device / OS / browser | Bodies | dpr | FPS | Frame p95 | CPU mean / p95 | Physics step | Notes |
|---|---|---|---|---|---|---|---|---|
| 2026-12-31 | Not recorded | Not recorded | | | | | | User reported that it works |
