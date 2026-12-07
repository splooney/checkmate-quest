#!/bin/sh
# Copies the deployable files into dist/ and zips them.
set -e
cd "$(dirname "$0")/.."
rm -rf dist checkmate-quest.zip
mkdir -p dist/src dist/fonts dist/icons
cp index.html sw.js manifest.webmanifest dist/
cp src/sprites.js src/audio.js src/core.js src/puzzles.js src/newbie.js src/world.js src/game.js dist/src/
cp fonts/* dist/fonts/ && cp icons/* dist/icons/
(cd dist && zip -qr ../checkmate-quest.zip .)
echo "dist/ ready, checkmate-quest.zip $(du -h checkmate-quest.zip | cut -f1)"
