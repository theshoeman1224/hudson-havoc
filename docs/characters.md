# Changing the characters

## The lady and her dog

The lady and her dog at the start are in one file, [`src/world/neighbors.ts`](../src/world/neighbors.ts). Run `npm run dev` and open
http://localhost:5317. The page reloads with every change you save.

| To change | Edit |
|---|---|
| Colors | The list of colors at the top: red, green and blue from 0 to 1 |
| The lady, the dog, or what the dog leaves behind | `LADY_PARTS`, `DOG_PARTS`, `POOP_PARTS` |
| Who counts as a person and earns points | `person` at the end |
| What they say, and their names | `near` (the rider is close), `hit`, and `name` at the end |
| How close is close, and what counts as a hit | `nearDistance` and `hitDistance`, in meters |
| Where they stand | The entries `LADY_ID` and `DOG_ID` in [`src/world/hudson.ts`](../src/world/hudson.ts): meters to the right along the house, and towards the street |
| How long they fly, and how often they talk | `ENCOUNTERS` in [`src/config/gameConfig.ts`](../src/config/gameConfig.ts) |

Each speaker has a speech bubble that follows their head: above the highest part of their list. The name is not shown, because the tail
of the bubble points at the speaker, but screen readers read it out. The looks of the bubbles are in `src/ui/styles.css` (`.speech-bubble`),
and the rules for where they go in `src/ui/speechLayout.ts`.

## Parts

Each part is one line: the shape, its color, where its middle is, and its size.

```ts
part('sphere', HAIR, [0, 1.17, 0.22], [0.37, 0.36, 0.36]), // the top of her hair
```

- Shapes are `box`, `sphere`, `cylinder` and `cone`. Different sizes per direction stretch them.
- The numbers are meters: to the side, up, and forwards. The character looks forwards, and 0 up is the ground.
- Parts cannot be tilted. A row of spheres makes a tail or a stooped back, and `cord` makes a leash.

## Another character

Give it a landmark without a collider in an area of `hudson.ts`, and list it in an `Encounter` of the same area, as `LAWN_ENCOUNTER` does.
Everything else, from the speech bubble to the somersault, follows. `npm test` checks that the texts are short enough to read while
riding and that the lady and the dog stand on the ground.

## Families and kids

| To change | Edit |
|---|---|
| Who walks where, and who plays on the field | The lists in [`src/world/townsfolk.ts`](../src/world/townsfolk.ts). A family has a way, a pace and members with their places next to and behind the first one |
| How people look | `LOOKS` in [`src/people/looks.ts`](../src/people/looks.ts): colors, a hairstyle, and extras such as a beard or a backpack |
| Body shapes | [`src/rendering/personModels.ts`](../src/rendering/personModels.ts) |
| What they say in mid-air | [`src/people/remarks.ts`](../src/people/remarks.ts) |
| How they fly | [`src/people/flight.ts`](../src/people/flight.ts). Each style sets the height, turns and stretch of the body for a progress from 0 to 1 |
| How long they fly, and how far | `CROWD` in [`src/config/gameConfig.ts`](../src/config/gameConfig.ts) |
| How fast kids run, and from how far away people are there | `CROWD` in [`src/config/gameConfig.ts`](../src/config/gameConfig.ts) |

Ways are in meters on the map: x to the east and z to the north of its origin. `npm test` walks everybody around for three minutes and
checks that no house, tree or traffic lane is in their way.
