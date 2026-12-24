#!/usr/bin/env bash
# SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
# SPDX-License-Identifier: Apache-2.0
# Run the RING-0 watchdog in this terminal: it keeps flying, and LANDS finished
# work without asking. Ctrl+C stops the supervisor.
set -u
cd "$(dirname "$0")"

# corepack comes with Node and runs pnpm even where nothing can be installed
# into Node's own folders without root.
if command -v pnpm >/dev/null 2>&1; then
  run_pnpm() { pnpm "$@"; }
elif command -v corepack >/dev/null 2>&1; then
  run_pnpm() { corepack pnpm "$@"; }
else
  echo "  pnpm was not found on PATH. Run ./SETUP.sh once -- it installs pnpm without admin rights."
  exit 1
fi

echo
echo "  This keeps flying your project, or EVERY project you added if you name none."
echo "  It uses your plan, and it merges finished work into the main branch without asking."
echo "  A merge is pushed if the project has an origin. Ctrl+C stops it."
echo
echo "Building AUTOPILOT (first run can take a moment)..."
run_pnpm run build
if [ $? -ne 0 ]; then
  echo
  echo "  BUILD FAILED -- see the errors above. The watchdog was not started."
  exit 1
fi

echo
run_pnpm dashboard:watch "$@"
status=$?
echo
exit $status
