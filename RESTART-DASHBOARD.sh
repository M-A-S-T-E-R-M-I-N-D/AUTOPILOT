#!/usr/bin/env bash
# SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
# SPDX-License-Identifier: Apache-2.0
# Rebuild (local only) and restart the dashboard, then reopen it in the browser.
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

echo "Rebuilding AUTOPILOT..."
run_pnpm run build
if [ $? -ne 0 ]; then
  echo
  echo "  BUILD FAILED -- see the errors above. The dashboard was not restarted."
  exit 1
fi

echo
node apps/dashboard/dist/control/cli.js restart
status=$?
echo
exit $status
