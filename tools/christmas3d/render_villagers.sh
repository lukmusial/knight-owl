#!/bin/bash
# Render and pack the sprite sheets of everybody who lives in Santa's village.
#   tools/christmas3d/render_villagers.sh [map|card|all] [id,id,...]
#
# Map sheets (www/assets/proto/iso/villagers/) are rendered about one and a half
# times as tall as XmasCast.HEIGHT draws them; card sheets (www/assets/proto/card/)
# are seen almost head on, like the monsters' (tools/monsters3d/render_cards.sh).
# Only the clips and facings the game plays are rendered. trixie_cane.glb is Trixie with her
# cane in her hand: fight_sprites.py -- trixie x --glb tools/christmas3d/trixie_cane.glb
set -e
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WHAT="${1:-all}"
ONLY="${2:-}"
PY="${PY:-$ROOT/tools/art/.venv/bin/python}"      # needs Pillow
HERE="$ROOT/tools/christmas3d"
MAP="$ROOT/www/assets/proto/iso/villagers"
CARD="$ROOT/www/assets/proto/card"
TMP="${TMPDIR:-/tmp}/villagers"
mkdir -p "$MAP" "$CARD"

# id|model|frame size of the map sheet in px (the figure fills about 0.62 of it; 0: only on the card)|renderer options
SPECS="
polar_bear|bear.glb|375|--motion stand --smooth
penguin|penguin.glb|250|--motion stand --smooth
reindeer|deer.glb|412|--motion stand --smooth --yaw 180 --drop-loose 100
village_elf|elf.glb|260|--motion stand --smooth
husky|husky.blend|160|--motion none
trixie|trixie_cane.glb|280|--motion stand
santa|santa.glb|0|--motion stand --smooth --drop-loose 40
"

render() {   # model frames-dir options...
  local model="$1" out="$2"; shift 2
  rm -rf "$out"
  blender -b --python-exit-code 1 --python "$ROOT/tools/monsters3d/render_monster_iso.py" -- "$HERE/$model" "$out" --engine eevee "$@" >"$out.log" 2>&1 || { tail -5 "$out.log"; exit 1; }
}

mkdir -p "$TMP"
echo "$SPECS" | while IFS='|' read -r id model size options; do
  [ -n "$id" ] || continue
  if [ -n "$ONLY" ] && [[ ",$ONLY," != *",$id,"* ]]; then continue; fi
  if [ "$WHAT" != card ] && [ "$size" != 0 ]; then
    clips='idle:*,cheer:down'
    [ "$id" = husky ] && clips='idle:*,walk:*,run:*,cheer:down,tug:right'
    render "$model" "$TMP/map_$id" $options --size $size --clips "idle,cheer$([ "$id" = husky ] && echo ,walk,run,tug)" --clip-facings "$clips" </dev/null
    "$PY" "$ROOT/tools/owl3d/pack_sprites.py" "$TMP/map_$id" "$MAP/$id" 10 --quant 160
  fi
  if [ "$WHAT" != map ]; then
    clips='idle:*,cheer:down,sad:down'
    [ "$id" = husky ] && clips='idle:*,cheer:down,sad:down,tug:right'
    render "$model" "$TMP/card_$id" $options --size 448 --elev 12 --exposure 0.4 --contrast 0.6 --clips "idle,cheer,sad$([ "$id" = husky ] && echo ,tug)" --clip-facings "$clips" </dev/null
    # the card turns a figure round on the first idle frame of the other facings
    for f in down_right right up_right up; do rm -f "$TMP/card_$id/${f}_idle_"[1-9].png; done
    "$PY" "$ROOT/tools/owl3d/pack_sprites.py" "$TMP/card_$id" "$CARD/$id" 8 --quant 192
  fi
done
