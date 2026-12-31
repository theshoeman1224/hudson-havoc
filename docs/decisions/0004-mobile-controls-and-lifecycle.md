# 0004: Mobile controls, pausing and graphics recovery

Status: accepted; the user confirmed the one-stick feel on a Samsung S24 Ultra | 2026-12-31

## Decision

- **Plain HTML controls with Pointer Events**, no control library. Each finger is tracked by pointer id.
- **One stick under the left thumb does all the riding:** sideways steers, up goes, down brakes and then reverses. It
  appears where the thumb lands. The user chose this after finding the first layout's corner Go button awkward on a phone.
- **Go and Brake are on or off, not gradual.** They press after a short push and release later than they press, so
  steering does not flicker them.
- **The right thumb only jumps,** anywhere in the lower right 40% of the screen. That also leaves room for a trick button.
- **The camera is dragged in the space above and between the two thumb areas.**
- **All devices feed one merged input.** Pausing, focus loss, rotation and cancelled touches release everything, and a
  finger that stays down is ignored until it is lifted.
- **Going to the background opens the pause menu.** The session survives; the player chooses when to continue.
- **After looking around,** the camera swings back behind the rider shortly after release.
- **Graphics quality changes only the pixel density cap** (1, 1.5 or 2.5). It is the setting most likely to matter on
  phones, and nothing else in the scene is expensive enough to need a switch yet.
- **Lost graphics:** the game pauses and continues the same session if the browser restores them. If not, Restart
  creates a new canvas, because a canvas whose context is gone cannot get another.
- **Saved settings** are versioned and hold only quality and the performance display. Invalid data becomes defaults.
- **The performance test** restarts the scene and rides a fixed script with 100 props, so devices are comparable.

## Alternatives

| Alternative | Why not |
|---|---|
| Go, Brake and Jump buttons under the right thumb | Built first; Go had to be held in the corner nearly all the time and felt awkward |
| The same buttons moved along the thumb's arc | Closest to the first layout, but Go must still be held |
| Go wherever the right thumb rests, with flicks to jump and brake | Hidden gestures, and jumping shares a thumb with speed |
| Automatic acceleration | Least thumb work, but standing still means holding Brake |
| Fixed joystick position | Easy to miss without looking |
| Tilt steering | Needs a permission prompt on iPhone and is hard to calibrate |
| Forcing landscape | Not available in iPhone browsers; portrait works, with a hint to turn the phone |
| Automatic quality scaling | Deferred until phones have been measured |

## Not included

There is no camera shake or other non-essential motion, so no reduced-motion switch exists yet. Add one with the first
such effect. Fullscreen and installable app behavior belong to M8.
