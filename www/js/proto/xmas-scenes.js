/**
 * XmasScenes
 * Phaser scenes of Santa's village: BootScene (painted ground, kit sprites,
 * Mr Owl's sheet) and VillageScene (snow, lanes and lake, forest, houses,
 * lanterns, the Christmas tree). Blue dusk: what stands near a lantern is
 * warm, the rest is blue, and ground Mr Owl has not been near is lost in pale
 * snow haze (the page's background). Walking, camera, input and the ground's
 * reveal come from OutdoorScene; the game flow lives in xmas-main.js.
 */

var XmasScenes = (function() {
  var TILE_W = 128, TILE_H = 64;
  var LAYERS = OutdoorScene.LAYERS;
  var REDUCED_MOTION = OutdoorScene.REDUCED_MOTION;
  var HAZE = 0xb0c0ea;            // the background: unvisited ground is as pale as the air
  var DUSK = 0xb4c3ea;            // light far from any lantern
  var XMAS_CHUNK_POOL = 16;       // ground chunks kept baked (CemWorld grows the pool past it when more are on screen)
  var LIT = 0xffecd2;             // beside one
  var SEEN = 0x9aacdc;            // remembered, out of sight
  // snow is bright, so Mr Owl sees farther than in the cemetery
  var REVEAL = { INNER: 4, OUTER: 8, ALPHA_FULL_AT: 0.85, LIT_FROM: 0.25, LAMP_FADE: 2, EDGE: 4, EPS: 1 / 128 };
  var SHARED_TEXTURES = ['light_pool', 'cast_shadow', 'highlight_ring', 'reach_ring', 'glow_warm'];
  // how wide the shade under a prop is (tiles), and how tall it stands in a lantern's light
  var STANDING = {
    tree: { shade: 1.15, h: 1.6, r: 0.24 },
    rock: { shade: 1.1, h: 0.4, r: 0.3 },
    snowman: { shade: 0.75, h: 0.9, r: 0.24 },
    fort: { shade: 1.2, h: 0, r: 0 },
    lantern: { shade: 0.4, h: 0, r: 0 },
    xmas_tree: { shade: 2.3, h: 0, r: 0 },
    house: { shade: 1.7, h: 0, r: 0 }
  };
  var OWL_H = 128;                // hat and all
  var MARK_DEPTH = -200000;       // on the floor layer: over ground that is still coming up, under any light
  var MARK_STEP = 0.02;           // marks are redrawn each time this share of a filling has come down
  var HAZE_CLEAR = 0.85;          // the haze on a clear evening; it thickens to 1 as it snows
  var LANTERN_GLOW = { alpha: 0.6, scale: 0.7 };
  // a tree on one of these tiles (from his own) stands before Mr Owl: it thins out while he is behind it, and so does a house
  var BEFORE_HIM = [[1, 1], [2, 2], [1, 0], [0, 1], [2, 1], [1, 2], [3, 3]];
  var THIN = { alpha: 0.38, perSecond: 4 };
  var BULBS = [0xff5a4a, 0xffd25a, 0x6fd3ff, 0x8df08a, 0xff8ad0];
  // the tree's coloured light on the snow round it: pools of the bulbs' colours, painted over the snow
  // (added light burns out on it), each breathing on its own; they lie in the floor layer, so cost no blend switch
  var TREE_GLOW = { pools: 8, ring: 1.5, scale: 1, low: 0.3, high: 0.55 };

  function mix(a, b, k) {
    k = Math.max(0, Math.min(1, k));
    function ch(shift) {
      var x = (a >> shift) & 255, y = (b >> shift) & 255;
      return Math.round(x + (y - x) * k) << shift;
    }
    return ch(16) | ch(8) | ch(0);
  }

  function levelOf(scene) {
    return scene.registry.get('xmasLevel');
  }

  // ---------------------------------------------------------------------------
  // BootScene
  // ---------------------------------------------------------------------------
  var BootScene = new Phaser.Class({
    Extends: Phaser.Scene,

    initialize: function XmasBootScene() {
      Phaser.Scene.call(this, { key: 'XmasBoot' });
    },

    preload: function() {
      this.load.atlas('owl_xmas', 'assets/proto/iso/owl_xmas.png', 'assets/proto/iso/owl_xmas.json');
      XmasTextures.loadKit(this);
      XmasFolk.load(this);
      XmasTeam.load(this);
      XmasAnimals.load(this);
    },

    create: function() {
      var self = this;
      IsoTextures.generateFallbacks(this, IsoTextures.DUNGEON_PALETTE, null, SHARED_TEXTURES);
      XmasTextures.generate(this);
      this.makeOwlClips();
      XmasFolk.makeClips(this);
      XmasAnimals.makeClips(this);
      function go() { self.scene.start('Village'); }
      if (!XmasTextures.queueKitImages(this)) { go(); return; }
      this.load.once('complete', go);
      this.load.start();
    },

    makeOwlClips: function() {
      var self = this;
      var key = 'owl_xmas';
      if (!this.textures.exists(key)) return;
      var meta = this.textures.get(key).customData.meta;
      meta.facings.forEach(function(facing) {
        [['walk', 12], ['idle', 3], ['skate', 7], ['glide', 1]].forEach(function(c) {
          self.anims.create({ key: key + '_' + c[0] + '_' + facing, frameRate: c[1], repeat: -1,
            frames: self.anims.generateFrameNames(key, { prefix: facing + '_' + c[0] + '_', start: 0, end: meta.clips[c[0]] - 1 }) });
        });
      });
    }
  });

  // ---------------------------------------------------------------------------
  // VillageScene
  // ---------------------------------------------------------------------------
  var Base = OutdoorScene.Scene;
  var VillageScene = new Phaser.Class({
    Extends: Base,

    initialize: function VillageScene() {
      Base.call(this, 'Village', { callbacks: 'xmasCallbacks', ground: XmasTextures.GROUND, owl: 'owl_xmas', owlHeight: OWL_H });
    },

    create: function() {
      var L = this.level = levelOf(this);
      var n = L.tiles.length;
      this.tileProps = new Array(n);      // tile index -> [images] standing on it
      this.houses = [];                   // { strips, tiles }
      this.standing = {};                 // tile index -> shade of somebody standing there, as in STANDING
      this.DUSK = DUSK;
      this.thinned = {};                  // tile index -> how solid its tree is now
      this.inputEnabled = true;
      this.walking = false;
      this.frames = XmasTextures.groundFrames(this.level);
      this.world = CemWorld.attach(this, L);
      // 16 ground chunks of 1024x696 are 46 MB of GPU memory against the 76 MB that 28 were;
      // more come when more are on screen (measured: no black frame on a walk and a ride, phone or desktop)
      this.world.poolMax = XMAS_CHUNK_POOL;
      this.world.setBakeFn(this.bakeChunk.bind(this));
      this.reveal = CemReveal.create(L, { instant: REDUCED_MOTION, cfg: REVEAL });
      this.revealOut = { changed: [] };
      this.groundBaked = new Float32Array(n);
      this.groundPending = {};
      this.groundSprites = {};
      this.groundFree = [];
      // The tile sprites that carry newly seen ground between bakes go under the chunks, not over
      // them: over them, they hid the shade baked under each tree and rock, which then came back
      // at the next bake, a few times a second all along the edge of the haze
      this.groundSpriteLayer = this.add.layer().setDepth(this.world.groundLayer.depth - 1);
      this.bakeStamp = this.make.image({ key: 'xmas_pool', add: false });
      this.onGround = this.groundOnlyBlend();
      this.lanternGlows = [];
      this.buildProps();
      this.buildHouses();
      this.folk = XmasFolk.attach(this);
      this.team = XmasTeam.attach(this);
      this.buildHaze();
      this.buildSnowfall();
      this.createPlayer();
      this.setupCamera();
      this.setupInput();
      this.followOffset = this.hudOffset();
      if (this.input.keyboard) {
        this.keys = this.input.keyboard.addKeys({ up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT', w: 'W', a: 'A', s: 'S', d: 'D' });
      }
      this.placeOwl(L.owl, true);
      var o = GridKit.owlPos(L);
      this.placeAt(o.x, o.y);
      this.refreshVisibility();
      // repaint once settled: on a slow device the first bakes can land
      // before their textures are on the GPU and come out blank
      [500, 2000].forEach(function(ms) {
        this.time.delayedCall(ms, function() { this.world.rebakeAll(); this.world.update(true); }, [], this);
      }, this);
      this.perf = typeof CemPerf !== 'undefined' ? CemPerf.attach(this) : null;
      var cb = this.callbacks();
      if (cb.onReady) cb.onReady(this);
    },

    /** A save keeps his float position, which placeOwl rounds to the tile */
    placeAt: function(x, y) {
      var p = IsoModel.gridToIso(x, y);
      this.focusOn(p.x, p.y, true);
      this.syncOwl(0, 0);
    },

    // --- Ground ------------------------------------------------------------------

    groundFrame: function(t) {
      return this.frames[this.idx(t.gx, t.gy)];
    },

    /** The snow is one even dusk: tinted tile by tile, a lantern's light lay on it in squares. Its pool is baked instead */
    groundTint: function() {
      return DUSK;
    },

    /** The light on what stands on a tile */
    standingTint: function(idx) {
      return mix(DUSK, LIT, this.level.lightMap[idx]);
    },

    /**
     * Blend mode that paints only where a chunk already holds ground. The
     * textures of neighbouring chunks overlap, and light or shade painted
     * past a chunk's own tiles came out twice in the overlap.
     */
    groundOnlyBlend: function() {
      var r = this.renderer;
      if (r.type !== Phaser.WEBGL) return Phaser.BlendModes.SOURCE_ATOP;
      return r.addBlendMode([r.gl.DST_ALPHA, r.gl.ONE_MINUS_SRC_ALPHA], r.gl.FUNC_ADD);
    },

    /** Paint one chunk: the ground, then the shade, shadows and lantern light lying on it */
    bakeChunk: function(rt, chunk, rect) {
      var L = this.level, R = this.reveal;
      var tiles = this.world.chunkTiles(chunk);
      var baked = this.groundBaked;
      var i, idx, t, p, alpha;
      rt.beginDraw();
      this.renderer.setBlendMode(Phaser.BlendModes.NORMAL);     // batchDrawFrame keeps whatever was on: additive, after a chunk with a lantern
      for (i = 0; i < tiles.length; i++) {
        idx = tiles[i];
        alpha = baked[idx] = CemReveal.alphaAt(R, idx);
        if (alpha <= 0) continue;
        t = L.tiles[idx];
        p = IsoModel.gridToIso(t.gx, t.gy);
        rt.batchDrawFrame(this.groundKey, this.frames[idx], p.x - rect.left - TILE_W / 2, p.y - rect.top - TILE_H / 2, alpha, DUSK);
      }
      var first = L.tiles[tiles[0]];
      var pad = this.world.SHADOW_PAD, size = this.world.CHUNK;
      var near = [];
      this.bakeStamp.setBlendMode(this.onGround);
      for (var gy = first.gy - pad; gy < first.gy + size + pad; gy++) {
        for (var gx = first.gx - pad; gx < first.gx + size + pad; gx++) {
          t = GridKit.tileAt(L, gx, gy);
          if (t && CemReveal.alphaAt(R, this.idx(gx, gy)) > 0) near.push(t);
        }
      }
      for (i = 0; i < near.length; i++) this.bakeShade(rt, rect, near[i]);
      for (i = 0; i < near.length; i++) this.bakeLight(rt, rect, near[i]);
      this.bakeStamp.setTexture('glow_warm').setOrigin(0.5, 0.5).setRotation(0).setScale(LANTERN_GLOW.scale).clearTint();
      var half = 80 * LANTERN_GLOW.scale;
      for (i = 0; i < this.lanternGlows.length; i++) {
        var g = this.lanternGlows[i];
        if (g.x + half < rect.left || g.x - half > rect.left + rect.w || g.y + half < rect.top || g.y - half > rect.top + rect.h) continue;
        alpha = CemReveal.alphaAt(R, g.idx);
        if (alpha <= 0) continue;
        this.bakeStamp.setAlpha(LANTERN_GLOW.alpha * alpha);
        rt.batchDraw(this.bakeStamp, g.x - rect.left, g.y - rect.top);
      }
      this.renderer.setBlendMode(Phaser.BlendModes.NORMAL);     // endDraw copies the result over with whatever is on
      rt.endDraw();
    },

    bakeShade: function(rt, rect, t) {
      var L = this.level, idx = this.idx(t.gx, t.gy), stamp = this.bakeStamp;
      var spec = STANDING[t.kind] || this.standing[idx];
      if (!spec) return;
      var alpha = CemReveal.alphaAt(this.reveal, idx);
      var p = IsoModel.gridToIso(t.gx, t.gy);
      stamp.clearTint().setTexture('xmas_shade').setOrigin(0.5, 0.5).setRotation(0).setScale(spec.shade).setAlpha(0.75 * alpha);
      rt.batchDraw(stamp, p.x - rect.left, p.y - rect.top);
      if (!spec.h) return;
      var lamps = L.nearLights[idx] || [];
      for (var i = 0; i < lamps.length; i++) {
        var sh = IsoModel.castShadow({ gx: t.gx, gy: t.gy, height: spec.h, radius: spec.r }, GridKit.lampPoint(L, L.lights[lamps[i]]));
        if (!sh) continue;
        stamp.setTexture('cast_shadow').setOrigin(0.12, 0.5).setRotation(sh.angle).setScale(sh.length / 100, sh.width / 26)
          .setAlpha(Math.min(1, sh.alpha / 0.6) * 0.45 * alpha);
        rt.batchDraw(stamp, p.x - rect.left, p.y - rect.top);
      }
    },

    /** The warm pool under a lantern and on the doorstep of a house */
    bakeLight: function(rt, rect, t) {
      if (t.kind !== 'lantern' && t.kind !== 'door') return;
      var p = IsoModel.gridToIso(t.gx, t.gy);
      this.bakeStamp.setTexture('xmas_pool').setOrigin(0.5, 0.5).setRotation(0).setScale(t.kind === 'door' ? 0.9 : 1.5)
        .setAlpha(CemReveal.alphaAt(this.reveal, this.idx(t.gx, t.gy))).clearTint();
      rt.batchDraw(this.bakeStamp, p.x - rect.left, p.y - rect.top);
    },

    // --- What stands on it ---------------------------------------------------------

    buildProps: function() {
      var L = this.level, tree = null;
      for (var i = 0; i < L.tiles.length; i++) {
        var t = L.tiles[i];
        this.tileProps[i] = [];
        var spec = XmasTextures.propFor(t);
        var entry = spec && XmasTextures.sprite(this, spec.name);
        if (!entry) continue;
        this.addTileProp(i, this.placeSprite(entry, t.gx, t.gy, spec));
        var p = IsoModel.gridToIso(t.gx, t.gy);
        if (t.kind === 'lantern') {
          this.lanternGlows.push({ x: p.x + (entry.light.x - entry.anchor.x) * entry.w, y: p.y + (entry.light.y - entry.anchor.y) * entry.h, idx: i });
        }
        if (t.kind === 'xmas_tree') {
          this.hangBulbs(i, t, p, entry);
          tree = t;
        }
      }
      if (tree) this.castTreeGlow(tree);     // once every tile has its list: the pools lie on the tiles round it
    },

    /**
     * Something on a tile that comes out of the haze with it (applyTile). An
     * image may carry `ownTint` (the light does not colour it) and `share`
     * (how solid it is at most).
     */
    addTileProp: function(i, img, opts) {
      var t = this.level.tiles[i];
      this.tileProps[i].push(img);
      this.world.addProp(img, t.gx, t.gy, opts);
      return img;
    },

    /** It leaves its tile; the caller destroys it, or plays it out first */
    dropTileProp: function(i, img) {
      var k = this.tileProps[i].indexOf(img);
      if (k !== -1) this.tileProps[i].splice(k, 1);
      this.world.dropProp(img);
    },

    /** The colours of the tree's lights lying on the snow round it */
    castTreeGlow: function(t) {
      var L = this.level, R = this.reveal, G = TREE_GLOW;
      for (var k = 0; k < G.pools; k++) {
        var a = (k + 0.5) / G.pools * Math.PI * 2;
        var gx = t.gx + Math.cos(a) * G.ring, gy = t.gy + Math.sin(a) * G.ring;
        var tile = GridKit.tileAt(L, Math.round(gx), Math.round(gy));
        if (!tile) continue;
        var i = this.idx(tile.gx, tile.gy), p = IsoModel.gridToIso(gx, gy);
        var img = this.add.image(p.x, p.y, 'xmas_pool_white').setScale(G.scale);
        img.ownTint = BULBS[k % BULBS.length];
        img.share = G.high;
        this.addTileProp(i, img, { ground: true });
        if (REDUCED_MOTION) continue;
        img.cemTween = this.tweens.add({
          targets: img, share: { from: G.high, to: G.low }, duration: 1400 + (k * 389) % 900, yoyo: true, repeat: -1,
          ease: 'Sine.easeInOut', delay: (k * 271) % 1200,
          onUpdate: (function(img, i) { return function() { img.setAlpha(CemReveal.alphaAt(R, i) * img.share); }; })(img, i)
        });
      }
    },

    /** Coloured lights wound round the tree in the square, each on its own blink */
    hangBulbs: function(i, t, p, entry) {
      var H = entry.h * entry.anchor.y;
      for (var b = 0; b < 26; b++) {
        var k = (b + 0.5) / 26;                                   // 0 at the skirt, 1 under the star
        var half = entry.w * 0.4 * (1 - k * 0.86);
        var img = this.add.image(p.x + Math.sin(b * 2.4) * half, p.y - H * (0.14 + k * 0.66) + Math.abs(Math.cos(b * 2.4)) * 8, 'xmas_bulb')
          .setDepth(IsoModel.depthKey(t.gx, t.gy, LAYERS.token) + 0.5);
        img.ownTint = BULBS[b % BULBS.length];
        if (!REDUCED_MOTION) {
          img.cemTween = this.tweens.add({ targets: img, scale: { from: 1.15, to: 0.55 }, duration: 700 + (b * 137) % 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        }
        this.addTileProp(i, img);
      }
    },

    /**
     * A house is one picture on several tiles, and no single depth is right
     * for it: what stands before its left wall may be farther back than what
     * stands behind its right one. It is hung as upright strips, one for each
     * tile along its two front walls, each sorted as that tile.
     */
    buildHouses: function() {
      var L = this.level, cottage = 0;
      for (var b = 0; b < L.buildings.length; b++) {
        var h = L.buildings[b];
        var entry = XmasTextures.sprite(this, h.role === 'santa' ? 'santa_house' : (h.role === 'stable' ? 'stable' : 'cottage_' + (cottage++ % 5)));
        if (!entry) continue;
        var rec = { strips: [], tiles: [], house: h, share: 1 };
        var left = entry.anchor.x * entry.w - (h.w + h.h) / 2 * (TILE_W / 2);
        var count = h.w + h.h;
        for (var s = 0; s < count; s++) {
          var gx = h.x0 + Math.min(s, h.w - 1);
          var gy = h.y0 + h.h - 1 - Math.max(0, s - h.w);
          var x0 = s === 0 ? 0 : Math.round(left + s * TILE_W / 2);
          var x1 = s === count - 1 ? entry.w : Math.round(left + (s + 1) * TILE_W / 2);
          var img = this.placeSprite(entry, h.x0, h.y0).setCrop(x0, 0, x1 - x0, entry.h);
          img.setDepth(IsoModel.depthKey(gx, gy, LAYERS.token));
          this.world.addProp(img, gx, gy);
          rec.strips.push(img);
        }
        for (var y = h.y0; y <= h.door.gy; y++) {
          for (var x = h.x0; x < h.x0 + h.w; x++) rec.tiles.push(this.idx(x, y));
        }
        this.houses.push(rec);
      }
    },

    // --- Air ---------------------------------------------------------------------

    buildHaze: function() {
      this.haze = this.add.image(0, 0, 'xmas_haze').setScrollFactor(0).setDepth(1e6);
      this.onResize(this.scale.width, this.scale.height);
    },

    onResize: function(w, h) {
      var zoom = this.cameras.main.zoom;
      this.haze.setPosition(w / 2, h / 2).setDisplaySize(w / zoom + 4, h / zoom + 4);
      this.hazeZoom = zoom;
    },

    /** Flakes are plain images laid out anew each frame (XmasSnow.flakeAt): no emitter, so they can drift with the view */
    buildSnowfall: function() {
      this.snow = XmasSnow.create(this.level.seed);
      this.trail = XmasSnow.trail();
      this.markImgs = this.snow.imgs = [];
      this.animals = XmasAnimals.attach(this);
      this.marksAt = 0;
      this.flakes = [];
      this.flakePos = { x: 0, y: 0, scale: 1, alpha: 1 };
      this.flakeScroll = { x: 0, y: 0, mx: null, my: null };
      if (REDUCED_MOTION) return;
      for (var i = 0; i < XmasSnow.CFG.FLAKES; i++) {
        this.flakes.push(this.add.image(0, 0, 'xmas_flake').setScrollFactor(0).setDepth(1e6 + 1).setVisible(false));
      }
    },

    updateSnowfall: function(delta) {
      var L = this.level, snow = this.snow, cam = this.cameras.main;
      var strength = XmasSnow.tick(snow, L.clockMs, L.paused ? 0 : Math.min(delta || 16, 50));
      this.haze.setAlpha(HAZE_CLEAR + (1 - HAZE_CLEAR) * strength);
      if (snow.fallen - this.marksAt >= MARK_STEP * XmasSnow.CFG.FILL_S) {
        this.marksAt = snow.fallen;
        for (var m = 0; m < snow.marks.length; m++) this.showMark(snow, snow.marks[m]);
        this.animals.refill();
      }
      // how far the view has panned, in screen px, added up frame by frame: from scrollX * zoom a pinch
      // moved every flake by thousands of px, and the snow shot up the screen as the view zoomed in
      var fs = this.flakeScroll, z = cam.zoom;
      if (fs.mx !== null) {
        fs.x += (cam.midPoint.x - fs.mx) * z;
        fs.y += (cam.midPoint.y - fs.my) * z;
      }
      fs.mx = cam.midPoint.x;
      fs.my = cam.midPoint.y;
      if (!strength && !this.snowing) return;
      this.snowing = strength > 0;
      var w = this.scale.width, h = this.scale.height, p = this.flakePos;
      for (var i = 0; i < this.flakes.length; i++) {
        XmasSnow.flakeAt(i, L.clockMs, w, h, fs.x, fs.y, strength, p);
        var img = this.flakes[i];
        if (p.alpha <= 0) { img.setVisible(false); continue; }
        // a still object is zoomed about the middle of the screen with everything else: undo that
        img.setVisible(true).setPosition((p.x - w / 2) / z + w / 2, (p.y - h / 2) / z + h / 2).setScale(p.scale / z).setAlpha(p.alpha);
      }
    },

    // --- Tracks ----------------------------------------------------------------------

    /** The marks Mr Owl has made since the last frame */
    layTracks: function() {
      var o = GridKit.owlPos(this.level), snow = this.snow;
      var sledding = XmasSleigh.riding(this.level);
      if (sledding !== this.sledding) {                // on or off: no track joins the two
        this.sledding = sledding;
        this.world.bakeMinMs = sledding ? 100 : 250;   // at that speed the ground has to keep up, or tiles not yet painted cover a lantern's light
        this.trail = XmasSnow.trail();
      }
      var made = XmasSnow.follow(snow, this.trail, o.x, o.y, XmasModel.groundAt(this.level, o.x, o.y), sledding);
      for (var i = 0; i < made.length; i++) this.layMark(snow, made[i]);
    },

    /** Draw a new mark of a store (XmasSnow.create or .prints), in the place of the one whose slot it takes */
    layMark: function(store, mark) {
      var gx = Math.round(mark.x), gy = Math.round(mark.y);
      var p = IsoModel.gridToIso(mark.x, mark.y);
      var img = store.imgs[mark.slot], frame = mark.kind + '_' + mark.heading;
      if (img) {
        img.setFrame(frame).setPosition(p.x, p.y);
        this.world.moveProp(img, gx, gy);
      } else {
        img = store.imgs[mark.slot] = this.add.image(p.x, p.y, XmasTextures.MARKS, frame).setDepth(MARK_DEPTH).setTint(DUSK);
        this.world.addProp(img, gx, gy, { ground: true });
      }
      this.showMark(store, mark);
      // the ones about to be taken over fade a little with each new mark
      var C = XmasSnow.CFG, oldest = Math.max(0, store.made - store.max);
      for (var no = oldest; no < store.made - store.max + C.FADE_LAST; no++) this.showMark(store, store.marks[no % store.max]);
    },

    showMark: function(store, mark) {
      var alpha = XmasSnow.alphaOf(store, mark), img = store.imgs[mark.slot];
      if (!img) return;                                // made in this frame and not yet drawn
      this.world.setPropShown(img, alpha > 0.01);
      img.setAlpha(alpha);
    },

    // --- Mr Owl --------------------------------------------------------------------

    /** On the ice he skates: pushing, or standing on his blades while they carry him */
    owlClip: function(moving) {
      var o = GridKit.owlPos(this.level);
      if (XmasModel.groundAt(this.level, o.x, o.y) !== 'ice') return moving ? 'walk' : 'idle';
      return moving && this.lastStep && this.lastStep.pushing ? 'skate' : 'glide';
    },

    createPlayer: function() {
      Base.prototype.createPlayer.call(this);
      // snow throws the light back: his own lantern only warms it
      this.tweens.killTweensOf(this.owlPool);
      this.owlPool.setTexture('xmas_pool').clearTint().setBlendMode(Phaser.BlendModes.NORMAL).setScale(1.1).setAlpha(0.35);
      this.owlLamp.setAlpha(0.08);
      this.owlContact.setTexture('xmas_shade').clearTint().setScale(0.6).setAlpha(0.9);
    },

    /** From the sleigh he looks ahead, over his team */
    followPoint: function() {
      if (!XmasSleigh.riding(this.level)) return this.player;
      var f = this.level.sleigh.front, p = IsoModel.gridToIso(f.x, f.y);
      return { x: (this.player.x + p.x) / 2, y: (this.player.y + p.y) / 2 };
    },

    owlTintAt: function(light) {
      return mix(0xc9d4f4, 0xfff4e4, light);
    },

    /** Every third of a second while he moves: a step on snow, or a push on the ice */
    onStep: function(o) {
      if (typeof FX === 'undefined' || !FX.play) return;
      if (XmasSleigh.riding(this.level)) { this.team.onStep(); return; }
      var ground = XmasModel.groundAt(this.level, o.x, o.y);
      if (ground !== 'ice') { FX.play('crunch', { volume: ground === 'path' ? 0.35 : 0.6 }); return; }
      this.strokes = (this.strokes || 0) + 1;
      if (this.lastStep && this.lastStep.pushing && this.strokes % 2) FX.play('skate', { volume: 0.6 });
    },

    /** Into the bank: a soft thump, and a puff of snow */
    bumpBank: function(speed) {
      if (speed < 1.2 || this.time.now < (this.bumpAt || 0)) return;
      this.bumpAt = this.time.now + 400;
      if (typeof FX !== 'undefined' && FX.play) FX.play('snow-bump', { volume: Math.min(0.9, speed / 5) });
      this.puff({ x: this.player.x, y: this.player.y - 14 }, 7);
    },

    /** A little snow thrown up at a point of the map near Mr Owl */
    puff: function(at, count) {
      if (REDUCED_MOTION) return;
      for (var i = 0; i < count; i++) {
        var a = i / count * Math.PI * 2;
        var puff = this.add.image(at.x, at.y, 'xmas_flake').setDepth(this.player.depth + 1).setScale(0.8).setAlpha(0.95);
        this.world.placeDynamic(puff, this.level.owl.gx, this.level.owl.gy);
        this.tweens.add({ targets: puff, x: puff.x + Math.cos(a) * 30, y: puff.y + Math.sin(a) * 14 - 12, scale: 1.7, alpha: 0, duration: 420, ease: 'Quad.easeOut',
          onComplete: this.dropPuff, callbackScope: this, onCompleteParams: [puff] });
      }
    },

    dropPuff: function(tween, targets, puff) {
      this.world.removeDynamic(puff);
      puff.destroy();
    },

    // --- Out of the haze ---------------------------------------------------------------

    showAt: function(imgs, alpha, tint) {
      for (var i = 0; i < imgs.length; i++) {
        this.world.setPropShown(imgs[i], alpha > 0);
        if (alpha > 0) imgs[i].setAlpha(alpha * (imgs[i].share || 1)).setTint(imgs[i].ownTint === undefined ? tint : imgs[i].ownTint);
      }
    },

    /** The colour of whatever stands on a tile now: lit, in the dusk, or only remembered */
    tintAt: function(i) {
      return mix(SEEN, this.standingTint(i), CemReveal.litAt(this.reveal, i));
    },

    /** Screen px for a px of Mr Owl's sheet, before and after he has been made */
    owlScaleOf: function() {
      return OWL_H / this.textures.get('owl_xmas').customData.meta.figureHeight;
    },

    applyTile: function(i) {
      var imgs = this.tileProps[i];
      if (imgs.length) this.showAt(imgs, CemReveal.alphaAt(this.reveal, i), this.tintAt(i));
    },

    /** The tiles that should be in plain view: Mr Owl's, and on the sleigh his team's */
    inPlainView: function() {
      var L = this.level, at = [{ gx: L.owl.gx, gy: L.owl.gy }];
      if (XmasSleigh.riding(L)) XmasSleigh.team(L).forEach(function(d) { at.push({ gx: Math.round(d.x), gy: Math.round(d.y) }); });
      return at;
    },

    /** Trees and houses between him and the viewer turn see-through, and solid again when he has passed */
    thinOut: function(delta) {
      var L = this.level, step = THIN.perSecond * Math.min(delta || 16, 100) / 1000, key, i;
      var view = this.inPlainView(), hiding = {};
      for (var v = 0; v < view.length; v++) {
        for (i = 0; i < BEFORE_HIM.length; i++) {
          var t = GridKit.tileAt(L, view[v].gx + BEFORE_HIM[i][0], view[v].gy + BEFORE_HIM[i][1]);
          if (!t || t.kind !== 'tree') continue;
          key = this.idx(t.gx, t.gy);
          hiding[key] = true;
          if (this.thinned[key] === undefined) this.thinned[key] = 1;
        }
      }
      for (var h = 0; h < this.houses.length; h++) {
        var rec = this.houses[h], b = rec.house, behind = false;
        for (i = 0; i < view.length && !behind; i++) {
          for (var d = 1; d <= 4 && !behind; d++) {
            var x = view[i].gx + d, y = view[i].gy + d;
            behind = x >= b.x0 - 0.5 && x < b.x0 + b.w + 0.5 && y >= b.y0 - 0.5 && y < b.y0 + b.h + 0.5;
          }
        }
        rec.share = behind ? Math.max(THIN.alpha, rec.share - step) : Math.min(1, rec.share + step);
      }
      for (key in this.thinned) {
        if (!this.thinned.hasOwnProperty(key)) continue;
        var before = !!hiding[key];
        var was = this.thinned[key], now = before ? Math.max(THIN.alpha, was - step) : Math.min(1, was + step);
        if (now === was && before) continue;
        this.thinned[key] = now;
        for (var k = 0; k < this.tileProps[key].length; k++) this.tileProps[key][k].share = now;
        this.applyTile(+key);
        if (now === 1 && !before) delete this.thinned[key];
      }
    },

    /** A house shows as much as the most revealed of its tiles */
    afterReveal: function() {
      for (var h = 0; h < this.houses.length; h++) {
        var rec = this.houses[h], alpha = 0, lit = 0, light = 0;
        for (var i = 0; i < rec.tiles.length; i++) {
          alpha = Math.max(alpha, CemReveal.alphaAt(this.reveal, rec.tiles[i]));
          lit = Math.max(lit, CemReveal.litAt(this.reveal, rec.tiles[i]));
          light = Math.max(light, this.level.lightMap[rec.tiles[i]]);
        }
        var tint = mix(SEEN, mix(DUSK, LIT, Math.max(0.45, light)), lit);     // its own windows light it
        alpha *= rec.share;
        if (alpha === rec.alpha && tint === rec.tint) continue;
        rec.alpha = alpha;
        rec.tint = tint;
        this.showAt(rec.strips, alpha, tint);
      }
    },

    refreshVisibility: function() {
      this.updateReveal();
      for (var i = 0; i < this.level.tiles.length; i++) this.applyTile(i);
      this.world.update(true);
      this.updateGround();
    },

    update: function(time, delta) {
      var cb = this.callbacks();
      var keys = this.readKeys();
      if (keys && cb.onSteer) cb.onSteer(keys.x, keys.y);
      var t0 = this.perf ? performance.now() : 0;
      var step = cb.onFrame ? cb.onFrame(Math.min(delta || 16, 50)) : null;
      if (this.perf) this.perf.mark(performance.now() - t0);
      this.lastStep = step;
      this.syncOwl(step ? step.vx : 0, step ? step.vy : 0);
      this.layTracks();
      if (step && step.bump) this.bumpBank(step.bump);
      this.updateReveal();
      this.updateOwlLighting();
      this.team.update(time, delta);
      this.folk.update(time);
      this.animals.update(delta);
      this.thinOut(delta);
      this.followOwl(delta);
      if (this.cameras.main.zoom !== this.hazeZoom) this.onResize(this.scale.width, this.scale.height);
      this.world.update(false);
      this.updateGround();
      this.updateSnowfall(delta);
      if (this.perf) this.perf.frame();
    }
  });

  return { BootScene: BootScene, VillageScene: VillageScene, HAZE: HAZE };
})();
