# Mobile verification

**Status: M2 accepted on one Android phone.** The 30-second test and control feel were checked by the user on 2026-12-31.
**Not done:** the 10-minute run, which the user chose to assume passes, and any test on an iPhone. The individual
rotation, notch, gesture and app-switching checks below were not reported either.

## Open the game on a phone

The simplest route is https://hudson-havoc.pages.dev, which `npm run deploy` updates.

To test an unpublished build, run `npm run build`, then use one of these:

- **Android over USB (not exposed to the network):** enable USB debugging, run `npm run preview` and
  `adb reverse tcp:4173 tcp:4173`, then open `http://localhost:4173` on the phone.
- **iPhone, or Android over Wi-Fi:** run `npm run preview:lan` on a trusted network and open the printed Network
  address. Stop the server afterwards. The computer's firewall may need to allow port 4173.

## Checklist

Repeat on one Android phone (Chrome) and one iPhone (Safari).

1. Push the left stick up to go, steer with the same thumb and tap Jump, all at once. Repeat with **Swap stick and Jump** on. Pull down to brake and reverse.
   Note any accidental braking, lost speed in sharp turns, or accidental jumps while looking around.
2. Swiping, pinching, double-tapping and long-pressing never scroll, zoom or select anything.
3. Drag the upper part of the view to look around while riding.
4. Rotate the phone both ways while riding. Nothing stays stuck, and no control is hidden by the notch.
5. Switch to another app for 30 seconds and return. The pause menu is open and Resume works.
6. Pause, then run **Performance test** (30 s) at Medium quality. Record the results.
   Then pause, press **Test block**, and run it again there.
7. Open `/?test=600&props=100` for the 10-minute run. Record the results, heat, and any reload or crash.
8. Tricks (M4): tap Jump, then tap it again in the air. Repeat with the stick to the side, pulled down and pushed up. Note whether the
   trick you wanted comes out, whether pulling down costs unwanted speed on landing, and any surprise wipeouts.
9. Score (M4): the points above the rider are readable without hiding the way ahead, upright and sideways. Pause, then
   **End ride**, and check that the summary fits.

10. Open **Pause → Rider & outfit** in both orientations. Check the face and hair inside Hot dog and Pickle.
    Switch riders in Rocker and Emo. Check both preview angles, tap Done and Resume, then jump and crash.
    Verify that the player keeps the same score when changing clothes and the same rider and outfit after reload.
11. Traffic (M6): on the town map, stand beside Central Street, then ride along with the vehicles for a few minutes. Note any
    that appear or vanish in view, get stuck, or overlap. Run the performance test at Traffic **Off** and **Busy** and record both.
12. Installed website (M8): open the address once, add it to the home screen, turn on airplane mode, and start it from the icon. The ride
    starts in town. Ride out of the saved part: the game keeps you inside and says nothing wrong.
13. Android app (M8): install the APK (see [releasing](../release.md)). Check the icon, the start, sound, Back, switching apps, and the
    links at the bottom of the pause menu. Run the performance test and compare it with the browser.

If more than a few percent of frames are below 30 FPS, repeat step 6 at Low quality. A large gain means the limit is
pixel fill rate; little change points to CPU or physics cost.

## Results

| Date | Device / OS / browser | Test | Quality | FPS | Frame p95 | Below 30 FPS | CPU mean / p95 | Notes |
|---|---|---|---|---|---|---|---|---|
| 2026-12-31 | Not recorded | M0 page | | | | | | User reported that it works |
| 2026-12-31 | Samsung S24 Ultra / Android / Firefox | 30 s, 100 props, upright | Medium | 66 | 18.0 ms | 0.0% | 2.9 / 4.0 ms | Physics 0.9 / 2.0 ms, 567 x 1012. User: stick and jumps feel good |
| | Same phone | 10-minute run | | | | | | **Not run**; assumed to pass by the user |
| 2026-12-31 | User's phone (M3 costumes) | Look and feel | | | | | | User: everything looks good. No measurements taken |

## Sound on an iPhone

Fixed on 2027-01-01 without an iPhone at hand, so please check, in Safari at https://hudson-havoc.pages.dev. Turn the volume up first.

1. Close old tabs of the game and open it again, twice, so that the new version is there.
2. Put the silent switch **on** (or choose Silent Mode). Ride with the left thumb only. A yellow sound button shows at the top right.
3. Tap it. It disappears, a sound plays, and the motor hums, although the phone is silent.
4. Go to the home screen, return, and tap **Resume**. Sound is back.
5. Let somebody call, decline, and return to the game. Sound is back after the next tap.
6. Play music in another app, then open the game and tap. The music stops. Mute the game in the pause menu; the music may go on.

If a step fails, write down the iPhone model, the iOS version, and whether the yellow button was visible.
