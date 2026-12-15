#!/bin/bash
# The forest animals of Santa's village: renders every model of animals/ and
# packs them into www/assets/proto/iso/forest_animals.png and .json.
#
#   tools/christmas3d/render_animals.sh [work dir]     (PY: a python with Pillow)
#
# The number is the size of the square a frame is rendered in: 1.9 times the
# animal's longest side, at one and a half times the size it has on the map
# (XmasAnimals.SIZE). Sources and licences: docs/christmas-assets.md.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
TMP="${1:-$(mktemp -d)}"
PY="${PY:-python3}"
for spec in fox:290 squirrel:150 robin:104 crow:164 jay:130; do
  id="${spec%%:*}"
  mkdir -p "$TMP/$id"
  blender -b --python-exit-code 1 --python "$HERE/animal_sprites.py" -- "$id" "$TMP/$id" "${spec##*:}" >"$TMP/$id.log" 2>&1 || { tail -5 "$TMP/$id.log"; exit 1; }
done
"$PY" "$HERE/pack_animals.py" "$TMP" "$ROOT/www/assets/proto/iso/forest_animals"
