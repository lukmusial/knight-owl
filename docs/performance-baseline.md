# Performance baseline

Figures the game was last known good at, and how each was taken. Append a new
dated section when re-baselining; never overwrite an old one, they are the
history.

## 2026-12-15 (Santa's village) - first readout of the Christmas level (working tree on `ad71fff`, dirty; not yet a baseline)

Machine: Apple M5 Pro (5 + 10 cores), macOS 27.2.1, Google Chrome 159 and
Chrome for Testing 145, Node 24.14.1. **Node here is an x86_64 build**, so it
runs under Rosetta, and a universal Chrome started from it runs as x86_64 too
(`chrome://version` says "x86_64 translated"). Translated, V8's generated code
is the cost: a loop that compiles 300 small functions took 862 ms in that
Chrome and 47 ms in the same Chrome started with `arch -arm64`. That is why the
village took 40 s to boot and why the cemetery's `tickMsPerFrame` read 2.4-3.5
ms against 0.027 below: it was never load. As `npm run` starts the harnesses on
this Mac now, every timing they print is about 100 to 1000 times too high. The
native figures below were taken by handing the harnesses an arm64 launcher
(`--chrome <script that runs exec /usr/bin/arch -arm64 "/Applications/Google
Chrome.app/Contents/MacOS/Google Chrome" "$@">`). The Intel figures in the
sections below were taken on a different machine and cannot be compared with these.

`npm run test:xmas:perf` (GPU headless 1280x800, seed 7) walks Mr Owl for 8 s
and then drives the sleigh with five huskies, timing each part of a frame.
Two runs each, load (1-min) 1.65 and 1.79 translated, 1.91 and 2.25 native.
Natively the harness **fails "Mr Owl did not get on the sleigh"**: it works out
where the sleigh stands (`xmas-perf.js:121`) before the sleigh has dropped back
for the five dogs (`XmasSleigh.settle`, 2 tiles/s), so by the time it clicks,
Mr Owl is out of reach (`BOARD` 2.1). It passes translated only because the
slow page gives the sleigh just 0.9 s of game time to move in the 2.5 s wait.
The native sleigh figures come from a copy of the harness, kept outside the
repo, that waits 1.5 s before working out the place.

| figure | village, native | village, translated (as `npm run` gives it) | cemetery `test:cem:perf`, native / translated |
|---|---|---|---|
| per frame, ms avg, walking: flow and models / dog team / animals / tracks / reveal / villagers | 0.005 / 0.008 / 0.013 / 0.002 / 0.012 / 0.000 (run 2: .005 / .007 / .011 / .002 / .008 / .001) | 16.4 / 12.6 / 6.2 / 4.6 / 3.3 / 1.1 (run 2: 13.8 / 11.0 / 5.9 / 3.9 / 2.9 / 1.2) | tick 0.008-0.010, reveal 0.03 / tick 3.51, reveal 1.64 |
| per frame on the sleigh, ms avg (max): flow / team / animals / tracks / reveal / chunks (`world.update`) | 0.032 (0.3) / 0.017 (0.2) / 0.015 (0.1) / 0.014 (0.2) / 0.027 (0.2) / 0.063-0.071 (0.3) | - | - |
| the same at 4x CPU throttle, phone 412x915 (load 15, so a ceiling) | 0.072 / 0.059 / 0.073 / 0.031 / 0.085 / 0.292 (1.4); render submit 0.92 | - | - |
| frame rate, walking / sleigh (headless, noise) | 60 / 60 | 6.8 / 10.5 | 53-54 / 11 |
| boot to ready, ms | 2732, 416 (the runs disagree: the first paid for a cold disk and Chrome) | 40 452, 40 012 | - |
| boot steps, ms: generate / textures / props / villagers / animals / first reveal | 48 / 14 / 6 / 2 / 1 / 49 (run 2: 42 / 11 / 6 / 2 / 1 / 10); 4x throttle: generate 193, first reveal 38 (14 forced bakes) | 4989 / 2699 / 3166 / 3644 / 542 / 5782 (run 2: 5151 / 2591 / 3154 / 3336 / 409 / 5932) | generation 13-22 / 863 |
| blend-mode switches a frame (limit 12) | 2.2 | 4.5 | 5.7-6.0 / 10.2 |
| draw calls (`?perf=1`) | 6-7 | 11-20 | 9-15 / 28 |
| on-screen chunks left black, pool cut to 6 | 0/169, 0/168 | 0/114, 0/99 | 0/153, 0/151 / 0/39 |
| sprites animating while hidden (limit 4) | 1, 0 | 0, 0 | 0 |
| chunk bakes, 8 s walk / 5.8 s sleigh ride | 135-136 / 314-325 | 69-77 / - | 69-98 walk / 42 |
| `textureMB` (limit 100): the textures in Phaser's texture manager | 95.0 | 95.0 | 72 / 64 |
| chunk render textures, **not in `textureMB`** | 28 x 1024x696 = 76.1 MB | same | 28, 76.1 MB |
| texture memory with the chunks | about 171 MB | same | about 148 MB |
| boot download | 6.8-6.9 MB, 146 requests | 6.87 MB, 146 requests | 6.1 MB, 155 requests |

`textureMB` misses the chunks because Phaser 3.90's RenderTexture makes its
texture with an empty key (`new DynamicTexture(scene.sys.textures, '', ...)`)
and never adds it to the texture manager, so the loop over
`textures.list` in both harnesses never sees it. The 95 MB is all sprite
sheets: `folk_husky` 18.9, `owl_xmas` 14.4, `owl_sleigh` 10.9, `folk_reindeer`
9.6, `forest_animals` 9.2, `folk_polar_bear` 7.2, `xmas_marks` 5.4,
`folk_penguin` 4.7, `folk_trixie` 3.2, `folk_village_elf` 3.0.

Chunk pool (native, the same route, copy of the harness):

| `poolMax` | viewport | render textures at the end | MB | bakes walk / ride | on-screen chunks left black |
|---|---|---|---|---|---|
| 28 (before) | 1280x800, zoom 1 | 28 | 76.1 | 132 / 316 | 0/994 |
| 18 | 1280x800 | 18 | 48.9 | 139 / 325 | 0/991 |
| 16 (now, `XMAS_CHUNK_POOL`) | 1280x800 | 17 (15 on screen + 2) | 46.2 | 134 / 314 | 0/995 |
| 28 (before) | 412x915 DPR 2, zoom 0.8 | 28 | 76.1 | 126 / 314 | 0/994 |
| 12 | 412x915 DPR 2 | 15 | 40.8 | 121 / 284 | 0/994 |

The pool never gives a texture back: pinched out to zoom 0.4 at 1280x800 it
grew to 39 (106 MB) and kept all 39 after zooming back to 1; at 412x915 it
stayed at 28.

The village now keeps 16 (`XMAS_CHUNK_POOL` in xmas-scenes.js). Native
`test:xmas:perf` with it: pool 17, `chunkMB` 46.2, no black chunk in 169
frames with the pool cut to 6, boot to ready 468 ms. Both harnesses now print
`chunkMB` beside `textureMB`; the 100 MB guard still counts sprite sheets
only, so sheets plus chunks (about 141 MB in the village, 148 MB in the
cemetery) are not yet held to a limit. Node on this Mac is arm64 since
2026-12-15 (nvm default v26.15.0), and the perf harnesses warn when run under
Rosetta.

An earlier reading of this section, taken while other jobs held the Mac at
load 6-7, gave 32.4 / 24.3 / 13.9 / 8.2 / 3.8 / 1.8 ms for the six parts and
49 s to boot. It was the same Rosetta Chrome, so it is superseded.

To re-measure: start the harnesses from an arm64 node (or pass `--chrome` an
arm64 launcher; `test:cem:perf` defaults to the x64-only Chrome for Testing in
`~/.cache/puppeteer`), with `uptime` under 2.5, and on the Android phone
(`tools/smoke/cem-device-probe.js --goto
"https://localhost/isometric.html?name=Probe&action=new&level=christmas&perf=1"`).

## 2026-10-05 (glow layers) - additive glows gathered out of the props (BASELINE going forward)

The cemetery ran at 10-14 fps in desktop Chrome on this Mac (Intel UHD 630,
WebGL through ANGLE/Metal), at any canvas size, with the main thread 95% idle:
the cost was on the GPU side and fixed per frame. Hiding the camera gave 51
fps, turning the 24-26 additive glows to normal blending 52, hiding them 60.
They were scattered among the props (lantern heads and pumpkin candles in the
lights layer between the flames, monster glows hopping through the depth
bands, door spills among the puddles), so the frame changed blend mode 40-odd
times, each change a batch flush and a Metal pipeline change. Measured with a
GPU-backed headless Chrome (`--enable-gpu --use-angle=metal`, 1440x900 at
DPR 2, script kept outside the repo) and `npm run test:cem:perf`.

Changes: additive light lives in two layers of its own (`floorGlowLayer` on
the floor, `glowLayer` over everything); the lantern-head halos are baked into
the ground chunks; a crypt's door light sits in the crypt's band just over its
sprite (it used to sit in the lights layer and wash over whoever stood at the
door). `test:cem:perf` now prints `blendSwitchesPerFrame` and `doorLightUnder`
and fails over 12 switches or when the door light is drawn over Mr Owl.

| figure | now | before |
|---|---|---|
| fps, GPU headless 1440x900 DPR 2 (idle / walking / walking in rain) | 60 / 60 / 60 | 11 / 10 / 10 |
| draw calls, same run (`?perf=1`) | 5-7 | 35-50 |
| blend-mode switches a frame (`test:cem:perf`) | 8.8 | 43.6 |
| draw calls (`test:cem:perf`, SwiftShader) | 20 | 77 |
| unit suite | 518/518 | 518/518 |
| `npm run test:cem` | pass | pass |

Also in this pass: the chunk pool no longer hands an on-screen chunk's
texture to another. With more chunks near the view than the pool's 28 (a
1920x1080 window, depending on the level) it used to, every frame, and the
chunks took turns being black: 3600-4750 bakes in a 16 s walk instead of
about 200. Chunks are now wanted nearest the view's middle first, the pool
grows to the on-screen count when that is more, and `test:cem:perf` cuts the
pool to 6 and counts frames with an on-screen chunk left black (old logic at
12: 23 of 27 frames; now 0).

`npm run test:cem:reveal` is flaky on both (a monster fading in over 2-3
frames counts as a pop; the old code failed 3 runs of 4, the new 1 of 4).

## 2026-09-21 (cemetery pass) - phone-minded cemetery optimisation (superseded by the glow-layer pass above)

Same machine and Chrome as below. This pass came out of a phone-viewport
probe (390x844, DPR 3, 4x CPU throttle, headed Chrome with a real GPU, script
kept outside the repo): the frame itself was fine (6-8 ms of game.step at 4x
throttle, 54-60 rAF/s) but the cemetery held 130 MB of GPU textures, downloaded
8 MB to boot, froze 320 ms on the first footstep, and walked the whole 3120-tile
grid on every tile step.

Changes: the six small monster kinds' map sheets are shrunk to what the map
draws (`tools/monsters3d/shrink_iso_sheets.py`, run by `render_all.sh`; the
spider went from 1912x2880 to 656x975); the boot loads a monster's painted
cutout only when it has no sheet (2 MB less), builds only the dozen shared
textures the cemetery uses, registers the stand-in props without painting them,
and skips the night sheet while the fog is off; `SFX.warm()` builds the
AudioContext behind the loading veil; the model's `visChanged` list lets the
scene refresh only the tiles that changed and leaves chunk bakes to the
per-frame budget; the lantern floor pools (baked into the chunks) no longer
leave 50 tweens on destroyed images; sprites and glows that are culled or
unlit have their animation and tween paused (`CemWorld.setActive`); the chunk
pool is capped at 28 render textures (80 MB) instead of 48.

| figure | now | the baseline below |
|---|---|---|
| GPU textures at scene ready (`textureMB`) | 71.6 MB | 130.1 MB |
| of which the 12 map sheets (decoded) | 60.5 MB | 114 MB |
| `assets/proto/iso/monsters/` on disk | 2.3 MB | 3.1 MB |
| cemetery boot download (`bootMB`, `bootRequests`) | 5.56 MB, 128 req | 8.03 MB, 141 req |
| tweens alive after the walk | 77-78 | 133-139 |
| sprite animations playing / of those hidden | 19-22 / 0 | 64-70 / 37-50 |
| first footstep (AudioContext built in-frame, headed) | 0.3 ms | 327 ms |
| `refreshVisibility` per tile step (phone x4, headed) | tiles that changed only, no forced bakes | 13 ms |
| unit suite | 436/436 | 433/433 |
| `npm run test:cem` | pass | pass |

`test:cem:perf` now prints `textureMB`, `tweens`, `animsPlaying`,
`animsPlayingHidden`, `bootMB` and `bootRequests`, and fails when more than 4
sprites animate while hidden or textures pass 100 MB. Draw calls, visible
sprites and logic time are unchanged (29-37, 148-165, 0.03 ms).

Not done, still worth it on a phone: the six big kinds' sheets are still
6-10 MB each (120 frames at 100x135); Phaser's 1.45 MB parse (1.3 s at 4x
throttle); the music buffer (117 s mono decoded = 20.6 MB).

## 2026-09-21 (rain) - cemetery rain, puddles and reflections experiment (measured against the card pass below, before the cemetery pass above)

Same machine and Chrome as the baseline below, run from the experiment's
worktree. The rain adds one particle emitter (screen space, one texture), up
to 80 puddle images on the floor layer, each with its own 112x56 canvas
texture holding the CPU-composited reflection of what stands around it,
plus a pool of up to 20 rings and 24 drops. Measured with
`npm run test:cem:rain` (an endless shower so every puddle is full and the
streaks are at full strength; single runs, headless SwiftShader, which runs
at 5-8 fps so every frame is a live-reflection tick) and `npm run test:cem:perf`.

| figure | with rain | baseline |
|---|---|---|
| one reflection bake (props + movers, clip, tint, compose, upload) | 0.29-0.34 ms | - |
| `updateRain` per frame, walking through puddles, bakes included | 0.64 ms (headless: every frame is a live tick; at 60 fps the same bakes spread over 5 frames, about 0.15 ms) | - |
| emitter `preUpdate` per frame (130-220 streaks alive) | 0.09-0.15 ms | - |
| logic ms/frame (`tickMsPerFrame`) | 0.027 | 0.029 |
| draw calls | 35-41 (each puddle in view is its own texture) | 31 (27-33) |
| visible sprites (streaks not counted: the emitter is one object) | 164 | 160 |
| top-level objects | 45 | 44 |
| props in depth bands | 644 | 644 |
| unit suite | 450/450 | 433/433 |

The extra draw calls are the streak batch and the per-puddle textures: a
puddle in view breaks the sprite batch once. An atlas of puddle slots would
recover them at the price of uploading the whole atlas on every live bake.

## 2026-09-21 (later) - after the card and asset optimisation pass (superseded by the cemetery pass above)

Same machine and Chrome as the section below. Changes in this pass: the card
animation loop is stopped when a card is put away (`MonsterStage.release`);
the cutout is only fetched when there is no sheet; the idle loop writes the
style only when the frame changes; card sheets keep one idle frame for the
facings the turn-around passes through (48 -> 28 frames); the treasure and
victory pictures load when their screen opens; the isometric palette is a
constant instead of a 682 KB download; the 40 illustrations are JPEG
(31.0 MB -> 3.5 MB).

| figure | now | the baseline below |
|---|---|---|
| 3D loops after a card is put away | 1.00 (`test:fp:perf` now checks it) | 1.85-2.00 |
| cemetery boot network | 8.53 MB, 140 req | 11.40 MB, 144 req |
| cemetery ready | 1521 ms | 1773 ms |
| card, first goblin fight | 416 KB | 620 KB |
| card, first dragon fight | 846 KB | 1522 KB |
| card, first zombie fight | 215 KB | - |
| `assets/proto/card/` | 12.3 MB (36 sheets, 28 frames each) | 16.5 MB (48 frames) |
| illustrations `assets/*.jpg` | 3.4 MB (40 files) | 31.0 MB as PNG |
| `www/` total | 67 MB | 97.1 MB |
| debug APK, clean build | 63.5 MB (63,452,035 B) | 98.0 MB |
| unit suite | 433/433 | 426/426 |

Cemetery boot and card figures: median of runs 2-4 (boot) and a single cold
load (cards), same method as below, script kept outside the repo. The JS heap
was also read (14.3 MB at scene ready) but at a different moment from the
figure below, so the two are not compared.

**Build note**: `./gradlew assembleDebug` packages incrementally and leaves
the space of replaced files inside the APK: the incremental build of this
tree was still 98.0 MB with 74 MB of content. Measure (and ship) a
`./gradlew clean assembleDebug`.

## 2026-09-21 - halloween-cemetery working tree (superseded by the section above)

Two states were measured side by side on the same machine, in the same
session:

- **WT** - the working tree on `halloween-cemetery` at `db7a63c` plus
  uncommitted changes (tree dirty: 36 GLB monster models + treasure in the 3D
  view, card sprite sheets in `assets/proto/card/`, painted backdrops in
  `assets/proto/backdrops/`, MonsterStage rewrite, cemetery wanderer mix,
  clown and will-o'-the-wisp map sheets). **This is the baseline.**
- **HEAD** - commit `db7a63c` checked out clean in a temporary worktree
  (`git worktree add /tmp/ko-head HEAD`, `node_modules` symlinked in), for
  comparison only.

Machine: MacBook Pro, Intel Core i7-8850H 2.6 GHz, 6 cores / 12 threads,
16 GB, macOS 15.8 (24H23), Node 24.14.1, Python 3.8.10, Chrome for Testing
145.0.7632.46 (puppeteer cache), headless, SwiftShader (no GPU).

Method: every harness was run 4 times per tree; the first run pays for a cold
page load and is discarded; the table gives the median of runs 2-4 with the
range in brackets. The cemetery level is generated from a fresh seed on every
load, so its counts move between runs by level shape alone.

**Headless frame rate is noise** (SwiftShader, throttled). It is recorded, not
tracked.

### Cemetery scene - `npm run test:cem:perf`

| Metric | WT (baseline) | HEAD db7a63c |
|---|---|---|
| logic ms/frame (`tickMsPerFrame`) | 0.029 (0.028-0.039) | 0.024 (0.023-0.039) |
| draw calls | 31 (27-33) | 33 (31-37) |
| visible sprites | 160 (144-173) | 152 (145-162) |
| chunk pool (live/pool) | 17/17 (17-18) | 18/18 (17-18) |
| chunk bakes over the route | 44 (33-51) | 33 (31-33) |
| cells visible / total | 34/209 | 31/207 |
| top-level objects | 44 (44-44) | 44 (44-44) |
| props in depth bands | 644 (623-645) | 638 (637-644) |
| generation ms | 90 (50-108) | 82 (49-107) |
| monsters | 21 | 21 |
| tiles seen | 1492 (1446-1576) | 1502 (1470-1572) |
| fps (noise) | 12 (10-13) | 8 (8-10) |

Chunk bakes vary more than 10% within each tree: they follow the headless
frame count (each frame bakes the chunks dirtied since the last), not the code.
A second set of 3+3 runs (below) had them the other way round (WT 45, HEAD
52). Treat bakes as watch-only unless they move far outside 31-52.

### Cemetery load (throwaway probe, see Reproduce)

| Metric | WT (baseline) | HEAD db7a63c |
|---|---|---|
| goto -> scene ready, ms | 1773 (1689-2187) | 1629 (1612-1646) |
| JS heap at ready, MB | 11.9 (11.7-13.5) | 11.4 (10.3-11.8) |
| network bytes / requests to ready (blob: excluded) | 11.40 MB / 144 | 11.08 MB / 138 |
| chunk bakes (second set) | 45 (44-52) | 52 (51-52) |

The +0.32 MB / +6 requests are the clown and will-o'-the-wisp map sheets
(+0.38 MB) less the smaller re-rendered sheets.

### 3D view - `npm run test:fp:perf`

| Metric | WT (baseline) | HEAD db7a63c |
|---|---|---|
| animation-frame callbacks per frame, at rest | 1.00 (4/4 runs) | 1.00 (4/4 runs) |
| after 20 walked steps | 1.00 (4/4 runs) | 1.00 (4/4 runs) |
| harness wall time, s | 20.8 (20.0-20.9) | 22.9 (19.9-23.1) |
| page boot to game in progress, ms | 1082 (998-1163) | 1134 (928-1156) |
| boot network | 77 req, 5.97 MB | 77 req, 5.95 MB |
| frame at rest (calls / triangles) | 31 / 35,321 | 31 / 35,321 |
| one monster in the chamber | +2 calls, +9,002 tris (model) | +3 calls, +6 tris (billboard) for the 28 kinds that had no model |
| load one monster (troll, dragon, lich ...) | 14-15 ms GLB | 7 ms billboard |
| rAF callbacks per frame after one card was shown and the quiz hidden | 1.85-2.00 (goblin x3, troll, skeleton) | 1.58 (skeleton), 1.00 (goblin: no sheet) |

The last row is not covered by `test:fp:perf` (it walks without fighting).

### Encounter card (throwaway probe, 3D page, renderer stopped, cache off)

Bytes fetched the first time each monster's card is shown:

| Monster | WT (baseline) | HEAD db7a63c |
|---|---|---|
| goblin | 607-638 KB | 162 KB |
| skeleton | 682-695 KB | 289 KB |
| troll | 1132-1146 KB | 285 KB |
| dragon | 1522 KB | 299 KB |
| grim_reaper | 562-583 KB | 243 KB |
| clown | 653-691 KB | 284 KB |
| will_o_wisp | 362-377 KB | 71 KB |
| treasure | 439-469 KB | 228 KB |
| median of the 8 | 640 KB | 264 KB |

Time from `MonsterStage.show` to the figure placed: 10-46 ms in both trees on
localhost (noise at this scale). Decode of the sheet (`createImageBitmap`,
median of 5, 2 runs): card dragon 46 ms, card goblin 27 ms, card skeleton
23 ms, card grim_reaper 17 ms, map skeleton 10 ms, map grim_reaper 9 ms,
backdrop jpg 4 ms.

Texture memory (decoded RGBA = w x h x 4) of the 36 card sheets: 765 MB in
total, median 20.8 MB per sheet, largest `dragon.png` 4232x2346 = 39.7 MB
(1.18 MB PNG), `spider.png` 33.1 MB, `wolf.png` 31.0 MB. The 12 map sheets
have a median of 8.4 MB, the largest 22.0 MB. One card sheet is decoded per
fight.

### Flows and suites

| Metric | WT (baseline) | HEAD db7a63c |
|---|---|---|
| `npm run test:cem` (whole level) | pass, 57 s (55-60), 36 checks | pass, 57 s (57-58), 35 checks |
| `node tests/run-tests.js` | 426/426, 39.6 s (30.4-40.8) | 414/414, 33.8 s (33.1-35.0) |

The unit suite failed once in 9 WT runs (1 test, not reproduced in 5 reruns);
`monster-stage.js` was being edited at the time.

### Payload

| Item | WT (baseline) | HEAD db7a63c |
|---|---|---|
| `www/` total (files) | 97.1 MB | 72.4 MB |
| `assets/proto/card/` | 16.5 MB (36 sheets) | - |
| `assets/proto/fp/monsters/` | 13.4 MB (37 GLB, 9k tris, 512 px jpg each) | 5.3 MB (9 GLB) |
| `assets/proto/backdrops/` | 2.15 MB (26 jpg) | - (38 `*_bg.jpg` plates) |
| `assets/proto/iso/monsters/` | 2.75 MB | 2.6 MB |
| `assets/proto/monsters/` (cutouts) | 6.8 MB | 8.8 MB (incl. plates) |
| `assets/*.png` illustrations | 31.0 MB (40 files) | same |
| `android/.../app-debug.apk` | 98.0 MB (98,013,151 B, built 09:24 from WT) | not built; ~74.7 MB estimated |
| largest single mid-play download | `card/dragon.png` 1.18 MB | `fp/monsters/giant_rat.glb` 0.42 MB |

### Reproduce

```bash
npm run test:cem:perf        # x4, drop the first
npm run test:fp:perf         # x4
npm run test:cem             # x3
time node tests/run-tests.js # x4
du -sh www www/assets/proto/{card,fp/monsters,backdrops,iso/monsters,monsters}
ls -l android/app/build/outputs/apk/debug/app-debug.apk
unzip -l android/app/build/outputs/apk/debug/app-debug.apk   # what is inside
```

HEAD comparison: `git worktree add /tmp/ko-head HEAD && ln -s $PWD/node_modules
/tmp/ko-head/node_modules`, run the same commands from `/tmp/ko-head`, then
`git worktree remove --force /tmp/ko-head`.

The load, card, model and render-loop-after-a-fight figures came from
throwaway puppeteer scripts kept outside the repo (same Chrome, same flags as
the repo harnesses):

- *cemetery load*: `cem-perf.js` with `page.metrics().JSHeapUsedSize` at
  scene ready, the time from `goto` to ready, and `requestfinished` byte
  counts excluding `blob:` URLs (Phaser re-reads images through blobs).
- *card*: on `/first-person.html`, `FpRenderer.stop()`, cache off, then
  for each id `MonsterStage.show(<img width 480>, id)`; wait for the actor to
  be placed and the network to go idle; sum the response bytes.
- *model*: time `FpMonsters.load(id)` (WT) or `FpTextures.billboard(id)`
  (HEAD); `FpRenderer.setEntity(currentRoom, ...)` then the median of 10
  `FpRenderer.getRenderInfo()` samples.
- *after a fight*: wrap `requestAnimationFrame` as `fp-perf.js` does, measure
  callbacks per tick for 3 s, `MonsterStage.show(#monster-image, id)`, wait
  1.5 s, `UI.hideQuizModal()`, measure again.
- *decode*: `createImageBitmap(blob)` on each sheet, 5 times, median.
