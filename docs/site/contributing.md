<!--
SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
SPDX-License-Identifier: Apache-2.0
-->

# Contributing

Help is welcome, and it does not have to be code. This page is the short version. The full rules are in [CONTRIBUTING.md](../../.github/CONTRIBUTING.md).

## Ways to help

- **Tell us how a flight went**, good or bad, in [Discussions](https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT/discussions).
- **Report a bug** with the [issue form](https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT/issues/new/choose). Keep the headings of the form: an issue without them is sent back.
- **Improve a page or a translation.** Hebrew and English are both in the product.
- **Take an open task** from the [help wanted list](https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT/issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22).

Found a security problem? Do not open an issue. Follow [SECURITY.md](../../.github/SECURITY.md).

## Take a task

Write `/claim` as a comment on the issue. A bot assigns it to you, and flights leave it alone from then on. `/unclaim` gives it back. After 14 quiet days it is free again.

## Make a change

You need Node.js {{node}} or newer and pnpm. You cannot push to our repository, so start from your own fork on GitHub:

```bash
git clone https://github.com/<your-username>/AUTOPILOT.git
cd AUTOPILOT
pnpm install
git switch -c fix/short-name
```

1. Make the change. If it changes how something behaves, add a test for it.
2. Run `pnpm run verify`. It takes about 15 to 20 minutes. If you changed only documents, `pnpm run format:check` and `pnpm run ci:doc-links` are enough.
3. Commit with `git commit -s`. The `-s` adds a line with your name that says you may give us this work. The message starts with its kind, for example `fix: keep the port after a restart`.
4. Push to your fork and open a pull request.

Your work is published under the Apache-2.0 licence, like the rest.

## What happens next

The same tests run on Windows, macOS and Linux. Then AUTOPILOT reads your pull request, and a person confirms its answer:

- **Small, green and in scope:** it is merged.
- **Something is missing:** you get a review that names it. Fix it and push again.
- **Security, a new dependency, or a matter of judgment:** the maintainer decides and answers you personally.

This is not instant. If you hear nothing for a week, a comment on the pull request is welcome.

## Why the history looks unusual

AUTOPILOT works on itself. Most commits here were made by its own flights, and only one person can merge to the main branch. For you nothing changes: fork, branch, pull request.

## Work on this site

`pnpm run build` and then `pnpm docs:site` build these pages into `dist/docs-site/` on your computer. The text is in `docs/site/`. Numbers and names that the code also holds are filled in from the code, so do not type them by hand.
