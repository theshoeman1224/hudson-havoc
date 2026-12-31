# Mobile verification

**Status: M2 checks pending.** On 2026-12-31 the user reported that the hosted M0 page worked on their physical phone.
The model, browser and measurements were not recorded. Touch controls have only been tested in emulated phones, which
say nothing about performance, comfort or iOS quirks.

## Open the game on a phone

The simplest route is https://hudson-havoc.pages.dev, which `npm run deploy` updates.

To test an unpublished build, run `npm run build`, then use one of these:

- **Android over USB (not exposed to the network):** enable USB debugging, run `npm run preview` and
  `adb reverse tcp:4173 tcp:4173`, then open `http://localhost:4173` on the phone.
- **iPhone, or Android over Wi-Fi:** run `npm run preview:lan` on a trusted network and open the printed Network
  address. Stop the server afterwards. The computer's firewall may need to allow port 4173.

## Checklist

Repeat on one Android phone (Chrome) and one iPhone (Safari).

1. Push the left stick up to go, steer with the same thumb and tap Jump, all at once. Pull down to brake and reverse.
   Note any accidental braking, lost speed in sharp turns, or accidental jumps while looking around.
2. Swiping, pinching, double-tapping and long-pressing never scroll, zoom or select anything.
3. Drag the upper part of the view to look around while riding.
4. Rotate the phone both ways while riding. Nothing stays stuck, and no control is hidden by the notch.
5. Switch to another app for 30 seconds and return. The pause menu is open and Resume works.
6. Pause, then run **Performance test (30 s)** at Medium quality. Record the results.
7. Open `/?test=600&props=100` for the 10-minute run. Record the results, heat, and any reload or crash.

If more than a few percent of frames are below 30 FPS, repeat step 6 at Low quality. A large gain means the limit is
pixel fill rate; little change points to CPU or physics cost.

## Results

| Date | Device / OS / browser | Test | Quality | FPS | Frame p95 | Below 30 FPS | CPU mean / p95 | Notes |
|---|---|---|---|---|---|---|---|---|
| 2026-12-31 | Not recorded | M0 page | | | | | | User reported that it works |
