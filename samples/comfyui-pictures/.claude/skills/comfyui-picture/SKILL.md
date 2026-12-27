---
name: comfyui-picture
description: Make a picture with ComfyUI from a recipe. Use for pictures, headers, backgrounds and small series of images.
license: Apache-2.0
compatibility: Needs a running ComfyUI on this computer with the models the recipe names, Node.js 22 or newer, and git.
metadata:
  autopilot-tool: ComfyUI
  autopilot-tool-license: GPL-3.0
  autopilot-source: https://github.com/comfyanonymous/ComfyUI
  autopilot-needs: http://127.0.0.1:8188
  autopilot-check: scripts/check.mjs
  autopilot-show: out/*.png
---

# A picture with ComfyUI

Write **one recipe** in `recipes/`, then run `npm test`. The check sends your recipe to the ComfyUI
that is running on this computer, waits, and measures the picture. Do not change anything below
`.claude/`.

The check knows the size and whether the picture is empty. It does not know whether the picture shows
what was asked, or whether it is good. That is for the person to say, so never say it yourself.

## The recipe

`recipes/paper-boat.json` is a working one. Copy it under a new name and change these values:

| Where                   | What                                                                |
| ----------------------- | ------------------------------------------------------------------- |
| `title`                 | what the person asked for, in a few words                           |
| node `74`, `text`       | the words the picture is made from: subject, light, style           |
| nodes `62` and `66`     | `width` and `height`, the same in both, in steps of 16, 256 to 2048 |
| node `73`, `noise_seed` | another number gives another picture from the same words            |
| node `66`, `batch_size` | how many pictures, 1 to 4                                           |

`flow` is ComfyUI's API format. Only ComfyUI's own nodes that this card knows are allowed; the check
names any other. There is one exception, described below. Leave `filename_prefix` out: the file gets the
recipe's name.

`ingredients` lists every model the flow loads, each with `name`, `licence` and `from`. Never write a
licence you did not read. If you do not know it, stop and ask.

## A title on the picture

When the person asks for a title or a banner **with the quiet-corner nodes**, copy
`with-quiet-corner/project-title.json` into `recipes/` under a new name. It finds the calmest place,
picks a colour that can be read there, and adds a soft veil if one is needed. Change:

| Where               | What                                                                    |
| ------------------- | ----------------------------------------------------------------------- |
| `title`             | what the person asked for                                               |
| node `84`, `text`   | the title: A to Z, digits and plain signs only, best under 20 letters   |
| node `74`, `text`   | the scene, with a wide calm part, and no words in it                    |
| node `80`           | the box for the title, in % of the picture: `box_width`, `box_height`   |
| node `81`           | `brand_colours`: empty, or the person's own, such as `#ffcc00, #003366` |
| nodes `62` and `66` | `width` and `height`, as above                                          |

These three nodes are an add-on, and only the person can allow it, with `COMFYUI_NODES`. If the check
refuses them, say so and end. Do not set the variable yourself, and do not install the nodes.

## Good to know

- About one million points in all is a safe size, such as 1024 x 1024 or 1216 x 832.
- For a series, write one recipe with several seeds as `batch_size`, or one recipe for each picture.
- The words are taken out of the finished file. They stay in the recipe.
- "not checked" means that ComfyUI is not running, stopped, or does not have a model. Your recipe is
  not the reason: say so and end. Do not start, install or download anything.
