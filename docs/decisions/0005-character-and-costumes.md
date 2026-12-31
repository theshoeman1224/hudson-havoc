# 0005: Character and costumes

Status: accepted for M3 | 2026-12-31

The [wardrobe extension](0008-wardrobe.md) supersedes the single-rider, shell-only and asset-file assumptions below.

## Decision

- **Costumes look like a person wearing a costume.** This is a user requirement. The user chose the "foam mascot" style from three
  playable mock-ups: a large foam shell with a face hole, and the wearer's arms and legs outside it.
- **One person, exchangeable shells.** Head, limbs, clothes, skeleton and animation exist once. A costume is only the foam
  shell and the position of its face hole (`src/rendering/character/costumeModels.ts`).
- **Costumes cannot affect play.** The simulation is never told which one is worn. The body that tumbles in a crash was
  resized once to fit a foam suit and is the same for all costumes.
- **Models are built in code** from colored primitives, merged into a few meshes. There are no asset files, licenses or
  downloads, and one material draws the whole character.
- **Animation is computed, not recorded.** Springs move the upper body (crouch, pitch, roll), and two-bone inverse
  kinematics keeps hands on the grips and feet on the deck. `RiderAnimator` is plain math without the engine.
- **A crash is one tumbling body with flailing limbs**, not a jointed ragdoll. This runs the same on every phone, so no
  separate mobile fallback is needed.
- **The costume is picked in the pause menu** and remembered in the browser with the other settings.

## Alternatives

| Alternative | Why not |
|---|---|
| Modeled and rigged glTF character | More expressive, but needs an art pipeline, loader code and downloads; can replace the parts later |
| Skinned mesh | Smooth joints are hidden by rounded limbs at this scale; costs more on phones |
| Physics ragdoll with joints | More bodies and tuning, less predictable recovery, and little visible gain inside a rigid foam suit |
| Slip-on or onesie costume styles | Shown to the user, who preferred the foam mascot |
