# 0006: Sound

Status: accepted for M3 | 2026-12-31

## Decision

- **Retro arcade style.** The user chose it on a listening page that compared realistic, cartoon and retro sounds.
- **All sounds are synthesized in the browser** with Web Audio (`src/audio/retroSounds.ts`): square waves and coarse noise.
  There are no audio files, licenses, downloads or audio libraries.
- **Rules are separate from playback.** `RideSounds` turns game events and rider state into sounds and knows nothing about
  browsers. `SoundPlayer` owns the browser's audio.
- **Bumps are game events.** Physics reports contacts, and the rider simulation turns them into one `bumped` event per
  touch, with the target (loose object or wall) and the force. Scoring can use it later.
- **Sounds that cannot be heard are dropped, never queued**: before the first input, while muted, and in the background.
  Audio is suspended in those states to save power.
- **Volume and mute** are in the pause menu and remembered with the other settings. Changing them plays a sample.

## What plays when

| Sound | Trigger |
|---|---|
| Motor | Riding; pitch steps up with speed, and a little higher in the air. Eases to 75% volume at top speed, until the scooter accelerates again |
| Rolling | Wheels on the ground; duller on grass than on roads and ramps |
| Jump, landing, crash | The matching game event; landings are louder after longer flights |
| Bump | Riding into a loose object; louder for harder hits |
| Foam squish | Bumping a wall without crashing, and landing after 1.15 s or more in the air |
| Recovery tune | The rider gets back up |
| Horn | A vehicle has to brake for the rider or is stuck behind them; quieter from afar. Since 2027-01-01 each kind has its own: meep, beep, a grumpy note, a rubber quack and an ice cream tune |
| Turbo, gulp, munch (added on 2027-01-01) | Taking a gas can, a beer, a kiwi |
| Plop (added on 2027-01-01) | What happens 3 s after a kiwi |
| Hiccup (added on 2027-01-01) | Every hop of the scooter after a beer |
| Spring (added on 2027-01-01) | Sending people flying; several at once share one |
| Trick, success, launch, discovery (added in M4) | Starting a trick, landing one, a toaster firing, finding a secret |

## Consequences

- Browsers allow sound only after an input, and a touch counts when the finger lifts. On a phone, the first ride is
  silent until then. A "tap to start" screen would avoid that, but delays every start.
- **On iPhones** (added 2027-01-01, after a player reported trouble):
  - Safari treats web games as "ambient" sound, which the silent switch mutes without a word. The game now asks for "playback" through
    Safari's [Audio Session API](https://developer.mozilla.org/en-US/docs/Web/API/Audio_Session_API), so it is heard with the switch on.
    The price is that music from other apps stops. Muting the game gives it back.
  - Sliding a thumb does not unlock sound in Safari ([bug 248265](https://bugs.webkit.org/show_bug.cgi?id=248265)), and the stick is all
    sliding. Phones therefore show a yellow sound button until sound runs. It replaces a "tap to start" screen.
  - After a call, or in the background, Safari's audio can stay interrupted or claim to run in silence
    ([276016](https://bugs.webkit.org/show_bug.cgi?id=276016), [243727](https://bugs.webkit.org/show_bug.cgi?id=243727)). The next input
    then starts over with new audio.
- The motor is 10% quieter than on the listening page, and 25% quieter still at top speed. The user found the hum
  annoying over time (changed in M4).
- There is no background ambience such as birds or traffic. It was not part of the styles the user compared.

## Alternatives

| Alternative | Why not |
|---|---|
| Recorded samples | Need sourcing, license records and downloads |
| Babylon's audio engine | Adds code for spatial sound and streaming, which the game does not use |
| A sound library such as Howler or Tone.js | An extra dependency for about 300 lines of code |
