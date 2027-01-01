# 0007: Tricks, scoring and the sandbox

Status: accepted for M4; all numbers are proposals to be tuned by playing | 2026-12-31

## Decision

- **Tricks use the Jump control again, in mid-air.** Touch needs no extra button. The stick picks the trick: a tailwhip by
  default, a 360 spin while steering, a backflip while braking, a front flip while accelerating (added 2027-01-01).
- **A trick must be finished before landing.** Touching down in the middle is a wipeout; the last 20% is forgiven. A press
  with less than 0.3 s left in the air is never a trick, so pressing Jump early for the next jump is safe.
- **Tricks are timers in the simulation.** The turning is drawn only. The collider never rotates, and handling does not change.
- **The score is computed from game events alone** (`src/scoring/sessionScore.ts`). It never sees physics contacts. Each
  event, object, gadget and discovery pays at most once per session.
- **Objects count as knocked over when they leave their place**, by 0.4 m or 45 degrees, not when they are touched
  (`src/world/toppleWatch.ts`). Resting and repeated contact therefore cannot score, and chain reactions do.
- **Discoveries are data** (`EASTER_EGGS` in `src/world/playground.ts`) with three kinds of triggers: reach a place, knock
  over a set of objects, or land a trick over a place. Invalid definitions stop the game from starting, with the reason.
- **`Sandbox` holds one session's rules** and knows nothing about drawing, so tests play whole sessions with real physics.
- **Nothing about the score is stored or sent.** Restart, End ride and closing the page discard it.

## Points

| Action | Points |
|---|---|
| Jump without a trick | 0; it does not affect a combo either |
| Each trick in a landing | 100 |
| Each loose object, once per session | 10 |
| Each gadget, once per session | 10 |
| Each discovery, once per session | 250 |
| Each kid sent flying (set by the user on 2027-01-01) | 1,000 |
| Each adult sent flying (set by the user on 2027-01-01) | 250 |

Different kinds of actions within 4 s of each other form a combo. The multiplier is the number of different kinds, up to 5.
Repeats pay and restart the clock, but do not raise the multiplier. A crash ends the combo and keeps the score.

People pay for every hit, not once per session, because they get up again. Nobody can be hit while flying or dizzy, which lasts 3.9 s, and
riding slower than 1.5 m/s does not count. Kids and adults are one kind of action, so that a family alone pays exactly the sum of its members.

## Consequences

- Since the front flip came, a rider who keeps accelerating no longer gets a tailwhip, but a front flip. A tailwhip needs the stick or
  the keys released. Steering wins over accelerating, so spins work at full speed.
- `TRICK_HELP` in `src/ui/trickGuide.ts` must describe every trick, or the game does not compile.
- Plain jumps first earned 25 points. Removed at the user's request.
- Jump in mid-air used to do nothing. The test that expected that now expects a trick.
- Two giant toasters launch a rider who rolls over them. They ignore a parked one, so nobody can earn points by waiting.
- A combo can be kept alive by repeating one action. With no ranking or saved score, that seemed better than ending it
  while the player is still landing tricks.
- Each costume plays the same; neither the sandbox nor the score knows which one is worn.

## Alternatives

| Alternative | Why not |
|---|---|
| A separate trick button | One more control on a phone, where the user chose a one-stick layout |
| Automatic tricks on every jump | No decision and no risk, so little reason to reward them |
| Points when a contact is reported | Needs filtering for repeated contact, and misses chain reactions |
| Losing points after a crash | Punishes the slapstick that the game is about |
