# comfyui-pictures

A workshop, not a program: AUTOPILOT writes a small text recipe here, and
[ComfyUI](https://github.com/comfyanonymous/ComfyUI), a free picture program, turns it into a picture.

**You need** a running ComfyUI on this computer, the models that the recipe names, Node.js 22 or
newer, and git. AUTOPILOT installs none of them, and downloads no model.

The first recipe uses FLUX.2 Klein 4B, from
[Comfy-Org/flux2-klein-4B](https://huggingface.co/Comfy-Org/flux2-klein-4B) (Apache-2.0): put
`flux-2-klein-4b.safetensors` in ComfyUI's `diffusion_models`, `qwen_3_4b.safetensors` in
`text_encoders` and `flux2-vae.safetensors` in `vae`. A recipe can also use a model that comes as one
file, with ComfyUI's ordinary `CheckpointLoaderSimple` and `KSampler`.

> **Not proven yet.** The card's own tests pass against a stand-in for ComfyUI. The first recipe has
> not been made with the real program so far.

## Start ComfyUI

Start it yourself. This is a careful way to do it:

```bash
python main.py --disable-all-custom-nodes --disable-auto-launch
```

ComfyUI has no login: whoever can reach its address can use it. Leave it on this computer, which is
its default, and do not add `--listen`. The card looks at ports 8188 and 8000. For any other port set
`COMFYUI_URL`, for example `http://127.0.0.1:8200`. An address on another computer is refused.

## Try it without an agent

Copy this folder somewhere of your own, then:

```bash
git init && git add -A && git commit -m "start"
npm test
```

The picture lands in `out/`, with a note beside it that names the models and their licences.

## Let AUTOPILOT make one

1. Lock AUTOPILOT onto your copy. It reads the card in `.claude/skills/`, so it knows that this is a
   workshop and starts with low limits. You can change them in the project's SOUL.
2. Put one line on the board, for example: _a paper boat on a dark sea, wide picture_.
3. Fire. One firing writes one recipe, and the check proves it.

## What the check proves, and what it does not

It makes the picture again from the recipe and measures it: the right size, the right number of
pictures, and not one colour from edge to edge. **It cannot see.** Green means "made and in order".
Whether it shows what you asked for, and whether you like it, is yours to say.

A recipe may use only ComfyUI's own nodes from a short list, because an add-on node is a program that
runs with your rights. Models must be `.safetensors` files, which cannot carry a program.

ComfyUI writes your words and the whole flow into every picture it saves. The copy in `out/` has them
removed. ComfyUI's own `output/autopilot` folder keeps the original.

If ComfyUI is not running, or lacks a model, the recipe is not blamed: it stays, marked as not checked.

## Licences

The card and its scripts are Apache-2.0. ComfyUI is GPL-3.0 and runs as a separate program; no part of
it is in this folder. What you may do with a picture depends on the licence of its model, which the
note names. Read it before you publish.
