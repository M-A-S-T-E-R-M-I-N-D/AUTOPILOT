# SAMPLES

Tiny target repos AUTOPILOT can be pointed at (`folder` argument — see
`docs/RUNBOOK.md`) to demonstrate its onboarding and flight capabilities end
to end, without needing a real production codebase on hand. Each sample is
small enough to read in full and, per its own row below, flyable in 1-2
firings once picked up.

Each sample is self-contained: its own `package.json`/manifest, its own gate,
its own README. None of them are part of the root pnpm workspace
(`pnpm-workspace.yaml` only globs `packages/*` and `apps/*`) and the root
lint/format scripts ignore this directory — a sample's tooling is its own,
not this monorepo's.

## Capability matrix

| Sample | Stack | Onboarding detector | Gate | Status |
| --- | --- | --- | --- | --- |
| [`node-cli/`](node-cli/) | Node.js + TypeScript CLI | `js` (`packages/onboarding/src/gate/detectors/js.ts`) — full match via `package.json` `scripts.*` | typecheck + test + build + lint, all real | **Verified** — `npm install && npm run typecheck && npm test && npm run build && npm run lint` all pass standalone |
| [`python-lib/`](python-lib/) | Python library | `python` (`.../detectors/python.ts`) — manifest + `pytest`/`mypy`/`ruff` markers | typecheck + test + lint (detector emits no `build` key for Python) | **Verified** — `python -m venv .venv && pip install -e ".[dev]" && mypy . && pytest && ruff check .` all pass standalone |
| [`calculator/`](calculator/) | Static HTML + vanilla JS, npm-tested | `js` — `package.json` `scripts.test` | `node --test` acceptance suite | **Flown to 12/12 green** — implemented autonomously by an AUTOPILOT flight (commit 09d13e5d); see [`docs/CASE-STUDIES/calculator.md`](../docs/CASE-STUDIES/calculator.md) for the full honest arc |
| [`calculator-materials/`](calculator-materials/) | Notes and a key layout, no code yet | `js` — `package.json` `scripts.test` | `node --test` | **Flown in five firings** — the sample behind **Add it** in Getting started; see [the case study](../docs/CASE-STUDIES/calculator-five-firings.md) |
| [`static-site/`](static-site/) | Static HTML/CSS, no build tooling | `static-site` (`packages/onboarding/src/gate/detectors/static-site.ts`) — `.html`/`.htm` files with no `package.json` | lint (`html-validate`) + test (`linkinator`, link-checking), both via `npx --yes`; no build/typecheck (a static site needs neither) | **Verified** — `npx --yes html-validate "**/*.html" && npx --yes linkinator . --recurse` both pass standalone |
| [`suhina-beats/`](suhina-beats/) | A workshop: text recipes made into sound by Suhina (GPL-3.0, installed separately) | `workshop` — the card's `autopilot-check` | the card's own `check.mjs`: makes the sound afresh, then measures length, silence and clipping | **Rendered, not flown yet** — `npm test` passes with Suhina `nightly-20261221` on Windows; the card's own tests use a stand-in and need no Suhina: `node --test samples/suhina-beats/.claude/skills/suhina-beat/tests/check.test.mjs` |
| [`comfyui-pictures/`](comfyui-pictures/) | A workshop: text recipes made into pictures by ComfyUI (GPL-3.0, installed and started separately) | `workshop` — the card's `autopilot-check` | the card's own `check.mjs`: makes the picture afresh, then measures size, number and emptiness | **Rendered, not flown yet** — `recipes/paper-boat.json` was made with ComfyUI 0.50.0 on Windows. `with-quiet-corner/project-title.json`, which needs an add-on that you allow yourself, was tested against a stand-in only. The card's own tests need no ComfyUI: `node --test "samples/comfyui-pictures/.claude/skills/comfyui-picture/tests/*.test.mjs"` |

## Adding a sample

1. Create `samples/<name>/` with a real, minimal, working manifest for its
   ecosystem — the detector must recognize it via the markers in
   `packages/onboarding/src/gate/detectors/`.
2. Give it a real gate: every script named in the capability matrix above
   must actually run and pass standalone (`cd samples/<name> && <install> &&
   <gate scripts>`), independent of the root repo's toolchain.
3. Add a `README.md` inside the sample explaining what it demonstrates.
4. Update the capability matrix and status above.

## Adding a workshop

A workshop makes things with an outside tool. It is found by its skill card,
`.claude/skills/<name>/SKILL.md`; there is no list to join. These lines go under
`metadata:` in the card's header, each on a line of its own:

| Line | Meaning |
| --- | --- |
| `autopilot-check` | The check, a `.mjs` script inside the card. It is the only judge |
| `autopilot-tool` | The tool's name, as people know it |
| `autopilot-needs` | The program on the PATH, or the local address, that the tool needs |
| `autopilot-source` | The tool's own page, with `https` |
| `autopilot-show` | What to play or show: one folder and one kind of file, such as `out/*.wav` |

The check has four duties:

1. Judge **everything** in the workshop, not only the last commit. Otherwise a
   bad piece passes as soon as a good one is committed after it.
2. Make each piece again. A file that is already there proves nothing.
3. End with exit code 75 when the tool did not answer, so that the work is kept
   and not counted. Any other code than 0 means that the work is bad.
4. Write a `.txt` file with the same name beside each piece: what was measured,
   and the licence of every ingredient. AUTOPILOT shows it beside the player.
