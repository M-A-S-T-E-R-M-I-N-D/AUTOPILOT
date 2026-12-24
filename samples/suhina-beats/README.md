# suhina-beats

A workshop, not a program: AUTOPILOT writes a small text recipe here, and
[Suhina](https://github.com/suhina-daw/suhina-daw), a free music program, turns it into a sound file.

**You need** Suhina with `suhina-cli` on your PATH, Node.js 22 or newer, and git. AUTOPILOT installs none of them.

## Try it without an agent

Copy this folder somewhere of your own, then:

```bash
git init && git add -A && git commit -m "start"
npm test
```

You should read something like this, and find the sound in `out/`:

```text
✓ recipes/first-beat.json: 8 bars, 90 bpm, 21.3 seconds, loudest point -7.9 dB, not clipped
  Made with Suhina (GPL-3.0). Ingredients: kick.wav (Apache-2.0), …
```

Four beats are here to start from, each made with the real program:

| Recipe | Tempo | What it is |
| --- | --- | --- |
| `first-beat` | 90 | calm drums and a bass |
| `rain-on-the-window` | 72 | slow and soft, with keys |
| `walk-in-the-city` | 112 | steady and bright, with a plucked sound |
| `half-time` | 140 | heavy and empty |

The check makes every recipe in `recipes/` again. Delete the ones you do not need, and it is faster.

## Five ideas for a first task

Each one is a finished recipe in `ideas/`. Copy it into `recipes/` and run `npm test`, or put its line
on the board and let AUTOPILOT write its own.

| Idea | A line for the board |
| --- | --- |
| `phone-signal`, 4 seconds | _a short, friendly signal for my phone, 2 bars_ |
| `ode-to-joy`, 17 seconds | _Ode to Joy with a plucked sound and a bass, 8 bars_ |
| `story-carpet`, 32 seconds | _a warm, quiet carpet of sound to read a story over_ |
| `drum-roll`, 7 seconds | _a drum roll that grows into a beat, 3 bars_ |
| `between-the-beats`, 25 seconds | _a slow beat with an organ between the beats_ |

Pick old tunes, as here. The melody of a song from the radio belongs to somebody.

## Let AUTOPILOT make one

1. Lock AUTOPILOT onto your copy. It reads the card in `.claude/skills/`, so it knows that this is a
   workshop: it starts with low limits ($2 and 40 turns per firing, no web tools), and it does not take
   off while `suhina-cli` is missing. You can change the limits in the project's SOUL.

2. Put one line on the board, for example: _a calm beat for rain, 8 bars, 90 bpm_.
3. Fire. One firing writes one recipe, and the check proves it.

## What the check proves, and what it does not

It makes the sound again from the recipe and measures it: the right length for its tempo, not silent,
not clipped, and every sound listed with a licence. **It cannot hear.** Green means "made and in
order". Whether you like it is yours to say.

If Suhina itself stops working in the middle, the recipe is not blamed: it stays, marked as not checked.

Suhina runs with your own rights on your computer, and AUTOPILOT does not contain it. The script gives
it one folder to read, one to write and a settings folder of its own.

## Licences

The card and its scripts are Apache-2.0. Suhina is GPL-3.0 and is started as a separate program; no
part of it is in this folder. The licence of a beat depends on its ingredients, which the check prints.
Read them before you publish.
