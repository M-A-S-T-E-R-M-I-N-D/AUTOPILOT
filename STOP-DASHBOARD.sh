#!/usr/bin/env bash
# SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
# SPDX-License-Identifier: Apache-2.0
# Stop the running dashboard (signals only a process that is our server).
set -u
cd "$(dirname "$0")"

if [ ! -f "apps/dashboard/dist/control/cli.js" ]; then
  echo "  Nothing to stop -- the dashboard was never built/started."
  exit 0
fi
node apps/dashboard/dist/control/cli.js stop
status=$?
echo
exit $status
