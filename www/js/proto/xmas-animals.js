/**
 * XmasAnimals
 * The forest animals of XmasWildlife drawn in the village's scene: one sheet
 * for all of them (assets/proto/iso/forest_animals.png, made by
 * tools/christmas3d/render_animals.sh), their shadows, their prints in the
 * snow and their voices. An animal comes out of the haze with the ground it
 * stands on. Nothing here decides anything.
 *
 * Usage (from VillageScene): load and makeClips at boot, animals =
 * XmasAnimals.attach(scene), then animals.update(delta) each frame, after the
 * reveal, and animals.refill() when fallen snow has filled the marks some more.
 */

var XmasAnimals = (function() {
  var KEY = 'forest_animals';
  // the longest side on the map in px, beak or nose to tail; Mr Owl is 128 tall
  var SIZE = { fox: 102, squirrel: 52, robin: 42, crow: 57, jay: 45 };
  var FPS = { walk: 9, run: 15, sniff: 6, nibble: 8, hop: 11, peck: 8, flap: 15, caw: 7, idle: 3 };
  var EAGER = 3;                   // they come out of the haze ahead of the ground, or they would be off before they are seen
  var FADE_S = 0.35;               // an animal comes out of the haze, or goes under a tree, in this time
  var HEAR = 9;                    // tiles from which a voice or wings can be heard
  var VOICES = { flight: 'flutter', caw: 'caw', chirp: 'chirp', hide: 'crunch' };
  var VOICE_GAP_MS = 900;          // between two of one kind

  function load(scene) {
    scene.load.atlas(KEY, 'assets/proto/iso/' + KEY + '.png', 'assets/proto/iso/' + KEY + '.json');
  }

  function metaOf(scene) {
    return scene.textures.exists(KEY) ? scene.textures.get(KEY).customData.meta.animals : null;
  }

  function makeClips(scene) {
    var animals = metaOf(scene);
    if (!animals) return;
    Object.keys(animals).forEach(function(id) {
      var meta = animals[id];
      Object.keys(meta.clips).forEach(function(clip) {
        meta.facings.forEach(function(facing) {
          var name = id + '_' + facing + '_' + clip;
          scene.anims.create({ key: name, frameRate: FPS[clip] || 8, repeat: -1,
            frames: scene.anims.generateFrameNames(KEY, { prefix: name + '_', start: 0, end: meta.clips[clip] - 1 }) });
        });
      });
    });
  }

  function attach(scene) {
    var L = scene.level, meta = metaOf(scene), still = OutdoorScene.REDUCED_MOTION;
    var wild = XmasWildlife.create(L), recs = [], heard = {}, clock = 0;
    wild.prints.imgs = [];

    function tile(x, y) {
      return scene.idx(Math.max(0, Math.min(L.W - 1, Math.round(x))), Math.max(0, Math.min(L.H - 1, Math.round(y))));
    }

    /** How far over its tile the tip of a tree stands, in px */
    function topOf(perch) {
      var tree = perch ? scene.tileProps[tile(perch.x, perch.y)][0] : null;
      return tree ? tree.displayHeight * tree.originY - 6 : 100;
    }

    function lift(a) {
      if (!a.up) return 0;
      if (!a.flight) return topOf(a.perch) * a.up;
      var from = topOf(a.flight.off), to = topOf(a.flight.to.perch);
      return (from + (to - from) * a.flight.t) * a.up;
    }

    function build(a) {
      var m = meta[a.kind];
      var rec = { a: a, name: null, alpha: 0, tint: 0, size: SIZE[a.kind] };
      rec.shade = scene.add.image(0, 0, 'xmas_shade').setScale(rec.size / 150, rec.size / 190).setVisible(false);
      rec.sprite = scene.add.sprite(0, 0, KEY, a.kind + '_down_idle_0').setOrigin(m.pivot.x, m.pivot.y).setScale(rec.size / m.unit).setVisible(false);
      return rec;
    }

    function animate(rec) {
      var a = rec.a, f = CemMonsters.facingFor(a.dx, a.dy, meta[a.kind].facings);
      var name = a.kind + '_' + f.facing + '_' + a.clip;
      rec.sprite.setFlipX(f.flip);
      if (name === rec.name) return;
      rec.name = name;
      if (still) rec.sprite.setFrame(name + '_0');
      else rec.sprite.play(name, true);
    }

    function draw(rec, dt) {
      var a = rec.a, i = tile(a.x, a.y);
      var want = a.state === 'hide' ? 0 : Math.min(1, CemReveal.alphaAt(scene.reveal, i) * EAGER);
      rec.alpha += Math.max(-dt / FADE_S, Math.min(dt / FADE_S, want - rec.alpha));
      var shown = rec.alpha > 0.01;
      var p = IsoModel.gridToIso(a.x, a.y), view = scene.world.viewRect();
      if (p.x < view.left - 90 || p.x > view.right + 90 || p.y < view.top - 60 || p.y > view.bottom + 240) shown = false;
      scene.world.setActive(rec.sprite, shown);
      scene.world.setActive(rec.shade, shown && a.up < 1);
      if (!shown) return;
      var gx = Math.round(a.x), gy = Math.round(a.y), up = lift(a);
      var depth = IsoModel.depthKey(a.x, a.y, OutdoorScene.LAYERS.token) + (a.up ? 0.5 : 0.1);
      rec.sprite.setPosition(p.x, p.y - up).setDepth(depth).setAlpha(rec.alpha).setTint(scene.tintAt(i));
      scene.world.placeDynamic(rec.sprite, gx, gy);
      if (a.up < 1) {
        rec.shade.setPosition(p.x, p.y).setDepth(depth - 1.5).setAlpha(rec.alpha * 0.7 * (1 - a.up * 0.8));
        scene.world.placeDynamic(rec.shade, gx, gy);
      }
      animate(rec);
    }

    function hear(e, owl) {
      var dx = e.a.x - owl.x, dy = e.a.y - owl.y, d = Math.sqrt(dx * dx + dy * dy);
      var perch = e.type === 'hide' ? e.a.hid : e.off;
      if (perch && d < HEAR) {           // what sat on it or slipped under it shakes a little snow off the tree
        var p = IsoModel.gridToIso(perch.x, perch.y);
        scene.puff({ x: p.x, y: p.y - (e.type === 'hide' ? 22 : topOf(perch)) }, 5);
      }
      if (d >= HEAR || typeof FX === 'undefined' || !FX.play) return;
      if (clock - (heard[e.type] === undefined ? -1e9 : heard[e.type]) < VOICE_GAP_MS) return;
      heard[e.type] = clock;
      FX.play(VOICES[e.type], { volume: 0.5 * (1 - d / HEAR) + 0.05 });
    }

    function update(delta) {
      if (!meta) return;
      var ms = L.paused ? 0 : Math.min(delta || 16, 50), owl = GridKit.owlPos(L);
      clock += ms;
      var out = XmasWildlife.tick(wild, L, owl, ms, scene.snow), i;
      for (i = 0; i < out.marks.length; i++) scene.layMark(wild.prints, out.marks[i]);
      for (i = 0; i < out.events.length; i++) hear(out.events[i], owl);
      for (i = 0; i < recs.length; i++) draw(recs[i], ms / 1000);
    }

    /** More snow has fallen: their prints fill like his */
    function refill() {
      var prints = wild.prints;
      prints.fallen = scene.snow.fallen;
      for (var m = 0; m < prints.marks.length; m++) scene.showMark(prints, prints.marks[m]);
    }

    if (meta) recs = wild.list.map(build);
    return { update: update, refill: refill, wild: wild, sprites: function() { return recs.map(function(r) { return r.sprite; }); } };
  }

  return { KEY: KEY, SIZE: SIZE, load: load, makeClips: makeClips, attach: attach };
})();
