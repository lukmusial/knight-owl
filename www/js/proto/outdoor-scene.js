/**
 * OutdoorScene
 * The Phaser scene both outdoor levels are built on (the Halloween cemetery
 * and Santa's village): Mr Owl and his light, the camera that follows him,
 * steering by drag, keys, tap and pinch, and the ground coming up out of the
 * dark (or the haze) as he approaches. It draws nothing of its own level; a
 * level's scene extends it and answers:
 *
 *   groundFrame(tile)   frame of the ground atlas for a tile
 *   groundTint(idx)     light on a tile's ground
 *   applyTile(idx)      put a tile's sprites where its reveal says
 *   onStep(owl)         the sound and mark of a footstep
 *   afterReveal()       anything else that follows the reveal each frame
 *   onResize(w, h)      lay out what is fixed to the screen
 *   owlTintAt(light)    the light on Mr Owl himself
 *   owlClip(moving)     the clip he plays, 'walk' and 'idle' unless the level has more
 *
 * and sets `level`, `world` (CemWorld), `reveal` (CemReveal), `revealOut`,
 * `groundBaked`, `groundPending`, `groundSprites` and `groundFree` in create().
 */

var OutdoorScene = (function() {
  var TILE_H = 64;
  var OWL3D_H = 118;
  var LAYERS = { floor: 0, wall: 1, token: 2, fx: 3 };
  var SHADOW_BAND = -100000;
  var GROUND_SPRITE_DEPTH = -250000;   // ground drawn as tile sprites while it is still coming up, under any light on the floor
  var GROUND_SPRITE_GAP = 0.03;        // a tile sprite bridges the ground only when its peak is this far past the chunk's bake
  var OWL_CASTER = { h: 0.9, r: 0.22 };
  var REDUCED_MOTION = (typeof window !== 'undefined' && typeof window.matchMedia === 'function')
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;

  var Scene = new Phaser.Class({
    Extends: Phaser.Scene,

    /**
     * @param {string} key - Phaser scene key
     * @param {Object} names - { callbacks: registry key of the flow's callbacks,
     *   ground: texture key of the ground atlas, owl: texture key of Mr Owl's sheet,
     *   owlHeight: his height on screen in px (default OWL3D_H) }
     */
    initialize: function OutdoorScene(key, names) {
      Phaser.Scene.call(this, { key: key });
      this.callbacksKey = names.callbacks;
      this.groundKey = names.ground;
      this.owlKey = names.owl;
      this.owlHeight = names.owlHeight || OWL3D_H;
    },

    callbacks: function() {
      return this.registry.get(this.callbacksKey) || {};
    },

    afterReveal: function() {},
    onResize: function() {},

    owlClip: function(moving) {
      return moving ? 'walk' : 'idle';
    },

    /** The light on Mr Owl himself where a tile's lantern light is `lvl` (0..1) */
    owlTintAt: function(lvl) {
      var k = 0.55 + 0.45 * lvl;
      return (Math.round(255 * k) << 16) | (Math.round(240 * k) << 8) | Math.round(230 * k);
    },

    // --- Placing things --------------------------------------------------------

    idx: function(gx, gy) {
      return gy * this.level.W + gx;
    },

    /** Position a prop by its floor anchor on a footprint centre */
    placeSprite: function(entry, gx, gy, opts) {
      opts = opts || {};
      var fw = entry.footprint ? entry.footprint.w : 1, fh = entry.footprint ? entry.footprint.h : 1;
      var p = IsoModel.gridToIso(gx + (fw - 1) / 2, gy + (fh - 1) / 2);
      var img = this.add.image(p.x + (opts.dx || 0), p.y + (opts.dy || 0), entry.key)
        .setOrigin(entry.anchor.x, entry.anchor.y);
      var depthTile = { gx: gx + fw - 1, gy: gy + fh - 1 };
      img.setDepth((opts.band || 0) + IsoModel.depthKey(depthTile.gx, depthTile.gy, opts.layer !== undefined ? opts.layer : LAYERS.token) + (opts.dz || 0));
      if (opts.scale) img.setScale(opts.scale);
      if (opts.flip) img.setFlipX(true);
      if (opts.alpha !== undefined) img.setAlpha(opts.alpha);
      return img;
    },

    placeShadow: function(img, gx, gy, sh, offY) {
      var p = IsoModel.gridToIso(gx, gy);
      p.y += offY || 0;
      img.setPosition(p.x, p.y).setRotation(sh.angle)
        .setScale(sh.length / 100, sh.width / 26)
        .setAlpha(Math.min(1, sh.alpha / 0.6))
        .setDepth(SHADOW_BAND + (gx + gy) * 4 + 0.1);
      return img;
    },

    // --- Mr Owl ----------------------------------------------------------------

    createPlayer: function() {
      this.highlight = this.add.image(0, 0, 'highlight_ring').setDepth(0).setVisible(false);
      this.tapRing = this.add.image(0, 0, 'reach_ring').setDepth(0).setVisible(false);
      var key = this.owlKey;
      var owlSheet = this.textures.exists(key) ? (this.textures.get(key).customData.meta || {}) : null;
      this.owlFacings = (owlSheet && owlSheet.facings) || ['front', 'back'];
      this.owl3d = !!owlSheet && this.anims.exists(key + '_walk_' + this.owlFacings[0]);
      this.owlFacing = this.owlFacings[0];
      if (this.owl3d) {
        var meta = owlSheet;
        var pivot = meta.pivot || { x: 0.52, y: 0.91 };
        this.owlScale = this.owlHeight / (meta.figureHeight || 160);
        this.player = this.add.sprite(0, 0, key, this.owlFacing + '_idle_0').setOrigin(pivot.x, pivot.y).setScale(this.owlScale).setVisible(false);
        this.playerHasWalk = true;
      } else {
        var hasFrames = this.textures.exists('owl') && this.textures.get('owl').has('idle');
        this.player = this.add.sprite(0, 0, 'owl', hasFrames ? 'idle' : undefined).setOrigin(0.5, 0.96).setVisible(false);
        this.playerHasWalk = hasFrames && this.anims.exists('owl_walk');
      }
      this.playerBob = null;
      this.owlShadows = [0, 1].map(function() {
        return this.add.image(0, 0, 'cast_shadow').setOrigin(0.12, 0.5).setVisible(false);
      }, this);
      this.owlTint = null;
      this.owlContact = this.add.image(0, 0, 'glow_warm').setTint(0x000000).setScale(0.42, 0.2).setAlpha(0.55).setVisible(false);
      // Mr Owl carries his own light: a warm pool that travels with him, so the
      // ground he walks on is lit and not merely uncovered
      this.owlPool = this.add.image(0, 0, 'light_pool').setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.42).setScale(1.5).setTint(0xffd9a0).setDepth(-99000).setVisible(false);
      this.owlLamp = this.add.image(0, 0, 'glow_warm').setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.35).setScale(0.8).setTint(0xffe2b0).setDepth(-98999).setVisible(false);
      this.world.floorGlowLayer.add([this.owlPool, this.owlLamp]);
      if (!REDUCED_MOTION) {
        this.tweens.add({ targets: this.owlPool, alpha: 0.5, scale: 1.62, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      if (!REDUCED_MOTION) {
        this.tweens.add({ targets: this.highlight, scaleX: 1.08, scaleY: 1.08, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        this.startIdle();
      }
    },

    startIdle: function() {
      if (this.owl3d) {
        if (!REDUCED_MOTION) this.player.play(this.owlKey + '_' + this.owlClip(false) + '_' + this.owlFacing, true);
        return;
      }
      if (REDUCED_MOTION || this.playerBob) return;
      this.playerBob = this.tweens.add({ targets: this.player, scaleY: 1.03, scaleX: 0.985, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    },

    stopIdle: function() {
      if (this.playerBob) { this.playerBob.stop(); this.playerBob = null; }
      if (!this.owl3d) this.player.setScale(1, 1);
    },

    /**
     * Point Mr Owl along a grid direction. Eight screen directions come out
     * of the five rendered facings, three of them mirrored.
     */
    faceOwl: function(gx, gy) {
      var f = CemMonsters.facingFor(gx, gy, this.owlFacings);
      this.owlFacing = f.facing;
      this.player.setFlipX(f.flip);
    },

    updatePlayerDepth: function() {
      var feetY = this.player.y - 12;
      this.player.setDepth((feetY / (TILE_H / 2)) * 4 + LAYERS.token + 1);
      if (this.world) {
        var o = GridKit.owlPos(this.level);
        this.world.placeDynamic(this.player, o.gx, o.gy);
        this.world.placeDynamic(this.owlContact, o.gx, o.gy);
        for (var i = 0; i < this.owlShadows.length; i++) this.world.placeDynamic(this.owlShadows[i], o.gx, o.gy);
      }
    },

    /** Snap the owl sprite onto a tile (respawn, teleport, boot) */
    placeOwl: function(g, instant) {
      var p = IsoModel.gridToIso(g.gx, g.gy);
      this.player.setPosition(p.x, p.y + 12).setVisible(true);
      this.updatePlayerDepth();
      this.highlight.setVisible(false);
      this.focusOn(p.x, p.y, instant);
    },

    /**
     * Put the sprite where the model says Mr Owl is, every frame. Walking
     * animation and facing come from his velocity.
     */
    syncOwl: function(vx, vy) {
      var o = GridKit.owlPos(this.level);
      var p = IsoModel.gridToIso(o.x, o.y);
      this.player.setPosition(p.x, p.y + 12);
      this.updatePlayerDepth();
      var moving = (vx * vx + vy * vy) > 0.0025;
      if (moving) {
        this.faceOwl(vx, vy);
        if (this.owl3d) this.player.play(this.owlKey + '_' + this.owlClip(true) + '_' + this.owlFacing, true);
        else if (this.playerHasWalk && !this.walking) this.player.play('owl_walk');
        if (!this.walking) { this.stopIdle(); this.walking = true; }
        this.stepAt = this.stepAt || 0;
        if (this.time.now > this.stepAt) {
          this.onStep(o);
          this.stepAt = this.time.now + 330;
        }
      } else if (this.walking) {
        this.walking = false;
        if (!this.owl3d && this.playerHasWalk) { this.player.stop(); this.player.setFrame('idle'); }
        this.startIdle();
      }
    },

    /**
     * Mr Owl's shadows from the two nearest lanterns and his brightness
     */
    updateOwlLighting: function() {
      if (!this.player || !this.owlShadows) return;
      var shadows = this.owlShadows;
      if (!this.player.visible) {
        shadows.forEach(function(sh) { sh.setVisible(false); });
        this.owlContact.setVisible(false);
        if (this.owlPool) this.owlPool.setVisible(false);
        if (this.owlLamp) this.owlLamp.setVisible(false);
        return;
      }
      var feet = IsoModel.isoToGridExact(this.player.x, this.player.y - 12);
      var L = this.level;
      var lights = L.lights;
      // the two nearest lanterns come from the cached map, no per-frame scan
      var tileIdx = GridKit.index(L, Math.max(0, Math.min(L.W - 1, Math.round(feet.gx))), Math.max(0, Math.min(L.H - 1, Math.round(feet.gy))));
      var nearIdx = (L.nearLights && L.nearLights[tileIdx]) || [];
      var near = [];
      for (var ni = 0; ni < nearIdx.length && ni < shadows.length; ni++) near.push({ t: lights[nearIdx[ni]] });
      for (var i = 0; i < shadows.length; i++) {
        var sh = near[i] ? IsoModel.castShadow({ gx: feet.gx, gy: feet.gy, height: OWL_CASTER.h, radius: OWL_CASTER.r }, near[i].t) : null;
        if (!sh) { shadows[i].setVisible(false); continue; }
        this.placeShadow(shadows[i], feet.gx, feet.gy, sh, 12).setVisible(true);
      }
      var fp = IsoModel.gridToIso(feet.gx, feet.gy);
      this.owlContact.setPosition(fp.x, fp.y + 12).setDepth(SHADOW_BAND + (feet.gx + feet.gy) * 4 + 0.2).setVisible(true);
      this.owlPool.setPosition(fp.x, fp.y + 10).setVisible(true);
      this.owlLamp.setPosition(fp.x, fp.y - 26).setVisible(true);
      var lvl = (L.lightMap && L.lightMap[tileIdx] !== undefined) ? L.lightMap[tileIdx] : IsoModel.lightLevel(feet.gx, feet.gy, lights);
      var tint = this.owlTintAt(lvl);
      if (tint !== this.owlTint) { this.player.setTint(tint); this.owlTint = tint; }
    },

    // --- Out of the dark -------------------------------------------------------

    /**
     * Every frame: move the reveal window with Mr Owl and touch only the
     * tiles whose factor moved, whatever the level adds (afterReveal), and the chunks whose ground
     * brightened a step.
     */
    updateReveal: function() {
      var t0 = this.perf ? performance.now() : 0;
      var o = GridKit.owlPos(this.level);
      var out = CemReveal.update(this.reveal, o.x, o.y, this.revealOut);
      for (var i = 0; i < out.changed.length; i++) {
        var idx = out.changed[i];
        this.applyTile(idx);
        this.groundPending[idx] = true;     // its peak may have risen past what its chunk holds
      }
      this.afterReveal();
      if (this.perf) { this.perf.lastReveal = performance.now() - t0; this.perf.markReveal(this.perf.lastReveal); }
    },

    /**
     * Mr Owl crossed onto another tile (or was put on one): bring the reveal
     * up to date now rather than at the next frame. The model's lists of
     * tiles it just remembered and tiles whose `vis` changed (`newlySeen`
     * and `visChanged`, drained by the flow after this call) are not needed:
     * the reveal window brightens the ground on its own as he approaches.
     */
    onTilesRevealed: function() {
      this.updateReveal();
    },

    /**
     * Ground that has come up since its chunk was baked is drawn as a tile
     * sprite over the chunk (or under it, in a level's `groundSpriteLayer`),
     * at the alpha that composites to what the tile should show now (both
     * are the same picture, so coverage 1 - (1 - baked)(1 - sprite) = peak,
     * whichever is on top). The chunk is marked for a repaint
     * and, once it holds the new value, the sprite goes. Runs after the
     * world has baked this frame, so the two never disagree on a frame.
     */
    updateGround: function() {
      var L = this.level, R = this.reveal, W = this.world;
      var baked = this.groundBaked;
      var pending = this.groundPending;
      var dirty = null;
      for (var key in pending) {
        if (!pending.hasOwnProperty(key)) continue;
        var idx = +key;
        var t = L.tiles[idx];
        var target = CemReveal.alphaAt(R, idx);
        var have = W.isLive(W.chunkIndexOf(t.gx, t.gy)) ? baked[idx] : target;   // an unpainted chunk bakes the current value when it comes
        if (target <= have + 1e-4) {
          delete pending[key];
          this.releaseGround(idx);
          continue;
        }
        (dirty || (dirty = [])).push(idx);
        // a bake a few frames behind is a step too small to see; a sprite
        // only bridges a gap that would show
        if (target - have < GROUND_SPRITE_GAP && !this.groundSprites[idx]) continue;
        var img = this.groundSprites[idx] || this.acquireGround(idx, t);
        img.setAlpha(have >= 1 ? 0 : 1 - (1 - target) / (1 - have));
      }
      if (dirty) W.markSeen(dirty);
    },

    acquireGround: function(idx, t) {
      var img = this.groundFree.pop();
      var frame = this.groundFrame(t);
      var p = IsoModel.gridToIso(t.gx, t.gy);
      if (!img) {
        img = this.add.image(p.x, p.y, this.groundKey, frame).setOrigin(0.5, 0.5);
        (this.groundSpriteLayer || this.world.floorLayer).add(img);
      } else {
        img.setTexture(this.groundKey, frame).setPosition(p.x, p.y).setVisible(true);
      }
      img.setDepth(GROUND_SPRITE_DEPTH + IsoModel.depthKey(t.gx, t.gy, 0)).setTint(this.groundTint(idx));
      this.groundSprites[idx] = img;
      return img;
    },

    releaseGround: function(idx) {
      var img = this.groundSprites[idx];
      if (!img) return;
      delete this.groundSprites[idx];
      img.setVisible(false);
      this.groundFree.push(img);
    },

    // --- Camera ----------------------------------------------------------------

    hudOffset: function() {
      var top = document.querySelector('.hud-top');
      var dock = document.querySelector('.hud-dock');
      var vw = window.innerWidth, vh = window.innerHeight;
      var t = top ? top.getBoundingClientRect().bottom : 0;
      var free = { left: 0, right: vw, top: Math.max(0, t), bottom: vh };
      if (dock) {
        var r = dock.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          var sideColumn = r.left > vw / 2 && r.height > vh / 2;
          if (sideColumn) free.right = Math.min(free.right, r.left);
          else free.bottom = Math.min(free.bottom, r.top);
        }
      }
      return { x: vw / 2 - (free.left + free.right) / 2, y: vh / 2 - (free.top + free.bottom) / 2 };
    },

    focusOn: function(x, y, instant) {
      var cam = this.cameras.main;
      var off = this.hudOffset();
      var tx = x + off.x / cam.zoom;
      var ty = y + off.y / cam.zoom;
      if (instant || REDUCED_MOTION) cam.centerOn(tx, ty);
      else cam.pan(tx, ty, 550, 'Sine.easeInOut', true);
    },

    setupCamera: function() {
      var self = this;
      var b = this.level.bounds;
      var cam = this.cameras.main;
      cam.setBounds(b.x - 400, b.y - 400, b.width + 800, b.height + 800);
      var w = this.scale.width || 800;
      cam.setZoom(w < 600 ? 0.8 : Math.max(0.65, Math.min(1, w / 1000)));
      this.scale.on('resize', function(size) {
        cam.setSize(size.width, size.height);
        self.onResize(size.width, size.height);
        self.followOffset = self.hudOffset();
        if (self.player && self.player.visible) self.focusOn(self.player.x, self.player.y - 12, true);
        self.world.update(true);
      });
    },

    /** What the camera keeps in the middle: Mr Owl, unless the level knows better */
    followPoint: function() {
      return this.player;
    },

    /** Every frame: the camera drifts after Mr Owl, and two fingers zoom it */
    followOwl: function(delta) {
      var cam = this.cameras.main;
      var p1 = this.input.pointer1, p2 = this.input.pointer2;
      if (this.player && this.player.visible) {
        var at = this.followPoint();
        var tx = at.x + this.followOffset.x / cam.zoom;
        var ty = at.y + this.followOffset.y / cam.zoom;
        var k2 = 1 - Math.pow(0.002, Math.min(delta || 16, 100) / 1000);
        var mx = cam.midPoint.x, my = cam.midPoint.y;
        cam.centerOn(mx + (tx - mx) * k2, my + (ty - my) * k2);
      }
      var pinch = this.pinchState();
      if (p1 && p2 && p1.isDown && p2.isDown) {
        var d = Math.max(1, Phaser.Math.Distance.Between(p1.x, p1.y, p2.x, p2.y));
        if (!pinch || !pinch.live) {
          // two fingers again: measure from here, not from where an earlier pair left off
          if (!pinch) {
            var cb = this.callbacks();
            if (cb.onSteer) cb.onSteer(0, 0);        // the first finger may have been steering
          }
          this.setPinch({ dist: d, zoom: cam.zoom, live: true });
        } else cam.setZoom(Phaser.Math.Clamp(pinch.zoom * (d / pinch.dist), 0.4, 2));
      } else if (pinch) {
        // checked every frame, not only when a finger lifts over the map: lifted over the dock or
        // off the screen, it never said so there, and the pinch held one finger's steering off for good
        pinch.live = false;
        if (!(p1 && p1.isDown) && !(p2 && p2.isDown)) this.setPinch(null);
      }
    },

    // --- Input -----------------------------------------------------------------

    setInputEnabled: function(enabled) {
      this.inputEnabled = !!enabled;
    },

    /** Brief ring on a tapped tile */
    showTap: function(gx, gy) {
      var p = IsoModel.gridToIso(gx, gy);
      this.tapRing.setPosition(p.x, p.y).setDepth(SHADOW_BAND + IsoModel.depthKey(gx, gy, LAYERS.floor) + 0.7).setAlpha(1).setVisible(true);
      if (this.tapTween) this.tapTween.stop();
      var self = this;
      this.tapTween = this.tweens.add({ targets: this.tapRing, alpha: 0, duration: 900, onComplete: function() { self.tapRing.setVisible(false); } });
    },

    setupInput: function() {
      var self = this;
      var cam = this.cameras.main;
      var drag = null;
      var pinch = null;

      // One finger on the map steers Mr Owl (drag away from where you pressed);
      // a tap without dragging walks him there. The camera always follows him.
      var STEER_MAX = 70;
      this.input.on('pointerdown', function(pointer) {
        if (!self.inputEnabled) return;
        drag = { x: pointer.x, y: pointer.y, moved: 0, steering: false };
      });
      this.input.on('pointermove', function(pointer) {
        if (!drag || !pointer.isDown || pinch) return;
        var dx = pointer.x - drag.x, dy = pointer.y - drag.y;
        drag.moved = Math.sqrt(dx * dx + dy * dy);
        if (drag.moved < 12) return;
        drag.steering = true;
        var d = Math.min(STEER_MAX, drag.moved);
        var cb = self.callbacks();
        if (cb.onSteer) cb.onSteer(dx / drag.moved * d / STEER_MAX, dy / drag.moved * d / STEER_MAX);
      });
      // a finger lifted over the dock, a card or off the screen comes as pointerupoutside: it ends a drag too, but taps nothing
      function lift(pointer, overMap) {
        var wasPinch = !!pinch;
        if (!self.input.pointer1.isDown && !self.input.pointer2.isDown) pinch = null;
        if (!drag) return;
        var steering = drag.steering;
        var moved = drag.moved;
        drag = null;
        var cb = self.callbacks();
        if (steering && cb.onSteer) cb.onSteer(0, 0);
        if (self.input.pointer1.isDown || self.input.pointer2.isDown) return;
        if (!overMap || wasPinch || steering || moved > 8 || !self.inputEnabled) return;
        var world = cam.getWorldPoint(pointer.x, pointer.y);
        var g = IsoModel.isoToGrid(world.x, world.y);
        if (cb.onTileTap) cb.onTileTap(g.gx, g.gy);
      }
      this.input.on('pointerup', function(pointer) { lift(pointer, true); });
      this.input.on('pointerupoutside', function(pointer) { lift(pointer, false); });
      this.input.on('wheel', function(pointer, objects, dx, dy) {
        cam.setZoom(Phaser.Math.Clamp(cam.zoom * (dy > 0 ? 0.9 : 1.1), 0.4, 2));
        self.world.update(true);
      });
      this.pinchState = function() { return pinch; };
      this.setPinch = function(v) { pinch = v; };
    },

    /** Arrow keys and WASD steer like the stick */
    readKeys: function() {
      if (!this.keys) return null;
      var k = this.keys;
      var x = (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0);
      var y = (k.down.isDown || k.s.isDown ? 1 : 0) - (k.up.isDown || k.w.isDown ? 1 : 0);
      if (!x && !y) return this.keyVec ? (this.keyVec = null, { x: 0, y: 0 }) : null;
      var len = Math.sqrt(x * x + y * y);
      this.keyVec = { x: x / len, y: y / len };
      return this.keyVec;
    }
  });

  return { Scene: Scene, LAYERS: LAYERS, SHADOW_BAND: SHADOW_BAND, OWL3D_H: OWL3D_H, REDUCED_MOTION: REDUCED_MOTION };
})();
