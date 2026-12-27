<!--
SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
SPDX-License-Identifier: Apache-2.0
-->

# The documentation site

Short pages for people who use AUTOPILOT. **To read them, open [the guide](../guide/index.md).** This folder is their source, with marks such as `{{node}}` where a number comes from the code.

`pnpm docs:site` fills the marks. It writes `docs/guide/`, the pages as GitHub shows them, and a site in `dist/docs-site/` on your own machine. The site is not online.

- The other `.md` files here are the pages. Change them here and never in `docs/guide/`, then run `pnpm docs:site`; a test compares the two. Their order and the menu are in `scripts/docs/site/pages.mjs`.
- `{{name}}` in a page is filled from the code by `scripts/docs/site/facts.mjs`. Use it for every number or name the code also holds. A name it does not know stops the build.
- The Reference page takes its names from the code, and its words from `scripts/docs/site/reference.mjs`. A new command, setting or SOUL line without words stops the build.
- The colours come from `packages/tokens`, the mark from `docs/brand/`.
- No page has a script, a tracker, or anything loaded from another host.
