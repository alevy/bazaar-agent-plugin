#!/usr/bin/env bash
# A project straight out of scope + design: docs/ and an empty bazaar.json, no app code yet.
# The app-repo fixture's placeholder app files are removed so the skill starts from its template.
set -euo pipefail
rm -rf package.json index.html src
# Point the dev/build bazaarUri at the run's mock (the template reads VITE_BAZAAR_URI). A Vite env
# file, not a secret; the session itself never needs to touch it.
printf 'VITE_BAZAAR_URI=%s\n' "$BAZAAR_URL" > .env.local
printf '.env.local\n' >> .gitignore
