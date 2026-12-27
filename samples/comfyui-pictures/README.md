# comfyui-pictures

A workshop, not a program: AUTOPILOT writes a small text recipe here, and
[ComfyUI](https://github.com/comfyanonymous/ComfyUI), a free picture program, turns it into a picture.

**You need** a running ComfyUI on this computer, the models that the recipe names, Node.js 22 or
newer, and git. AUTOPILOT installs none of them, and downloads no model.

The first recipe uses FLUX.2 Klein 4B, from
[Comfy-Org/flux2-klein-4B](https://huggingface.co/Comfy-Org/flux2-klein-4B) (Apache-2.0): put
`flux-2-klein-4b.safetensors` in ComfyUI's `diffusion_models`, `qwen_3_4b_fp4_flux2.safetensors` in
`text_encoders` and `flux2-vae.safetensors` in `vae`. Together they are about 12 GB. A recipe can also use a model that comes as one
file, with ComfyUI's ordinary `CheckpointLoaderSimple` and `KSampler`.

> **What is proven.** On 24 December 2026 this recipe was made once with the real program: ComfyUI
> 0.50.0 on Windows, an RTX 4060 Ti with 16 GB, 13 seconds including loading the models. No agent has
> written a recipe here in a real flight yet.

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

After a green firing the picture stands on the project's page under **Made in your workshops**, with
the check's note and two answers for you: **Keep** and **Try again**. `npm test` alone puts it in
`out/` and not on the page.

## A title that can be read on the picture

`with-quiet-corner/project-title.json` makes a title picture of 1280 x 640 for a project: a calm
drawn scene with the project's name in its quietest place. The name in it, Paper Harbour, is made up.
It has not been made with the real program yet.

It needs three add-on nodes named quiet-corner: _Find Quiet Area_, _Readable Text Colour_ and _Add
Scrim_. They are a separate program, not in this folder and not published yet, so for now only
somebody who was given a copy can use this recipe. AUTOPILOT does not install them. If you have a copy
and trust it, you allow it in three steps:

1. Put your copy of the quiet-corner nodes into ComfyUI's `custom_nodes` folder. The folder must be
   named `quiet-corner`.
2. Start ComfyUI so that it loads this add-on and no other:

   ```bash
   python main.py --disable-all-custom-nodes --whitelist-custom-nodes quiet-corner --disable-auto-launch
   ```

3. Set `COMFYUI_NODES` to `quiet-corner` in the window where you start AUTOPILOT, or the check, and
   start it there. If AUTOPILOT is running already, stop it first.

   ```bash
   export COMFYUI_NODES=quiet-corner      # macOS, Linux, Git Bash
   $env:COMFYUI_NODES='quiet-corner'      # PowerShell
   ```

   In Command Prompt, type `set COMFYUI_NODES=quiet-corner` with no space after it. An AUTOPILOT that
   starts by itself when you sign in does not know what you set in a window.

Then copy the recipe into `recipes/`, change the words, commit it and run `npm test`. Or put a line on
the board, for example: _a title picture for Paper Harbour, with the quiet-corner nodes_.

As long as such a recipe lies in `recipes/`, the check needs the variable. Without it the recipe is
refused, and nothing in this workshop is green.

The title may have only the letters A to Z, digits and plain signs. ComfyUI's own lettering draws an
empty box for any other letter, such as é or ש, and the check cannot see that.

**What this protects, and what it does not.** A recipe or a file in the project cannot switch the
add-on on for AUTOPILOT's check, and no fourth add-on node is let through. But the check knows the
nodes only by their names. It cannot tell whether your copy is a good one, and ComfyUI runs that copy
with your rights. The variable holds for every project you fly from that window. ComfyUI has no login,
so any program on this computer, a command of an agent too, can send it a flow without asking the
check. What ComfyUI has loaded is therefore the real limit: load only what you trust.

## What the check proves, and what it does not

It makes the picture again from the recipe and measures it: the right size, the right number of
pictures, and not one colour from edge to edge. **It cannot see.** Green means "made and in order".
Whether it shows what you asked for, and whether you like it, is yours to say.

A recipe may use only ComfyUI's own nodes from a short list, because an add-on node is a program that
runs with your rights. The one exception is yours to give, as described above. Models must be `.safetensors` files, which cannot carry a program.

ComfyUI writes your words and the whole flow into every picture it saves. The copy in `out/` has them
removed. ComfyUI's own `output/autopilot` folder keeps the original.

If ComfyUI is not running, or lacks a model, the recipe is not blamed: it stays, marked as not checked.

## Licences

The card and its scripts are Apache-2.0. ComfyUI is GPL-3.0 and runs as a separate program; no part of
it is in this folder. What you may do with a picture depends on the licence of its model, which the
note names. Read it before you publish.
