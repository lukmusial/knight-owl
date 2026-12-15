#!/bin/bash
# Render and pack the sheets of the two fights: the duel on Santa's steps and the snowball fight.
#   tools/christmas3d/render_fights.sh [duel_owl,duel_trixie,snow_owl,snow_elf]
# Everybody is seen from the side: Mr Owl faces right, the others left.
set -e
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HERE="$ROOT/tools/christmas3d"
OUT="$ROOT/www/assets/proto/iso/fights"
PY="${PY:-$ROOT/tools/art/.venv/bin/python}"      # needs Pillow
TMP="${TMPDIR:-/tmp}/fights"
ONLY="${1:-duel_owl,duel_trixie,snow_owl,snow_elf}"
mkdir -p "$OUT" "$TMP"

sheet() {   # id script arguments...
  local id="$1"; shift
  [[ ",$ONLY," == *",$id,"* ]] || return 0
  rm -rf "$TMP/$id"
  blender -b --python-exit-code 1 --python "$HERE/$1" -- "${@:2}" >"$TMP/$id.log" 2>&1 </dev/null || { tail -5 "$TMP/$id.log"; exit 1; }
  "$PY" "$ROOT/tools/owl3d/pack_sprites.py" "$TMP/$id" "$OUT/$id" 7 --quant 192
}

sheet duel_owl owl_sprites.py "$HERE/owl.glb" "$TMP/duel_owl" 480 --fight duel
sheet snow_owl owl_sprites.py "$HERE/owl.glb" "$TMP/snow_owl" 480 --fight snow
sheet duel_trixie fight_sprites.py trixie "$TMP/duel_trixie" 480
sheet snow_elf fight_sprites.py elf "$TMP/snow_elf" 300
