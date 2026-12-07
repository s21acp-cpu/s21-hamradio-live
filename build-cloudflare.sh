#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
rm -rf dist
mkdir -p dist
cp index.html manifest.webmanifest sw.js _headers _routes.json dist/
cp -R assets dist/
test -f dist/index.html
test -f functions/api/feed.js
printf 'Cloudflare Pages output ready: dist/\n'
