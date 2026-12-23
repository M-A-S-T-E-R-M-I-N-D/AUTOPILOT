<!--
SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
SPDX-License-Identifier: Apache-2.0
-->

# AUTOPILOT brand

Flying goggles from the years when a pilot sat in the wind. The owner chose this
direction on 2026-12-22 out of three. The history of the earlier mark is in epic
[0008](epics/0008-brand-identity.md).

## The mark

Split-lens goggles seen from the front: a padded leather mask, two angled panes
on each side, and a wide strap that runs off the edge. Nobody is behind them.
"Who is the pilot?" has one answer: the one flying your repository.

| Drawing | Where | Difference |
| --- | --- | --- |
| `full` | README, avatar, social card, documentation | each lens has two panes with a seam |
| `small` | browser tab, app masthead, any icon up to 48 px | one pane a side, because the seam would blur |

### Colours of the mark

A file on GitHub cannot follow the app's theme, so the mark has fixed colours.

| Theme | Tile | Frame | Glass |
| --- | --- | --- | --- |
| dark | `#1c2a23` cockpit green | `#f0f1e6` bone | `#c9d65b` tinted glass |
| light | `#dce4d8` | `#17211b` | `#a9b62e` |

In the app the mark takes its colours from the current theme.

### Do and don't

- Do let the strap touch both edges of whatever holds the mark. On the social
  card it crosses the whole card.
- Do use the `small` drawing up to 48 px.
- Don't draw a face, eyes or a pilot.
- Don't recolour the glass, tilt the mark, or add an outline or a shadow.
- Don't set the project's name inside the picture. It is real text next to it.

## Colours of the app

An old cockpit: painted green metal, bone lettering, and brass for whatever you
can press. By day it is pale green paper with black-green ink and dark brass. The
terminal theme is its own look and stays as it was.

| Role | Dark | Light |
| --- | --- | --- |
| Surface | `#1c2a23` | `#dce4d8` |
| Raised surface | `#26372e` | `#edf1e9` |
| Text | `#f0f1e6` | `#17211b` |
| Quiet text | `#b7c4b4` | `#435347` |
| Accent: brass | `#e5b454` | `#6b4700` |
| Passed | `#8fd19e` | `#1b5e30` |
| Warning | `#ffb08a` | `#7d3800` |
| Danger | `#ffa79b` | `#981b1b` |

- Brass means "you can act here" or "this is happening now". A warning is orange,
  so that it never looks like a button.
- Green also means "passed", and here the ground is green too. A state always
  carries a word or a shape, never colour alone.
- Every text colour has at least 4.5:1 on all three surfaces, and the edge of a
  control at least 3:1. `packages/tokens/test/themes.test.ts` holds that, and
  [CONTRAST-MATRIX.md](CONTRAST-MATRIX.md) lists every pair.

The values live in `packages/tokens/src/themes.ts` as OKLCH; this table is for
reading.

## Founder edition

`docs/brand/goggles-mark-founder.svg` is the founder's own signature: the same
shape with blue-white mirrored glass and a small six-point glint in each lens. It
is not used in the app, the README or the icons, and a test keeps it that way. The
glint stays three crossing strokes; do not draw it as a star outline.

## One source

| What | File |
| --- | --- |
| Shape, four paths for one half | `apps/dashboard/src/assets/goggles-geometry.ts` |
| Fixed colours | `apps/dashboard/src/assets/brand-colors.ts` |
| SVG | `apps/dashboard/src/assets/goggles-mark.ts` |
| PNG and ICO | `apps/dashboard/src/assets/brandmark.ts` |
| Committed pictures | `docs/brand/`, written by `pnpm brand:export` |

After a change to the shape or its colours run `pnpm run build`, then
`pnpm brand:export`. Tests compare every committed picture with the code.

GitHub shows the avatar and the social card only after somebody uploads them in
the repository settings. That is the owner's step.
