#!/usr/bin/env bash
# Installs this clone of the plugin into omp: points the snawys-law
# marketplace at this folder, then installs (or reinstalls) the plugin from it.
#
#   bash install-omp.sh

set -euo pipefail
marketplace='snawys-law'
plugin='snawys-law@snawys-law'
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# Git Bash and MSYS: omp is a Windows program and wants a Windows path.
if command -v cygpath >/dev/null 2>&1; then
  repo="$(cygpath -m "$repo")"
fi

command -v omp >/dev/null 2>&1 || { echo 'omp is not on PATH.' >&2; exit 1; }

# A marketplace of the same name may point elsewhere (GitHub, another clone).
if omp plugin marketplace list | grep -Eq "^[[:space:]]*${marketplace}[[:space:]]"; then
  omp plugin marketplace remove "$marketplace" >/dev/null
fi
omp plugin marketplace add "$repo"
omp plugin install "$plugin" --force
omp plugin list
