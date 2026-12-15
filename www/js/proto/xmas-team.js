/**
 * XmasTeam
 * The dog sleigh drawn in the village's scene: the sleigh itself, with Mr Owl
 * on it or empty (assets/proto/iso/owl_sleigh.png, made by
 * tools/christmas3d/owl_sprites.py --sleigh), the huskies in harness and the
 * traces between them. Where everything is comes from XmasSleigh; nothing
 * here decides anything.
 *
 * Usage (from VillageScene.create): team = XmasTeam.attach(scene); team.update()
 * each frame, after Mr Owl has been placed and lit.
 */

var XmasTeam = (function() {
  var KEY = 'owl_sleigh';
  var HEADINGS = 16;               // round the compass; nine are rendered, the rest mirrored
  var RIDE_FPS = 9;
  var RUN_AT = 2.6;                // tiles per second from which the dogs run instead of trotting
  var HARNESS = 24;                // px above the ground a trace is tied on a dog, ...
  var BOW = 16;                    // ... and on the sleigh
  var JOIN_MS = 900;               // a new husky fades in at its place in the team
  var STICKY = 0.6;                // share of a sector past its edge before something turns to the next facing

  function load(scene) {
    scene.load.atlas(KEY, 'assets/proto/iso/owl_sleigh.png', 'assets/proto/iso/owl_sleigh.json');
  }

  /** The sixteenth of a turn a grid direction falls in: 0 toward the viewer, 4 to the right, 8 away, 12 to the left */
  function sectorOf(dx, dy, was) {
    var a = (Math.PI / 4 - Math.atan2(dy, dx)) / (Math.PI * 2) * HEADINGS;
    if (was !== undefined) {
      var off = ((a - was) % HEADINGS + HEADINGS * 1.5) % HEADINGS - HEADINGS / 2;
      if (Math.abs(off) < STICKY) return was;                      // not back and forth on the edge between two
    }
    return ((Math.round(a) % HEADINGS) + HEADINGS) % HEADINGS;
  }

  /** The rendered heading for a sector, and whether it is mirrored */
  function headingFor(sector) {
    return sector <= HEADINGS / 2 ? { frame: 'h' + sector, flip: false } : { frame: 'h' + (HEADINGS - sector), flip: true };
  }

  function attach(scene) {
    var L = scene.level, still = OutdoorScene.REDUCED_MOTION;
    var dogs = [];                 // { sprite, trace, sector, clip, since }
    var sled = null;
    var rideMs = 0;
    var steps = 0;

    function iso(p) {
      return IsoModel.gridToIso(p.x, p.y);
    }

    /** The light at a place and how far it has come out of the haze */
    function shown(x, y) {
      var i = scene.idx(Math.max(0, Math.min(L.W - 1, Math.round(x))), Math.max(0, Math.min(L.H - 1, Math.round(y))));
      return { alpha: CemReveal.alphaAt(scene.reveal, i), tint: scene.tintAt(i) };
    }

    function put(img, x, y, depth, gx, gy) {
      img.setPosition(x, y).setDepth(depth);
      scene.world.placeDynamic(img, gx, gy);
    }

    function buildSled() {
      var meta = scene.textures.exists(KEY) ? scene.textures.get(KEY).customData.meta : null;
      if (!meta) return;
      sled = { sector: undefined, frame: null };
      sled.shade = scene.add.image(0, 0, 'xmas_shade').setScale(1.25, 1.1);
      // both sheets of Mr Owl were rendered at one scale
      sled.sprite = scene.add.image(0, 0, KEY, 'h0_parked_0').setOrigin(meta.pivot.x, meta.pivot.y).setScale(scene.owlScaleOf());
    }

    function addDog(now, at) {
      var key = XmasFolk.sheetKey('husky');
      if (!scene.textures.exists(key)) return null;
      var meta = scene.textures.get(key).customData.meta;
      var dog = { sector: undefined, clip: null, since: now, n: dogs.length };
      dog.trace = scene.add.image(0, 0, 'xmas_strap').setOrigin(0, 0.5);
      dog.shade = scene.add.image(0, 0, 'xmas_shade').setScale(0.5);
      dog.sprite = scene.add.sprite(0, 0, key, 'down_idle_0').setOrigin(meta.pivot.x, meta.pivot.y).setScale(XmasFolk.MAP_H.husky / meta.figureHeight);
      dogs.push(dog);
      return dog;
    }

    /** The dogs' sheet has eight directions */
    function animate(dog, dx, dy, speed) {
      var f = CemMonsters.facingFor(dx, dy, ['down', 'down_right', 'right', 'up_right', 'up']);
      var clip = speed > RUN_AT ? 'run' : (speed > 0.25 ? 'walk' : 'idle');
      dog.sprite.setFlipX(f.flip);
      if (clip + f.facing === dog.clip) return;
      dog.clip = clip + f.facing;
      if (still) { dog.sprite.setFrame(f.facing + '_' + clip + '_0'); return; }
      // out of step with each other, and in step with themselves through a turn
      var at = dog.sprite.anims.currentAnim && dog.sprite.anims.currentAnim.key.indexOf('_' + clip + '_') !== -1 ? dog.sprite.anims.getProgress() : (dog.n * 0.37) % 1;
      dog.sprite.play(XmasFolk.sheetKey('husky') + '_' + clip + '_' + f.facing, true);
      dog.sprite.anims.setProgress(at);
    }

    function stretch(trace, from, to, depth, gx, gy, alpha) {
      var dx = to.x - from.x, dy = to.y - from.y;
      put(trace, from.x, from.y, depth, gx, gy);
      trace.setRotation(Math.atan2(dy, dx)).setDisplaySize(Math.max(1, Math.sqrt(dx * dx + dy * dy)), 3).setAlpha(alpha).setVisible(alpha > 0.02);
    }

    function update(now, delta) {
      if (!sled) return;
      var ready = XmasSleigh.ready(L), riding = XmasSleigh.riding(L), s = L.sleigh;
      sled.sprite.setVisible(ready);
      sled.shade.setVisible(ready);
      scene.player.setAlpha(riding ? 0 : 1);
      if (!ready) return;
      var at = XmasSleigh.place(L), p = iso(at), light = shown(at.x, at.y), gx = Math.round(at.x), gy = Math.round(at.y);
      var depth = IsoModel.depthKey(at.x, at.y, OutdoorScene.LAYERS.token) + 0.3;
      rideMs += L.paused ? 0 : delta || 0;
      sled.sector = sectorOf(at.dx, at.dy, sled.sector);
      var h = headingFor(sled.sector);
      var frame = h.frame + (riding ? '_ride_' + (still ? 0 : Math.floor(rideMs / 1000 * RIDE_FPS * (s.speed > 0.3 ? 1 : 0.35)) % 4) : '_parked_0');
      if (frame !== sled.frame) { sled.sprite.setFrame(frame); sled.frame = frame; }
      var bounce = riding && s.speed > 2 && !still ? Math.sin(rideMs / 70) * 1.2 : 0;
      put(sled.sprite.setFlipX(h.flip), p.x, p.y + bounce, depth, gx, gy);
      put(sled.shade, p.x, p.y, depth - 1.5, gx, gy);
      sled.sprite.setAlpha(light.alpha).setTint(light.tint);
      sled.shade.setAlpha(0.8 * light.alpha);
      if (riding) {
        scene.owlContact.setVisible(false);
        scene.owlShadows.forEach(function(sh) { sh.setVisible(false); });
      }

      var team = XmasSleigh.team(L), bow = iso({ x: at.x + at.dx * 0.8, y: at.y + at.dy * 0.8 });
      bow.y -= BOW;
      var joints = {};                         // where the traces of the row behind meet
      for (var i = 0; i < team.length; i++) {
        var t = team[i], dog = dogs[i] || addDog(now, t);
        if (!dog) return;
        var d = iso(t), l = shown(t.x, t.y), tx = Math.round(t.x), ty = Math.round(t.y);
        var alpha = l.alpha * Math.min(1, (now - dog.since) / JOIN_MS + (still ? 1 : 0));
        var dd = IsoModel.depthKey(t.x, t.y, OutdoorScene.LAYERS.token) + 0.2;
        put(dog.sprite, d.x, d.y, dd, tx, ty);
        put(dog.shade, d.x, d.y, dd - 1.5, tx, ty);
        dog.sprite.setAlpha(alpha).setTint(l.tint);
        dog.shade.setAlpha(0.7 * alpha);
        animate(dog, t.dx, t.dy, riding || s.speed > 0 ? s.speed : 0);
        var tie = { x: d.x, y: d.y - HARNESS };
        var j = joints[t.row] || (joints[t.row] = { x: 0, y: 0, n: 0 });
        j.x += tie.x; j.y += tie.y; j.n++;
        var back = t.row === 0 ? bow : { x: joints[t.row - 1].x / joints[t.row - 1].n, y: joints[t.row - 1].y / joints[t.row - 1].n };
        stretch(dog.trace, tie, back, dd - 0.1, tx, ty, alpha);
      }
    }

    /** Every third of a second on the move */
    function onStep() {
      steps++;
      FX.play('sleigh-bells', { volume: 0.55 });
      if (steps % 40 === 12) FX.play('bark', { volume: 0.35 });
    }

    buildSled();
    return { update: update, onStep: onStep, sleigh: function() { return sled && sled.sprite; }, dogs: function() { return dogs; } };
  }

  return { load: load, attach: attach, sectorOf: sectorOf, headingFor: headingFor };
})();
