#!/bin/sh
# Copies the deployable files into dist/ and zips them.
set -e
cd "$(dirname "$0")/.."
rm -rf dist checkmate-quest.zip
mkdir -p dist/src/vendor dist/fonts dist/icons
cp index.html sw.js manifest.webmanifest dist/
cp src/sprites.js src/audio.js src/core.js src/puzzles.js src/newbie.js src/world.js src/pieces.js src/game.js src/board3d.js dist/src/
cp src/vendor/three.min.js src/vendor/three.LICENSE dist/src/vendor/
cp fonts/* dist/fonts/ && cp icons/* dist/icons/
(cd dist && zip -qr ../checkmate-quest.zip .)
echo "dist/ ready, checkmate-quest.zip $(du -h checkmate-quest.zip | cut -f1)"
