# Hudson Scooter Simulator — Game Design
Status: initial design baseline | 2026-12-31
Working title only

## 1. Vision

A lighthearted, third-person arcade scooter sandbox set in a recognizable stylized version of Hudson, New Hampshire. Players choose a ridiculous costume, ride an electric stand-up scooter, perform exaggerated stunts, cause cartoon mischief, and discover local-inspired Easter eggs. The game prioritizes fun, accessibility, and exploration over simulation accuracy.

## 2. Confirmed requirements

| Area | Decision |
|---|---|
| Platforms | Desktop/mobile web first; Android and iOS packaging later |
| Game mode | Single-player, unrestricted free roaming |
| Scooter | Electric stand-up |
| Camera | Third-person chase camera |
| Movement | Arcade handling with exaggerated jumps |
| Crashes | Comedic ragdoll followed by automatic recovery |
| World | Hudson, NH; near-exact geography preferred; compression allowed if needed |
| Graphics | Stylized realism mixed with low-poly assets |
| Time | Fixed daytime |
| Buildings | Exterior exploration only |
| Traffic | Moving fictional vehicles |
| Character | Two preset riders, each with all four outfits |
| Progression | Every available costume and feature accessible from the start |
| Scores | Current session only; no lifetime score, ranking or leaderboard |
| Audio | Scooter, environmental and comedic sound effects; no background music required |
| Connectivity | No mandatory-online requirement established; avoid unnecessary network dependencies |
| Monetization | Not requested; out of scope |

## 3. Core loop

1. Start riding with the last selection. Change rider and outfit from Pause.
2. Explore streets and surroundings, interact with props and perform tricks.
3. Earn points through successful stunts, cartoon chaos and discoveries.
4. Recover automatically from crashes and continue exploring.
5. Pause, change outfit or end the session whenever desired.

No time limit, missions required for progress, grind, currencies, levels or locked content. A new session starts at zero. Refreshing/closing the app ends the session; pause and an OS background/resume do not reset an active session when it remains alive.

## 4. Controls

| Action | Desktop proposal | Mobile proposal |
|---|---|---|
| Steer | A/D or arrow keys | Left stick, sideways |
| Accelerate / brake | W/S | Same left stick: up to go, down to brake |
| Jump | Space | Jump button, right thumb |
| Trick | Space again in the air, with up (front flip), down (backflip), left or right (spin) or nothing (tailwhip) held | Jump again in the air; the stick chooses. The pause menu lists all tricks |
| Camera | Mouse/keyboard; chase follow default | Drag camera area |
| Pause | Escape | Pause button |

The one-stick mobile layout was chosen by the user on 2026-12-31 after trying the M2 buttons on a phone and comparing playable mock-ups. A setting swaps the sides of the stick and the Jump button (requested by the user on 2027-01-01). The other bindings are suggested initial defaults, not final requirements. Use a shared input action interface. Avoid accidental input when using menus; clear input on focus loss/touch cancellation. Test simultaneous steering, acceleration and jumping on actual phones. Controller support can be added later.

### Scooter feel

- Responsive, predictable acceleration and braking.
- Stable stand-up movement and steering at speed; no physically exact two-wheel balance required.
- Exaggerated jumps, air control and forgiving landing behavior.
- Classic’s top speed is 50 km/h in real meters and seconds. The view widens with speed so that it also feels fast (proposed values).
- Camera smoothing without excessive delay, clipping or disorienting movement.
- Tunable handling parameters independent of frame rate.
- Crash triggers use authored gameplay thresholds rather than real-world injury simulation.

### Scooter selection

**Pause → Scooters** offers every model from the start, independently of rider and outfit. Changing models
keeps the session, current velocity and any trick in progress. The next jump uses the new scooter.
Handling compares steering rates at the same share of top speed. Jump height is an estimate on level ground.

[Scooter lineup](docs/testing/scooter-lineup.png)

| Scooter | Design | Acceleration | Top speed | Handling | Jump height |
|---|---|---:|---:|---:|---:|
| Classic | Original teal deck | 9 m/s² | 50 km/h | 100% | 2.25 m |
| Hornet | Yellow stripes and a rear stinger | 15 m/s² | 43 km/h | 140% | 1.96 m |
| Redline | Red racing fairing and spoiler | 7 m/s² | 72 km/h | 80% | 1.69 m |
| Moonshot | Purple frame and twin rocket pods | 8 m/s² | 47 km/h | 110% | 4.84 m |
| Quackzilla | Crowned rubber duck in shades | 27 m/s² | 150 km/h | 150% | 5 m |

The user set Quackzilla’s top speed, handling and jump height. Remaining tuning values are provisional. All five use the same scoring, collision and recovery rules.

### Recovery

Riding -> crash/ragdoll -> automatic recovery -> riding.
During a crash, temporarily disable control and move the camera to safe follow behavior. Recover after a tunable short interval at a clear, nearby gameplay pose; avoid repeated collision loops. Retain the score across recovery. A manual reset can be a convenience feature, not required for normal recovery.

## 5. Riders and outfits

**Pause → Rider & outfit** offers Man and Woman. The two choices are independent, so changing the rider keeps the outfit.
Both riders have all four outfits immediately. The initial selection is Man in Hot dog.

- **Hot dog and Pickle** keep the foam shells. The woman's black fringe shows through both openings.
- **Rocker** has a studded jacket with a lightning bolt, ripped jeans and red shoes. The man wears a red mohawk and the woman has curly black hair.
- **Emo** has a pink streak, striped sleeves, a purple hood and a broken heart on the front and back.

A costume must look like a person wearing it: face, arms and legs stay visible. The user chose the foam mascot style on
2026-12-31 from playable mock-ups.

Future optional additions: banana, dinosaur and other silly costume concepts. They are not prerequisites for the first release.

Both fictional riders share a skeleton, animation set and gameplay collider. Interchangeable costume visuals must not grant gameplay advantages. No character creator, body customization or unlock mechanics. Keep silhouette readable and avoid obscuring riding controls.

## 6. World

- Use Hudson's broad street layout, elevation and recognizable public-facing scenery as geographic inspiration.
- Procedurally generate generic buildings and vegetation; customize selected benign local landmarks by hand.
- Avoid modeling private interiors, identifiable real residents or sensitive locations as gameplay targets.
- Add original ramps and environmental props as fictional gameplay elements; separate from the geographic base layer.
- Start with a compact fictional test block and then a limited representative map area.
- As built in M7 (proposed): 3.3 x 1.4 km of real streets, hills, roofs and trees, from the old library in the west to Benson Park in
  the east, with simple windows and doors. No names, signs or logos of real places. The user decided that every ride starts in the
  same driveway. The game opens in town; the pause menu switches to the test block.
- Play areas hold the fictional objects: a stunt field and a pond north of the start, a skate park, a library park, a sports field, and
  three areas near the old animal farm. Homes, schools, churches, cemeteries and memorials have none, except for the two visitors on
  the lawn at the start.
- Expand only after mobile performance and riding feel are verified.
- Fixed daylight with static/baked lighting where appropriate. No weather or day/night system.
- Buildings act as exterior scenery and colliders only.

## 7. Traffic and environmental interactions

Traffic consists of fictional vehicles following authored or generated lane paths, with simplified junction, yielding, spawn and despawn rules. Traffic density must be adjustable for performance. Vehicles are environmental obstacles and scenery, not objectives.

As built in M6, all values being proposals:
- Five invented vehicles, among them a pickle delivery van and an ice cream truck, drive on the right-hand side, keep their
  distance and take turns at junctions.
- They brake for the rider and honk: as soon as they have to brake, again every 3 s while the rider stands or dawdles in front of them, but never
  at somebody beside the street (requested by the user on 2027-01-01). Each of the five has its own horn and hops with every honk. Riding into one, or crossing too close in front of it, is a normal comedic crash.
- Vehicles give no points.
- The pause menu offers Off, Light, Normal (default) and Busy. The test block has no streets and no traffic.

Chaos is cartoon slapstick: knock over cones and bins, scatter light props, activate absurd gadgets, discover jokes and chain stunts. Friendly fictional NPC reactions may add atmosphere. NPC reactions are non-injurious and exaggerated, and the characters are fictional. Do not simulate injury, and do not use identifiable real people.

Requested by the user on 2027-01-01: objects to pick up. They float over the streets and some fields of the town, about 145 m apart, the first
ones close to the start, and come back 20 s after somebody took them (proposed). They pay no points.
- **Gas can:** pushes the scooter for 5 s (set by the user) without touching the throttle, and up to 60% or 12 m/s beyond its top speed, with flames.
  The top speed then eases back down over another 5 s. The brake still works, and a crash ends the boost (proposed).
- **Beer:** gives the scooter the hiccups, with small hops and a wobble for 10 s (proposed), and the rider a comment on drinking and driving, which is silly
  because it is a scooter. A crash sobers up. The rider is a hot dog or another cartoon character, never somebody who looks real.
- **Kiwi:** after 3 s the rider leaves a pile behind, with a rude little sound and a comment. It is only for looks: nothing slips on it or bumps into it,
  and the latest 12 stay for the rest of the ride (proposed).

Requested by the user on 2027-01-01: on the front lawn of the house at the start, a small lady stands with her Great Pyrenees, who is
pooping. Both talk nonsense when the rider comes near, and other nonsense when hit. She is called Auntie Mai (named by the user). As built
(proposed): the dog is called Biscuit, both are invented, and are made of rubber. A hit sends both into a somersault; they land on their feet and complain. The rider does
not crash. She counts as an adult and earns 250 points; the dog earns nothing. Also requested on 2027-01-01: the lady is a slightly smaller, hunched-over Asian woman of about 40. As built
(proposed), she is 1.35 m tall, with a black bob, glasses, a pink cardigan and jeans.
What they say appears in speech bubbles that come from them (also requested on 2027-01-01). As built (proposed), a bubble follows the head
of its speaker, and waits at the edge of the screen while the speaker is out of view.

Requested by the user on 2027-01-01: a few families with adults and kids walk on the sidewalks, and a bunch of kids are out on the school's
field. As built (proposed): six families with 23 people walk back and forth on mapped sidewalks (four along the main street, one by the
school, one downtown), and 20 kids run, stop and cheer on the big lawn southwest of the school. Everybody is invented, the school is not
named, and nobody walks where vehicles drive.

Also requested by the user on 2027-01-01: hitting a kid earns 1,000 points and an adult 250, both with ridiculous animations. This replaces an earlier
recommendation not to score children. As built (proposed): nobody gets hurt, because everybody is made of rubber. Adults turn into a
pancake, a helicopter or a windmill. Kids become a rocket, a balloon or a bouncing ball, and mostly want another go. Everybody says
something silly, comes back to where they stood, lands on their feet and sees stars for a moment. The rider rides on.

## 8. Scoring and Easter eggs

Use game events, not physics contacts directly, to award scores.
Tuning implemented in M4 (proposed, except where noted):
- Jumps earn no points by themselves (decided by the user on 2026-12-31).
- Each trick in a successful landing: 100 points. Landing in the middle of a trick is a crash.
- Distinct prop or gadget interaction: 10 points, once per session.
- Each hit that sends somebody flying: 1,000 points for a kid and 250 for an adult (set by the user). Everybody can be hit again
  once they are back on their feet.
- Discovery of a hidden Easter egg: 250 points, once per session.
- Combo: actions within 4 seconds of each other. Points are multiplied by the number of different kinds of actions, up to 5.
  A crash ends the combo; the score never goes down.

Discoveries in town (proposed): a giant donut to clear with a trick, ten pins, a traveling gnome, a pond monster in sunglasses, a book that
is long overdue, a house in a shoe, an elephant in a room, and ducks standing in for the swans.

Discoveries on the test block: a gnome on the hill, a rubber duck behind the tallest building, ten bowling pins, and a trick
over the moon.

Award points once per eligible event and avoid repeatedly awarding points for resting contacts. Score starts at zero on a fresh session. The HUD displays current score and combo feedback; no permanent score records. Discovery state may be session-local to allow replay. Easter eggs should be data-driven, with stable IDs and explicit triggers. Use original humor, fictional props and licensed or owned assets.

## 9. Presentation and audio

- Landscape-first gameplay is a proposed default; support responsive desktop and mobile displays and handle orientation gracefully.
- Minimal HUD: session score, optional current combo, pause, and mobile touch controls.
- Installable from the browser and playable offline; Android and iOS apps hold the whole town (M8). Android's Back button pauses.
- Open directly into play. Change rider, outfit and settings from Pause.
- Sound effects: electric motor hum, rolling surface, jump/landing, arcade crash, environment and comedic interaction feedback.
- Sound style: retro arcade, chosen by the user on 2026-12-31 from three styles on a listening page.
- The motor hum stays in the background: the user asked on 2026-12-31 for 10% less volume, and another 25% less at full
  speed, where the scooter no longer accelerates. This is a starting point for further tuning.
- Include mute and volume controls. Use original or appropriately licensed sound effects; no copyrighted soundtrack.
- Provide reduced camera shake/motion settings and clearly readable on-screen controls.

## 10. Scope boundaries

Not part of the initial release: multiplayer, accounts, server/database, global leaderboard, progression/shops, procedural interior generation, photorealistic models, dynamic weather, advanced traffic simulator, live real-world map streaming, or monetization.

## 11. Open tuning decisions

Proposed controls, scoring numbers, crash recovery delay, target FPS and initial world dimensions are assumptions for prototyping. Confirm them through playtesting rather than treating them as immutable user requirements.

See ARCHITECTURE.md for technical design, ROADMAP.md for milestones, and AGENTS.md for implementation rules.
