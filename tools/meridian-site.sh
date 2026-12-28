#!/bin/sh
# Collect the Hollow Meridian browser game into one folder that any static host can serve.
# Usage: tools/meridian-site.sh <output folder>
set -e
out="$1"; root="$(cd "$(dirname "$0")/.." && pwd)"; [ -n "$out" ] || { echo "Usage: $0 <output folder>"; exit 1; }
mkdir -p "$out/js/view" "$out/vendor/three" "$out/vendor/addons/utils" "$out/vendor/addons/libs" "$out/vendor/addons/objects" "$out/vendor/cannon" "$out/shared" "$out/fonts"
cd "$root/public/meridian"; cp index.html game.css soldier.bin "$out/"; cp js/*.js "$out/js/"; cp js/view/*.js "$out/js/view/"
cd "$root/node_modules"; cp three/build/three.module.min.js three/build/three.core.min.js "$out/vendor/three/"; cp cannon-es/dist/cannon-es.js "$out/vendor/cannon/"
for f in utils/BufferGeometryUtils.js libs/meshopt_decoder.module.js objects/Sky.js; do cp "three/examples/jsm/$f" "$out/vendor/addons/$f"; done
cp "$root/public/js/scene/poses.js" "$out/shared/"
for f in barlow-condensed-latin-500 barlow-condensed-latin-700 barlow-latin-400 barlow-latin-600; do cp "$root/public/fonts/$f-normal.woff2" "$out/fonts/"; done
