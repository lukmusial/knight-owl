# Mr Owl's Dungeon Adventure

A Polish language learning game for kids, disguised as an adventure. Mr Owl the Knight walks a haunted Halloween cemetery or a dragon's dungeon, and every monster he meets is beaten with Polish: vocabulary and grammar questions, word-matching boards and sentences built from word tiles. At Christmas he visits Santa's village instead, where nobody is fought: he helps the villagers with his Polish.

Runs in the browser, on Android and on iOS (Capacitor). Three views share the same game, questions and saves: **Isometric** (the main one, with three levels), **3D** and **Classic**.

<p align="center">
  <img src="docs/screenshots/cem-hero.png" alt="The Halloween cemetery at night in the rain: Mr Owl among the graves and lanterns, a lit crypt with the clown guardian, a pumpkin man, full puddles and a lightning strike" width="820">
</p>

**Play the Halloween Cemetery in your browser: https://lukmusial.github.io/knight-owl/**, and **Santa's Christmas Village: https://lukmusial.github.io/knight-owl/christmas/** (both work on phones too; see [Play Online](#play-online)).

## Halloween Cemetery (isometric view)

The featured level. A moonlit graveyard inside a picket fence is generated from a seed: lanes two and three tiles wide wind between graves, dead trees, benches, statues, pumpkins and lamp posts; four small crypts sit one per quarter and the great tomb lies farthest from the gate.

<p align="center">
  <img src="docs/screenshots/cem-01-gate.png" alt="Mr Owl at the cemetery gate by the fence, a lamp post and a bench, the dark grounds beyond" width="200">
  <img src="docs/screenshots/cem-02-explore.png" alt="Mr Owl on a lane by a crypt with its door glowing, the clown guardian at the door, a pumpkin man and a will-o'-the-wisp nearby" width="200">
  <img src="docs/screenshots/cem-03-storm.png" alt="The same lane in the rain, puddles on the path and a lightning strike lighting up the graves" width="200">
</p>

- **Walking.** Mr Owl moves freely: push the thumb-stick in the dock, drag anywhere on the map or use the arrow keys; tapping a lit path sends him there on his own. The camera follows him.
- **The night.** The grounds are dark. A soft light opens around Mr Owl and around each lamp post as he walks, ground he has walked near stays dimly remembered, and nothing pops into view: graves, crypts and monsters fade up out of the dark as he approaches.
- **Weather.** Showers come and go on a seeded schedule. Lightning announces each one, then strikes the lit ground near Mr Owl while it rains, with a flash, a shaking camera and thunder that comes later the farther away the strike is. Puddles fill on the lanes, raindrops ring in them, they mirror the graves, lanterns and monsters standing by them, Mr Owl splashes through them, and they dry out after the rain.
- **Monsters.** Skeletons, ghosts, zombies, lost souls, banshees, the pumpkin man, spiders, bats, rats and will-o'-the-wisps patrol the lanes, each with its own walk (shamble, hover, flap, skitter, scurry), and lunge at Mr Owl when they reach him. They are 3D models rendered in five facings, so they turn the way they walk. A correct answer makes the monster fade, sink or run off and leave its loot; a wrong one sends Mr Owl back to the gate.
- **The skeleton key.** Each small crypt's door light shows what is left to do: gold while its guardian still holds a part of the key, blue once Mr Owl has it. With all four parts the chained door of the great tomb opens and the **Grim Reaper** rises from it. He needs three right answers in a row; beating him plays a defeat scene on the map (a purple blaze, his captured souls drifting off as wisps) and ends the level.
- **Music.** A quiet nocturne after Solveig's Song plays while you explore and a dark carnival waltz during the Reaper fight (`?music=` picks another of eight tracks or `none`).

<p align="center">
  <img src="docs/screenshots/cem-04-quiz.png" alt="Quiz card: the Pumpkin Man on a painted pumpkin patch asks what a Polish word means" width="200">
  <img src="docs/screenshots/cem-07-reaper.png" alt="The Grim Reaper's challenge, the first of three streak dots filled" width="200">
  <img src="docs/screenshots/cem-08-victory.png" alt="Victory screen: Mr Owl banished the Grim Reaper and the cemetery may rest" width="200">
</p>

Videos: [the whole level, gate to Grim Reaper](docs/videos/cemetery-playthrough.mp4) and [the weather in one take](docs/videos/cemetery-weather.mp4) (the night reveal, the storm announcing the rain, puddles filling, lightning over the wet ground); also [the rain](docs/videos/cemetery-rain.mp4), [the storm](docs/videos/cemetery-storm.mp4) and [the night reveal](docs/videos/cemetery-reveal.mp4) alone, and [a phone recording](docs/videos/phone-iso-play.mp4).

## Santa's Christmas Village (isometric view)

Naughty Trixie and her elves have hidden the presents all over Santa's village, and his huskies have run off. Mr Owl, a plush owl in a Santa hat for this level, finds the presents, helps the villagers and brings everything back to Santa. Nobody attacks: every encounter is somebody asking for help.

<p align="center">
  <img src="docs/screenshots/xmas-hero.png" alt="Mr Owl on the dog sleigh pulled by five huskies along a snowy village road at dusk, log cabins and lamp posts around" width="820">
</p>

- **The village.** A blue dusk over a 104x92 tile map generated from a seed: the Christmas tree square near the middle, cottages, Santa's house, the reindeer stable, the elves' snow fort, the polar bears' camp and an icy lake dealt to different sides each game, wide roads with long bends for sledding (a ring round the village and spokes to the square), and a snowy forest all round. Ground Mr Owl has not been near fades into a pale snow haze.
- **Helping.** Penguin tourists (who stroll about until Mr Owl comes near), polar bears, reindeer, elves and the others each have a request. A card asks; **Help** opens a quiz, a matching board or a sentence to build, and a right answer earns a present or a husky. A wrong one only means a short wait before they ask again.
- **Presents and huskies.** 15 presents: five hidden near the roads (walk over one to pick it up), ten given as thanks; 12 are needed. Five huskies, of which Santa needs four: one is stuck on the icy lake tugging a present out of the ice (each right answer pulls it a notch, a wrong one lets it slip back), one is lost in the forest at the end of a trail of paw prints, one is won in the snowball fight, and the bears and the reindeer stable give one each.
- **Finding the way.** The bar at the bottom says where Mr Owl is and points at the nearest present or husky still wanted, and how far it is; with enough of both, it points at Santa's door. The map marks every present and husky, faint where he has not been yet.
- **The sleigh.** With the first husky a sleigh waits in the square. Mr Owl gets on and off with a button and steers the lead dog; the team follows its line, runs faster with every husky and faster still on the roads, and never goes on the ice or between close trees.
- **Snow and ice.** Mr Owl, the sleigh and the dogs leave tracks, and snow falls most of the time and slowly fills them in. On the lake he skates: long glides and soft bumps off the banks.
- **Forest animals.** Foxes, squirrels, robins, crows and jays live near the roads, each with its own prints in the snow. Come too close and they go: a fox stops, looks and runs, a squirrel dives under a spruce, birds fly up to the treetops.
- **The snowball fight.** The elves in their little snow castle (walls, four towers with red flags) take on Mr Owl: each question's answer decides whether his snowball hits; five snowballs and three hearts, a heart left after the fifth wins.
- **The duel.** With four huskies and 12 presents Santa's door opens, and Trixie jumps out with a candy cane. Three right answers in a row drive her back along the icy log, to a sleigh-ride gallop of its own; a wrong one sends both back to the middle. Then Santa thanks Mr Owl and the level ends.

<p align="center">
  <img src="docs/screenshots/xmas-01-request.png" alt="Request card: Pola the Penguin asks Mr Owl to help write captions for her photos, with Help and Not now buttons" width="160">
  <img src="docs/screenshots/xmas-02-lake.png" alt="Mr Owl skating on the frozen lake towards a husky tugging a present out of the ice" width="160">
  <img src="docs/screenshots/xmas-03-snowball.png" alt="Snowball fight at the elves' ice fort: hearts and snowballs at the top, the question and four answers in a bar below" width="160">
  <img src="docs/screenshots/xmas-04-duel.png" alt="Candy-cane duel with Trixie on the steps of Santa's house, three streak marks at the top, the question below" width="160">
  <img src="docs/screenshots/xmas-05-victory.png" alt="Victory screen: Santa, the polar bear, the reindeer and the huskies in Santa's house, and the presents found" width="160">
</p>

The level is the third card of the isometric page's level picker, and has its own start page on the web. Its art (Kenney's Holiday Kit, Quaternius's husky and fox, the villagers and fight screens generated for the game, the forest animals from the sibling game *Chislehurst Bears*) and how each piece was chosen are recorded in [docs/christmas-assets.md](docs/christmas-assets.md).

## Encounters

Every encounter opens a card with the monster standing on a painted room (picked for the level and the kind of monster). The character is an animated sprite sheet: it turns round to meet the player, squares up before a reaction, lunges at a wrong answer, and turns and walks away when beaten. After each answer the result card reads the Polish word or the whole sentence aloud.

<p align="center">
  <img src="docs/screenshots/cem-05-sentence.png" alt="Sentence builder: a ghost asks for 'The pumpkin is orange.' in Polish, 'Dynia jest' placed, word tiles below" width="200">
  <img src="docs/screenshots/cem-06-matching.png" alt="Matching board: a giant spider at a crypt door, English and Polish words to pair" width="200">
</p>

- **Quiz**: a Polish vocabulary or grammar question with four answers, at three difficulty levels.
- **Matching board**: pair English and Polish words (or pronouns and their forms).
- **Sentence builder**: build the Polish sentence for an English prompt from word tiles, tapping or dragging them into place. Wrong forms and look-alike words (*lasem* / *lisem*) are among the tiles. Every accepted word order counts, and a near miss marks the faulty tiles and allows one fix-up.
- **Bosses** (the Grim Reaper and the dragon) need three correct answers in a row; a wrong one resets the streak and pushes Mr Owl back.

## The Dungeon

The second level, playable in all three views: a procedurally generated maze of chambers with fog of war, monsters getting harder the deeper you go, treasure, and the dragon on its hoard in the deepest chamber.

**Isometric view**: torch-lit chambers dressed with banners, water and lava pools, mushrooms, statues and cave-ins; a chamber's monster or treasure only shows once Mr Owl enters it. Tap a neighbouring room and he walks there.

<p align="center">
  <img src="docs/screenshots/iso-01-dungeon.png" alt="The isometric dungeon entrance, torch-lit, Mr Owl and the next chamber in the dark" width="200">
  <img src="docs/screenshots/iso-02-chamber.png" alt="Mr Owl in a corridor next to a lit chamber where a mimic waits" width="200">
  <img src="docs/screenshots/iso-03-quiz.png" alt="Dungeon quiz: the dungeon wolf in a mossy cave asks what a Polish word means" width="200">
</p>

**3D view** (three.js): Eye-of-the-Beholder style stone chambers with vaulted ceilings, arched passages, lava rivers and wall torches that cast real shadows, seen over Mr Owl's shoulder or in first person (the **1P/3P** button). Mr Owl and every monster are rigged or animated 3D models: they breathe, hover or sway, recoil from a correct answer and lunge at a wrong one.

<p align="center">
  <img src="docs/screenshots/3d-01-corridor.png" alt="3D view over Mr Owl's shoulder, looking down an arched passage from the entrance" width="200">
  <img src="docs/screenshots/3d-02-monster.png" alt="3D view: a giant snake rears up in a monster chamber in front of Mr Owl" width="200">
  <img src="docs/screenshots/3d-03-quiz.png" alt="3D view quiz: the giant snake asks what a Polish word means" width="200">
</p>

**Classic view**: the original page, with each room's painting, an SVG map of the dungeon and compass navigation. Its launch screen is where you pick the view; saves are shared, so a run started in one view can be continued in another (a cemetery run always continues in the isometric view).

<p align="center">
  <img src="docs/screenshots/classic-01-launch.png" alt="Launch screen: the Classic / Isometric / 3D view choice, the name field and the New Adventure button" width="200">
  <img src="docs/screenshots/classic-02-room.png" alt="Classic page: a corridor room with its painting, the dungeon map and the room description" width="200">
</p>

Dragon runs on video: [isometric](docs/videos/iso-dragon.mp4), [3D](docs/videos/3d-dragon.mp4), [classic](docs/videos/classic-dragon.mp4); also [a minute of exploring in 3D](docs/videos/3d-explore.mp4) and 45-second clips with sound of the [3D](docs/videos/3d-play.mp4) and [isometric](docs/videos/iso-play.mp4) views.

## Sound, Effects and Phones

Sound effects are synthesized with Web Audio (plus Kenney's CC0 footsteps and clicks in the isometric view), with answer and monster animations and haptic feedback on phones. Polish words are spoken by the Web Speech API in the browser and by native text-to-speech in the apps. The speaker button mutes sound and music, and animations respect the system "reduce motion" setting. Every screen is built for phones: the game fills the screen and a stone-and-gold HUD (portrait and stats, framed minimap, room ribbon, control dock) floats above it; the apps pause the game, music and speech when sent to the background.

## Play Online

Two levels are published on GitHub Pages as games of their own, each the isometric view and one level only: the Halloween Cemetery at **https://lukmusial.github.io/knight-owl/** and Santa's Christmas Village at **https://lukmusial.github.io/knight-owl/christmas/**. Each opens on a start page where you type your name and start a new adventure or continue one, and the two start pages link to each other; progress is saved in the browser as you play. **Add to Home Screen** on a start page installs that level as an app (on iPhone and iPad the button explains the Share menu), and after the first visit has saved the game (the start page says when) it plays offline.

<p align="center">
  <img src="docs/screenshots/halloween-start.png" alt="The Halloween Cemetery start page: title, a view of the cemetery, name field, New and Continue buttons" width="600">
</p>

The site is built from `www/` by `tools/pages/build.js` and deployed by `.github/workflows/pages.yml` on every push to `main` that touches `www/` (the repository's Pages source is set to *GitHub Actions*). Each level's site leaves out what only the 3D and classic views and the other level use (36 MB for the cemetery, 11 MB for the village), serves its own start page (`www/halloween.html`, `www/christmas.html`) and locks the isometric page to its level, so neither the level picker nor the dungeon can be reached. Each is also an installable web app: a manifest, icons (`tools/pages/icons/`, `tools/pages/icons-christmas/`) and a service worker (`tools/pages/sw.js`) that saves every file of its site on the first visit, listed with content hashes so a new deploy downloads only what changed. The two workers keep separate caches, and the cemetery's leaves the village's folder to the village's own.

```bash
npm run pages:build   # writes dist/pages/
npm run pages:serve   # builds and serves it on http://localhost:8090
npm run test:pages    # builds it, plays both levels through in headless Chrome (failing on any missing file),
                      # then checks each installs, saves itself and plays with the network off
```

## Getting Started

### Browser

The isometric and 3D views need an http server (canvas image processing is blocked on `file://`):

```bash
npm run proto        # serves www/ on http://localhost:8080
```

Then open http://localhost:8080/ for the launch screen (pick a view, then New Adventure), or go straight to http://localhost:8080/isometric.html?level=cemetery or /first-person.html. No build step is needed: the game is vanilla JavaScript. The engine bundles (three.js, Phaser 3) are vendored into `www/js/lib/`; rebuild them with `npm run vendor`.

### Android

Requires Java 17+:

```bash
export JAVA_HOME=/usr/local/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home
npm run android:run
```

### iOS (macOS only)

```bash
npm run ios:run
```

## Running Tests

```bash
npm test
```

600+ unit tests in node: cemetery, village and dungeon generation, the night reveal, rain and storm schedules, snow and tracks, the sleigh, the village fights and animals, combat, question, matching and sentence logic, save/load and more. Headless Chrome checks (they need Google Chrome; `puppeteer-core`) play the real pages:

| Command | What it checks |
|---------|----------------|
| `npm run test:cem` | Plays the whole cemetery: walking, losing, a guardian, the key, the Reaper, victory, continuing a save |
| `npm run test:pages` | The same on the GitHub Pages build, plus the start pages, the level locks, the village's helping and both sites offline |
| `npm run test:xmas:help` / `:fights` / `:sleigh` | Santa's village: the letter, helping with each kind of challenge, presents, the lake husky, the locked door; the snowball fight, the duel and Santa; driving the sleigh |
| `npm run test:xmas:snow` / `:zoom` / `:animals` | Tracks and snowfall, skating; pinch zoom in the village and on the big map; each forest animal is seen and goes when Mr Owl comes close |
| `npm run test:xmas:perf` | The village's boot step by step, and the cost of each part of a frame on a walk and a sleigh ride |
| `npm run test:cem:perf` | Frame time, draw calls, texture memory and the ground chunk pool on a long walk |
| `npm run test:cem:reveal` / `:defeat` / `:rain` / `:storm` | Nothing pops out of the dark; beaten monsters never reappear; puddles, mirrors and splashes; lightning cost and pausing |
| `npm run test:card` / `test:sentence` | Encounter card rooms and animations; the sentence builder with mouse and touch |
| `npm run test:fp:perf` | The 3D view keeps a single render loop |
| `npm run shots:readme` | Retakes every screenshot in this README |

`npm run record:cem`, `record:cem:weather`, `record:iso`, `record:fp` and the other `record:*` scripts make the videos above. Performance numbers and how to re-measure them are in [docs/performance-baseline.md](docs/performance-baseline.md).

## How It Was Made

- **Mr Owl and the monsters** were generated from their illustrations as 3D models with Microsoft TRELLIS, rigged and animated in Blender (`tools/owl3d/`, `tools/monsters3d/`), and rendered as sprite sheets for the isometric view and the encounter cards. The illustrations and painted card rooms come from FLUX.1-schnell (`tools/art/`).
- **The cemetery props** are Kenney's Graveyard and Nature kits rendered in Blender at the isometric 2:1 angle (`tools/iso/render_kit.py`); the ground and webs are painted procedurally.
- **The music** was generated with ACE-Step (Apache-2.0) via `tools/music/generate_loop.py`; see [docs/music-generation.md](docs/music-generation.md).
- **The 3D view** uses stylised CC0 stone, brick, wood and lava textures from 3dtextures.me (credits in `www/assets/proto/fp/LICENSE.md`).

## Third-party Assets

| Asset | Author / licence | Used for |
|-------|------------------|----------|
| [Graveyard Kit](https://kenney.nl/assets/graveyard-kit), [Nature Kit](https://kenney.nl/assets/nature-kit) | Kenney, CC0 | Gravestones, crypts, lamp posts, pumpkins, benches, fence and gate, trees of the cemetery (`www/assets/proto/iso/cemetery/`) |
| [Isometric Miniature Dungeon](https://kenney.nl/assets/isometric-miniature-dungeon) | Kenney, CC0 | Floors, walls, archways, chests and props of the isometric dungeon (`www/assets/proto/iso/kenney/`) |
| [RPG Audio](https://kenney.nl/assets/rpg-audio) | Kenney, CC0 | Footsteps, clicks, doors, coins and hits in the isometric view (`www/assets/audio/kenney/`) |
| [RPG GUI construction kit v1.0](https://opengameart.org/content/rpg-gui-construction-kit-v10) | Lamoot, CC-BY 3.0 | Wooden panels, frames, bars and buttons of the HUD and cards (`www/assets/proto/ui/rpggui/`; credited on the launch screens) |
| [Holiday Kit 2.0](https://kenney.nl/assets/holiday-kit) | Kenney, CC0 | Cabins, spruces, lanterns, presents, snowmen and fort of Santa's village (`www/assets/proto/iso/christmas/`) |
| [Fox](https://poly.pizza/m/Bc97C66HKi) and [husky](https://poly.pizza/m/wcWiuEqwzq) | Quaternius, CC0 | The fox of the snowy forest and Mr Owl's sled dogs |
| [SQUIRREL](https://poly.pizza/m/1-x1WzixbjR) | Danni Bittman, CC-BY 3.0 | The squirrels, rigged and animated for the game (credited on the launch screen) |
| [Animated Bird, Pigeon](https://sketchfab.com/3d-models/797d27b68af3453e865149435df6aa30) | dudecon, CC-BY 4.0 | Robin, crow and jay, reshaped and recoloured (credited on the launch screen) |
| Textures from [3dtextures.me](https://3dtextures.me) | CC0 | Stone, brick, flagstone, wood and lava in the 3D view (`www/assets/proto/fp/`) |

Licence texts ship next to the files. The start-screen theme's provenance is in `www/assets/music/README.md`.

## Project Structure

```
www/               Game source (HTML, CSS, vanilla JS)
├── index.html     Launch screen and the classic view
├── isometric.html The isometric view (the cemetery and the dungeon)
├── first-person.html The 3D view
├── halloween.html Start page of the stand-alone Halloween Cemetery site
├── js/modules/    Core game logic (dungeon, combat, questions, sentences, player, UI, sfx, ...)
├── js/proto/      Isometric (iso-*, cem-*) and 3D (fp-*) view modules (the folder name is historical)
├── js/lib/        Vendored libraries (maze generator, three.js, Phaser)
├── js/adapters/   Platform abstraction (storage, audio, input)
├── js/data/       Polish vocabulary, grammar, matching and sentence banks, monsters
└── assets/        Art, sprite sheets, 3D models, music and sounds
tools/             Asset pipelines (3D, art, music), headless checks, the Pages build
android/, ios/     Capacitor projects
tests/             Unit and E2E test suites
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for a technical overview and [CLAUDE.md](CLAUDE.md) for the details of each module.

## License

MIT
