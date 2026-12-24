---
name: suhina-beat
description: Make a short beat with Suhina from a recipe. Use for beats, loops and small drum or bass ideas.
license: Apache-2.0
compatibility: Needs suhina-cli on the PATH, Node.js 22 or newer, and git.
metadata:
  autopilot-tool: Suhina
  autopilot-tool-license: GPL-3.0-or-later
  autopilot-source: https://github.com/suhina-daw/suhina-daw
  autopilot-needs: suhina-cli
  autopilot-check: scripts/check.mjs
  autopilot-show: out/*.wav
---

# A beat with Suhina

Write **one recipe** in `recipes/`, then run `npm test`. The check makes the sound from your recipe
in an empty folder and measures it. Do not change anything below `.claude/`.

You cannot hear the result, and neither can the check. It knows the length, the loudest point,
silence and clipping. Whether the beat is good is for the person to say, so never call it good.

## The recipe

`recipes/first-beat.json` is a working one. Copy it and change it.

| Field         | Meaning                                                             |
| ------------- | ------------------------------------------------------------------- |
| `title`       | what the person asked for, in a few words                           |
| `bpm`         | tempo, 40 to 240                                                    |
| `bars`        | length in 4/4 bars, 1 to 64                                         |
| `ingredients` | every sound the recipe uses, each with `name`, `licence` and `from` |
| `calls`       | Suhina commands in order, each `["command", { fields }]`            |

Time is counted in beats from 0. A bar is 4 beats, so 8 bars end at beat 32.

| Command                         | Fields                                                                          |
| ------------------------------- | ------------------------------------------------------------------------------- |
| `track.add`                     | drums: `kind: "midi"`, `name`. A preset: `stock`, `name`                        |
| `device.addDrumKit`             | `track`                                                                         |
| `pad.loadSample`                | `track`, `device: 0`, `pad` (36 kick, 38 snare, 42 hat), `path`                 |
| `clip.create`                   | `track`, `start`, `length`                                                      |
| `note.add`                      | `track`, `index: 0`, `notes`: `time`, `length`, `key`, `velocity` (1 to 127)    |
| `track.setVolume`               | `tracks`, `db`                                                                  |
| `device.add`, `device.setParam` | `track`, `id: "limiter"`; then `track`, `device`, `param: "threshold"`, `value` |

Any other command is refused. Opening, saving and exporting are done for you.

## Sounds

- `kick.wav`, `snare.wav`, `hat.wav` are made by this card. Licence `Apache-2.0`.
- Suhina's own presets, tried here: `subtractive/round-bass`, `subtractive/glass-keys`,
  `subtractive/crisp-stereo-pluck`, `fm-synth/struck-fm-keys`, `fm-synth/slow-warm-pad`,
  `fm-synth/drawbar-organ`, `fm-synth/warm-fm-bass`. Licence `CC0-1.0`. The `fm-synth` ones are
  quieter: start them at 0 dB when they play alone.
- The person's own files go in `sounds/`. Use one only when its licence is known. If it is not, stop
  and ask. Never write a licence you did not read.

## Good to know

- Start drums at `-6` dB and bass at `-9` dB. Suhina does not warn when a file clips.
- A track with notes and no instrument plays a plain sine tone, so the check refuses it.
- Put a limiter on a track, never on `main`: there it makes the export start late.
- "not checked" means that Suhina is missing or stopped. Your recipe is not the reason: say so and end.
