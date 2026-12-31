# 0008 — Rider and outfit selection

Status: implemented on 2026-12-31. Extends [the M3 rig](0005-character-and-costumes.md).

## Decision

The player can choose either rider with any outfit. The pause dialog opens a dedicated picker so the preview
and six choices fit small screens. Done and Escape return to the paused ride. Each selection takes effect
immediately. Version 1 settings accept an optional saved character and keep existing costume IDs. Missing or
invalid character values fall back to Man without losing other preferences.

The same rig wears foam shells or fitted clothing. The shoulders sit inside a jacket, and the same elbow
solver reaches outside the foam. When the selection changes, the rig replaces the meshes and their instances,
retaining the parent nodes, material, animation state and crash expression. Handling, contacts and scoring
stay independent of appearance.

## Alternatives and tradeoffs

- Recoloring only a shell would leave the old sleeves, shoes and face visible. Replacing the parts costs
  a one-time mesh rebuild while paused. No extra rig runs during play.
- A second live WebGL preview would need another scene or camera and graphics recovery logic. Instead,
  local Chromium renders front and back views into a single WebP sheet of about 248 KiB. The grid has
  one row per outfit and a pair of columns per rider. Regenerate it after art or ordering changes with
  `node tools/render-wardrobe.mjs`. The build uses the checked-in sheet with no browser dependency.
