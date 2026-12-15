/**
 * XmasFolk
 * Who and what XmasQuest put into the village, drawn in its scene: the
 * characters turning to look at Mr Owl with a bubble over their heads, the
 * presents tucked away in the snow with an elf's footprints leading to some,
 * the husky tugging at the one in the ice, the lost one and its paw prints.
 * Huskies once won run off to the sleigh (XmasTeam). Everything stands on a tile and comes out of the haze with it
 * (VillageScene.applyTile); nothing here decides anything.
 *
 * Usage (from VillageScene.create): folk = XmasFolk.attach(scene); folk.update()
 * each frame; folk.refresh() when somebody's state changed.
 */

var XmasFolk = (function() {
  var DIR = 'assets/proto/iso/villagers/';
  // height on the map in px; Mr Owl is 128 with his hat
  var MAP_H = { polar_bear: 150, penguin: 100, reindeer: 165, village_elf: 104, husky: 92, trixie: 122 };
  var CLIP_FPS = { idle: 5, walk: 11, cheer: 11, tug: 7, run: 14 };
  var LOOK = 5;                    // they turn to Mr Owl when he is this near (tiles)
  var LOOK_EVERY_MS = 160;         // and no faster than this
  var PRESENT_SCALE = 0.62;
  var BURIED = 0.72;               // how much of a hidden present shows above the snow
  var ELF_FOOT = { frame: 'foot_', scale: 0.62, alpha: 0.8, stride: 0.34, side: 0.1 };
  var PAW = { frame: 'paw_', scale: 0.95, alpha: 0.95, stride: 0.3, side: 0.09 };
  var TUG_SHOWS = [0.42, 0.6, 0.8, 1];   // how much of the present is out of the ice after 0..3 pulls
  var ROPE_PIECES = 4;            // the ribbon from the present to the husky's mouth
  var ROPE_SAG = 14;              // px it hangs down in the middle, before any pull
  var HEAVE_MS = 640;             // one heave of the husky, and as long easing back
  var HEAVE_LIFT = 0.06;          // of the present's height that a heave draws it up
  var WADDLE = { hz: 2.4, tilt: 0.11, hop: 3 };   // a strolling penguin rocks from foot to foot (it has no walk clip)
  var FADE_S = 0.35;              // a stroller comes out of the haze, or goes into it, in this time

  function sheetKey(kind) {
    return 'folk_' + kind;
  }

  function load(scene) {
    Object.keys(MAP_H).forEach(function(kind) {
      scene.load.atlas(sheetKey(kind), DIR + kind + '.png', DIR + kind + '.json');
    });
  }

  /** One looping clip for every facing a sheet has it in */
  function makeClips(scene) {
    Object.keys(MAP_H).forEach(function(kind) {
      var key = sheetKey(kind);
      if (!scene.textures.exists(key)) return;
      var tex = scene.textures.get(key), meta = tex.customData.meta;
      Object.keys(meta.clips).forEach(function(clip) {
        meta.facings.forEach(function(facing) {
          if (!tex.has(facing + '_' + clip + '_0') || scene.anims.exists(key + '_' + clip + '_' + facing)) return;
          scene.anims.create({ key: key + '_' + clip + '_' + facing, frameRate: CLIP_FPS[clip] || 8, repeat: -1,
            frames: scene.anims.generateFrameNames(key, { prefix: facing + '_' + clip + '_', start: 0, end: meta.clips[clip] - 1 }) });
        });
      });
    });
  }

  function attach(scene) {
    var L = scene.level, still = OutdoorScene.REDUCED_MOTION;
    var people = {};               // villager id -> { v, sprite, bubble, state, facing }
    var presents = {};             // present id -> its images
    var lake = null;
    var lookAt = 0;

    function iso(x, y) {
      return IsoModel.gridToIso(x, y);
    }

    function tileOf(who) {
      return GridKit.index(L, who.gx, who.gy);
    }

    /** A character's sprite at a grid position (it may stand a little off its tile) */
    function figure(kind, x, y, opts) {
      var key = sheetKey(kind);
      if (!scene.textures.exists(key)) return null;
      var meta = scene.textures.get(key).customData.meta, p = iso(x, y);
      var s = scene.add.sprite(p.x, p.y, key, 'down_idle_0').setOrigin(meta.pivot.x, meta.pivot.y)
        .setScale(MAP_H[kind] / meta.figureHeight).setDepth(IsoModel.depthKey(x, y, OutdoorScene.LAYERS.token));
      s.kind = kind;
      face(s, (opts && opts.facing) || 'down', !!(opts && opts.flip), opts && opts.clip);
      return s;
    }

    function face(s, facing, flip, clip) {
      var key = sheetKey(s.kind) + '_' + (clip || 'idle') + '_' + facing;
      s.setFlipX(flip);
      if (!scene.anims.exists(key)) return;
      if (still) s.setFrame(facing + '_' + (clip || 'idle') + '_0');
      else {
        s.play(key, true);
        // two of a kind side by side should not breathe as one
        if (s.anims.currentFrame) s.anims.setProgress(((s.x * 7 + s.y * 3) % 100) / 100);
      }
    }

    function add(i, img, opts) {
      img = scene.addTileProp(i, img, opts);
      scene.applyTile(i);
      return img;
    }

    function drop(i, img) {
      if (!img) return;
      scene.dropTileProp(i, img);
      img.destroy();
    }

    // --- the characters ----------------------------------------------------------

    function bobbing(img, dy, ms) {
      if (still) return img;
      img.cemTween = scene.tweens.add({ targets: img, y: img.y - dy, duration: ms, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      return img;
    }

    function stateOf(v) {
      if (v.helped) return 'helped';
      return XmasQuest.thinking(L, v) ? 'waiting' : 'asking';
    }

    /** The bubble over a head says what is to be had there */
    function showBubble(rec) {
      var state = stateOf(rec.v);
      if (state === rec.state) return;
      rec.state = state;
      if (rec.bubble) {
        if (rec.strolls) { scene.world.removeDynamic(rec.bubble); rec.bubble.destroy(); } else drop(rec.tile, rec.bubble);
        rec.bubble = null;
      }
      if (state === 'helped' || !rec.sprite) return;
      var p = iso(rec.v.gx, rec.v.gy);
      var img = scene.add.image(p.x, p.y - MAP_H[rec.v.def.kind] - 22, state === 'asking' ? 'xmas_ask' : 'xmas_wait')
        .setDepth(rec.sprite.depth + 0.6);
      img.ownTint = 0xffffff;
      // a stroller's bubble goes where it goes, and bobs in drawStroller
      if (rec.strolls) img.setAlpha(0);
      rec.bubble = rec.strolls ? img : add(rec.tile, bobbing(img, state === 'asking' ? 7 : 3, state === 'asking' ? 620 : 1300));
    }

    function buildPeople() {
      L.villagers.forEach(function(v) {
        var rec = people[v.id] = { v: v, tile: tileOf(v), sprite: null, bubble: null, pet: null, marks: [], mates: [], state: null, facing: 'down', flip: false };
        rec.sprite = figure(v.def.kind, v.gx, v.gy);
        if (!rec.sprite) return;
        if (v.stroll) {
          // walks about: drawn like the forest animals, with a shadow of its own instead of one baked into the ground
          rec.strolls = true;
          rec.alpha = 0;
          rec.shade = scene.add.image(0, 0, 'xmas_shade').setScale(0.55, 0.45).setVisible(false);
          rec.sprite.setVisible(false);
          showBubble(rec);
          return;
        }
        scene.standing[rec.tile] = { shade: v.def.kind === 'penguin' || v.def.kind === 'village_elf' ? 0.7 : 1, h: 0.9, r: 0.24 };
        add(rec.tile, rec.sprite);
        // a husky to be won stands at their side until it is
        if (v.def.reward === 'husky' && !v.helped) {
          if (v.def.kind !== 'husky') rec.pet = add(rec.tile, figure('husky', v.gx + 0.62, v.gy - 0.3, { facing: 'down_right', flip: true }));
          if (v.trail) layTrail(v.trail, PAW, rec.marks);
        }
        v.mates.forEach(function(m) {
          var i = tileOf(m);
          scene.standing[i] = { shade: 0.7, h: 0.9, r: 0.24 };
          rec.mates.push(add(i, figure(v.def.kind, m.gx, m.gy)));
        });
        if (v.def.kind === 'husky' && v.helped) { drop(rec.tile, rec.sprite); rec.sprite = null; }
        showBubble(rec);
      });
    }

    var FACINGS = ['down', 'down_right', 'right', 'up_right', 'up'];

    /** A penguin on its stroll: where it is now, how much of it the haze lets through, its waddle and its bubble */
    function drawStroller(rec, now, dt) {
      var v = rec.v, st = v.stroll, i = GridKit.index(L, v.gx, v.gy);
      var want = CemReveal.alphaAt(scene.reveal, i);
      rec.alpha += Math.max(-dt / FADE_S, Math.min(dt / FADE_S, want - rec.alpha));
      var p = iso(v.x, v.y), view = scene.world.viewRect();
      var shown = rec.alpha > 0.01 && p.x > view.left - 90 && p.x < view.right + 90 && p.y > view.top - 60 && p.y < view.bottom + 240;
      [rec.sprite, rec.shade, rec.bubble].forEach(function(img) { if (img) scene.world.setActive(img, shown); });
      if (!shown) return;
      var depth = IsoModel.depthKey(v.x, v.y, OutdoorScene.LAYERS.token) + 0.1;
      var phase = now / 1000 * WADDLE.hz * Math.PI * 2;
      var walking = st.walking && !still && !rec.cheering;
      rec.sprite.setPosition(p.x, p.y - (walking ? Math.abs(Math.sin(phase)) * WADDLE.hop : 0))
        .setRotation(walking ? Math.sin(phase) * WADDLE.tilt : 0)
        .setDepth(depth).setAlpha(rec.alpha).setTint(scene.tintAt(i));
      scene.world.placeDynamic(rec.sprite, v.gx, v.gy);
      rec.shade.setPosition(p.x, p.y).setDepth(depth - 1.5).setAlpha(rec.alpha * 0.7);
      scene.world.placeDynamic(rec.shade, v.gx, v.gy);
      if (rec.bubble) {
        var bob = still ? 0 : (Math.sin(now / (rec.state === 'asking' ? 620 : 1300) * Math.PI) * 0.5 + 0.5) * (rec.state === 'asking' ? 7 : 3);
        rec.bubble.setPosition(p.x, p.y - MAP_H[v.def.kind] - 22 - bob).setDepth(depth + 0.6).setAlpha(rec.alpha);
        scene.world.placeDynamic(rec.bubble, v.gx, v.gy);
      }
    }

    function turnToOwl() {
      var o = GridKit.owlPos(L);
      for (var id in people) {
        if (!people.hasOwnProperty(id)) continue;
        var rec = people[id];
        if (!rec.sprite || rec.cheering) continue;
        var st = rec.v.stroll;
        var dx = o.x - (st ? rec.v.x : rec.v.gx), dy = o.y - (st ? rec.v.y : rec.v.gy);
        var near = dx * dx + dy * dy <= LOOK * LOOK;
        var f = st && st.walking ? CemMonsters.facingFor(st.dx, st.dy, FACINGS)
          : near ? CemMonsters.facingFor(dx, dy, FACINGS) : st ? { facing: rec.facing || 'down', flip: rec.flip } : { facing: 'down', flip: false };
        if (f.facing === rec.facing && f.flip === rec.flip) continue;
        rec.facing = f.facing;
        rec.flip = f.flip;
        [rec.sprite].concat(rec.mates).forEach(function(s) { if (s) face(s, f.facing, f.flip); });
      }
    }

    /** Glad of the help: a couple of hops, facing the player */
    function cheer(id) {
      var rec = people[id];
      if (!rec || !rec.sprite || still || rec.v.def.kind === 'husky') return;
      rec.cheering = true;
      rec.facing = null;
      [rec.sprite].concat(rec.mates).forEach(function(s) { if (s) face(s, 'down', false, 'cheer'); });
      scene.time.delayedCall(1500, function() { rec.cheering = false; });
    }

    // --- hidden presents -----------------------------------------------------------

    function buildPresents() {
      L.presents.forEach(function(p) {
        if (p.found) return;
        var i = tileOf(p), c = iso(p.gx, p.gy), depth = IsoModel.depthKey(p.gx, p.gy, OutdoorScene.LAYERS.token);
        var imgs = presents[p.id] = { box: null, loose: [], marks: [] };
        var entry = XmasTextures.sprite(scene, 'present_' + p.colour), pile = XmasTextures.sprite(scene, 'snow_pile');
        if (!entry || !pile) return;
        // the snow drifted over its foot: the bottom of the picture is cut away and a pile lies in front
        var box = scene.add.image(c.x, c.y + entry.h * PRESENT_SCALE * (1 - BURIED) * 0.6, entry.key).setOrigin(entry.anchor.x, entry.anchor.y)
          .setScale(PRESENT_SCALE).setDepth(depth).setCrop(0, 0, entry.w, entry.h * BURIED).setRotation(((p.gx * 5 + p.gy * 3) % 5 - 2) * 0.05);
        imgs.box = add(i, box);
        var drift = scene.add.image(c.x, c.y + 9, pile.key).setOrigin(pile.anchor.x, pile.anchor.y).setScale(0.62, 0.5).setDepth(depth + 0.2);
        imgs.loose.push(add(i, drift));
        var glint = scene.add.image(c.x + 9, c.y - 25, 'xmas_glint').setDepth(depth + 0.4);
        glint.ownTint = 0xffffff;
        if (!still) {
          glint.setScale(0);
          glint.cemTween = scene.tweens.add({ targets: glint, scale: { from: 0, to: 0.9 }, angle: { from: -20, to: 25 }, duration: 420, yoyo: true, repeat: -1, repeatDelay: 1500 + p.id * 170, ease: 'Sine.easeInOut' });
        }
        imgs.loose.push(add(i, glint));
        if (p.trail) layTrail(p.trail, ELF_FOOT, imgs.marks);
      });
    }

    /**
     * An elf's small footprints, or a husky's paws, along a way of tiles; they
     * stay, however much it snows, or the trail would be lost. Appends to `marks`.
     */
    function layTrail(way, print, marks) {
      var left = false, carry = 0;
      for (var s = 1; s < way.length; s++) {
        var a = way[s - 1], b = way[s];
        var dx = b.gx - a.gx, dy = b.gy - a.gy, d = Math.sqrt(dx * dx + dy * dy);
        var ux = dx / d, uy = dy / d, frame = print.frame + XmasSnow.headingOf(dx, dy);
        for (var along = carry; along < d; along += print.stride) {
          if (s === way.length - 1 && d - along < 0.5) break;      // not over the present itself
          var side = left ? -print.side : print.side;
          left = !left;
          var x = a.gx + ux * along - uy * side, y = a.gy + uy * along + ux * side;
          if (GridKit.tileAt(L, Math.round(x), Math.round(y)).kind === 'ice') continue;
          var at = iso(x, y), i = GridKit.index(L, Math.round(x), Math.round(y));
          var img = scene.add.image(at.x, at.y, XmasTextures.MARKS, frame).setScale(print.scale).setDepth(-200001);
          img.ownTint = scene.DUSK;
          img.share = print.alpha;
          marks.push({ i: i, img: add(i, img, { ground: true }) });
        }
        carry = along - d;
      }
    }

    /** A trail that has done its work fades */
    function sweep(marks) {
      marks.splice(0).forEach(function(m) {
        scene.tweens.add({ targets: m.img, alpha: 0, duration: 900, onComplete: function() { drop(m.i, m.img); } });
      });
    }

    /** It hops out of the snow and up to the count in the top bar */
    function pickUp(p, then) {
      var imgs = presents[p.id], i = tileOf(p);
      if (!imgs) { if (then) then(); return; }
      delete presents[p.id];
      imgs.loose.forEach(function(img) { drop(i, img); });
      scene.puff(iso(p.gx, p.gy), 9);
      sweep(imgs.marks);
      if (imgs.box) {
        scene.dropTileProp(i, imgs.box);
        imgs.box.destroy();
      }
      rise('present_' + p.colour, iso(p.gx, p.gy), then);
    }

    /** A present up and away, from a point on the map */
    function rise(name, at, then) {
      var entry = XmasTextures.sprite(scene, name);
      if (!entry || still) { if (then) then(); return; }
      var img = scene.add.image(at.x, at.y, entry.key).setOrigin(0.5, 0.8).setScale(PRESENT_SCALE).setDepth(9e5);
      scene.tweens.add({ targets: img, y: at.y - 96, scale: PRESENT_SCALE * 1.35, duration: 420, ease: 'Back.easeOut', onComplete: function() {
        var cam = scene.cameras.main, to = cam.getWorldPoint(cam.width / 2, 10);
        scene.tweens.add({ targets: img, x: to.x, y: to.y, scale: 0.15, duration: 420, ease: 'Quad.easeIn', onComplete: function() {
          img.destroy();
          if (then) then();
        } });
      } });
    }

    // --- out on the ice ----------------------------------------------------------------

    function buildLake() {
      var dog = L.lakeHusky, i = tileOf(dog), h = iso(dog.hole.x, dog.hole.y), p = iso(dog.gx, dog.gy);
      var depth = IsoModel.depthKey(dog.gx, dog.gy, OutdoorScene.LAYERS.token);
      lake = { i: i, dog: null, box: null, strap: null, entry: XmasTextures.sprite(scene, 'present_0') };
      var hole = scene.add.image(h.x, h.y, 'xmas_hole').setDepth(-150000);
      hole.ownTint = 0xffffff;
      add(i, hole, { ground: true });
      if (dog.helped) return;
      lake.dog = add(i, figure('husky', dog.gx, dog.gy, { facing: 'right', clip: 'tug' }));
      if (!lake.entry) return;
      lake.box = add(i, scene.add.image(h.x, h.y, lake.entry.key).setOrigin(0.5, 0).setScale(0.8).setDepth(depth + 0.1));
      lake.mouth = { x: p.x + 40, y: p.y - 33 };
      // the present's ribbon, from its bow to the husky's teeth, in a few pieces so it can sag
      lake.strap = [];
      for (var n = 0; n < ROPE_PIECES; n++) {
        var piece = scene.add.image(lake.mouth.x, lake.mouth.y, 'xmas_strap').setOrigin(0, 0.5).setDepth(depth + 0.2);
        piece.ownTint = 0xffffff;
        lake.strap.push(add(i, piece));
      }
      lake.hole = h;
      lake.heave = 0;
      showTug(dog.pulled, false);
      if (still) return;
      // the husky heaves with its tug: the rope goes taut and the present jerks up, then both ease back
      var heave = scene.tweens.add({ targets: lake, heave: 1, duration: HEAVE_MS, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
        onUpdate: function() { if (lake.box) setTug(lake.shown); } });
      lake.box.cemTween = heave;
    }

    /**
     * The present stands as far out of the hole as it has been pulled; the
     * ribbon runs from its bow to the husky's mouth, sagging less the harder
     * it is pulled, and the husky's heave lifts the present a little.
     */
    function setTug(shown) {
      var e = lake.entry, k = lake.box.scaleX, lift = HEAVE_LIFT * lake.heave * (shown < 1 ? 1 : 0);
      lake.shown = shown;
      var out = Math.min(1, shown + lift);
      lake.box.setCrop(0, 0, e.w, e.h * out).setY(lake.hole.y + 5 - e.h * k * out);
      var a = lake.mouth, b = { x: lake.hole.x - 6, y: lake.box.y + 8 };
      var sag = ROPE_SAG * (1 - shown) * (1 - 0.7 * lake.heave);
      var last = a;
      for (var n = 1; n <= ROPE_PIECES; n++) {
        var t = n / ROPE_PIECES, at = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t + sag * 4 * t * (1 - t) };
        var dx = at.x - last.x, dy = at.y - last.y;
        // each piece a hair longer, so the joins never show a gap
        lake.strap[n - 1].setPosition(last.x, last.y).setRotation(Math.atan2(dy, dx)).setDisplaySize(Math.sqrt(dx * dx + dy * dy) + 1.5, 5);
        last = at;
      }
    }

    function showTug(pulled, moving) {
      if (!lake || !lake.box) return;
      var to = TUG_SHOWS[pulled];
      if (!moving || still) { setTug(to); return; }
      var at = { v: lake.shown };
      scene.tweens.add({ targets: at, v: to, duration: 420, ease: 'Back.easeOut', onUpdate: function() { if (lake.box) setTug(Math.min(1, at.v)); } });
    }

    /** The present is out: it flies up, and the husky is off to the sleigh */
    function freeLake(then) {
      if (!lake || !lake.box) { if (then) then(); return; }
      var at = { x: lake.hole.x, y: lake.hole.y };
      if (lake.box.cemTween) lake.box.cemTween.remove();
      drop(lake.i, lake.box);
      lake.strap.forEach(function(piece) { drop(lake.i, piece); });
      lake.box = lake.strap = null;
      scene.puff(at, 10);
      rise('present_0', at, then);
      runOff(lake.i, lake.dog);
      lake.dog = null;
    }

    // --- Trixie on Santa's doorstep ----------------------------------------------------------

    var trixie = null;

    /** She jumps out when he comes near with everything Santa asked for */
    function ambush(door) {
      if (trixie) return;
      // half a step out of the door, where the light falls on her
      var out = GridKit.DIRS8.filter(function(d) {
        var t = GridKit.tileAt(L, door.gx + d.dx, door.gy + d.dy);
        return (!d.dx || !d.dy) && t && t.walk && t.kind !== 'door';
      })[0] || { dx: 0, dy: 0 };
      var i = tileOf(door), gx = door.gx + out.dx * 0.55, gy = door.gy + out.dy * 0.55;
      trixie = { i: i, sprite: add(i, figure('trixie', gx, gy)) };
      if (!trixie.sprite) return;
      scene.puff(iso(gx, gy), 12);
      if (still) return;
      var y = trixie.sprite.y;
      trixie.sprite.y = y - 70;
      scene.tweens.add({ targets: trixie.sprite, y: y, duration: 430, ease: 'Bounce.easeOut' });
    }

    /** Beaten, she steps out of the way */
    function standAside() {
      if (!trixie) return;
      drop(trixie.i, trixie.sprite);
      trixie = null;
    }

    // --- huskies on their way to the sleigh ------------------------------------------------

    /** A husky runs toward the sleigh and out of sight */
    function runOff(i, dog) {
      if (!dog) return;
      scene.dropTileProp(i, dog);
      if (still) { dog.destroy(); return; }
      var from = IsoModel.isoToGridExact(dog.x, dog.y);
      var to0 = XmasSleigh.place(L), dx = to0.x - from.gx, dy = to0.y - from.gy, d = Math.sqrt(dx * dx + dy * dy) || 1;
      var f = CemMonsters.facingFor(dx, dy, ['down', 'down_right', 'right', 'up_right', 'up']);
      var far = Math.min(d, 9), to = iso(from.gx + dx / d * far, from.gy + dy / d * far);
      face(dog, f.facing, f.flip, 'run');
      dog.setDepth(8e5);
      scene.tweens.add({ targets: dog, x: to.x, y: to.y, duration: far * 190 });
      scene.tweens.add({ targets: dog, alpha: 0, delay: far * 110, duration: far * 80, onComplete: function() { dog.destroy(); } });
    }

    // --- every frame, and whenever something happened ---------------------------------------

    var lastNow = 0;

    function update(now) {
      var ms = Math.min(50, lastNow ? now - lastNow : 16);
      lastNow = now;
      if (!L.paused) XmasQuest.stroll(L, GridKit.owlPos(L), ms);
      for (var id in people) {
        if (people.hasOwnProperty(id) && people[id].strolls && people[id].sprite) drawStroller(people[id], now, ms / 1000);
      }
      if (now < lookAt) return;
      lookAt = now + LOOK_EVERY_MS;
      turnToOwl();
    }

    function refresh() {
      for (var id in people) {
        if (!people.hasOwnProperty(id)) continue;
        var rec = people[id], self = rec.v.def.kind === 'husky';
        showBubble(rec);
        if (!rec.v.helped) continue;
        sweep(rec.marks);
        var dog = self ? rec.sprite : rec.pet;
        if (!dog) continue;
        runOff(rec.tile, dog);
        rec[self ? 'sprite' : 'pet'] = null;
      }
    }

    buildPeople();
    buildPresents();
    buildLake();

    return {
      update: update,
      refresh: refresh,
      cheer: cheer,
      pickUp: pickUp,
      rise: rise,
      showTug: showTug,
      freeLake: freeLake,
      ambush: ambush,
      standAside: standAside,
      /** Where somebody stands on the map, for what flies up from them */
      placeOf: function(id) { var v = XmasQuest.byId(L, id); return v.stroll ? iso(v.x, v.y) : iso(v.gx, v.gy); }
    };
  }

  return { MAP_H: MAP_H, sheetKey: sheetKey, load: load, makeClips: makeClips, attach: attach };
})();
