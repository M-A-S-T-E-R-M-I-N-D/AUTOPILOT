# Changelog — AUTOPILOT

Chronological record of the project's founding documents, decisions, and build milestones.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning: [SemVer](https://semver.org)
(bumps computed from Conventional Commits since the last tag — feat ⇒ MINOR, fix ⇒ PATCH; 1.0.0 only at the M9 launch milestone — see [`RELEASING.md`](docs/RELEASING.md)). Newest first.

## [Unreleased]

## [0.62.0] — 2026-12-28

A page that reads your finished branch the way another project will, before anything is sent. A flight that fails one small check may repair it once instead of losing the work, and it says so when a commit made the tests weaker.

### New: work for somebody else's repository

- "Prepare" on a project's page reads your finished branch the way the other project will: its rules, your commit messages, the sign-off, private words, and a text that is not finished. It sends nothing.
- It looks at every commit and not only at the end result, also at what git shows no lines of, such as a file that Windows saved as UTF-16, and it reads what a push would really send. It finds what has a known form. It cannot know every secret, so read it yourself before you send it.
- The same place shows that project's rules in short, before you write a line. Each one is a sentence from its own files, with the file and the line. What was not found is named too, because silence is not permission.
- It can list the open issues of a public GitHub repository, and says where somebody seems to be on one already: assigned, named in an open pull request, or claimed in a comment. It reads without your sign-in and never says that an issue is free.
- In such work a flight now asks for a test that fails first. The new tests of each commit run once more on the old code and must fail there. `AUTOPILOT_TEST_FIRST=off` turns it off, `on` turns it on anywhere.

### New: a commit is judged more fairly

- When a check fails, the session that made the commit gets one limited turn to repair it, with what the check printed. Then the whole gate runs again, and what is still red is reverted as before. It takes the place of the one extra turn a firing could already get, so the limit of a firing does not grow.
- A commit that switched tests off, or took checks away, now says so beside its checks. It is a warning only, because an honest change can look the same.
- An agent that thinks a check itself is wrong can now say so, with its evidence, instead of working around it. Such a proposal waits for you, also when the others are approved automatically.
- A session is continued only by the model it ran on. Another model starts clean.

### Fixed

- Newer OpenAI keys (`sk-proj-…`, `sk-svcacct-…`) are now known as secrets where AUTOPILOT looks for them: before a backup commit, in the text of a report, and in "Prepare".
- One very long line without an `@` could keep the check for private mail addresses busy for minutes, and the dashboard with it.

### Under the hood

- The record of a flight keeps which skills a session was offered and which it used, so that a skill can later be judged by what came of it.
- The MCP server now uses version 1.32.3 of the official MCP SDK (it was 1.32.2).

## [0.61.1] — 2026-12-27

What you forbid in your own Claude settings now counts in a flight, a guard that also stops relative paths out of the project, a dollar limit that stops every model, advice before you fly, and a guide you can read on GitHub. There is no published 0.61.0: its changes are in this version.

### Fixed: your own rules

- What your own Claude settings forbid (`permissions.deny` and `permissions.ask` in `~/.claude/settings.json`) now counts in every flight on Claude and in "Ask your project". In earlier versions both started without those rules, so do not rely on them there. A flight does not start when that file cannot be read. Codex and Gemini do not know these rules; the Fly bar and the flight's log say so.
- The Fly bar says whether your own Claude rule files reach a flight. In a project inside your home folder they do, as before, and one switch leaves them out: they make every session cost more, but they may hold what you never want done. In any other folder they never reached a flight, and now the page says so. It also says when the project's own settings leave rule files out.

### Fixed: what a flight can reach

- The guard now also refuses a shell command that leaves the project by a relative path, such as `../notes.txt`. In earlier versions it refused only full paths there, so a flight could read, write and delete beside the project folder. From inside the project, `../..` still works. What happens inside code that a flight runs, a script or a line for `node -e`, is still not seen.

### Fixed: money and first steps

- The dollars for one firing now stop every model, also in a flight with a total. There, a firing on opus could use $17 and one on fable $35 when the Fly bar said $10; the total itself was held. Only the short extension still grows with the price of the model.
- A task that is routed to a lower effort now flies at it. Before, the record said `medium` and Claude Code was started with the flight's own effort. The fleet report calls those older records "not proven". The choice of models never used them.
- With several lanes, the sentence under the Fly bar counts all of them. It named the money of one lane.
- With a total smaller than one firing, that sentence says what the firing really gets.
- The first flight in a plain folder names its main branch `main`, whatever Git's own setting says.
- `dashboard:doctor` takes a path with a space, and says when the folder is not there. It answered GO for a missing one.
- In a narrow window, the first visit opens on Fly, where the first steps are.
- On Windows, the port message shows a line that PowerShell accepts.
- The guide now says which models a flight really chooses between. A new project tries each of them in turn, so an early firing may fly on fable, the most expensive one. The guide said most tasks fly on sonnet. A line in the project, `Model: sonnet`, decides it from the first firing.
- On Windows, one pasted line now clones, sets up and opens the dashboard.

### Fixed: what gets published

- A commit that a flight had made but not yet tested when it was stopped is now set aside at the next launch, under `refs/autopilot/parked/`. Before, that launch took it as tested and put it on `autopilot/flight`. Landing runs the checks again, so an untested commit still had to pass them to reach your main branch.

### New: advice, and only advice

- "What AUTOPILOT would answer": a panel that recommends an answer to each proposal that waits for you, and counts how often it matched yours. Off until you turn it on. It approves, rejects and starts nothing.
- The line about your Claude week can now name one step: a lane more, a lane fewer, or a cheaper model. A flight writes the same line in its log. It sets no field and changes no flight.

### The guide

- Its pages are in [`docs/guide`](docs/guide/index.md) with every number filled in, and the README links to them. Three readers who did not know the project went through them, and the places where they got stuck are repaired.
- The README pictures show the real limit of 120 turns.

### Samples

- `comfyui-pictures`: a recipe that makes a title picture for a project. It uses three add-on nodes that are not published yet, and the check refuses them until you allow them where you start AUTOPILOT.

## [0.60.1] — 2026-12-24

For people who try it for the first time. Reviews by readers who did not know the project found these.

### Fixed: the first ten minutes

- Setup says when Claude Code is too old, or is the npm copy that cannot be started on Windows. Before, it said OK and the first Fire refused.
- The README names the file to double-click on Windows, the version of Claude Code it needs, and the $10 ceiling the form starts with.
- An error says what to do next. A flight that ends at takeoff says so on the page, and why.
- Start, stop and restart end only a process that is sure to be AUTOPILOT.

### Fixed: money

- A total for a flight is held: every firing gets only what is left of it, and the review of a commit counts, also when it fails.
- The page no longer says "$0.00 so far" before the first cost is known.
- When the limit of your Claude plan is reached, a flight waits for the reset that Claude Code names.

### Fixed: what it promises

- The texts now say exactly what lands. A flight never merges into your main branch; landing is your click; `pnpm dashboard:watch` lands without asking, and its launchers say so before they start.
- "Failed checks never land" replaces "Nothing lands unverified": a project without checks gets commits marked `unchecked`.
- The comparison with Claude Code follows its documentation of today.

### Added to the guide

- Seven pages: your own project, limits, landing, stop and undo, what leaves your computer, when something does not work, and removing it.
- Under the Fly bar: how full the limits of your Claude plan are, and when they reset.
- Eight more recipes for the Suhina workshop, made with the real program. Nobody has judged yet how they sound.
- The pictures in the README show the look of this version, from the demo data.

### For contributors

- `/claim` handles two claims at the same moment, refuses closed issues and epics, and keeps the claim of someone who still pushes.
- `minimatch` without two open advisories. Only the mutation tests use it.

## [0.60.0] — 2026-12-24

### For people who already use it

- The search index is repaired for large repositories: on this one (about 2,280 files) the page answers after about 2 seconds, not 25.
- A firing cannot send: the guard refuses `git push` and writing `gh` commands inside a firing. Landing is still your click.
- No checks is no longer green: a project without checks can fly, but its commits are marked `unchecked` and do not count as done.
- The review after each commit now runs at medium effort: quicker (187 s to 65 s on one change), and it finds less. `AUTOPILOT_REVIEW_EFFORT=xhigh` brings the deeper one back.

### For a first flight

- The Fly bar says what the flight is doing, and at the end what was made, in which folder, and whether anything tested it.
- The first Fire no longer points at AUTOPILOT itself.
- Takeoff stops with a clear message when Claude Code is not signed in; before, the flight started and failed.
- The sample flies on a computer where git has no name set, and the page opens only when it answers.

### New

- Workshops: a folder whose card names its own check makes things with an outside tool; the page plays the result and you keep it or ask again.
- Give-back: a flight can work on an open AUTOPILOT issue. It is off until you agree in advance.
- A documentation site built on your own computer, a new look with flight goggles, and a typeface for Hebrew.

### Known limits

- Only the Claude engine has flown for real; Codex and Gemini are tested on recorded answers only.
- The picture workshop was tested against a stand-in, never with the real ComfyUI.
- A workshop's check proves every recipe again, so it gets slower as recipes pile up.

### Also in this release

- fix(dashboard): the launch message leaves when its flight has landed
- fix(dashboard): the finish line never calls a kept change lost
- fix(dashboard): an offline GitHub is an outage again, not a missing login
- fix(onboarding): a stopped index run leaves no text behind
- fix(dashboard): read git's identity with the engine's pins
- feat(flight): let the owner choose how hard the commit review thinks
- feat(dashboard): say what a flight does, and what it made
- perf(flight): review a commit at medium effort, not at the flight's own
- fix(flight): refuse takeoff when claude code is not signed in
- fix(samples): let the first sample fly on a PC where git has no name yet
- fix(dashboard): open the page only when it answers
- perf(store): look a batch of files up once, so the first index takes seconds
- fix(engine): count the refusal of a guard that failed by itself
- fix(dashboard): a new piece never lands on an old one
- feat(samples): a workshop that makes pictures with a running ComfyUI
- feat(dashboard): the page plays what a workshop made, and takes an answer
- feat(dashboard): a shelf keeps what a workshop made
- fix(onboarding): nothing but its card judges a workshop, in every path
- feat(onboarding): a workshop is judged by the check its card names
- feat(dashboard): the flight's progress is a goggle strap, sewn one firing at a time
- fix(engine): the outbound guard reads a powershell call as powershell
- feat(tokens): barlow for the cockpit, barlow condensed for headings, assistant for hebrew
- fix(samples): a beat recipe cannot name a file outside its folder
- fix(dashboard): a check gained after onboarding gates the landing too
- fix(engine): the outbound guard reads powershell, odd heredocs and more launchers
- feat(samples): a workshop where a flight makes a short beat with suhina
- fix(dashboard): a published flight plan is what a firing runs
- fix(dashboard): contribute upstream only from a checkout of autopilot
- feat(engine): no gate is not green, a commit nothing checked is unchecked
- feat(engine): a firing cannot send, the guard refuses pushes and writing gh commands
- feat(tokens): cockpit green, bone and brass for the dark and light themes
- feat(brand): split-lens flying goggles as the new mark
- feat(docs): a documentation site for users, built locally from Markdown
- feat(pool): give-back offers a flight for an agent-ok issue, or flies one on consent
- fix(guard): prove at takeoff that the CLI obeys the guard, and count every refusal

## [0.59.1] — 2026-12-22

### Security

- fix(security): refuse a write another site's page sends to the dashboard

  While the dashboard was running, a web page open in the same browser could send
  it a change request. The dashboard now refuses every such request before it does
  anything. Everyone who runs the dashboard should update (THREAT-MODEL T18).

## [0.59.0] — 2026-12-21

### Added

- feat(dashboard): the activity phase rail's segments lead with their phase icons (epic 0025)
- feat(dashboard): the PR fix proposal's Approve and Discard lead with check and x (epic 0025)
- feat(dashboard): the minimised ladder's Go social leads with its step's key-round (epic 0025)
- feat(dashboard): the board's Columns/List toggle leads with a vendored icon (epic 0025)
- feat(dashboard): the Keeper queue's act button leads with its panel button's icon (epic 0025)
- feat(dashboard): the CONNECT popover's GitHub sign-in leads with vendored icons (epic 0025)
- feat(dashboard): the CONNECT popover's Check for updates leads with refresh-cw (epic 0025)
- feat(dashboard): the routing console's panel routes an issue with a priority picker (epic 0019 S4)
- feat(dashboard): the FLIGHT DEBRIEF panel's SOCIAL line gains a mirror-preview chip (epic 0016 5/6)
- feat(dashboard): the CONNECT popover's Claude actions lead with vendored icons (epic 0025)
- feat(dashboard): reland the routing console's route from fleet-4's stranded flight (epic 0019 S4)
- feat(dashboard): the PR form's Open pull request leads with git-pull-request (epic 0025)
- feat(engine): firing-v18 — a board unit's intent names its row, so a sibling's claim can skip it
- feat(flight): a live sibling's intent naming a task or its epic slice holds it from the claim
- feat(dashboard): the fly bar's Browse… leads with the vendored folder-open (epic 0025)
- feat(dashboard): the fly bar's Fire, Pause and Stop lead with vendored icons (epic 0025)
- feat(flight): the Fly GitHub flight's SOCIAL debrief carries the mirror preview (epic 0016)
- feat(dashboard): a project page's routing console reads its own repository (epic 0019 S4)
- feat(dashboard): the Getting started checklist's done tick draws the vendored check (epic 0025)
- feat(flight): the standalone Fly GitHub flight previews the mirror pass too (epic 0016 4/6)
- feat(dashboard): the ritual scrim's Minimize and Close lead with vendored icons (epic 0025)
- feat(dashboard): fleet report compares default-tier Opus firings by effort
- feat(dashboard): the guided tour's Skip and checklist hand-over draw vendored icons (epic 0025)
- feat(routing): fly half the default tier's Opus 5.5 tasks at medium effort
- feat(dashboard): the Browse dialog's actions lead with vendored icons (epic 0025)
- feat(dashboard): the Ask answer's Confirm and try-Deep offer lead with vendored icons (epic 0025)
- feat(dashboard): a project page's routing console refuses another repository's page (epic 0019 S4)
- feat(dashboard): the CONNECT report form's Compose and submit lead with vendored icons (epic 0025)
- feat(flight): the Fly GitHub flight's SOCIAL digest reaches the FLIGHT DEBRIEF panel (epic 0016)
- feat(dashboard): the Firing Replay's Exit leads with a vendored icon (epic 0025)
- feat(fly-bar): a Fly target select sends flyTarget on the launch (epic 0016)
- feat(dashboard): the search bar's Search and Ask lead with vendored icons (epic 0025)
- feat(dashboard): the Getting started checklist's head buttons lead with vendored icons (epic 0025)
- feat(flight): a fly launch request carries the Fly GitHub target to the child (epic 0016)
- feat(dashboard): the Foundation panel's Copy address leads with a vendored icon (epic 0025)
- feat(dashboard): the routing console links each milestone to its GitHub page (epic 0019 S4)
- feat(dashboard): the guided tour's Back and Next draw vendored chevrons (epic 0025)
- feat(flight): fly the GitHub surface alone under AUTOPILOT_FLY_TARGET=github (epic 0016)
- feat(dashboard): the routing console's panel sits beside the board (epic 0019 S4)
- feat(dashboard): the report dialog's Compose and Preview lead with vendored icons (epic 0025)
- feat(dashboard): the What's new message's Close leads with a vendored icon (epic 0025)
- feat(dashboard): the Settings menu's Reset and What's new lead with vendored icons (epic 0025)
- feat(server): the routing console's read gets its GET route (epic 0019 S4)
- feat(dashboard): the Docs editor's Save and Cancel lead with vendored icons (epic 0025)
- feat(dashboard): the write forms' submit buttons lead with vendored icons (epic 0025)
- feat(flight): reland the routing console's model with its census entries (epic 0019 S4)
- feat(dashboard): the version menu's buttons lead with vendored icons (epic 0025)
- feat(dashboard): the FLIGHT DEBRIEF panel shows the flight's SOCIAL line (epic 0016)
- feat(dashboard): the update banner's buttons lead with vendored icons (epic 0025)
- feat(dashboard): the Exit focus pill leads with a vendored minimize (epic 0025)
- feat(flight): persist the flight's SOCIAL digest as a social-debrief event (epic 0016)
- feat(mutation): wire the missing 100%-break config for engine lts-check
- feat(dashboard): the per-firing trace's diff toggle leads with git-compare (epic 0025)
- feat(dashboard): the Versions panel's row actions lead with vendored icons (epic 0025)
- feat(fleet-report): a demoted lane is recorded, and the report names its engine (epic 0036)
- feat(dashboard): the Flight console's per-flight actions lead with vendored icons (epic 0025)
- feat(flight): the flight log ends with one SOCIAL debrief line (epic 0016)
- feat(fleet-report): firings record their engine, and the report groups them by it (epic 0036)
- feat(dashboard): the fleet card's Remove button leads with the vendored trash-2 (epic 0025)
- feat(dashboard): the Plan editor's actions lead with vendored icons (epic 0025)
- feat(dashboard): reland — live lane cards name the engine and backend each lane flies (epic 0036)
- feat(dashboard): the Tasks heading leads with the Board tab's square-kanban (epic 0025)
- feat(steward): taxonomy-seed --labels-only and --dry-run (epic 0019)
- feat(dashboard): the report dialog's Execute button leads with the vendored flag (epic 0025)
- feat(dashboard): the Pool panel's Claim and Fly buttons lead with vendored icons (epic 0025)
- feat(preflight): reland — a Gemini lane's preflight warns when no auth method is set (epic 0036)
- feat(dashboard): the fly bar flies each lane of a fleet on its own engine (epic 0036)
- feat(dashboard): the Keeper execute buttons lead with vendored icons (epic 0025)
- feat(flight): a fleet launch can fly each lane on its own engine (epic 0036)
- feat(dashboard): the Keeper queue heading leads with the rail's inbox (epic 0025)
- feat(flight): a fleet launch names the preflight warnings each lane flies past (epic 0036)
- feat(flight): a dashboard launch names the preflight warnings it flies past (epic 0036)
- feat(preflight): a Codex lane's preflight asks whether its CLI is signed in (epic 0036)
- feat(cockpit): cockpit-metrics folds its run into COCKPIT-BASELINE in place, with --check
- feat(dashboard): the empty fleet and project-not-found headings lead with vendored icons (epic 0025)
- feat(dashboard): the guided tour's dialog title leads with its compass (epic 0025)
- feat(dashboard): the browse-folder dialog title leads with a vendored folder-open (epic 0025)

### Fixed

- fix(guard): read git prefixes and co-author trailers in linear time
- fix(engine): run AUTOPILOT's own git with hooks off, and watch shared git state
- fix(guard): refuse git config writes and writes into .git or .husky/_
- fix(guard): stop a flight whose Claude Code settings change mid-run
- fix(guard): a flight never loads the target repo's settings.local.json
- fix(auth): strip a stray credential or sign-in variable in any case
- fix(ci): declare strykerInvocation for the typecheck
- fix(deps): lift the MCP SDK's transitive deps past their open alerts
- fix(ci): start Stryker without a shell in the mutation sweep
- fix(dashboard): bind the replay and trace-row keys once per run, not per document
- fix(mutation): give the registry and runner sandboxes compareSemver too
- fix(models): pin Fable 5.2, Sonnet 5.5 and Haiku 5.5 in the catalogue
- fix(auth): no stray sign-in or cloud secret reaches a flight
- fix(engine): a firing's session carries only its granted tools
- fix(guard): keep Claude Code's own Co-Authored-By out of flight commits
- fix(guard): fail the containment guard closed and keep it on
- fix(test): pin the evolution panel a11y test's clock — its fixture expired
- fix(deps): floor smol-toml at 1.9.0, the patched release Dependabot alert #17 asks for (#123)
- fix(mirror-pass): a landing note never cites a commit the checkout no longer has (#40 parity)
- fix(fly): a Codex or Gemini lane's flight log says its dollar caps cannot hold (epic 0036)
- fix(self-study): the paper's cost series reads an unpriced firing as null, not $0 (epic 0036)
- fix(dashboard): the fly bar's progress clause names its unpriced firings, not $0 (epic 0036)
- fix(dashboard): a garbled stop never hits another flight; `fleet --help` never launches (#121)
- fix: unblock Dependabot #118, floor proxy-addr for GHSA-jqcg-44mw-7w3h, retry an OOM-killed mutation config once (#119)
- fix(a11y): an auto board's Columns/List toggle relabels when the window crosses the lg breakpoint
- fix(deps): floor proxy-addr at 2.0.8, the patched release the critical advisory asks for
- fix(ci): the sweep retries only a SIGKILL, never a cancelled job's SIGTERM
- fix(ci): the mutation sweep retries a config once when it is killed before scoring
- fix(a11y): the board view toggle drops aria-pressed — its label already names the view it offers
- fix(dashboard): one shared 60s cache for gh reads, so the panels stop draining the GraphQL quota
- fix(mirror-pass): link drift never files a working link as broken (shared docs-links parser)
- fix(fleet-totals): the fleet header's cost tile names its unpriced firings, not $0 (epic 0036)
- fix(lucky-fit): the 🍀 shortlist averages priced firings, not unpriced ones as $0 (epic 0036)
- fix(metrics-panel): the total cost tile names its unpriced firings, not $0 (epic 0036)
- fix(eval-gate): the pinned eval suite reads an unpriced firing as null, not $0 (epic 0036)
- fix(plan): a published flight plan keeps the gate's install step
- fix(task-queue): the runaway chip names its unpriced firings, not $0.00 (epic 0036)
- fix(family-runaway): the family guard names its unpriced firings, not $0 spend (epic 0036)
- fix(round-panel): the round's spend chip names its unpriced firings, not $0 (epic 0036)
- fix(triage): board triage tells the model an unpriced firing is unpriced, not $0 (epic 0036)
- fix(whats-new): the round's cost per shipped names its unpriced ships, not silence (epic 0036)
- fix(ask): the live state names an unpriced firing unpriced, not $0.00 (epic 0036)
- fix(flight-summary): the shipped panel reads an unpriced ship as unpriced, not $0.00 (epic 0036)
- fix(flight-log): a slice group's total and detail line name an unpriced firing, not $0 (epic 0036)
- fix(task-detail): the history reads an unpriced firing as unpriced, not $0.00 (epic 0036)
- fix(engine): a firing's CLI loads only the repo's own settings, never the operator's ~/.claude
- fix(issue-triage): reland — the template gate passes a body that fills either form
- fix(store): the Store constructor closes its SQLite handle when a pragma throws
- fix(task-queue): the task burn chip names an unpriced firing, not $0.00 (epic 0036)
- fix(owned-work): the takeoff sweep keeps a claim held only by its comment focused
- fix(fleet): the cost tile's spark reads an unpriced firing as unpriced, not $0.00 (epic 0036)
- fix(metrics): the Metrics panel reads an unpriced firing as unpriced, not $0.00 (epic 0036)
- fix(collaboration): the roadmap group shows a claim held only by its comment
- fix(collaboration): the help-wanted group shows a claim held only by its comment
- fix(fly-bar): the total-spend ETA paces by priced firings, not an unpriced one as $0 (epic 0036)
- fix(task-queue): the queue forecast averages priced firings, not an unpriced one as $0 (epic 0036)
- fix(routing-console): a claim held only by its comment shows under Claims
- fix(contributor-issue-list): the Good-first list skips an issue held by a claim comment
- fix(scoreboard): cost per ship divides by priced ships, not an unpriced one as $0 (epic 0036)
- fix(collaboration): the help-wanted group also reads a hyphenated help-wanted label
- fix(eval-gate): cost per solved divides by priced ships, not an unpriced one as $0 (epic 0036)
- fix(fleet): reland — cost per shipped divides by priced ships, not every ship (epic 0036)
- fix(mirror-pass): the reconcile never reopens an issue closed as not planned
- fix(mirror-pass): the stale-claim reaper lifts the claim protocol's claimed label
- fix(warm-sessions): the savings averages leave an unpriced firing out, not $0 (epic 0036)
- fix(debrief): the flight debrief counts an unpriced firing, not $0 (epic 0036)
- fix(issue-triage): the triage edit leaves a repo's own area and priority labels in place
- fix(anomalies): the cost-spike baseline leaves out unpriced firings, not $0 (epic 0036)
- fix(taxonomy-seed): the dry run reads a house label in any casing as an update
- fix(benchmark): the benchmark reads an unpriced firing as unpriced, not $0.00 per ship (epic 0036)
- fix(issue-triage): the template gate reads a feature label in any casing
- fix(dashboard): the flight log reads an unpriced firing as unpriced, not $0.00 (epic 0036)
- fix(issue-triage): triage skips an issue whose pool label reads in any casing
- fix(intent-claims): a dotted directory name no longer reads as a file enumeration
- fix(fleet-report): a demoted lane is named by its own lane, not always base (epic 0036)
- fix(pool): the pool and the discussions skip read a pool: label in any casing
- fix(issue-triage): triage keeps a hand-set area and priority in any casing
- fix(fleet-report): each summary line names its revert rate, so engines compare on it (epic 0036)
- fix(mirror-pass): the board follows a maintainer's priority label in any casing
- fix(ci): census tool missed source reads resolved via process.cwd()
- fix(collaboration): the roadmap group keeps an issue whose label reads Roadmap in any casing
- fix(i18n): untagged-string scanner's 4-line lookahead missed a tag past two comments
- fix(fleet-report): a lane whose engine reports no price reads unpriced, never $0 (epic 0036)
- fix(engine): a reverted firing's commit and record now say WHY
- fix(issue-triage): triage reads a maintainer's agent-ok in any casing
- fix(keeper): the dossier ritual reads its application and dossier-posted labels in any casing
- fix(issue-triage): the template gate exempts an epic labeled in any casing
- fix: shield the lint gate from untracked .tmp-autopilot/ scratch output
- fix(control): a parked MUTATION RED task is not filed again from the run it was parked on
- fix(issue-triage): the template gate reads its needs-format label in any casing
- fix(lucky): the lucky roll skips a pool issue held by a claim comment, as the claim does
- fix(dashboard): the issue triage and release runs keep their icon through a run (epic 0025)
- fix(issue-triage): triage skips an issue already answered as a duplicate in any casing
- fix(lucky): the lucky roll skips a maintainer's mark in any spelling, as the claim does
- fix(lucky): the lucky shortlist skips a maintainer's mark in any hyphenation, as the claim does
- fix(keeper): discussions triage skips a maintainer's mark in any casing, as issue triage does
- fix(dashboard): keep the Keeper queue's cleared state through a project-page re-render
- fix(mutation): alias @autopilot/engine in the watchdog config so its mutants run
- fix(issue-triage): triage skips a maintainer's mark in any casing, as the claim does
- fix(owned-work): the claim ingest skips a maintainer's mark in any casing, as the pool claim does
- fix(mutation): alias @autopilot/engine in the spawn-flight config so its mutants run
- fix(pool): the claim and the reaper skip a maintainer's mark in any casing, as the lists do
- fix(mutation): re-export isAuthReady from the service config's engine shim
- fix(collaboration): the roadmap group skips an issue the maintainer declined or put on hold
- fix(telemetry): reland — an unverifiable firing's cause is read from its verdict line
- fix(mutation): alias @autopilot/engine in the runner config so its mutants run
- fix(mutation): an exit 1 that never scored is not a surviving mutant
- fix(mutation): alias @autopilot/engine in the registry config so its mutants run
- fix(dashboard): self-restart waits 120s for its replacement; the listen line prints the boot time
- fix(landing): the e2e guard reads a one-line `FAILED: a, b/c` list as the files that clear it
- fix(flight): a Gemini lane's finish-line extension runs under its smaller turn cap (epic 0036)
- fix(mutation): reland the preflight config's @autopilot/engine alias, with the v0.58.0 status blocks
- fix(flight): a Codex lane's turn budget names the wall clock, not a cap it lacks (epic 0036)
- fix(release): the cut refreshes the living status blocks after the bump, in the release commit

### Performance

- perf(tooling): the typecheck keeps an incremental cache, so a re-run re-checks only what changed

## [0.58.0] — 2026-10-03

### Added

- feat(dashboard): the What's new dialog's headings lead with vendored icons (epic 0025)
- feat(dashboard): a Claude flight row names the backend its CLI is routed to (epic 0036)
- feat(dashboard): the Ask sheet and command palette titles lead with vendored icons (epic 0025)
- feat(dashboard): the fleet card's Details panel headings lead with vendored icons (epic 0025)
- feat(dashboard): a flight row names the engine the dashboard's env flies it on (epic 0036)
- feat(dashboard): the project page's chart and shipped headings lead with vendored icons (epic 0025)
- feat(control): a fleet watchdog's flights fly on the watch's own engine (epic 0036)
- feat(dashboard): the Community panel headings lead with vendored icons (epic 0025)
- feat(dashboard): a fly-bar flight row names the engine its lane flies on (epic 0036)
- feat(dashboard): a multi-lane fleet launch flies every lane on the chosen engine (epic 0036)
- feat(dashboard): the activity feed's row icons draw vendored Lucide strokes (epic 0025)
- feat(dashboard): the fly bar lets a launch choose its engine (epic 0036)
- feat(dashboard): the office map's zones lead with their phase icons (epic 0025)
- feat(flight): a dashboard launch can choose the engine its lane flies on (epic 0036)
- feat(dashboard): the Keeper groups' disclosure draws the vendored chevron (epic 0025)
- feat(dashboard): the connect panel offers the endpoint, Bedrock and Vertex modes (epic 0036)
- feat(dashboard): the live cards' phase pill leads with its phase icon (epic 0025)
- feat(dashboard): the lane card's focus line leads with the target icon (epic 0025)
- feat(dashboard): the fleet card's status pill leads with its status icon (epic 0025)
- feat(flight): the preflight refuses a codex or gemini lane its CLI cannot fly (epic 0036)
- feat(flight): a lane flies on the Gemini CLI under AUTOPILOT_ENGINE=gemini (epic 0036)
- feat(dashboard): the lucky button draws the vendored clover (epic 0025)
- feat(flight): a lane flies on the Codex CLI under AUTOPILOT_ENGINE=codex (epic 0036)
- feat(dashboard): the subject rail and project tabs draw vendored icons (epic 0025)

### Fixed

- fix(server): the OTA update endpoint refuses a cross-site form post
- fix(server): readBody keeps a multi-byte character split across chunks intact
- fix(mirror-pass): the reconcile skips an issue the maintainer declined or put on hold
- fix(docs-links): a slash-rooted link resolves from the repo root, as GitHub renders it
- fix(keeper): the dossier skips a partner application the maintainer declined or put on hold
- fix(docs-links): read a link target as a URL — decode %-escapes, drop ?query
- fix(owned-work): the claim ingest skips an issue the maintainer declined or put on hold
- fix(onboarding): the JS gate reads a package.json saved with a UTF-8 BOM
- fix(keeper): discussions triage skips a discussion the maintainer declined or put on hold
- fix(onboarding): the static-site gate lints .htm pages, not only .html
- fix(flight): narrow epic 0006's doc-freshness subjects past epic 0036's noise
- fix(onboarding): the JS gate detector installs from an npm-shrinkwrap.json
- fix(pool): the stale-claim reaper skips an issue the maintainer declined or put on hold
- fix(onboarding): the Python gate detector reads flake8's section in tox.ini
- fix(collaboration): the help-wanted group skips an issue the maintainer declined or put on hold
- fix(contributors): the good-first list skips an issue the maintainer declined or put on hold
- fix(onboarding): the Python gate detector knows pytest's and mypy's other config files
- fix(connection): a lane can fly on the endpoint, Bedrock and Vertex auth modes (epic 0036)
- fix(onboarding): the Python gate detector reads the setup.cfg it already captures
- fix(lucky): the lucky shortlist skips an issue the maintainer declined or put on hold
- fix(flight): a Gemini lane stops at the flight's turn cap, as a Claude one does (epic 0036)
- fix(docs): the reader stops calling an existing image or directory a broken link
- fix(pool): the pool claim skips an issue the maintainer put on hold
- fix(keeper): the auto-merge holds a PR the maintainer marked awaiting-human or declined
- fix(docs-links): a fence closer with an info string is content, not a closer
- fix(flight): a codex or gemini lane's commits name their own CLI as Harness (epic 0036)
- fix(flight): a Gemini lane refuses a model the Gemini CLI cannot run
- fix(keeper): a triage reply is withheld once its marker label edit fails
- fix(dashboard): the connect popover caps its height at the viewport and scrolls inside
- fix(engine): credit a bare OpenAI o-series model to OpenAI, not "unknown"
- fix(keeper): the triage panel links the needs-format reply and the dossier
- fix(e2e): adopt the final retry's visual actual, not the first attempt's
- fix(keeper): contributors are no longer told CI lints their PR title

## [0.57.0] — 2026-10-02

### Added

- feat(i18n): the last six render-site literals reach STRINGS, closing issue #16's census
- feat(engine): a lane the gate keeps reverting can be demoted (epic 0036)
- feat(dashboard): the rail's Focus toggle draws the vendored maximize (epic 0025)
- feat(engine): a Codex lane reports the tool calls its guard hook denied (epic 0036)
- feat(dashboard): the Ask button draws the vendored message-circle (epic 0025)
- feat(engine): a Codex lane's guard judges every file an apply_patch names (epic 0036)
- feat(dashboard): the Ask sheet and terminal HUD close buttons print the vendored x (epic 0025)
- feat(engine): a Codex lane runs the containment guard as its PreToolUse hook (epic 0036)
- feat(dashboard): the phase rail's separators drop › for a mirrored chevron-right (epic 0025)
- feat(engine): a Windows Codex lane launches the npm shim's node entry, not cmd.exe (epic 0036)
- feat(web): a Social pass select in the fly bar sets one flight's social override
- feat(dashboard): landing and plan-chain arrows drop → for a mirrored arrow-right (epic 0025)
- feat(engine): a Codex lane reports its tool calls to the live activity timeline (epic 0036)
- feat(dashboard): the ritual scrim's gate steps drop CSS ✓/✗ for the circle-family icons (epic 0025)
- feat(engine): a Gemini lane reports its tool calls to the live activity timeline (epic 0036)
- feat(flight): a per-flight AUTOPILOT_SOCIAL_FLIGHT override rides to the spawned child
- feat(engine): a Codex lane audits the web searches it runs (epic 0036)
- feat(dashboard): the SOUL ratify/dismiss and backlog confirm-done drop ✓/✗ for icons (epic 0025)
- feat(engine): a Gemini lane audits the web searches it runs (epic 0036)
- feat(dashboard): the task row's approve/reject/done buttons drop ✓/✗ for vendored icons (epic 0025)
- feat(report): a fresh model reads a non-English composition back before the composer accepts it
- feat(report): the CONNECT report form lets the reporter choose the report language
- feat(dashboard): the Firing Replay's Prev/Next drop ‹/› for vendored chevrons (epic 0025)
- feat(report): the report dialog lets the reporter choose the report language
- feat(report): the issue composer checks the composition's script and falls back honestly to English
- feat(flight): a reverted-commit streak proposes a SOUL note, the third streak-mined learning kind
- feat(report): the CONNECT report form's note, title and body take the reporter's script direction
- feat(dashboard): the triage duplicate badge drops ⧉ for the vendored copy icon (epic 0025)
- feat(dashboard): the SOUL editor names the "Model: <name>" override in its seventh hint
- feat(flight): a SOUL line "Model: <name>" pins one project's firings to a model
- feat(dashboard): the task row's reorder buttons drop ↑/↓ for vendored arrow icons (epic 0025)
- feat(flight): a SOUL line "Budget: $N" caps one project's firings under the fleet-wide budget
- feat(dashboard): the Sync to GitHub button drops ⇪ for the vendored cloud-upload icon (epic 0025)
- feat(flight): a SOUL line "Turns: N" caps one project's firings under the fleet-wide turn ceiling
- feat(flight): a SOUL line "Internet: off" keeps one project's firings off the open internet
- feat(engine): parse the Gemini CLI's stream-json output (epic 0036)
- feat(report): the report dialog's note field takes the reporter's script direction
- feat(dashboard): the SOUL editor names the "Subagents: off" override
- feat(dashboard): the Start over button drops ↺ for the vendored rotate-ccw icon (epic 0025)
- feat(flight): a SOUL line "Subagents: off" keeps one project's firings from delegating
- feat(dashboard): the SOUL editor names the "Attribution: off" override
- feat(flight): a SOUL line "Attribution: off" drops the commit trailer for one project
- feat(report): the issue composer quotes a repo source path verbatim, as the language doctrine asks
- feat(dashboard): the plan canvas zoom bar drops +/−/⤢ for vendored icons
- feat(dashboard): the SOUL editor names the "Fleet wisdom: off" override
- feat(control): a MUTATION RED task names the commit its run judged
- feat(flight): a SOUL line "Fleet wisdom: off" opts one project out of the fleet layer
- feat(dashboard): the SOUL editor is locked by default — unlock to edit
- feat(dashboard): the per-firing trace's repeated chip drops ⟲ for the vendored repeat icon
- feat(dashboard): the SOUL card's un-ratify chip drops ↺ for the vendored undo icon
- feat(dashboard): the PR review panel's re-run and update-branch buttons drop ↻/⟳ for vendored icons
- feat(flight): parse the operator interests STANDING 4/5 matches against
- feat(dashboard): the report disclosure's ▸/▾ gives way to the vendored chevron (epic 0025)
- feat(dashboard): the live activity heading's ● gives way to the vendored circle-dot
- feat(engine): every WebSearch a flight issues is audit-logged whole (THREAT-MODEL T6)
- feat(dashboard): the PR check strip's state glyphs give way to the circle icon family
- feat(dashboard): the budget-risk chips' ⏱ gives way to the vendored timer icon
- feat(dashboard): the triage panels' skip leads with a vendored skip-forward icon (epic 0025)
- feat(dashboard): the task row's status pill leads with its status glyph (epic 0026 slice 1)
- feat(dashboard): keeper reads as an inbox, each item once
- feat(dashboard): the replay toggle's baked ▶ gives way to the vendored play icon

### Fixed

- fix(pool): the pool claim skips an issue the maintainer has declined
- fix(keeper): triage holds an issue the maintainer marked on hold
- fix(telemetry): a firing payload of JSON null no longer throws the cause breakdown
- fix(telemetry): a gate port that threw counts as a crash, not a dirty tree
- fix(keeper): the PR template's human-judgment box sends the PR through a draft
- fix(telemetry): a METRICS-less ship naming an ap- task id closes that task
- fix(ci): doc-commit-refs tells a failed git call from a commit not in history
- fix(telemetry): a quoted PROPOSALS template no longer files a task titled "..."
- fix(keeper): contributors are no longer promised a post when KEEPER queues their PR
- fix(engine): a firing's record is saved whole or not at all
- fix(engine): a record the store cannot save is logged, never kills the lane
- fix(claim): the claim protocol's citation points at CONTRIBUTING.md, where the rules live
- fix(telemetry): a picked_rank below 1 is no rank, and never kills the lane
- fix(report): with no language chosen, the language check reads the note's language itself
- fix(engine): a Gemini firing reports the tool calls the guard denied (epic 0036)
- fix(engine): a Codex or Gemini firing that dies says why, not what it printed (epic 0036)
- fix(flight): a PR touching the social pass or the pool claim queues for a human
- fix(dashboard): the flight-log row heads stop being <button>s that nest focusable fields
- fix(gate): a gate that crashed from load waits ninety seconds before its one retry
- fix(dashboard): a click on any field of the per-firing trace row still toggles it
- fix(report): the composer parsers measure each cap after trimming, like every title path
- fix(flight): a PR touching the license grant queues for a human
- fix(ask): the ARCHITECT prompt documents tasks_delete's projectId, which the executor requires
- fix(dashboard): the per-firing trace row's toggle is a <button> that nests no focusable content
- fix(flight): a PR touching the standing registry queues for a human
- fix(mcp): tasks_create measures the title cap after trimming, like the dashboard form
- fix(flight): the maintainer's merge leaves the PR's branch standing, like the ritual's
- fix(dashboard): a docs-reader anchor link hands focus to the heading it scrolls to
- fix(fleet): a lane's slice counts as exhausted once nothing in it is claimable
- fix(engine): a Codex or Gemini firing records its own wall clock, not a null duration (epic 0036)
- fix(engine): a binding INBOX note reaches the firing whole, not cut at 1000 characters
- fix(flight): the maintainer's merge pins the head it verified
- fix(keeper): triage refuses a project with no GitHub origin, and says why
- fix(health): a landing reconciles sync-back refusals and intent collisions off the panel
- fix(board): a verdict names the whole task id, and a landing holds the red it re-judges
- fix(triage): an issue the maintainer has declined is never boarded
- fix(keeper): triage refuses a project checked out of another repo
- fix(engine): close the IPv4-mapped IPv6 SSRF guard bypass
- fix(mirror-pass): previews refuse a project whose origin is another repo
- fix(engine): a silent Gemini child is killed by the idle cap, not left to the wall clock (epic 0036)
- fix(keeper): a discussion reply honors AUTOPILOT_ATTRIBUTION=off
- fix(dashboard): detectDiskClass resolves NVMe/eMMC device names on Linux
- fix(engine): the Gemini adapter launches npm's gemini.cmd shim on Windows (epic 0036)
- fix(engine): a firing's record takes the driver's own turns and clock over an understating envelope
- fix(engine): the Codex adapter launches npm's codex.cmd shim on Windows (epic 0036)
- fix(scoreboard): an arm past its minimum prints "164 firings", not "164/15"
- fix(claim): a claim command after a Releasing or Unassigning note counts again
- fix(fleet-report): a section's label column widens to its longest label
- fix(guard): a single & and the .exe spelling no longer hide git and kill
- fix(control): the nightly-red filer dates a run's evidence by the commit it judged
- fix(guard): refuse the Windows home variables Git Bash inherits
- fix(post-push): a green landing closes the CI-red task it outlived
- fix(mutation): ritual-lock's Stryker alias resolves the worktree exports it now needs
- fix(dashboard): the ci strip says when a workflow's latest run came from a pull request
- fix(deps): floor fast-uri at 3.1.8, the patched release the moderate CVE asks for
- fix(server): rate limiter evicts expired client windows
- fix(flight): hibernation after a dry account quota really waits
- fix(engine): a firing the account quota killed does not use up the flight's firings
- fix(guard): refuse commands that land in the system temp dir unnamed
- fix(templates): the issue forms apply only labels a seed source creates
- fix(dashboard): a refused browser Notification says so instead of vanishing
- fix(steward): the taxonomy seeder reads milestones past the first page
- fix(control): a mutation red fixed after the nightly run began is not filed again
- fix(engine): the rung-4 merge agent is denied the web tools it would use unaudited (THREAT-MODEL T6)
- fix(guard): refuse references to the system temp directory
- fix(maintenance): the dependabot backlog read goes past gh's default 30
- fix(guard): the PowerShell tool runs through the containment guard too
- fix(dashboard): send a Permissions-Policy disclaiming camera, geolocation, mic, USB
- fix(triage): the milestone read goes past the API's first page of 30
- fix(claim): the reaper workflow's auto-release ends the claim in the ledger
- fix(gate): the per-firing gate also runs tests that read a src/ file as text
- fix(claim): a claimant's own /unclaim ends their pool claim in the ledger
- fix(steward): the taxonomy seeder reads past gh's 30 oldest labels
- fix(landing): a fleet launch and the dashboard's self-restart never overlap
- fix(fleet-report): a firing the account quota killed is a quota death, not a model failure
- fix(deps): floor brace-expansion at 5.0.12, root and the node-cli sample
- fix(social): the social pass dedups against more than gh's 30 newest threads
- fix(flight): a crashed gate no longer tells the next firing its commit was reverted
- fix(flight): a lane that is not flying reads as parked in the fleet digest
- fix(read): the detected backlog stops tying the whole board to one commit
- fix(read): the health panel shows live alarms, not every event on record
- fix(flight): a bare alias recorded by a dying firing no longer resets its model's scoreboard
- fix(deps): floor ip-address at 10.5.1, the patched release two security alerts ask for

### Performance

- perf(dashboard): the non-English string tables leave panels.js for an on-demand /locales.js
- perf(dashboard): the per-firing trace leaves the render-blocking core for panels.js

## [0.56.0] — 2026-09-29

### Added

- feat(report): the issue composer writes in the reporter's own language
- feat(fleet-report): the report reads rung 4's record, so its success rate is a number
- feat(dashboard): the task row's detail opens as a split pane beside the list from lg (epic 0026)
- feat(flight): opus joins the mechanical tier, so the benchmark can say whether it beats haiku there
- feat(engine): the containment guard runs as the Gemini CLI's BeforeTool hook (epic 0036)
- feat(dashboard): the tasks screen groups by Focus, what to work first on top (epic 0026 slice 2)
- feat(engine): add CodexCliModel crash-path pid registry (epic 0036)
- feat(dashboard): the task row's detail says where the task came from (epic 0026 slice 1)
- feat(engine): add GeminiCliModel crash-path pid registry (epic 0036)
- feat(engine): spawn the Gemini CLI adapter behind ModelPort (epic 0036)
- feat(engine): parse Gemini CLI headless JSON output into the model envelope (epic 0036)
- feat(keeper): show labels, diff size and touched files on the PR card
- feat(dashboard): the SOUL cards' ◇/◐/◆ glyph-icons give way to the vendored dna icon
- feat(dashboard): the task row's detail names the flight holding its claim (epic 0026 slice 1)
- feat(dashboard): the task row's detail lists the firings that worked it (epic 0026 slice 1)
- feat(engine): spawn the Codex CLI adapter behind ModelPort (epic 0036)
- feat(dashboard): the tasks screen's Group radios draw counted heads via ?group= (epic 0026 slice 2)
- feat(dashboard): every anomaly chip leads to the project's Health list
- feat(engine): parse Codex CLI exec --json output into the model envelope (epic 0036)
- feat(dashboard): the command palette acts on the tasks board's selection (epic 0026 slice 4)
- feat(dashboard): the Health list flags a ship-rate regression with its proposed fix
- feat(versions): wire the Versions panel's one-click additive restore button
- feat(dashboard): the tasks screen's display options hide row chips via ?hide= (epic 0026 slice 2)
- feat(engine): bedrock/vertex AuthMode values for provider parity (epic 0036)
- feat(versions): reland the Versions screen's additive restore backend, flagged security-sensitive
- feat(dashboard): the landing panel's not-pushed line drops its baked ⚠ for the vendored icon
- feat(dashboard): the tasks screen's Source filter chips after Severity (epic 0026 slice 2)
- feat(dashboard): reland — the orient-fixation chip drops its baked ⚠ for the vendored icon
- feat(versions): reland the Versions panel with its security census (ap-mui2h3s1-1 slice 4)
- feat(dashboard): the Health list folds in a project's own open security findings
- feat(dashboard): the tasks screen's bulk actions plan over the selection (epic 0026 slice 4)
- feat(dashboard): a project's Data tab opens on its health — every anomaly with the proposed fix
- feat(dashboard): the benchmark opens on the project it was reached from, and is one screen
- feat(dashboard): one global rail on every page, a project's own places as tabs
- feat(flight): each round evaluates itself and commits the evaluation with the round
- feat(store): auto mode applies where every proposal is filed, not only to firings
- feat(dashboard): the tasks screen's display options read and write ?hide= (epic 0026 slice 2)
- feat(dashboard): the tasks screen's Severity filter chips beside Status (epic 0026 slice 2)

### Fixed

- fix(flight): a firing the account quota killed no longer counts against its model
- fix(control): the nightly mutation run files a board task per red config
- fix(flight): a flight flying the base checkout keeps later lanes out of it
- fix(collaboration): roadmap, contributor-pick and owned-work reads go past gh's 30
- fix(engine): a Gemini prompt starting with "-" rides on stdin, not --prompt (epic 0036)
- fix(flight): self-study ritual holds the base checkout's sync-back lock
- fix(claim): triage, the pool and the reaper read past gh's 30 newest issues
- fix(engine): a silent Codex child is killed by the idle cap, not left to the wall clock (epic 0036)
- fix(dashboard): the last three plain execute-result elements become polite live regions
- fix(claim): /unclaim takes off the claimed label, not every label on the issue
- fix(sync-back): rung 4 records every escalation outcome and a strand task says why it gave up
- fix(flight): doc-freshness asks whether the doc saw its subject, not whose clock is later
- fix(dashboard): announce the KEEPER issue-triage execute result through a polite live region
- fix(dashboard): reland the popover focus law; the Tour hands focus back to the overflow menu
- fix(engine): a stale Gemini session id retries cold instead of failing the firing (epic 0036)
- fix(ci): a null gh page no longer kills the board-flood audit
- fix(dashboard): restart() kills the port's listener, never a connected browser tab
- fix(flight): a patch path with a space is no longer dropped from its touched files
- fix(gate): a git config argv no longer drags real-git suites into every per-firing gate
- fix(github): a null gh response no longer kills the branch-protection check
- fix(ci): merge-integrity fails a merge that carries a lane's revert of a merge
- fix(flight): a stranded-work task names its head and closes itself once that head lands
- fix(ci): a null gh row no longer kills the board-flood audit
- fix(docs-links): a code span stops at a CRLF or whitespace-only blank line
- fix(engine): the diff-size gate counts a merge of the base branch by its own resolution only
- fix(engine): restore the codex adapter timeout seam a lane's revert of a sync merge dropped
- fix(flight): a null gh pr view no longer throws the update-branch verb at the route
- fix: reland main's work that a lane revert stripped from autopilot/flight
- fix(engine): a stale Codex session id retries cold instead of failing the firing (epic 0036)
- fix(engine): the Codex adapter closes stdin, so a cold run never hangs to the cap (epic 0036)
- fix(engine): a Codex wall-clock kill reads as timedOut, not a crash (epic 0036)
- fix(ci): license gate parses SPDX AND/OR with parentheses, so GPL AND (MIT OR X) fails
- fix(flight): a null gh row no longer lets a duplicate past the flood guard
- fix(engine): an inbox task's note rides its board row, so a directive outlives triage
- fix(engine): a Gemini wall-clock kill reads as timedOut, not a crash (epic 0036)
- fix(keeper): a null gh row no longer truncates the contributor dossier's merged-PR history
- fix(keeper): a null gh row no longer truncates the contributor dossier's merged history
- fix(onboarding): the duplicate detector flags Windows Explorer " - Copy" files
- fix(onboarding): detectLanguage stops treating a hidden file's leading dot as an extension
- fix(control): a null gh row no longer throws in the CI, dependabot and code-scanning reads
- fix(engine): guard child.stdin against EPIPE on over-threshold prompts
- fix(flight): a null gh row no longer blanks the triage, owned-work and open-PR reads
- fix(inbox-triage): a markdown note's task title drops its leading # marker
- fix(pool-client): a null gh row no longer blanks the pool browse and claim
- fix(keeper): the standing registry stops at the end of its own table
- fix(flight): the close verifiers run on a task past the 30-row board page
- fix(engine): a gate slot file mid-deletion is a busy slot, not a crashed flight
- fix(dashboard): the closed-task audit re-checks an old proposal's task outside the done window
- fix(collaboration): a null gh row no longer blanks the claim-state read
- fix(dashboard): vendor only the icons a render site draws (epic 0025 law 1)
- fix(donations): the funding panel shows no address without the published signing key
- fix(flight): re-baseline the containment guard after the round-evaluation commit
- fix(versions): name each version row's buttons after the version they act on
- fix(flight): epic 0002's freshness watch keys on the decomposition, not every UI edit
- fix(landing): a post-push watch survives the dashboard restart its own landing causes
- fix(landing): a running CI run has no conclusion, so the post-push watch waits for the real one
- fix(ci): the licence-tag check reads comment closers as strings, both HTML ends included
- fix(landing): the post-push watch waits 45 minutes and always records what it saw
- fix(security): clear the four open CodeQL alerts and bring every future one to the board
- fix(ci): no licence tag reuse lint would reject can land, and the REUSE job is required
- fix(keeper): seed the dossier-posted label the dossier ritual marks an application with
- fix(flight): a PR touching docs/SIGNING-KEY.asc queues for a human
- fix(dashboard): the closed-task audit defers its own proposal once the clause checks out again
- fix(engine): the closed-task audit never reads a failed git grep as a drifted clause
- fix(flight): the round evaluation's commit names the day, never a clock time
- fix(flight): the round's last lane is elected, so two lanes ending together still evaluate it
- fix(flight): closed-task audit titles quote the drifted clause inside the board window
- fix(donations): reland — the funding panel serves an address only while DONATE.asc signs it
- fix(inbox-triage): stop slug collisions from mislabeling distinct notes as duplicates
- fix(discussions-triage): resolve the pool label before posting a reply

## [0.55.0] — 2026-09-26

### Added

- feat(dashboard): reland the tasks screen's URL Status filter (epic 0026 slice 2)
- feat(dashboard): the report menu's last two copy items drop their baked-in emoji
- feat(versions): say what changed between two versions of a locked repo
- feat(dashboard): the benchmark is a place in the app, beside Fleet and Community
- feat(dashboard): the tasks screen's view state reads and writes the URL (epic 0026 slice 2)
- feat(dashboard): a drilled-open firing shows its commit-time review
- feat(dashboard): a flight log row shows what the commit-time review flagged
- feat(dashboard): each flight-log row carries its firing's commit-time review
- feat(i18n): generate the per-chunk English placement for ADR 0012
- feat(versions): serve a project's version timeline from the dashboard API
- feat(dashboard): the tasks screen's Enter opens a row's read-only detail
- feat(engine): a gate-passed firing gets one non-blocking review of its diff
- feat(dashboard): the lucky roll drops its baked-in clover; the emoji census reads STRINGS
- feat(versions): read a locked repo's MYTH, LEGACY and flight log
- feat(dashboard): the tasks screen's Shift+j/k extends the row selection
- feat(flight): auto mode lets proposals enter the pool without the approve click
- feat(dashboard): a benchmark page compares every model the fleet has flown
- feat(release): the ritual holds the tag's signer to the published signing key
- feat(dashboard): the tasks screen's Ctrl+A takes every row, named in the key legend
- feat(flight): the social protocol refuses to answer a question asked of another human
- feat(dashboard): the tasks screen's x row selection with a live "N selected" count
- feat(donations): ci:donate gates the signing key on landing and names a leaked private key block
- feat(flight): weave the interval social pass between firings behind AUTOPILOT_SOCIAL_FLIGHT=full
- feat(dashboard): the tasks screen's a/d row actions and a keyboard legend that names them
- feat(flight): weave the social pass into fly.ts start/end behind AUTOPILOT_SOCIAL_FLIGHT
- feat(release): the ritual verifies the new tag's signature and says who signed it
- feat(dashboard): reland the tasks screen's j/k row navigation with its bundle budget bump
- feat(donations): ci:donate checks DONATE.asc's signature with gpg
- feat(donations): ci:donate refuses an address file without its clearsigned twin
- feat(docs): the demo recorder also writes a lossless animated PNG, no new dependency
- feat(dashboard): the report-from-here dialog's close button drops its baked-in emoji for icons
- feat(dashboard): the landing panel's warning rows drop their baked-in emoji for icons
- feat(docs): record the README demo as a frame sequence from the shared staged scene
- feat(mirror-pass): the panel says up front when the project is a checkout of another repo
- feat(dashboard): the pipeline view's switch tips translate on a locale switch
- feat(docs-reader): the open doc live re-renders on a disk change (epic 0023 slice 4)
- feat(flight): the default tier benchmarks fable 5.1 beside sonnet 5 and opus 5.5
- feat(dashboard): the flight plan's steps move with the arrow keys
- feat(dashboard): the flight plan reads with its last gate run's outcomes
- feat(flight): plan the board-to-issues export as a pure decision core
- feat(dashboard): the span tree opens on the latest firing, earlier ones a drill-in away
- feat(flight): the fleet benchmarks its models and staffs each tier from the result
- feat(dashboard): the snackbar's close button drops its baked-in emoji for icons
- feat(docs-reader): split-preview editor UI for epic 0023 slice 3
- feat(engine): plumb spawn-flight's instanceId into the ingested firing record
- feat(flight): benchmark Opus 5.5 against Fable 5.1 and Sonnet 5 in our own flights
- feat(dashboard): the landing panel's rebuild-restart line drops its baked-in emoji for icons
- feat(dashboard): the SOUL editor summary drops its baked-in emoji for the vendored icon
- feat(docs-reader): wire the guarded POST /api/docs/write endpoint
- feat(dashboard): the fleet report shows work parked on a lane, and each firing logs its claim
- feat(docs-reader): the editor's write allow-list ships as a pure planner
- feat(dashboard): a fleet report judges every round the same way
- feat(dashboard): the flight debrief best/worst lines drop their baked-in trophy/skull emoji
- feat(dashboard): the landing panel's queued-wait line drops its baked-in clock glyph

### Fixed

- fix(landing): a screenshot-only red lets through the UI change that clears it
- fix(dashboard): project cards space their actions across, not down
- fix(flight): the scoreboard judges ship rate on evidence, not on raw rates
- fix(dashboard): every row of controls keeps a gap between its buttons
- fix(flight): reland — the flood guard reads the thread of the repo the post lands on
- fix(i18n): core ships the English for keys it composes at runtime (ADR 0012 slice 2c)
- fix(flight): the flood guard compares a retry to our signed message without the signature
- fix(flight): the anti-flood guard judges a long thread's real tail, not its first twenty comments
- fix(flight): a model whose quota ran dry rests for an hour instead of stopping routing
- fix(dashboard): parseChangelogItem only accepts real Conventional Commit types
- fix(onboarding): the backup secret guard catches an OpenPGP secret key
- fix(ci): validate-configs keeps comment and comma syntax inside JSON strings
- fix(i18n): tr() echoes the key on a miss instead of undefined or a TypeError
- fix(report): the compose leak guard catches a leaked OpenPGP secret key
- fix(flight): a PR touching docs/DONATE.asc queues for a human
- fix(dashboard): parse scoped breaking-change bullets in What's New
- fix(keeper): seed the status: needs-format label the issue protocol gate applies
- fix(docs): the demo manifest refuses holds a GIF cannot store or a browser would not play
- fix(flight): benchmark exploration sends each decision to the thinnest model first
- fix(data-model): the doc generator rebuilds the store before it reads the schema
- fix(docs): the demo's staged firing carries the fixture's firingIdOf key; the bar reads 1 of 4
- fix(triage): the area classifier lets the title decide, not a body's passing locale mention
- fix(gate): the per-firing gate also runs tests that scan the repository with git ls-files
- fix(community): contributor copy stops promising an indefinite good-first-issue reservation
- fix(mirror-pass): execute refuses a project whose origin is another repo
- fix(keeper): issue-triage preview shows the milestone execute will set
- fix(store): a "VERDICT confirm blocked" re-confirmation now counts as blocked too
- fix(dashboard): the flight plan editor keeps keyboard focus across its redraw
- fix(flight): an unjudged lane head gets the full suite, and the scoreboard matches by lane
- fix(dashboard): the fly bar counts only its own lane's firings
- fix(dashboard): clamp the fly bar's budget-mode spend to its own lane's total
- fix(engine): a firing's leftovers are set aside, and its commit is gated on its own
- fix(flight): a release note ends a claim even if the paired unassign fails
- fix(gate): a gate that crashed from load runs once more before the work is left unverified
- fix(gate): a test run whose only failures are timeouts is the machine, not the commit
- fix(guard): a firing never commits a new file a sibling lane is creating
- fix(flight): a convergence-red task closes itself once its check passes again
- fix(dashboard): clamp the fly bar's firings-done count to its own lane's plan
- fix(gate): the per-firing gate runs the fast ci checks where the commit is made
- fix(docs-reader): the write allow-list's drive-path example carries no drive path
- fix(gate): every per-firing gate runs the tests that read the repository by path
- fix(dashboard): fleet report was blind to a lane's own convergence verdicts
- fix(flight): a convergence red filed in the same millisecond keeps its own id
- fix(control): a landing's CI verdict comes from its own commit's run
- fix(flight): one full suite at a time, and a convergence red says what it is and gets fixed
- fix(gate): a test run whose workers never started is the machine, not the commit

### Performance

- perf(i18n): each chunk serves the English its own code calls (ADR 0012 slice 2b)
- perf(docs): the demo loop draws only what changed; demo.png shrinks to a third
- perf(flight): one full convergence gate per fleet, run by the last lane
- perf(flight): in a fleet the full suite runs at the flight end, and the base lane queues for gates

## [0.54.0] — 2026-09-24

### Added

- feat(dashboard): fold the OTLP chip into the Connect popover (epic 0017 slice 2)
- feat(dashboard): the pool client's held badge drops its baked-in flag emoji
- feat(dashboard): every new version opens once with what is new in it
- feat(pool): a claimed issue's task goes to the project that is its checkout
- feat(dashboard): the KEEPER PR review queue-for-human badge drops its baked-in emoji for icons
- feat(mirror-pass): the assignee running the pass closes their own done issue
- feat(mirror-pass): wire the priority-follow derivation into the dashboard panel (epic 0019 S3)
- feat(mirror-pass): wire the priority-follow planner's mutating execute path (epic 0019 S3)
- feat(ci): scan the pushed commit range for secrets, not just HEAD
- feat(mirror-pass): wire the priority-follow planner into a read-only preview (epic 0019 S3)
- feat(cli): owned-work reconcile becomes a docs-discoverable script (epic 0033 slice 1)
- feat(models): pin opus 5.5, and make the freshness check keep its own promise
- feat(flight): owned work is ingested at takeoff, before the first board read (epic 0033)
- feat(flight): owned work posts its one pickup comment (epic 0033 slice 2)
- feat(dashboard): owned work gets a live count on the fleet read (epic 0033 slice 2)
- feat(flight): owned work gets a live count, CLI-first (epic 0033 slice 2)
- feat(flight): give owned-work-reconcile a CLI entry point

### Fixed

- fix(store): a blocked verdict waits for the operator instead of being re-flown
- fix(dashboard): the what's-new settings button keeps its size on a phone
- fix(guard): a firing never amends a commit sync-back may already have merged
- fix(ci): a mutation config that exits 137 is named as killed, not as stryker failing
- fix(gate): a gate step gets twenty minutes, not ten, before it is called a crash
- fix(gate): a gate step never waits on stdin
- fix(engine): the firing record names the model that flew, and counts all its tokens
- fix(ci): wire ci:secret-scan-history into CI, fixing the red gate
- fix(preflight): report the REAL configured auth mode, not a hardcoded default
- fix(landing): carry a rejected push through a dashboard restart
- fix(dashboard): size the lucky roll from the board, not from one page of it
- fix(release): generate-citation.mjs also bumps README's example commit Assisted-by pin
- fix(dashboard): re-index the self project's docs on every boot, not just the first
- fix(dashboard): a decision waiting on the operator can no longer be paged away
- fix(docs-links): a link inside backticks is an example, not a link
- fix(github): never send a milestone the repo does not have, or one a person chose
- fix(github): keeper stops overruling the person who writes its rules

## [0.53.0] — 2026-09-21

### Added

- feat(dashboard): the PR review Diagnose button drops its wrench emoji for the vendored icon
- feat(dashboard): the report-from-here menu drops its flag emoji for the vendored icon
- feat(dashboard): the report menu's CSS-selector item drops its emoji for the vendored icon
- feat(dashboard): the report menu's Copy text item drops its emoji for the vendored icon
- feat(dashboard): the contributor issue list drops its tier-badge emoji for vendored icons
- feat(dashboard): the docs reader checks local links and paints the dead ones (epic 0023 slice 1)
- feat(dashboard): the "Contribute upstream" disclosure drops its emoji for the vendored icon
- feat(dashboard): the docs reader grows a table of contents (epic 0023 slice 2)
- feat(dashboard): the docs reader shows what links here (epic 0023 slice 2)
- feat(dashboard): issue-triage dossier/needs-format badges drop their emoji for icons
- feat(dashboard): the docs reader paints GitHub-style alert callouts
- feat(dashboard): the KEEPER PR review panel drops its lock/handshake emoji for icons
- feat(gate): every gate installs first, so a lane that adds a dependency cannot red the next landing
- feat(dashboard): the docs reader marks archived records instead of current doctrine
- feat(dashboard): the report menu's Copy computed styles item drops its emoji for the vendored icon
- feat(dashboard): the landing panel's running line drops its baked plane emoji for the vendored icon
- feat(dashboard): surface the operator pin on TaskEntry, add unpin tip/CSS
- feat(dashboard): reportActionLabel drops its baked emoji for plain text
- feat(github): mirror-pass — maintainer's priority label steers board priority
- feat(dashboard): preflight — the go/no-go every launch path shares
- feat(dashboard): the fly-fit "Work that fits you" head drops its emoji for the vendored icon
- feat(dashboard): wire the pinned-task unpin button into the task board

### Fixed

- fix(dashboard): the typecheck resolves docs-links from source, so a stale dist can never fake a red
- fix(engine): one sync-back at a time per checkout, and the debrief index merges by union
- fix(dashboard): verified heads only, merged heads gated in the lane, convergence red names the test
- fix(dashboard): checkpoints never publish, crashed gates are unjudged, stranded tasks really file
- fix(engine): a head parked by a previous flight is moved aside at launch, and the lane flies fresh
- fix: linear regexes for the two CodeQL polynomial-redos alerts
- fix(docs-links): the link target class excludes `[` — linear on the second redos witness
- fix(dashboard): a stranded-work task goes to the inbox, not the board
- fix(engine): a firing that dies without a result envelope says why
- fix(engine): the per-firing caps are the adapter's own timers, sized for a fleet, and named
- fix(dashboard): the preflight compares lane paths in canonical form
- fix(engine): a killed firing can be rescued — the session id comes off the wire
- fix(dashboard): the masthead shares one row on a phone, and its icons read as one control
- fix(dashboard): the masthead icons move as one cluster, never split by a wrap
- fix(dashboard): the phone masthead fits its two-row ceiling
- fix(dashboard): zero the control row gap so the phone masthead clears its ceiling
- fix(ci): raise the core raw bundle budget to 256kb and make the mirror a census
- fix(ci): tell a killed mutation config apart from one with a survivor

### Also in this release

- perf(ci): pack the mutation shards by work instead of by headcount
- fix(release): count changes, not commits, in the generated release notes
- feat(flight): reconcile GitHub-assigned issues into owned-work board tasks
- fix(release): the cut completes a changelog section that fell behind

## [0.52.0] — 2026-09-18

### Added

- feat(dashboard): survive a reboot with a keepalive command, launchers and a Startup registrar
- feat(dashboard): the ladder minimises instead of hiding, keeping rank and social state on top
- feat(dashboard): the docs reader reaches MDVIEWER parity, and its parser is under the mutation gate
- feat(dashboard): anomaly chips explain themselves, and MY PROGRESS reopens the ladder
- feat(dashboard): the terminal HUD rows live in Settings too, and a dismissed bar comes back
- feat(dashboard): the LANDING execute button drops its plane emoji for the vendored icon
- feat(dashboard): the release execute button drops its rocket emoji for the vendored icon
- feat(dashboard): the KEEPER triage button drops its key emoji for the vendored icon
- feat(dashboard): the Tasks heading drops its FOCUS MODE emoji for the vendored target icon
- feat(docs-viewer): paint a freshness badge on the rendered doc page
- feat(dashboard): compose the COLLABORATION panel's combined read behind GET /api/collaboration

### Fixed

- fix(dashboard): a rejected link stays visible as its source, and the new files are triaged
- fix(dashboard): pipeline labels fit their cell, and the freshness note compares content, not mtimes
- fix(dashboard): the tour card sits above the dim, and the ring follows the page
- fix(dashboard): the e2e-red remedy escape reads the windows runner's backslash spec paths
- fix: pin vitest to 4.1, canary the mutation gate, and harden the landing ritual
- fix(dashboard): sync real bundle-size budget with its mirrored test copy
- fix(ci): keep drive-letter paths out of source, and let scanner reds name their remedy
- fix(mutation): resolve the ask config's whole import chain by alias, on every OS

## [0.51.1] — 2026-09-17

### Fixed

- fix(dashboard): let a landing that carries the remedy through a red converged branch
- fix(mutation): make the sandbox cheap, and six silent configs actually run
- fix(scripts): pass windowsHide on the mutation selector's git spawn

## [0.51.0] — 2026-09-16

### Added

- feat(dashboard): make the docs panel read like a reader
- feat(dashboard): replace emoji with stroke icon on the Inbox drop-a-note summary
- feat(dashboard): replace emoji with stroke icons on the auto-fixed and guard-denial chips
- feat(dashboard): flight debrief heading drops its emoji for the vendored clipboard icon
- feat(dashboard): replace emoji with stroke icons on the focus line and stale chip
- feat(dashboard): replace emoji with stroke icons on the anomaly pills

### Fixed

- fix(flight): flag the visual-baseline adopter as security-sensitive
- fix(dashboard): stop the tour dimming the whole cockpit over hidden targets
- fix(dashboard): stop file-lens pipeline labels overflowing their rows

## [0.50.0] — 2026-09-16

### Added

- feat(dashboard): the current-round panel heading drops its emoji for the vendored refresh-cw icon
- feat(dashboard): wire the diff-approval UI shell into the live Diagnose panel
- feat(dashboard): the terminal HUD bar — scanlines, glow, dismiss (epic 0029 slice 3)
- feat(flight): notice when an epic's tracking issue stops agreeing with its doc
- feat(tour): walk the real interface, pointing at each control in turn
- feat(provenance): let the shared disclosure carry it, without changing its old shape
- feat(provenance): tag every public artifact with its pilot, its model and whether a human read it
- feat(onboarding): a ladder of micro-tasks that performs its own steps
- feat(dashboard): the snackbar — one place an interaction says what happened

### Fixed

- fix(security): close every CodeQL finding, starting with the guard that can be stalled
- fix(onboarding): tick the contribution steps from GitHub, not from local marks
- fix(onboarding): one request for the GitHub connection, not two
- fix(onboarding): make the GitHub step see the connection, work when pressed, and join the tour
- fix(landing): let the branch that fixes a red converged branch actually land
- fix(scripts): hide the console window every script spawn opens on Windows
- fix(flight): no cross-project leaks — one project's work never reaches another's pilot
- fix(dashboard): a filed report reaches the pilot with its capture, and the back arrow mirrors

### Performance

- perf(lucky): size the fleet by the disk it flies on, not just cores and RAM

## [0.49.0] — 2026-09-14

### Added

- feat(dashboard): github connection in three groups, ci's no-runs-yet, hebrew that launches
- feat(dashboard): fleet coordination panel heading drops its emoji for the vendored handshake icon
- feat(dashboard): wire the diff-approval UI shell into the live Diagnose panel
- feat(flight): read the help-wanted label with claim state — COLLABORATION panel data source, slice 2
- feat(dashboard): wire the diff-approval UI shell into the live Diagnose panel
- feat(flight): read the roadmap label — COLLABORATION panel data source, slice 1
- feat(dashboard): diff-approval UI shell's pure contract (epic 0020 slice 8a)
- feat(engine): add endpoint auth mode for Anthropic-compatible providers
- feat(dashboard): docs + flight console panel headings drop emoji for vendored icons

### Fixed

- fix(e2e): the phone popover test taps the popover's own trigger, not its nested disclosure
- fix(dashboard): the settings gear rides the fly bar's first row, not below the hint
- fix(dashboard): the fly bar's folder field yields, so lucky, fire and the gear share its row
- fix(dashboard): the fly bar keeps two buttons — lucky and fire never collapse
- fix(ask): ground live-state context in the project's on-disk location

## [0.48.1] — 2026-09-14

### Added

- feat(dashboard): the overflow menu — tour, the docs and report from here behind one ellipsis
- feat(release): the small-release law — few updates make a sub-update, 0.XX.YY

## [0.48.0] — 2026-09-13

### Added

- feat(dashboard): six more panel headings drop their emoji for vendored icons
- feat(dashboard): the phone Fly tab collapses to a folder chip + Fire
- feat(dashboard): totals bar collapses to flying and need you on a phone

### Fixed

- fix(dashboard): the office map draws one dot per live lane — four pilots, four dots
- fix: verify-by sweep no longer scans engine checkout for foreign targets
- fix: doc-freshness sweep no longer scans engine checkout for foreign targets

## [0.47.1] — 2026-09-13

### Fixed

- fix(dashboard): the hue is computed by the client — relative colour made every colour vanish

## [0.47.0] — 2026-09-13

### Added

- feat(dashboard): a whole-design hue in settings — every chromatic token rotates, meaning stays
- feat(dashboard): masthead popovers, ci states inline, the ask composer at the bottom
- feat(dashboard): backlog panel heading drops its emoji for the vendored search icon

### Fixed

- fix(engine): wire the reland-is-a-landing rule into the firing prompt (firing-v15)

## [0.46.0] — 2026-09-13

### Added

- feat(dashboard): icons slice 2 hub — 32 more stroke shapes and one panelHeading law
- feat(engine): firing-v14 — the prompt says what the guard and the gate already enforce
- feat(dashboard): the fleet home ranks its one verb first — hierarchy doc, census, master prompt
- feat(dashboard): github connection management — log in, switch, log out from the connect popover
- feat(readme): lock on, lucky, fire — the first file sells the flow; the launch button says fire
- feat(dashboard): settings — text size, font, spacing, motion, terminal phosphor, one reset

### Fixed

- fix(dashboard): masthead icon-only summaries stay centred — the heading margin skips a lone icon
- fix(dashboard): the OTLP chip honours hidden and stays out of a phone masthead

## [0.45.0] — 2026-09-13

### Added

- feat(ask): the answer says who answered, how long it took and what it cost
- feat(ask): route Ask to the top tier; answer tables stop squeezing their columns

### Fixed

- fix(e2e): mask the masthead's version label in every visual baseline

## [0.44.0] — 2026-09-13

### Added

- feat(dashboard): the icon system, slice 1 — the board's glyphs are stroke icons, not emoji
- feat(dashboard): the Ask sheet — one floating button opens Ask beside the page
- feat(dashboard): the version menu — the running version in the masthead, and "run the latest"
- feat(flight): reapply social-pass's executor, lost to a landing-race revert (epic 0016 slice 1/6)

### Fixed

- fix(dashboard): the version chip stays out of a phone masthead
- fix(e2e): one update check per boot; adopt visual baselines for the chip, the sheet and the icons

## [0.43.0] — 2026-09-13

### Added

- feat(i18n): the fleet totals, the project card stats and the back link read from STRINGS
- feat(dashboard): busy states — the ritual scrim, a minimizable hold with a write lock
- feat(pool): claims ledger — comment-first claims, contested claims, 14-day auto-release

### Fixed

- fix(dashboard): the scrim's sweep rides transform, and its progress bar has a name
- fix(dashboard): a ritual dies with its page; the compose-key check rides inside the spliced function
- fix(report): refusals reach the screen by key, and the composer offers only what the page can run
- fix(mirror-pass): never close an issue on an unverified claim — note it, leave it open
- fix(dashboard): text fields size to their content, no grip; a board column card is a card

## [0.42.1] — 2026-09-12

### Fixed

- fix(engine): a red gate says which test failed; every test waits with a five-second ceiling
- fix(dashboard): the themes reach the native chrome, the stray buttons, and the CI panel
- fix(dashboard): every live lane keeps its card — a per-firing activity window
- fix(dashboard): panels stop flickering — cached per data key, live clocks, no vanishing on a poll

## [0.42.0] — 2026-09-12

### Added

- feat(dashboard): desktop uses its width — two-column overview, five-up tiles, board shows flow
- feat(dashboard): the lucky roll says what to fly — a fit shortlist under the Fly bar
- feat(dashboard): wire the MIRROR PASS landing-note execute button
- feat(server): compose-to-tasks gains its HTTP preview endpoint
- feat(flight): composed board tasks carry a dated provenance note
- feat(flight): social-pass gains an injectable executor (epic 0016 slice 1/6)
- feat(flight): composed board tasks carry a dated provenance note

### Fixed

- fix(dashboard): the reorder-arrow hover rule follows the button's own rules
- fix(dashboard): the theme switcher speaks the page's language; reorder arrows show on hover
- fix(fly): a lane fast-forwards to the tip even while a sibling holds the lock
- fix: update pulls a named ref, standing knows its rung, lists say who they are for
- fix(dashboard): pool rows stack at every width; replay-diff tests get a runner budget
- fix(dashboard): hebrew typography law — no tracking under rtl, a looser line, ⌘K stays Latin
- fix(dashboard): rtl and density audit — bidi laws, a popover sheet on phones, a bounded pipeline
- fix(dashboard): register the Discussions triage report region so a right-click resolves its module
- fix(dashboard): the read-only Diagnose button stays visible for a KEEPER PR review guest

## [0.41.0] — 2026-09-12

### Added

- feat(dashboard): epic 0020 slice 8 (redo) — the 🔧 Diagnose button, within budget
- feat(landing): the LANDING card warns about lane half-steps and folds them into the EXECUTE confirm
- feat(dashboard): the flight plan editor undoes and redoes — Ctrl+Z / Ctrl+Shift+Z and two buttons
- feat(landing): refuse the auto-land when an in_progress task's shipped slices sit in the diff
- feat(dashboard): epic 0020 slice 8 — the 🔧 Diagnose button
- feat(dashboard): the Keeper queue keeps a settled-this-session history — the slice 4 remainder
- feat(dashboard): epic 0021 slice 9 — the board as columns: Queued · In flight & needs you · Done

### Fixed

- fix(dashboard): bound the board's column grid to 72vh with its own scroll

## [0.40.0] — 2026-09-12

### Added

- feat(dashboard): epic 0020 slice 8 — wire the diagnose route over gh
- feat(sync-back): wire the merge-escalation agent into the live flight-end sync (rung 4)
- feat(dashboard): epic 0021 slice 3 (second cut) — the flight plan editor: edit, draft, publish
- feat(dashboard): epic 0020 slice 8 — pure classifier for a red check's verdict
- feat(discussions): wire KEEPER DISCUSSIONS routes into server.ts (web-mtlsiac0-v8rksh)
- feat(dashboard): epic 0021 slice 4 — the Keeper queue, one list of everything waiting on a human

### Fixed

- fix(dashboard): a settled (skip) triage plan or PR review leaves the Keeper queue and its count

## [0.39.0] — 2026-09-12

### Added

- feat(dashboard): epic 0021 slice 6 — the context rail, and the shell on a tablet
- feat(fleet): the claim contract — a claimed issue is delivered until its claimant closes it
- feat(keeper): reserved-for-humans expiry and the issue protocol gate
- feat(discussions): identity-gated preview/execute API pair (web-mtlsiac0-v8rksh)
- feat(flight): wire mutation-scope advisory into the verify gate

### Fixed

- fix(dashboard): tick laws — no render before DOMContentLoaded; a throwing render keeps the tick
- fix(dashboard): the context-rail grid keeps the masthead above the content; tablet baselines adopted

## [0.38.0] — 2026-09-11

### Added

- feat(dashboard): epic 0021 slices 3+4 first cuts — a camera for the plan, a count for the Keeper
- feat(dashboard): epic 0021 slices 7+8 — a command palette and a focus mode
- feat(dashboard): epic 0021 slice 5 — the project page becomes six subjects

### Fixed

- fix(update): build the pulled source before restarting onto it (#47)

## [0.37.0] — 2026-09-11

### Added

- feat(i18n): the mirror-pass panel's Run button speaks Hebrew

### Fixed

- fix(update): the update button cannot start pnpm on Windows, and leaves a half-updated checkout (#39)

## [0.36.0] — 2026-09-11

### Added

- feat(dashboard): epic 0021 app shell — subjects, a rail, a phone-first cockpit
- feat(i18n): the landing panel's commit rows and debrief best/worst speak Hebrew
- feat(mirror-pass): wire POST /api/mirror-pass/stale-claims/execute (derivation 4/4)
- feat(i18n): the landing panel's branch line speaks Hebrew
- feat(discussions): post-reply-then-label ritual composer (web-mtlsiac0-v8rksh)
- feat(mirror-pass): derivation 4/4's mutating stale-claim reaper execute path
- feat(discussions): pool-label ID lookup + addLabelsToLabelable apply (web-mtlsiac0-v8rksh)
- feat(i18n): the per-firing trace's step-cost line speaks Hebrew
- feat(discussions): planDiscussionTriageBatch batch composer (web-mtlsiac0-v8rksh)
- feat(discussions): addDiscussionComment mutation wiring (web-mtlsiac0-v8rksh)
- feat(i18n): the contributor-issue-list panel's landmark speaks Hebrew

### Fixed

- fix(ci): no-personal-paths exempts placeholder home under both Windows rules (web-mtqumz0u-j39av4)
- fix(ci): license-check allowlist by exact SPDX id, not family prefix

## [0.35.0] — 2026-09-10

### Added

- feat(docs): indexable GitHub Pages landing page for AUTOPILOT
- feat(issue-triage): render real GitHub labels as chips on the KEEPER panel
- feat(issue-triage): reland the KEEPER issue-triage panel's issue number link
- feat(issue-triage): the KEEPER issue-triage panel's issue number links out
- feat(flight): contributor journey slice 1/4 — live gh issue list read
- feat(discussions): pure reply-text draft, signed per ATTRIBUTION.md (web-mtlsiac0-v8rksh)
- feat(flight): contributor journey slice 1/4 — pure good-first/help-wanted list core
- feat(discussions): pure decision core + GraphQL read for KEEPER triage (web-mtlsiac0-v8rksh)
- feat(discussions): pure decision core + GraphQL read for KEEPER triage (web-mtlsiac0-v8rksh)
- feat(pr-review): awaiting-approval card links to GitHub's Approve-and-run (web-mto1tya3-57v8ig)
- feat(i18n): the report-menu copy toolkit speaks Hebrew

### Fixed

- fix(test): clear the timers each bundle execution leaks between a11y tests
- fix(e2e): give the flight-log gate a real-time budget of its own
- fix(commitlint): the privacy guard now reads the whole message
- fix(ci): green the lint gate and drop the specifics from the rule's own text
- fix(commitlint): refuse operator-environment detail in a public subject
- fix(gate): resync stale-branch format+budget reds, re-land ap-mtuks0jm-0 verdict
- fix(census): triage contributor-issue-list files into BENIGN_WEB/BENIGN_WEB_FEATURES
- fix(pipeline): key tree lanes by traceId, not compact-mode y-index (web-mtdc6wq3-5wuc6i)
- fix(i18n): restore the release guest-note Hebrew wiring, land the actual format fix
- fix(ci): dependency-audit fails closed on a real finding, quotes evidence (web-mtqumz0u-j39av4)

## [0.34.0] — 2026-09-10

### Added

- feat(i18n): the release panel's guest note speaks Hebrew
- feat(mirror-pass): wire POST /api/mirror-pass/landing-note/execute (derivation 2/4)
- feat(mirror-pass): wire POST /api/mirror-pass/execute (derivation 1/4)
- feat(i18n): the contributor-standing panel's landmark speaks Hebrew
- feat(mirror-pass): derivation 2/4's mutating landing-note execute path
- feat(i18n): the flight map's "Files in flight" aria-label speaks Hebrew
- feat(mirror-pass): the reconcile derivation's mutating execute path
- feat(i18n): the release panel's Execute button speaks Hebrew
- feat(dashboard): role-gate the KEEPER issue-triage execute button

## [0.33.0] — 2026-09-09

### Added

- feat(landing): close row 8 — the landing now publishes what it lands
- feat(flight-console): time the current live-firing action, not just the whole firing
- feat(flight-console): time the current live-firing action, not just the whole firing
- feat(flight): social-flight weave-in trigger decides run-phase (epic 0016 slice 3/6)
- feat(flight): social-pass core adds open-threads inventory (epic 0016 slice 1/6)
- feat(ask): signal lowConfidence on a sourced-but-unanswered question
- feat(flight): social-pass protocol engine enforces role honesty (epic 0016 law 5)
- feat(flight): withAttribution() signs every outbound conversation (ATTRIBUTION 4/4, rung 1)
- feat(ask): ground citations in file:line, not just bare file paths
- feat(flight): social-pass protocol engine dedups new-issue candidates (epic 0016 law 1)

### Fixed

- fix(dashboard): the standing panel asks who is looking, and sync can push

### Performance

- perf(dashboard): one identity read per page, not one per panel

## [0.32.0] — 2026-09-09

### Added

- feat(flight): lane children spawn BELOW-NORMAL CPU priority on Windows
- feat(security): generate one combined agent/tool-grant table (BACKLOG-999 I1) (#34)

### Fixed

- fix(pr-review): stop publishing the ritual's internal monologue
- fix(triage): priority and area labels are exclusive families, not additive
- fix(ci): merge-integrity gave different verdicts on different branches

## [0.31.0] — 2026-09-09

### Added

- feat(ci): detect the merge that claims both parents and keeps one tree
- feat(engine): deterministic diff-size gate — make "ONE small unit" mechanical (BACKLOG-999 C4) (#33)
- feat(dashboard): a refusal that names an action now offers it
- feat(dashboard): the maintainer's merge button, in the app
- feat(dashboard): pr cards link out and show their pipeline stages
- feat(flight): the anti-flood guard — a duplicate comment can no longer post
- feat(engine): firing-v13 — four won-battle laws join the hard rules + the failure ledger
- feat(mirror-pass): wire README/docs drift preview behind GET /api/mirror-pass/drift

### Fixed

- fix(test): raise hookTimeout alongside testTimeout — the half-applied fix
- fix(dashboard): a refused action keeps its reason and its button
- fix(dashboard): the pr-review panel stops rendering into a torn-down document
- fix(dashboard): a refused action keeps its reason and its button
- fix(dashboard): the pr-review panel stops rendering into a torn-down document
- fix(deps): close the 4 open dependabot alerts via pnpm overrides
- fix(dashboard): the KEEPER triage button goes disabled-with-reason on an all-skip round
- fix(tooling): tests must not import built output — `pnpm verify` is red on any unbuilt tree (#32)
- fix(dashboard): clarify pipeline view switch buttons with tooltips
- fix(engine): reland ensureWorktree self-heal of orphaned lane dirs

## [0.30.0] — 2026-09-08

### Added

- feat(i18n): the agent office map's subagent tips + map aria-label speak Hebrew
- feat(mirror-pass): wire reconcile preview behind GET /api/mirror-pass
- feat(mirror-pass): runMirrorPass reconcile composition + read-only preview API
- feat(i18n): the search palette's Ask flow speaks Hebrew
- feat(i18n): the flight console panel's own chrome speaks Hebrew too
- feat(i18n): the severity gauge's all-clear tip + the task drag handle tip speak Hebrew
- feat(github): mirror-pass — maintainer's priority label steers board priority
- feat(i18n): the flight log's Show-all / Show-fewer toggle speaks Hebrew
- feat(i18n): the flight log's Load-older-firings button speaks Hebrew
- feat(i18n): the project page's Sync-to-GitHub button + Make-public checkbox speak Hebrew
- feat(dashboard): pre-push PARITY GATE — landing/convergence runs CI's own ci:* checks
- feat(i18n): the search palette's result states + the settings-row hints speak Hebrew
- feat(dashboard): guard-verify refusals reach the event stream + surface as a needs-you chip
- feat(i18n): the be-right-back reconnect overlay speaks Hebrew
- feat(dashboard): convergence-unverifiable gate demotions surface as a needs-you chip
- feat(i18n): the fleet landmark's "flying now" label + empty state speak Hebrew
- feat(community): @gabibi555 becomes the first Active partner — registry row per #29
- feat(samples): build the missing static-site fixture repo
- feat(dashboard): the "flying now" chip strip links to its lane card
- feat(dashboard): a report-born task lands FOCUSED — visible and prioritized at birth
- feat(i18n): translate the SOUL-unreviewed badge and the fleet-wisdom ratify/dismiss buttons
- feat(i18n): translate the task board's focus/empty notes and its approve/reject/done buttons
- feat(i18n): translate the evolution cluster's trend-chart and approval-summary headings
- feat(i18n): translate the RELEASE panel's loading/unavailable/no-tags states and milestone label
- feat(identity): dead-identity tripwires — neither retired address can ever be restored by accident
- feat(identity): the operator's declared public address is the one sanctioned personal email
- feat(i18n): translate the process-health cluster's DORA/parallel-gate/warm-sessions panel titles
- feat(dashboard): epic 0018 many-lanes grid — compact per-lane cards replace the live-worker card
- feat(i18n): translate the KEEPER issue-triage panel's title/loading/empty/unavailable text
- feat(engine): reland the identity-law disclosure on contribute-upstream PRs
- feat(i18n): reland the Flight console panel's collapsed/empty/unavailable text
- feat(control): post-push verdict escalation lever — AUTOPILOT_CI_REMEDIATION=board|fly
- feat(dashboard): epic 0017 nav remake 1/5 — theme/language become icon+popover menus
- feat(dashboard): foundation 2/3 — docs/DONATE.md generated from donations.json + FUNDING.yml
- feat(dashboard): foundation QR slice — local, chain-tagged donation QR codes
- feat(dashboard): foundation 1/3 — masthead heart + donation panel, hidden until verified
- feat(flight): reland compose-to-tasks execute wiring the 03:18 revert burst discarded
- feat(i18n): translate the Flight console panel's collapsed/empty/unavailable text
- feat(control): post-push verdict escalation-mode lever — AUTOPILOT_CI_REMEDIATION=board|fly
- feat(engine): every contribute-upstream PR now carries the identity-law disclosure
- feat(i18n): translate the Docs reader panel's title and state text
- feat(control): post-push verdict ritual slice 3 — start the watch from a green land
- feat(ci): launcher smoke test now executes .cmd scripts too, not just .sh
- feat(i18n): translate the FLEET COORDINATION panel's title and state text
- feat(control): post-push verdict ritual slice 2 — injectable CI-watch polling primitive
- feat(dashboard): project-page card sections survive unrelated ticks
- feat(control): post-push verdict ritual slice 1 — pure CI-red decision + evidence task
- feat(ci): launcher smoke test actually executes .sh scripts, not just describes them
- feat(ci): license allowlist gate over pnpm licenses list
- feat(ci): launcher smoke test actually executes .sh scripts, not just describes them
- feat(flight): compose-to-tasks execute wiring — creates each composed task on the board
- feat(github): mirror-pass reaps a stale GitHub issue claim after 14 quiet days
- feat(github): mirror-pass catches internal doc links that no longer resolve
- feat(i18n): translate the FLIGHT DEBRIEF panel's stat-chip and notable-event text
- feat(i18n): translate the GitHub sync/PR result panels' generic fallback text
- feat(i18n): translate the contribution heatmap's aria-label and color-key legend
- feat: add watch dashboard shell launcher (#20)
- feat(i18n): translate the Notifications channel's control tips and hints
- feat(flight): compose-to-tasks[] core — free-text notes split into right-sized board tasks
- feat(flight): skip issues already assigned to a human in KEEPER triage
- feat(flight): social-pass core — gh identity/role resolve, own-submissions inventory, protocol caps
- feat(i18n): translate the CURRENT ROUND panel's chip text via injected tr()
- feat(docs): doc-freshness detector now tracks MODEL-CARD.md drift (ap-mtndm54g-p62ibx)
- feat(flight): mirror-pass reconcile planner — README version claim vs tree (3/4)
- feat(dashboard): wire the right-click report dialog's AI compose into its own captured context
- feat(flight): mirror-pass reconcile planner — board-done vs issue-state (1/4)
- feat(github): add free-text compose to the report-to-upstream issue form
- feat(i18n): translate the guard-denial chip on both surfaces via its three template sweeps
- feat(i18n): translate the flight log's "slice of <task>" chip via all three template sweeps at once
- feat(community): contributor standing — identity law, earned trust tiers, the easy partner path
- feat(i18n): translate the flight log's sha chip and group head cost tip via a tip-template sweep
- feat(community): the shared-work protocol — visible direction, public claims, no duplicate work
- feat(i18n): translate the Firing Replay's "Step N of M" position label
- feat(i18n): translate the flight log rows' cost, real-cost, and happened-ago tips
- feat(i18n): translate the trace row's count/started-ago tips and the auto-fixed chip
- feat(i18n): translate the trace row's diff toggle and its loading/empty placeholders
- feat(i18n): translate the Firing Replay playback controls' text, aria-label, and tip
- feat(i18n): translate the project and task status pills' label, tip, and composed aria-label
- feat(i18n): translate the live worker card's label, phase prefix, task lines, and line tips
- feat(i18n): sweep [data-i18n-aria-template] and translate the live worker card's tool/target line
- feat(i18n): translate the fleet card gauge-label tips and last-activity aria prefix
- feat(i18n): translate the Tasks "Add a task" form via data-i18n keys
- feat(i18n): translate the SOUL propose, github-sync, and github-pr handler status lines via tr()
- feat(i18n): translate the Inbox "Drop a note" form and its status lines
- feat(i18n): translate the searchbar's five data-tips via tr()
- feat(i18n): translate the fly-bar Browse button's data-tip via tr()
- feat(i18n): translate the REPORT EXECUTE confirm dialog via tr()
- feat(i18n): translate the Remove/Start-over card buttons via tr()
- feat(i18n): translate the RELEASE EXECUTE confirm dialog (#18)
- feat(i18n): translate the masthead tour button's data-tip via tr()
- feat(i18n): translate the masthead OTLP chip's data-tip via tr()
- feat(i18n): translate the masthead notify popover's data-tip via tr()
- feat(i18n): add Hebrew translations for the Release-phase select (#15)
- feat(dashboard): doc-freshness tracks FLIGHT-CONTAINMENT.md's own guard files
- feat(dashboard): over-the-air update banner — one click to latest, zero clobbered progress
- feat(calculator): add a percent key — divide-by-100, wired end to end
- feat(dashboard): grid-wrap disconnected pipeline lanes, firing-ordinal labels
- feat(dashboard): queue for a human any PR that deletes a test — KEEPER's first improves verdict
- feat(dashboard): queue a PR that deletes a test file — KEEPER's first genuinely-improves verdict
- feat(release): the ritual writes its own release notes — no more placeholder tags
- feat(dashboard): release-maturity intelligence — the ritual knows an alpha when it cuts one
- feat(i18n): translate the fly-bar HINT sentence to Hebrew via injected tr
- feat(i18n): translate the DETECTED BACKLOG panel's remaining states to Hebrew
- feat(onboarding): add static-site gate detector (html-validate + linkinator)
- feat: add ci:license-check gate — allowlist validator + doc drift check
- feat(onboarding): add static-site EcosystemDetector (html-validate + linkinator)
- feat: implement pocket-calculator state machine for calc.js

### Fixed

- fix(engine): ensureWorktree self-heals an orphaned, unregistered lane dir
- fix(dashboard): landing commit-group toggle actually expands/collapses content
- fix(dashboard): landing commit-group toggle actually expands/collapses content
- fix(dashboard): landing commit-group toggle actually expands/collapses content
- fix(dashboard): guard fly.ts sync-back git calls against a live sibling lock
- fix(dashboard): flag contributor-dossier.ts as security-sensitive, apply prettier
- fix(dashboard): convergence-unverifiable and guard-verify-failed chips get a real label
- fix(dashboard): flight-map tooltip text stays inside its own bubble
- fix(dashboard): masthead popovers are mutually exclusive + theme/lang panels size to content
- fix(i18n): landing empty-state speaks native Hebrew + the translation doctrine is law
- fix(identity): the dead-identity wall no longer carries what it bans
- fix(dashboard): exclude own pid from isAnyFlightLockLive, guard fly.ts primary fallback
- fix(dashboard): donation address surface joins touchesSecuritySensitivePath
- fix(ci): reuse-ignore the DONATE generator's emitted SPDX strings + pin the donations poll 404
- fix(self-study): refuse a regen that would republish LESS history than is committed (#23)
- fix(ci): drive-path scanner stops reading overflow-y as drive y — and the scroll-bound fix relands
- fix(dashboard): timeline sig now includes the trace/diff/replay overlay maps
- fix(onboarding): reland the static-site gate detector the 03:18 revert burst discarded
- fix(dashboard): bound the expanded flight log to a scroll container
- fix(dashboard): inbox drops from the same millisecond no longer clobber each other
- fix(dashboard): project-page card() actually reuses per-project render state
- fix(onboarding): re-land the static-site gate detector reverted without explanation
- fix(telemetry): classify unverifiable gate results by cause
- fix(i18n): close scanner blind spot for el() DOM-builder text nodes
- fix(dashboard): bound the activity feed and per-firing trace to scroll containers
- fix(dashboard): `dashboard watch` no longer flies a real directory named `--`
- fix(flight): hard-rule — an orphaned uncommitted diff may be a live sibling's, not just yours
- fix(release): scope the release commit to touched paths, never a whole-tree sweep
- fix(flight): hard-rule against reacting to a red-main signal with a revert walk
- fix(dashboard): raise core bundle budget 172/51KB -> 176/52KB for LANDING i18n
- fix(flight): gate honesty — demote implausibly-fast convergence green to UNVERIFIABLE
- fix(engine): deny a flight's own `git revert` of anything but HEAD
- fix(web): ship the update banner to actual users — discovery now admits substitution-free assemblers
- fix(e2e): the flight-log gate pumps with a HARD fake-time ceiling — 25x2s, minute-safe
- fix(security): the owner-only ACL also strips EXPLICIT broad grants — runners exposed the gap
- fix(docs): seed the trusted-contributors registry + repair archive-relative links
- fix(flight): harden the LLM issue composer against secret/PII leakage
- fix(security): connection.json gets a REAL owner-only ACL on Windows — chmod 0600 was a no-op there
- fix(e2e): pump the frozen clock until the flight log paints — the theme-biased gate race
- fix(ci): give the doc-commit-refs job its pnpm setup step
- fix(engine): deny a git commit that hand-writes its own Signed-off-by trailer (#17)
- fix(ci): the doc-commit-refs job invokes the pnpm alias its own gate census pins
- fix(dashboard): hide the Windows console on every spawned child (#19)
- fix(dashboard): restore fly.ts's live-lock flight-vs-flight race guard
- fix(dashboard): fly.ts worktree-fallback refuses a live flight-vs-flight race
- fix(ci): retry dependency-audit with backoff instead of failing on a registry outage
- fix(dashboard): issue triage reserves good-first-issue labels for humans
- fix(dashboard): restart() confirms the old server died, kills whoever squats the port
- fix(dashboard): re-triage before Apply — pin KEEPER PR review execute to the previewed head SHA too
- fix(dashboard): the hidden update banner actually hides — [hidden] guard beats display:flex
- fix(dashboard): appease all seven census guards the OTA banner tripped
- fix(dashboard): translate the masthead's offline-retrying status text (#13)
- fix(deps): pin transitive qs override to >=6.16.0, close 2 moderate CVEs (#14)
- fix(dashboard): translate the CONNECT popover's first-paint status text
- fix(dashboard): persist an INBOX note's full body on its task record
- fix(dashboard): render the pipeline canvas at natural size — no more screen-sized nodes
- fix(dashboard): announce the KEEPER PR review Apply result through a polite live region
- fix(dashboard): deep-link each publicity affordance to its own page, with live counts
- fix(engine): gate remediation commits only the fixer's own paths, not the whole tree
- fix(dashboard): landing refuses when ANY process holds a live flight lock
- fix(licensing): make REUSE compliance actually pass
- fix(dashboard): stop duplicating the tip into fly-row action button aria-labels
- fix(flight): scope worktree flightRoot to a flown subfolder's own repo path

## [0.29.0] — 2026-09-07

### Added

- feat(dashboard): epic 0018 many-lanes grid — compact per-lane cards replace the live-worker card
- feat(i18n): translate the KEEPER issue-triage panel's title/loading/empty/unavailable text
- feat(engine): reland the identity-law disclosure on contribute-upstream PRs
- feat(i18n): reland the Flight console panel's collapsed/empty/unavailable text
- feat(control): post-push verdict escalation lever — AUTOPILOT_CI_REMEDIATION=board|fly
- feat(dashboard): epic 0017 nav remake 1/5 — theme/language become icon+popover menus
- feat(dashboard): foundation 2/3 — docs/DONATE.md generated from donations.json + FUNDING.yml
- feat(dashboard): foundation QR slice — local, chain-tagged donation QR codes
- feat(dashboard): foundation 1/3 — masthead heart + donation panel, hidden until verified
- feat: add watch dashboard shell launcher (#20)

### Fixed

- fix(dashboard): exclude own pid from isAnyFlightLockLive, guard fly.ts primary fallback
- fix(dashboard): donation address surface joins touchesSecuritySensitivePath
- fix(ci): reuse-ignore the DONATE generator's emitted SPDX strings + pin the donations poll 404
- fix(self-study): refuse a regen that would republish LESS history than is committed (#23)
- fix(ci): drive-path scanner stops reading overflow-y as drive y — and the scroll-bound fix relands
- fix(flight): the static-site detector earns its marker — the census's own foretold fifth
- fix(dashboard): timeline sig now includes the trace/diff/replay overlay maps

## [0.28.0] — 2026-09-07

### Added

- feat(i18n): translate the FLIGHT DEBRIEF panel's stat-chip and notable-event text
- feat(i18n): translate the GitHub sync/PR result panels' generic fallback text
- feat(i18n): translate the contribution heatmap's aria-label and color-key legend
- feat(i18n): translate the Notifications channel's control tips and hints
- feat(flight): compose-to-tasks[] core — free-text notes split into right-sized board tasks

### Fixed

- fix(dashboard): bound the activity feed and per-firing trace to scroll containers
- fix(dashboard): `dashboard watch` no longer flies a real directory named `--`
- fix(flight): hard-rule — an orphaned uncommitted diff may be a live sibling's, not just yours
- fix(release): scope the release commit to touched paths, never a whole-tree sweep
- fix(flight): hard-rule against reacting to a red-main signal with a revert walk
- fix(dashboard): raise core bundle budget 172/51KB -> 176/52KB for LANDING i18n

## [0.27.0] — 2026-09-06

### Added

- feat(flight): skip issues already assigned to a human in KEEPER triage

### Fixed

- fix(flight): gate honesty — demote implausibly-fast convergence green to UNVERIFIABLE
- fix(engine): deny a flight's own `git revert` of anything but HEAD
- fix(web): ship the update banner to actual users — discovery now admits substitution-free assemblers

## [0.26.0] — 2026-09-06

### Added

- feat(flight): social-pass core — gh identity/role resolve, own-submissions inventory, protocol caps
- feat(i18n): translate the CURRENT ROUND panel's chip text via injected tr()
- feat(docs): doc-freshness detector now tracks MODEL-CARD.md drift (ap-mtndm54g-p62ibx)
- feat(flight): mirror-pass reconcile planner — README version claim vs tree (3/4)
- feat(dashboard): wire the right-click report dialog's AI compose into its own captured context
- feat(flight): mirror-pass reconcile planner — board-done vs issue-state (1/4)
- feat(github): add free-text compose to the report-to-upstream issue form
- feat(i18n): translate the guard-denial chip on both surfaces via its three template sweeps
- feat(i18n): translate the flight log's "slice of <task>" chip via all three template sweeps at once
- feat(community): contributor standing — identity law, earned trust tiers, the easy partner path
- feat(i18n): translate the flight log's sha chip and group head cost tip via a tip-template sweep
- feat(community): the shared-work protocol — visible direction, public claims, no duplicate work
- feat(i18n): translate the Firing Replay's "Step N of M" position label
- feat(i18n): translate the flight log rows' cost, real-cost, and happened-ago tips
- feat(i18n): translate the trace row's count/started-ago tips and the auto-fixed chip
- feat(i18n): translate the trace row's diff toggle and its loading/empty placeholders

### Fixed

- fix(e2e): the flight-log gate pumps with a HARD fake-time ceiling — 25x2s, minute-safe
- fix(security): the owner-only ACL also strips EXPLICIT broad grants — runners exposed the gap
- fix(docs): seed the trusted-contributors registry + repair archive-relative links
- fix(flight): harden the LLM issue composer against secret/PII leakage
- fix(security): connection.json gets a REAL owner-only ACL on Windows — chmod 0600 was a no-op there

## [0.25.0] — 2026-09-06

### Added

- feat(i18n): translate the Firing Replay playback controls' text, aria-label, and tip
- feat(i18n): translate the project and task status pills' label, tip, and composed aria-label
- feat(i18n): translate the live worker card's label, phase prefix, task lines, and line tips
- feat(i18n): sweep [data-i18n-aria-template] and translate the live worker card's tool/target line

### Fixed

- fix(e2e): pump the frozen clock until the flight log paints — the theme-biased gate race

## [0.24.0] — 2026-09-06

### Added

- feat(i18n): translate the fleet card gauge-label tips and last-activity aria prefix
- feat(i18n): translate the Tasks "Add a task" form via data-i18n keys
- feat(i18n): translate the SOUL propose, github-sync, and github-pr handler status lines via tr()
- feat(i18n): translate the Inbox "Drop a note" form and its status lines

## [0.23.0] — 2026-09-05

### Added

- feat(i18n): translate the searchbar's five data-tips via tr()
- feat(i18n): translate the fly-bar Browse button's data-tip via tr()
- feat(i18n): translate the REPORT EXECUTE confirm dialog via tr()
- feat(i18n): translate the Remove/Start-over card buttons via tr()
- feat(i18n): translate the RELEASE EXECUTE confirm dialog (#18)
- feat(i18n): translate the masthead tour button's data-tip via tr()
- feat(i18n): translate the masthead OTLP chip's data-tip via tr()
- feat(i18n): translate the masthead notify popover's data-tip via tr()
- feat(i18n): add Hebrew translations for the Release-phase select (#15)
- feat(dashboard): doc-freshness tracks FLIGHT-CONTAINMENT.md's own guard files
- feat(dashboard): over-the-air update banner — one click to latest, zero clobbered progress
- feat(calculator): add a percent key — divide-by-100, wired end to end
- feat(dashboard): grid-wrap disconnected pipeline lanes, firing-ordinal labels
- feat(dashboard): queue for a human any PR that deletes a test — KEEPER's first improves verdict
- feat(dashboard): queue a PR that deletes a test file — KEEPER's first genuinely-improves verdict
- feat(release): the ritual writes its own release notes — no more placeholder tags

### Fixed

- fix(ci): give the doc-commit-refs job its pnpm setup step
- fix(engine): deny a git commit that hand-writes its own Signed-off-by trailer (#17)
- fix(ci): the doc-commit-refs job invokes the pnpm alias its own gate census pins
- fix(dashboard): hide the Windows console on every spawned child (#19)
- fix(dashboard): restore fly.ts's live-lock flight-vs-flight race guard
- fix(dashboard): fly.ts worktree-fallback refuses a live flight-vs-flight race
- fix(ci): retry dependency-audit with backoff instead of failing on a registry outage
- fix(dashboard): issue triage reserves good-first-issue labels for humans
- fix(dashboard): restart() confirms the old server died, kills whoever squats the port
- fix(dashboard): re-triage before Apply — pin KEEPER PR review execute to the previewed head SHA too
- fix(dashboard): the hidden update banner actually hides — [hidden] guard beats display:flex
- fix(dashboard): appease all seven census guards the OTA banner tripped
- fix(dashboard): translate the masthead's offline-retrying status text (#13)
- fix(deps): pin transitive qs override to >=6.16.0, close 2 moderate CVEs (#14)
- fix(dashboard): translate the CONNECT popover's first-paint status text
- fix(dashboard): persist an INBOX note's full body on its task record

## [0.22.0] — 2026-09-04

### Added

- feat(dashboard): release-maturity intelligence — the ritual knows an alpha when it cuts one
- feat(i18n): translate the fly-bar HINT sentence to Hebrew via injected tr
- feat(i18n): translate the DETECTED BACKLOG panel's remaining states to Hebrew
- feat: implement pocket-calculator state machine for calc.js

### Fixed

- fix(dashboard): render the pipeline canvas at natural size — no more screen-sized nodes
- fix(dashboard): announce the KEEPER PR review Apply result through a polite live region
- fix(dashboard): deep-link each publicity affordance to its own page, with live counts
- fix(engine): gate remediation commits only the fixer's own paths, not the whole tree
- fix(dashboard): neutralize @-mentions in KEEPER's base-branch reasoning too
- fix(dashboard): landing refuses when ANY process holds a live flight lock
- fix(licensing): make REUSE compliance actually pass
- fix(dashboard): stop duplicating the tip into fly-row action button aria-labels
- fix(flight): scope worktree flightRoot to a flown subfolder's own repo path

## [0.21.0] — 2026-09-03

### Added

- **Public alpha genesis.** The repository went public: full pre-public history
  squashed into a single clean commit (personal data scrubbed by design), branch
  protection + CODEOWNERS + DCO in force, REUSE licensing inventory, THANKS.md
  crediting all 487 dependencies, samples/ (calculator, python-lib) with
  case studies, and the peace discussion opened as Discussions #1.

## [0.20.0] — 2026-09-03

- **KEEPER review: the verify-necessity check no longer tells a contributor
  their PR was "already fixed elsewhere" because the maintainer had it checked
  out locally (epic 0007 slice 4).** The reverse-apply check judged the
  dashboard's own working tree, which nothing guaranteed could stand in for the
  base: after a `gh pr checkout N` that tree IS the PR, so its diff
  reverse-applied cleanly and a false public request-changes posted;
  uncommitted edits could do the same, and the forward `git apply --check`
  named the operator's dirty files as the PR's conflicts.
  `workingTreeStandsInForBase` (`apps/dashboard/src/flight/pr-review.ts`) now
  confirms, only when such a verdict is about to be minted, that the tree is
  clean on tracked paths and its history does not contain the PR's head; a
  tree that cannot stand in leaves necessity not-assessed and names no
  conflict paths. Narrowing-only — it can only withhold a verdict — and not a
  "must be on main" rule, since the canonical checkout runs from a flight
  branch. RUNBOOK §8 records it. Covered by `test/flight/pr-review.test.ts`
  and `pr-review-execute.test.ts`.

- **KEEPER review: a policy-green PR under a reviewer's unresolved review
  thread now queues for a human instead of approve → refused merge → dismissed
  approval on every pass (epic 0007 slice 4).** `.github/branch-protection.json`
  requires conversation resolution, but `gh pr list --json` exposes no thread
  state, so the ritual posted its approve, had the pinned squash refused, and
  dismissed its own dangling approval — on every confirmed execute, forever.
  `annotateReviewThreads` (`apps/dashboard/src/flight/pr-review.ts`) now reads
  every open PR's `reviewThreads` in one `gh api graphql` spend, only when some
  candidate would otherwise merge, and the merge tier's last guard queues an
  unresolved count (naming it) or an unassessed read — both fail-closed,
  narrowing-only, and deduped like every queue verdict; wired into the preview
  read and the execute re-derive alike. RUNBOOK §8's table gains two rows.
  Covered by `test/flight/pr-review.test.ts` and `pr-review-execute.test.ts`.

- **KEEPER review: a human's standing CHANGES_REQUESTED that their own later
  comment-only review masked no longer lets a policy-green PR auto-merge over
  it (epic 0007 slice 4).** The changes-requested guard read only gh's
  `latestReviews` — each reviewer's latest review of ANY state — so a request
  for changes followed by a comment-only follow-up from the same reviewer read
  as COMMENTED and the guard saw no standing "not yet", while GitHub keeps the
  request standing until that reviewer approves or it is dismissed.
  `fetchOpenPrCandidates` (`apps/dashboard/src/flight/pr-review.ts`) now also
  reads the full `reviews` history and recovers each reviewer's standing
  verdict from their latest APPROVED/CHANGES_REQUESTED/DISMISSED entry by
  `submittedAt`; a standing CR from anyone but the viewer (or an unattributed
  one) mints the same queue-for-human flags the `latestReviews` sweep does.
  Additive and narrowing-only: an unreadable history judges nothing. RUNBOOK
  §8's row records it. Covered by `test/flight/pr-review.test.ts`.

- **KEEPER review: a PR with NO gating check reported now queues for a human
  instead of a false "the gate is still running" request-changes (epic 0007
  slice 4).** `deriveGateStatus` (`apps/dashboard/src/flight/pr-review.ts`)
  folded "no checks at all" into `pending`, so the posted reasoning asserted a
  run nobody observed — and on this repo CI triggers only for PRs into `main`,
  so a PR against any other base carried that claim forever, as would a fork's
  first run awaiting approval or a head where only "(optional)" checks report.
  `GateStatus` gains `unreported` for exactly that shape; the decision core
  queues it for MASTERMIND at the gate tier with reasoning naming those
  possibilities instead of presuming one, since none is the author's to fix.
  Narrowing-only (neither verdict merges); RUNBOOK §8's table gains the row.
  Covered by `test/flight/pr-review.test.ts`.

- **KEEPER review: the planned squash-merge never passes `--delete-branch`
  (epic 0007 slice 4).** That flag writes to the LOCAL checkout `gh` runs
  from, not just the remote — it checks out the base branch and
  force-deletes a same-named local branch when one exists. The canonical
  checkout the dashboard runs from sits on a flight branch, so a
  coincidentally-matching local branch could have its working tree switched
  and the branch destroyed as an unannounced side effect of a GitHub-only
  review action. `planPrReviewCommands`
  (`apps/dashboard/src/flight/pr-review.ts`) narrows the merge to exactly
  "squash-merge the reviewed commit, pinned to the reviewed head" and leaves
  the remote branch for a human (or a future remote-only cleanup step) to
  remove. RUNBOOK §8 records the decision. Covered by
  `test/flight/pr-review.test.ts`.

- **KEEPER page upkeep: MODEL-CARD.md's §6 engine-version pointer joins the
  citation generator — the last hand-maintained version surface is gone (epic
  0007 slice 7).** Both the 2026-08-28 and 2026-09-03 upkeep passes had to fix
  that pointer by hand after `pnpm citation:update` refreshed everything else.
  `refreshModelCardEngineVersion` (`scripts/citation/generate-citation.mjs`) now
  rewrites the `| Engine/package version | \`x.y.z\` ...` row from `package.json`,
  `ci:citation --check` fails on drift naming the pointer, and a card that drops
  the row throws instead of silently passing — the sibling `Firing-Prompt-Version`
  row stays untouched because the card's §2 documents that the two version axes
  drift independently. Covered by `test/tooling/generate-citation.test.ts`.

- **KEEPER page upkeep: README's Status "Current version" line joins the citation
  generator, so it can no longer drift behind a release (epic 0007 slice 7).** The
  2026-08-28 upkeep pass fixed that line by hand; three 2026-09-02 releases then
  each ran `pnpm citation:update`, which refreshed the HOW-TO-CITE block and left
  the Status line at `0.16.0` while the block, CITATION.cff, PAPER.md, and
  MODEL-CARD all said `0.19.0` — `ci:citation --check` stayed green throughout
  because it only compared the block. `refreshReadmeStatusVersion`
  (`scripts/citation/generate-citation.mjs`) now rewrites the line from
  `package.json`, `--check` fails on drift and names the line, and a README that
  drops the anchor throws instead of silently passing. README's repository-layout
  rows caught up in the same pass: `packages/mcp` is no longer "(planned)" — it
  ships the read-only retrieval tools and the `autopilot-control` board tools on
  the MCP SDK — and `scripts/ci/` lists its bundle-size / npx-smoke /
  quarantine-report gates. Covered by `test/tooling/generate-citation.test.ts`.

- **🍀 "I'm feeling lucky" launch calibrator: the Fly bar sizes a fleet to what the
  machine can carry right now (RUNBOOK §12).** The 2026-09-03 incident —
  a blind 8-lane launch pegged the 12-core box at 99% CPU, froze the operator's
  foreground work, and starved the dashboard into its own BE-RIGHT-BACK overlay —
  became a product feature. `flight/lucky-plan.ts` is pure probe→plan arithmetic:
  it refuses when a flight is already up, the board has no queued tasks, free RAM is
  under the 4 GB floor, or CPU is above 85%; otherwise lanes are the minimum of
  three bounds (~2 idle cores per lane, ~1.5 GB free RAM per lane above the floor,
  ≥2 queued tasks per lane), capped at 8, and firings are sized to drain each
  lane's shard, clamped to 2–4 — every bound printed as one reasoning line so the
  operator can audit the dice. `GET /api/lucky` (`server.ts` + `main.ts`) assembles
  the live probe (CPU from a two-sample `os.cpus()` delta since Windows has no
  loadavg, RAM/cores from `os`, running flights from the registry, queued tasks from
  the target folder's board) and rolls the plan; read-only, and a probe failure
  answers 200 with a refusal-shaped plan, never a 5xx. The Fly bar's 🍀 button
  (`shell.ts` + `features/fly.ts`) fills Lanes/Firings/$, paints the reasoning, and
  ends at the Fly button's focus — flying and its quota spend stay the operator's
  click, the same never-auto-launch stance fly-from-dashboard has always had.
  Covered by `test/flight/lucky-plan.test.ts` and new `server.test.ts` cases; triaged
  benign in the flight/ security census.

- **KEEPER PR review neutralizes contributor-controlled @-mentions before they land
  in posted review bodies (epic 0007 slice 4).** Every
  reasoning string the ritual posts embeds the PR title and any conflicting or
  renamed-from paths verbatim under the founder's own gh login, and GitHub
  linkifies `@name` anywhere in a comment or review body — so a hostile PR titled
  "fix typo @acme/everyone" would have made the ritual ping arbitrary users or
  teams AS MASTERMIND the moment any verdict posted. `planPrReview` now
  neutralizes those fields on an input copy before the split-out `decidePrReview`
  judges it: a zero-width space after any `@` that could start a mention, visually
  identical, idempotent, one choke point ahead of every reasoning template.
  Text-only and decision-blind — no security-sensitive path marker contains `@`,
  so no verdict can change, only what gets posted — and re-run dedup holds because
  the ritual only ever posted neutralized text. The base lane died mid-unit in the
  2026-09-03 machine-relief stop; its checkpoint was collected as wip and the type
  gap it left (`?.map` writing an explicit `undefined` into
  `exactOptionalPropertyTypes` fields) was closed the same morning.

- **UX weakness sweep, cut 3/3 (final): the project page's evaluation stat-tile
  summary stops reading as an unrelated repeat of the trend chart above it
  (`web-mtju8ekq-dlpe9n`, epic 0015).** `evaluationTrendPanel()`'s bar chart and
  `evolutionSection()`'s stat tiles both summarize the exact same
  `evaluationLabelDayCounts` window, but `renderProjectPage()` used to scatter them —
  the card, then the DORA/gate-parallel/warm-sessions panels, all sat between them —
  so the tile row read as a disconnected duplicate rather than the chart's own
  companion. They now render back-to-back, and the tile heading no longer just repeats
  the chart's own "🧬 Evolution" title (now "🧬 Approval summary"). Covered by new
  cases in `evaluation-trend-panel.test.ts`. This closes out all 3 of the highest-impact
  cuts the board task called for (cut 1: the "Contribute upstream" PR form; cut 2: the
  Inbox note form; cut 3: this one).

- **COCKPIT PHASE 0 MEASURE slice 1: three collectors land end-to-end
  (`web-mtettazc-y05162`, epic 0015).** `scripts/cockpit-metrics.mjs` gains
  interaction latency (an INP-p75 proxy: one simulated click per tab-stop
  element, synchronous dispatch duration timed — jsdom never paints, so
  processing duration is the only INP component that exists there), longest
  task (the longest main-thread block among bundle eval, poll-tick drains,
  and interaction dispatches), and token coverage via computed-style census
  (of the declarations whose resting selector matches at least one element
  in a painted render, the share referencing a design token via `var(--*)`
  versus a raw literal). Measured 45–51% token coverage across the
  row/task/lane fixtures at both sizes, with the top raw-value properties
  tabulated to seed the phase-1 drift ledger. Snapshot:
  `docs/archive/EVALUATION-2026-09-02-cockpit-baseline.md`. Only i18n coverage
  remains open from the brief's §5 table.

## [0.19.0] — 2026-09-02

- **E2E landing daemon: a pre-land guard refuses a landing when the converged
  branch's e2e is red (epic 0010 slice 4, operator decision 09-02, "option A"
  of ADR 0008).** `apps/dashboard/src/landing/execute.ts`'s `E2eLandGuard`
  consults epic 0010 slice 2's `ciWorkflowStatus` (the same read-only `gh run
  list --workflow ci.yml` check `dashboard ci-status` already exposes, now
  filterable by branch) for the landing's OWN base branch, right after it
  resolves and before the local gate or any git command runs. Adds zero
  run-time cost per landing — it reads GitHub Actions' already-computed
  result rather than running e2e itself, so the multi-minute-suite objection
  ADR 0008 originally raised against a pre-land e2e trigger does not apply.
  `gh` absent/unauthenticated/no-runs-yet all degrade to "not blocked" — this
  can only refuse on a CONFIRMED red result, never an unknown one. Wired into
  production via `createRealE2eLandGuard()` in `server/main.ts`, so both the
  manual EXECUTE button and the automatic land-watchdog go through it (the
  one shared `createLandingExecuteApi` code path). A refusal persists an
  `e2e-land-block` events row and renders through the LANDING panel's
  existing generic refusal message — no new UI needed. See ADR 0008's
  Amendment section for the full record; an aggregated fleet-card anomaly
  chip for these events is a follow-up, not yet built.

- **UX weakness sweep, cut 1/3: the project page's "Contribute upstream" PR form stops
  rendering fully expanded on every visit (`web-mtju8ekq-dlpe9n`, epic 0015).** Opening a
  PR against the upstream repo is a rare, occasional action, but `renderProjectPage()`'s
  `.github-pr` section showed its title input, details textarea, and submit button on
  every load — an always-open form for something most visits never touch. It now sits
  behind a closed-by-default `<details class="github-pr-details">`, the same disclosure
  shape `soulEditorPanel`'s `.soul-editor` already uses, with a translated
  `🔀 Contribute upstream` summary trigger (`githubPrSummary`, both locales) and the same
  hover/focus/active M3 shape-morph states as other disclosure summaries. Covered by
  `github-pr-disclosure.test.ts`; full a11y suite stays axe-clean.

`github-pr-disclosure.test.ts`; full a11y suite stays axe-clean. The other two
  highest-impact cuts the board task calls for (collapsing duplicate affordances
  elsewhere on the project page) remain open follow-on slices.

## [0.18.0] — 2026-09-02

- **Report unification 1/2: one right-click "📮 Report from here" menu + dialog (epic 0015,
  operator course-correction 2026-09-02).** New `web/features/report-menu.ts` adds a single
  custom context menu, additive alongside the eight existing `reportFromHereSection` panels —
  right-click anywhere outside an editable field opens "📮 Report from here"; picking it shows
  one dialog with the capture already resolved (element, owning region + module sources,
  DOM/CSS snapshot, recent console errors) so the operator only types a description and picks
  an action. Reuses `report-panel.ts`'s preview/confirm/execute functions and
  `report-capture.ts`'s formatter via `.toString()` splicing (no drift from the eight panels'
  existing UX); reads `report-capture-client.ts`'s existing capture instead of re-listening for
  `contextmenu`. Shift+right-click and right-clicks on `input`/`textarea`/`select`/
  `[contenteditable]` keep the browser's native menu. Removing the eight old panels and
  switching `shell.ts`'s regions to a direct `data-report-region` attribute is unification 2/2,
  its own slice.

## [0.17.0] — 2026-09-02

- **D1 tab-stop roving: the fleet-wide live-workers chip strip stops adding one Tab
  stop per lane (`web-mtd1wyte-ssntzi`, epic 0015).** Measured 08-28
  (`scripts/cockpit-metrics.mjs`, "lane" axis): 8.0 Tab stops added per concurrent
  lane, because every `#live-workers` chip got `tabindex="0"`. Now only the chip at
  the roving index is a Tab stop (`tabindex="0"`); the rest are `tabindex="-1"` and
  reachable via Left/Right/Home/End, the standard roving-tabindex technique — the
  strip contributes one Tab stop total regardless of lane count. Mouse/programmatic
  focus also moves the roving stop (APG recommendation), so Tabbing away and back
  lands where the user last was. This slice covers the `lane` axis only — the `row`
  (fleet card chip strips, 25.0 stops/row) and `task` (task board, 4.4 stops/task)
  axes, plus the heatmap grid and sparkline chart bars the board task also names,
  stay open for follow-on slices.
- **D1 contrast matrix: every token pair's WCAG ratio, gated per theme (`web-mtd1wmrg-9w5bk7`).**
  `contrastMatrix()` (`packages/tokens/src/color.ts`) classifies all 153 unordered pairs among
  `@autopilot/tokens`' 18 semantic color tokens — `text` (≥4.5:1), `large` (≥3:1), or `fail` —
  per theme, reusing the existing OKLCH→WCAG `contrastRatio()` core. `contrast-matrix.test.ts`
  records today's failing-pair set per theme as a ratchet baseline: a future theme edit that
  drops a previously-passing pair below 3:1 fails the gate instead of shipping unnoticed, the
  way `.flight-slice-chip`'s accentText-on-surface defect did. `surface`/`accentText` is
  asserted as the confirmed double-duty pair in every theme. `scripts/cockpit-metrics.mjs`
  reports the same per-theme summary into `docs/EVALUATION-2026-08-28-cockpit-baseline.md` for
  the epic 0015 record.

## [0.16.0] — 2026-08-28

- **Node floor raised 22.13.0 → 22.23.2 (`web-mt7et663-uus71l`).** `.nvmrc`
  and `package.json`'s `engines.node` both move to the current v22 LTS
  patch, clearing the documented unblock condition for the
  `better-sqlite3` v13 segfault (a Node runtime regression, fixed in
  `22.14.0+` — see `docs/RESEARCH-LIBRARY.md` "Node 22.13.0 → 22.23.2").
  `better-sqlite3` itself stays on `^12.11.1` — the actual v13 re-test
  needs a process running the new floor, which no environment has done
  yet.

## [0.15.0] — 2026-08-24

## [0.14.0] — 2026-08-23

- **Landing overlap detector: pure-insertion hunks are no longer invisible
  (`web-msw5zxfi-oa2olf`).** `parseHunkRanges`
  (`packages/engine/src/adapters/git.ts`) dropped any `,0` old-side hunk, so a
  file where two siblings each edited *different* lines but inserted at the
  *same* base point — the classic both-append collision, exactly what a fleet
  sync merge trips over — measured as non-overlapping
  and cleared `narrowToHunkOverlap` into a blind merge conflict. A pure
  insertion is now recorded as the old-side boundary span it touches
  (`{start: N, end: N + 1}` for "inserted after line N", `N = 0` at
  top-of-file), matching git's own refusal to auto-merge same-point or
  abutting insertions. Side benefit: a brand-new file measures as `{0, 1}`
  instead of leaning on the narrower's "unmeasurable → keep" fallback.

- **Flaky-test quarantine — groundwork before browser E2E lands its inherent
  flake risk (`web-msnsqjc7-tg8lqv`).** `scripts/ci/detect-flaky.mjs` is an
  on-demand repeat-run sampler (`pnpm run detect-flaky -- <file> [runs=5]`):
  runs a suspected test file N times, tallies real pass/fail per run (no
  retry-to-green — that would hide flakiness instead of detecting it), and
  reports FLAKY only on a genuine flip. Deliberately not wired into `verify`
  or CI itself — repeating the whole suite N times there would multiply cost
  for every run, not just the rare flaky one. `config/quarantine/flaky-tests.json`
  is the quarantine list (`testPath`/`owner`/`reason`/`addedDate`, starts
  empty — no test is confirmed flaky yet); `scripts/ci/quarantine-report.mjs`
  validates its shape and reports it in verify output (wired as
  `ci:quarantine-report`, the last `verify` step) — detection-only, it never
  skips or allow-fails a quarantined test, matching the config-gate pattern
  `validate-configs.mjs` already established. Documented in
  `.github/CONTRIBUTING.md`'s new "Flaky tests" section. Manually verified
  cross-platform: the sampler's first pass invoked `pnpm` via `execFileSync`
  directly, which is an ENOENT on Windows (`pnpm` resolves to a `.cmd` shim) —
  fixed by routing through `cmd.exe /c`, the same fix already proven in
  `packages/engine/src/adapters/gate.ts`'s `buildInvocation`.

- **WebFetch SSRF guard narrows the DNS-rebinding gap (`docs/THREAT-MODEL.md` T6, free pick).**
  `checkWebFetchTarget` (`packages/engine/src/guard.ts`) only ever judged a WebFetch URL's
  literal hostname, so a hostname that names no loopback/private/link-local address but
  *resolves* to one at request time sailed past it — a documented, still-open residual risk.
  New `checkWebFetchDnsRebinding` resolves the hostname (behind an injected `DnsResolver` for
  unit-testability) and denies if ANY resolved address is loopback/private/link-local, same
  address-space rules as the literal check (`isLoopbackOrPrivateHost`, shared by both). Wired
  into `guard-hook.ts` — the one place in this file that already does real I/O (the pre-commit
  sibling scan) — behind the real `dns.promises.lookup`, running only after the zero-I/O
  literal check has already passed. Honest scope, stated in both the code and the threat
  model: this is not a full TOCTOU fix — a zero-TTL DNS record could still answer public here
  and private moments later when Claude Code's own WebFetch implementation performs its own,
  independent lookup to actually fetch, and this guard has no way to pin that downstream
  request to the address it resolved. `guard-hook.ts`'s stdin handler is now async (needed to
  `await` the lookup); every `process.exit(0)` call gained an explicit `return` alongside it,
  since the DNS check can now be reached after an `await`, so the shim can no longer lean on
  `process.exit`'s (mocked, in tests) real-Node behavior of never returning to enforce control
  flow. `THREAT-MODEL.md` T6 updated to describe both check layers and the honest residual
  gap. 12 new tests (`guard.test.ts`'s `checkWebFetchDnsRebinding`/`extractWebFetchUrl`,
  `guard-hook.test.ts`'s mocked-`dns.promises.lookup` end-to-end wiring); full gate green
  (typecheck/lint/format:check/build, 152/152 guard-related tests, 774/774 impacted tests).

- **Cross-OS operator launchers reach real parity across all three operating
  systems (`web-msnsqj7t-pwdyra`).** `SETUP`/`START`/`STOP`/`RESTART`/
  `STATUS-DASHBOARD.cmd` were Windows-only, leaving macOS/Linux operators with
  no double-click-adjacent onramp. Matching `.sh` scripts now
  mirror each `.cmd`'s behavior exactly, with the executable bit committed
  (`git update-index --chmod=+x`, since `core.filemode` is false on this
  checkout) and the README documenting both tiers side-by-side — the named
  deliverable (`.sh` equivalents + executable bits + README coverage) is
  complete. One adjacent parity gap was found while closing this out — the
  SUICIDE GUARD backstop (`packages/engine/src/guard.ts`'s
  `DASHBOARD_STOP_RESTART_RE`) recognized only `stop/restart-dashboard.cmd`,
  so a flight invoking the new `.sh` equivalents on macOS/Linux would have
  slipped past that textual backstop. The PRIMARY defense
  (`DashboardControl.stop()`/`restart()` refusing outright under
  `AUTOPILOT_FLIGHT=1`) held regardless, so this was a defense-in-depth gap,
  not an open hole — now closed: the regex matches `stop/restart-dashboard.sh`
  too, covered by `packages/engine/test/guard.test.ts`'s SUICIDE GUARD case.

- **Release automation gains an optional `gh release create` step
  (`web-mss4lpwl-z0w495`, "GITHUB 3/5 - maintainer release flow," epic
  0006 slice 3).** RELEASE EXECUTE already cut `package.json`/`CHANGELOG.md`,
  committed, and tagged locally — the git tag never reached GitHub. An
  operator opting into the RELEASE panel's new "Also publish as a GitHub
  Release" checkbox now also gets that ONE `v<version>` tag (never the
  branch — that stays the separate "Sync to GitHub" action) pushed to the
  project's remote, then `gh release create --notes-from-tag` turns it into
  a real GitHub Release using the annotated tag's own message, never
  fabricated text (`release/execute.ts`'s `publishGithubRelease`, reusing
  `github/execute.ts`'s injectable `CommandRunner`). Refuses up front with a
  non-fatal note when the project has no GitHub remote configured yet; a
  failed push or a failed `gh release create` never flips the release's own
  `ok`/`reason` — same non-fatal-degradation stance as the existing
  attestation/milestone-tag legs. Covered by
  `test/release/execute.test.ts`, `test/web/release-panel-confirm.test.ts`,
  `test/web/release-panel-result.test.ts`, and `test/server/server.test.ts`.

- **Stale VERIFY-BY proposals now self-prune (`web-mt1qajrv-ukabrc`,
  "META-LEARNING GAP — SOUL/LESSON PRUNE," lesson-bank half, slice 2).**
  The mint-side dedup guard (`fly.ts`'s `openVerifyByProposal` LIKE-prefix
  check) refuses to re-propose a research-library section while ANY open
  proposal for its title already exists — correct for suppressing repeat
  proposals of the SAME due date, but once a human edits the doc's own
  `verify by` date (re-verifying and pushing it out, or just correcting it),
  `verifyByTaskId` mints a different id and the OLDER proposal — now
  describing a due date the doc no longer asserts — was never superseded: it
  just sat `needs_approval` forever, silently blocking a fresh, accurate
  proposal from ever surfacing. `findStaleVerifyByProposalIds`
  (`apps/dashboard/src/flight/verify-by.ts`) is the removal counterpart to
  `findDueVerifyByNotes`: given the ids of every currently-open proposal and
  the notes presently due, it returns the ids that no longer match any
  current note. `fly.ts`'s post-flight sweep defers (never deletes) each —
  the same non-destructive, reversible contract the NOOP→VERDICT auto-defer
  already uses — and only ever touches `needs_approval` rows: once an
  operator has approved one into `queued`, its fate is the operator's call,
  not this sweep's. Fully tested (`apps/dashboard/test/flight/verify-by.test.ts`,
  5 new cases); full gate green (typecheck/lint/format:check/build,
  354/354 test files, 5721/5721 tests).

- **VERIFY-BY findings become an actionable board task (`web-mt1qajrv-ukabrc`,
  "META-LEARNING GAP — SOUL/LESSON PRUNE," lesson-bank half) — shipped
  earlier, documented this pass.** `findDueVerifyByNotes`
  (`apps/dashboard/src/flight/verify-by.ts`) already parsed
  `docs/RESEARCH-LIBRARY.md`'s dated "verify by YYYY-MM-DD" headings, but a
  due note only ever printed a console line during the flight — easy to
  miss entirely if nobody was watching that flight live. `verifyByIdPrefix`/
  `verifyByTaskId` let `fly.ts`'s post-flight sweep also propose it as a
  durable `needs_approval` board task, reusing the same self-mined-proposal
  approval gate `doc-freshness`/closed-task-audit already use. Dedup keys on
  the note's title plus its OWN verify-by date, never a sweep-run timestamp
  (the identity-not-timestamp doctrine the DOC-FRESHNESS 40-duplicate-proposal
  incident recorded), so an unedited entry re-derives the same id every
  flight and only a human editing the doc's date mints a fresh proposal.
  Conflicting-heuristic detection (the doctrine's other named gap) stays
  open — semantic contradiction detection isn't a deterministic slice.
  Fully tested (`apps/dashboard/test/flight/verify-by.test.ts`).

- **DOC-FRESHNESS drift tracker (`web-msnsjxqu-25trfq`) now covers epic
  0011 (ARCHITECT chat v2).** `DOC_SUBJECTS`
  (`apps/dashboard/src/flight/doc-freshness.ts`) tracks every other shipped
  or active epic doc against a well-defined subject-path area, but epic
  0011 was missing entirely even though all three of its slices landed
  (control-execute wiring, persona toggle, action-card rendering — all
  three slices) — meaning the post-flight sweep could never flag
  this doc as stale no matter how far its code drifted. Added with the
  confirm-gated execute endpoint (`flight/control-execute.ts`) and the
  ARCHITECT proposal parser (`ask/architect-proposal.ts`) as its subject
  area — narrower than the shared Ask panel client (`web/features/search.ts`)
  that hosts them, which epic 0002's broader `web/` entry already tracks.
  Epic 0005 (cockpit redesign) stays deliberately excluded: its scope
  overlaps epic 0002's entry with no equally narrow subject path of its
  own. `test/flight/doc-freshness.test.ts`'s existing `DOC_SUBJECTS`
  pin and real-path-existence tests updated to match; full gate green
  (typecheck/lint/format:check/build, 350/350 test files, 5630/5630 tests).

- **Evolution (operator evaluation trend) panel now colors bars by majority
  verdict and reuses the canonical tip text.** The panel's shell embed
  (`evaluationTrendPanel`, `apps/dashboard/src/web/shell.ts`) landed via an
  earlier merge that resolved a "twin implementation" conflict, but the
  version that won never applied the `eval-approve`/`eval-reject` CSS
  modifiers `layout-css.ts` already defines (green/red fill) — every
  non-empty week rendered as a plain, uncolored bar, so a bad week didn't
  read as red at a glance the way the design intended. It also hand-rolled
  its own per-week tip text instead of reusing `evaluationTrendWeekTip`
  (`web/evaluation-trend.ts`), risking drift from the one other caller of
  that function. Both fixed; `test/web/evaluation-trend-panel.test.ts`'s
  `describe.skip` (left skipped since the shell file was claimed mid-merge)
  is unskipped and green, closing a verification gap on a panel that was
  already live and axe-scanned but never actually asserted against its own
  spec.

- **Closed a machine-budget hole for no-instanceId concurrent spawns (STPA
  finding `web-mt1qa7ij-c6wqgi`).** `spawn-flight.ts` only applied the fleet
  vitest-worker cap (`VITEST_MAX_FORKS`/`VITEST_MAX_THREADS`) when a spawn
  carried an `instanceId`, on the assumption that's the only way flights run
  concurrently — but `FlightRunnerRegistry` can run flights against many
  different folders at once too, so a "base" (no-instanceId) flight starting
  while other folders were already flying escaped the cap entirely, even
  though the registry's own live running count already knew it was
  concurrent. `FlightRunnerDeps['spawnFlight']` gains an optional 7th
  `siblingsFlying` parameter; the registry (`flight/registry.ts`) computes it
  from `#runningCount()` (read before the new runner's own status flips to
  running, so it reflects other flights only) and forwards it. `spawn-flight.ts`
  now caps the vitest workers whenever EITHER `instanceId` is set OR
  `siblingsFlying` is true — solo (neither) stays uncapped, unchanged. Fully
  tested (`apps/dashboard/test/flight/registry.test.ts`,
  `apps/dashboard/test/flight/spawn-flight.test.ts`).

- **Tasks card gains a queue-drain forecast (`web-msnsxugi-99uxhx`, "Queue forecast") —
  landed across two earlier firings, documented this pass.** `queueForecastMeta`
  (`apps/dashboard/src/web/task-queue.ts`) extrapolates from the recent flight-log
  window (`QUEUE_FORECAST_WINDOW` = 20 firings): counts only `completion === 'complete'`
  endings toward the pace, since a "slice" advances a task but doesn't drain the
  queue — counting it would overpromise — then reports "Queue drains in ~N firings /
  ~$X" at the resulting pace and average cost, or an explicit "unknown" line when zero
  tasks completed in the window, never a guess or `∞`. Renders in the Tasks card
  header (`apps/dashboard/src/web/shell.ts`) as a keyboard-reachable (`tabindex="0"`),
  `aria-label`'d line whose tooltip spells out the honest basis ("a pace extrapolation,
  not a promise — task sizes vary, so this moves every firing"). Fully tested
  (`apps/dashboard/test/web/task-queue.test.ts`).
- **LANDING OVERLAP DETECTOR narrows to actual line-hunk overlap
  (`web-msw5zxfi-oa2olf`, precision slice).** The detector's original shape
  flagged any sibling branch touching the SAME FILE this landing is about to
  merge, even when the two touches sit in disjoint parts of the file (e.g.
  opposite ends of an 800-line module) — noisy, since git would merge those
  cleanly with no real collision. `GitVcs.changedLineRanges`
  (`packages/engine/src/adapters/git.ts`) parses a `--unified=0` diff into
  each file's OLD-side line ranges (the coordinate system every sibling
  shares, since all diverge from the same base tip); `narrowToHunkOverlap`
  (`packages/engine/src/landing.ts`) filters `detectLandingOverlap`'s
  file-level candidates down to files whose ranges actually intersect, KEEPING
  a file it can't measure (binary, failed diff) as a warning rather than
  clearing it. `gatherLandingOverlaps` (`apps/dashboard/src/landing/overlap.ts`)
  wires it in: only gathers line ranges once a file-level candidate exists, to
  avoid extra git calls on the common no-overlap path. New regression tests
  prove both directions with real git commits — disjoint-line edits to the
  same file are suppressed, overlapping-line edits still flag. 15 engine
  landing tests + 9 dashboard overlap tests + 6 new `changedLineRanges` git
  adapter tests, all green.

- **TRIAGE mode's detected issues now carry a concrete suggested remedy
  (`web-msnioxgz-emkgca`, "Generic-folder competence," detect+fix slice).**
  `FolderIssue` (`packages/onboarding/src/onboard/detect-issues.ts`) gains a
  `suggestion` field alongside its `description` — e.g. "Move the likely-duplicate
  file(s) into a `_duplicates/` folder for review — do not delete anything
  unasked." `generateStarterSoul`'s "## Detected issues" section
  (`onboard/soul.ts`) now renders that remedy under each finding. Still
  propose-only, by design and permanently: this pure package works off a
  read-only `FsSnapshot` and can never touch the folder it inspects, and the
  TRIAGE-mode SOUL's own operating rule bans unasked file moves — physically
  applying a fix needs a real human-triggered approve-then-act UX (the existing
  SOUL-proposal ratify/dismiss flow only executes text edits today, not
  filesystem mutations), which stays a distinct, larger, separately-scoped
  capability outside this core rather than a natural next slice of it. Full gate
  green (typecheck/lint/format/build/test).

- **SOUL amendments can now be retracted, not just mined (`web-mt1qajrv-ukabrc`,
  "META-LEARNING GAP — SOUL/LESSON PRUNE," slice 1).** `pruneSoulAmendment`
  (`apps/dashboard/src/flight/soul-mining.ts`) is the removal counterpart to
  `mineSoulAmendment`: the recurring-checkpoint note it mines asserts a specific,
  checkable fact — "the last N firings hit the cap mid-unit" — that goes stale the
  moment a clean ship breaks that streak. Once the SOUL carries the note but the streak
  it describes no longer holds, `pruneSoulAmendment` proposes the SOUL with that section
  cut out, through the exact same `soul_proposed`/ratify-or-dismiss slot `mineSoulAmendment`
  writes to (`fly.ts`'s post-flight sweep now calls both off one snapshot; they're
  mutually exclusive by construction, so at most one ever proposes). Pruning is never
  automatic — same locked-by-default/operator-ratifies contract as every other SOUL
  change, and it reuses the already-shipped ratify/dismiss UI rather than adding new
  surface. Deliberately narrow, mirroring `mineSoulAmendment`'s own scope: it only knows
  how to retract the one note type mined so far. Broader "prune stale/conflicting
  heuristics across the lesson banks" stays a follow-up slice. Full gate green
  (typecheck/lint/format/build); 13/13 tests pass (5 new).

- **TRIAGE mode detects likely-duplicate files (`web-msnioxgz-emkgca`, "Generic-folder
  competence," slice 4) — landed in an earlier checkpoint, verified this pass.**
  `detectIssues` (`packages/onboarding/src/onboard/detect-issues.ts`) scans a non-code
  folder's `FsSnapshot` for filename-copy markers (`"report (1).txt"`, `"Copy of photo.jpg"`,
  `"notes-copy.md"`) and flags them ONLY when their canonical sibling (same directory,
  marker stripped) is also present — a lone marked file with no original alongside it isn't
  evidence of an unresolved duplicate, so it's left alone. Wired into `generateStarterSoul`
  (`onboard/soul.ts`) as a new "## Detected issues (proposal only — review before acting)"
  section, reusing the SOUL doc as TRIAGE mode's established UX-expression surface (same
  pattern as slice 2's "Suggested organization"). Propose-only, matching the TRIAGE-mode
  SOUL's own operating rule against unasked file moves — actually touching files ("fix")
  stays its own follow-up slice: resolving a flagged duplicate needs a real approve-then-act
  UX (the existing SOUL-proposal ratify/dismiss flow only executes text edits today, not
  filesystem mutations), which is more than one firing's scope. Full gate green this pass
  (typecheck/lint/format/build/test); 18/18 new tests pass.

- **WebFetch SSRF guard (`docs/THREAT-MODEL.md` T6): closes the loopback/private-network blind spot.**
  `checkWebFetchTarget` (`packages/engine/src/guard.ts`), wired into `evaluateHookInput`'s `WebFetch`
  branch and `buildFlightSettings`'s new `WebFetch` `PreToolUse` matcher, denies a flight's `WebFetch`
  when its URL targets loopback (`localhost`/`127.0.0.1`/`[::1]`/`0.0.0.0`), an RFC 1918 private range,
  or a link-local address (`169.254.0.0/16`, which includes the cloud instance-metadata endpoint
  `169.254.169.254`, a classic SSRF-to-credential-theft target). Previously `WebFetch` had no target
  check at all — a flight could reach the dashboard's own loopback API (T8: same access as an operator)
  or scan the local network with no guard in the way. Pure URL-literal analysis, same honest scope as
  the rest of the guard: no DNS resolution, so a hostname that resolves to a private address only at
  request time isn't caught here — the detection audit remains the backstop for that class.
  `THREAT-MODEL.md` T6 updated from "Open" to "Partial" to match. 106/106 guard tests green.

- **LANDING OVERLAP DETECTOR (`web-msw5zxfi-oa2olf`) — verify pass finds and closes a solo-instance
  blind spot.** The detector itself (`detectLandingOverlap`, `packages/engine/src/landing.ts`;
  `gatherLandingOverlaps`, `apps/dashboard/src/landing/overlap.ts`; wired end-to-end through
  `read/source.ts` into an accessible `role="alert"` warning row in the LANDING card,
  `web/landing-panel.ts` + `web/shell.ts`) landed in an earlier checkpoint. Verifying it against
  `flight/worktree.ts`'s own `deriveWorktreePlan` surfaced a real gap: `deriveWorktreePlan` emits
  a BARE `autopilot/flight-worktree-<projectId>` branch (no `--<instanceId>` suffix) for a
  solo/base instance with no `instanceId`, but `siblingBranchNames`'s `for-each-ref` glob required
  a literal `--` suffix — a solo sibling's own unlanded work touching the same files went
  completely undetected. Fixed by querying both branch shapes (`for-each-ref` ORs multiple
  patterns together) rather than widening the glob to a bare prefix, which would have
  false-matched an unrelated project id sharing that prefix. New regression test: "flags the
  solo/base instance branch (no --instanceId suffix) as a sibling too"
  (`apps/dashboard/test/landing/overlap.test.ts`), confirmed red against the prior glob before the
  fix. 148/148 landing-related tests green.

- **Mutation testing widens to `routing.ts` (`web-msnswvcq-viays2`), the pure cost-aware
  routing decision M6 GOLD's local/cheap offload (`web-msnt2j50-wk2lxy`, ENGINE-RESEARCH
  I2) landed across the last several firings.** A surviving mutant here could mean a
  mechanical substep silently escapes to a paid top-tier model, or — worse — the fail-safe
  default flips so an *unrecognized* label routes to local/cheap instead of escalating to
  top, exactly the "misroute must fail safe" property ENGINE-RESEARCH §7 calls out. Same
  zero-import, fake-driven shape as `resilience.ts`/`otlp.ts`'s precedent. Started at 96.15%
  with one survivor: `selectModelForSubstepLabel`'s `isSubstepKind` guard, forced to
  `false`, is unobservable by any test because `modelForTier`'s own final branch already
  returns `config.topModel` on the fallthrough for any tier that isn't `'local'`/`'cheap'`
  — two independent layers intentionally agreeing on the same fail-safe default, not a gap.
  Marked with a `// Stryker disable next-line ConditionalExpression` comment (`rank.ts`'s
  precedent for a provably-equivalent guard). Score is 100%. New
  `stryker.engine-routing.config.mjs` + `vitest.engine-routing.config.ts`, wired into
  `mutation:engine-routing` and auto-discovered by `pnpm run mutation`.

- **Executable DELIVERABLE predicates — a false "complete" can no longer close a measurable
  claim (the UNLOCK A lesson; RESEARCH-LIBRARY "Goodhart in the firing loop").** The
  DELIVERABLE verifier's vocabulary check can confirm a claim is *mentioned*, never that it
  is *met* — a task demanding "shell.ts under 300 lines" was closed at ~5,000 lines because
  the shipping patch shared its words. New `flight/deliverable-predicates.ts` parses the
  measurable claims a clause carries (a closed, read-only DSL — `wc -l <path> under N`,
  `<file> under N lines`, `<path> exists`; never arbitrary commands, titles arrive from the
  API and agent proposals) and **executes them against the tree at HEAD** before
  `markTaskDoneIfShipped` trusts a `"completion":"complete"` claim: a failed — or
  unverifiable (missing file, ambiguous bare basename) — measurement demotes the claim to a
  slice, no matter how plausible the patch looks. `GitVcs` gains the two read-only probes
  (`showFile`, `lsFiles`); the module ships mutation-tested at 100/100 (136 mutants,
  `stryker.dashboard-deliverable-predicates.config.mjs`).

- **Fresh-machine field report adopted (a second Windows box, first-ever external install).**
  Four real defects a friend's install surfaced, all reproduced-or-verified here and fixed:
  `better-sqlite3` bumped `^11 → ^12.11.1` (v11 has no Node 24 prebuild — install fell through
  to node-gyp demanding a C++ toolchain); real-git test suites gained a 30s `testTimeout`
  (they flaked on Vitest's 5s default — affects windows-latest CI too); the
  `ci:no-personal-paths` gate is green again (guard.test.ts's containment fixtures now build
  their drive-path strings at runtime via the file's `p()` helper instead of literals — the
  gate stays exactly as strict); and every place that told users to run `corepack enable pnpm`
  — the exact command that EPERMs without admin on a Program Files Node — now points at
  SETUP.cmd / `npm install -g pnpm` instead (README quickstart + 4 launcher .cmd hints).
  README's staleness fixed along the way: "Current version" said **0.8.0** (reality: 0.13.0),
  M3 still read "in progress" (closed at v0.10.0; M4 row added), and `pnpm citation:update`
  re-synced CITATION.cff + both "How to cite" blocks.

---
*Versions before 0.14.0 (the project's founding through v0.13.0) live in
[`docs/archive/CHANGELOG-PRE-0.14.0.md`](docs/archive/CHANGELOG-PRE-0.14.0.md).*
