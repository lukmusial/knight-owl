# Music

`start-theme.mp3` — launch-screen theme, 27 s seamless loop, mono 112 kbps.

Generated locally with Meta MusicGen (`facebook/musicgen-small`, prompt-based;
prompt: "Epic warm orchestral fantasy adventure theme, heroic trumpet fanfare,
soaring strings, french horns, timpani, medieval exploration, sense of wonder,
playful, cinematic, 110 bpm, D major, no vocals"), then loop-crossfaded and
loudness-normalised with ffmpeg.

**Licence caveat:** the MusicGen weights are CC-BY-NC 4.0, so this file is a
placeholder for development only. Before a commercial release regenerate the
theme with a service whose terms allow it (see docs/music-generation.md for the
comparison, prompts and the ffmpeg loop recipe) and replace this file.

## Cemetery loops (candidates)

Six 27-40 s seamless loops for the Halloween cemetery, mono 96 kbps, made with
`tools/music/generate_loop.py` (prompts live in that script, provenance in
`tools/music/out/<name>.json`):

| File | Mood |
|---|---|
| `cemetery-gothic.mp3` | pipe organ, music box, tolling bell |
| `cemetery-quirky.mp3` | haunted-carnival waltz, pizzicato, bassoon |
| `cemetery-ominous.mp3` | low drone, sparse bell, timpani heartbeat |
| `cemetery-carousel.mp3` | detuned calliope waltz, glockenspiel |
| `cemetery-shanty.mp3` | skeleton sea shanty, fiddle, bones percussion |
| `cemetery-lullaby.mp3` | wordless choir, celesta and harp |

The isometric page plays `cemetery-ominous` by default;
`?music=gothic|quirky|ominous|carousel|shanty|lullaby|none` switches and the
choice is remembered. Pick one for release and delete the rest.

All six were generated with **ACE-Step** (`ACE-Step/ACE-Step` on Hugging Face,
Apache-2.0 model and code, instrumental via the `[inst]` tag). Unlike the
MusicGen start theme there is no non-commercial clause on these files.
`generate_loop.py` falls back to DiffRhythm (Apache-2.0), Stable Audio Open
(Community License) and finally a local MusicGen (CC-BY-NC, development only).

## Christmas village loop

`christmas-sleighbells.mp3`: a 57 s seamless loop in mono at 96 kbps, made the
same way as the cemetery loops: a 3 s crossfade, then `loudnorm=I=-20`. It was
generated on this Mac with **ACE-Step 1.5** (MIT; the turbo model with the 1.7B planner), seed 21, from the
prompt "Cheerful gentle winter village music for a children's game, soft
sleigh bells, celesta and glockenspiel melody, pizzicato strings, warm
clarinet, 92 bpm, major key, cosy and playful, original melody, background
music, instrumental, loopable, no vocals". It was picked from four samples.
The village plays it by default; `?music=none` switches it off, and the
choice is remembered in `mrowl_xmas_music`. Only the Christmas site carries it
(`VILLAGE_ONLY` in `tools/pages/build.js`).

`christmas-duel.mp3`: the candy-cane duel with Trixie (`DUEL_TRACK` in
`xmas-main.js`, back to the village loop when the duel ends or is left). A 57 s
loop made the same way from a 60 s clip generated with **Stable Audio** on the
`stabilityai/stable-audio-3` Hugging Face Space (Stability AI's licence terms
apply), from the prompt "Cheerful orchestral sleigh ride, sleigh bells,
pizzicato strings, flutes and horns, galloping, bright, adventurous, children's
game, instrumental". It was picked on 2026-12-15 from eight samples (four
ACE-Step, four Stable Audio).
