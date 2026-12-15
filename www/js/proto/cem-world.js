/**
 * CemWorld
 * Rendering scaffolding for the cemetery: the grounds are four times bigger
 * than a dungeon, so nothing is drawn per tile any more.
 *
 *  - Ground, baked shadows and lantern pools are painted into 8x8-tile
 *    chunks (pooled render textures) that are created as the camera reaches
 *    them and recycled when it leaves.
 *  - Props live in depth bands (one Phaser Layer per diagonal strip), so
 *    moving Mr Owl or a monster re-sorts one band instead of the whole scene.
 *  - Culling works on cells (a band crossed with a column), not on tiles.
 *
 * The scene owns the sprites; this module owns where they are drawn.
 */

var CemWorld = (function() {
  var TILE_W = 128, TILE_H = 64;
  var CHUNK = 8;                  // tiles per chunk side
  var CHUNK_POOL = 18;            // render textures the pool starts with
  var CHUNK_POOL_MAX = 28;        // and may grow to (each is 1024x696, 2.85 MB on the GPU); past it only while more chunks than this are on screen, which are never recycled
  var BAND_TILES = 4;             // tiles per depth band (gx + gy)
  var CELL_COLS = 8;              // tiles per cull column (gx - gy)
  var PAD = 320;                  // world px of camera padding before culling
  var GROUND_DEPTH = -100000;
  var CULL_MS = 200;
  var BAKE_MIN_MS = 250;          // a chunk whose ground keeps brightening is repainted at most this often; tile sprites bridge the gap
  var ACQUIRE_BUDGET = 8;         // chunks the camera may reach per frame (a chunk of unseen ground bakes as nothing)
  var REBAKE_BUDGET = 2;          // live chunks repainted per frame, so walking never stutters
  var SHADOW_PAD = 2;             // tiles past a chunk's edge whose prop shadows are baked into it (see bakeChunk)

  function bandOf(gx, gy) {
    return Math.floor((gx + gy) / BAND_TILES);
  }

  function cellKey(gx, gy) {
    return bandOf(gx, gy) + ':' + Math.floor((gx - gy + 1024) / CELL_COLS);
  }

  /**
   * @param {Phaser.Scene} scene
   * @param {Object} level - a CemModel or XmasModel level
   * @returns {Object} the world API used by the scene
   */
  function attach(scene, level) {
    var W = level.W, H = level.H;
    var cols = Math.ceil(W / CHUNK), rows = Math.ceil(H / CHUNK);
    var maxBand = bandOf(W - 1, H - 1) + 1;

    // --- layers ------------------------------------------------------------
    var groundLayer = scene.add.layer().setDepth(GROUND_DEPTH);
    // light on the floor: above every ground chunk (which come and go), below everything that stands
    var floorLayer = scene.add.layer().setDepth(GROUND_DEPTH + 1);
    var bands = [];
    for (var b = 0; b <= maxBand; b++) {
      bands.push(scene.add.layer().setDepth(b));
    }
    var lightsLayer = scene.add.layer().setDepth(maxBand + 10);
    // Additive light lives in two layers of its own, one on the floor and one
    // over everything, so the renderer changes blend mode a couple of times a
    // frame instead of at every glow scattered among the props. Each switch
    // flushes the batch and, in Chrome on a Mac (WebGL through Metal), costs
    // a pipeline change: two dozen of them held the cemetery at 14 fps.
    var floorGlowLayer = scene.add.layer().setDepth(GROUND_DEPTH + 2);
    var glowLayer = scene.add.layer().setDepth(maxBand + 11);

    // --- chunks ------------------------------------------------------------
    var chunkRect = [];            // chunk index -> { left, top, w, h, cx, cy }
    for (var cy = 0; cy < rows; cy++) {
      for (var cx = 0; cx < cols; cx++) {
        var x0 = cx * CHUNK, y0 = cy * CHUNK;
        var left = IsoModel.gridToIso(x0, y0 + CHUNK - 1).x - TILE_W / 2;
        var top = IsoModel.gridToIso(x0, y0).y - TILE_H / 2 - 160;      // headroom for shadows
        var right = IsoModel.gridToIso(x0 + CHUNK - 1, y0).x + TILE_W / 2;
        var bottom = IsoModel.gridToIso(x0 + CHUNK - 1, y0 + CHUNK - 1).y + TILE_H / 2 + 24;
        chunkRect.push({ left: left, top: top, w: right - left, h: bottom - top, cx: cx, cy: cy });
      }
    }
    var pool = [];                 // { rt, chunk (index or -1), used (frame counter) }
    var byChunk = {};              // chunk index -> pool slot
    var dirty = {};                // chunk index -> true
    var frameCounter = 0;
    var bakes = 0;
    var bakeCursor = 0;            // where the dirty scan starts, so no chunk starves when many are dirty at once
    var bakeFn = null;             // set by the scene: bakeFn(rt, chunkIndex, rect)

    function chunkIndexOf(gx, gy) {
      return Math.floor(gy / CHUNK) * cols + Math.floor(gx / CHUNK);
    }

    function bake(slot) {
      if (!bakeFn) return;
      var r = chunkRect[slot.chunk];
      slot.rt.clear();
      bakeFn(slot.rt, slot.chunk, r);
      bakes++;
      slot.bakedAt = scene.time.now;
      delete dirty[slot.chunk];
    }

    function newSlot(chunk) {
      var rect0 = chunkRect[chunk];
      var rt = scene.add.renderTexture(0, 0, Math.ceil(rect0.w), Math.ceil(rect0.h)).setOrigin(0, 0);
      groundLayer.add(rt);
      pool.push({ rt: rt, chunk: -1, used: 0 });
      return pool.length - 1;
    }

    /**
     * A render texture for a chunk the camera wants. A free slot first, then
     * a new one while the pool is under `cap`, then the slot of a chunk the
     * camera no longer wants, the one it left longest ago. Never a wanted
     * chunk's: handing an on-screen chunk's texture to another left the first
     * black until it got one back, and with more chunks in view than the pool
     * held they took turns every frame - black patches flickering round Mr
     * Owl on a 1920x1080 window, 4700 bakes in 16 s.
     * @returns {Object|null} the slot, or null when every slot is wanted
     */
    function acquire(chunk, wanted, cap) {
      if (byChunk[chunk] !== undefined) return pool[byChunk[chunk]];
      var slot = -1;
      for (var i = 0; i < pool.length; i++) {
        if (pool[i].chunk === -1) { slot = i; break; }
      }
      if (slot === -1 && pool.length < cap) slot = newSlot(chunk);
      if (slot === -1) {
        for (var j = 0; j < pool.length; j++) {
          if (wanted[pool[j].chunk]) continue;
          if (slot === -1 || pool[j].used < pool[slot].used) slot = j;
        }
        if (slot === -1) return null;
        delete byChunk[pool[slot].chunk];
      }
      var s = pool[slot];
      s.chunk = chunk;
      byChunk[chunk] = slot;
      var r = chunkRect[chunk];
      s.rt.setPosition(r.left, r.top).setVisible(true);
      bake(s);
      return s;
    }

    /** Ground tiles a chunk covers, for the scene's bake callback */
    function chunkTiles(chunk) {
      var r = chunkRect[chunk];
      var out = [];
      for (var gy = r.cy * CHUNK; gy < Math.min(H, (r.cy + 1) * CHUNK); gy++) {
        for (var gx = r.cx * CHUNK; gx < Math.min(W, (r.cx + 1) * CHUNK); gx++) {
          out.push(GridKit.index(level, gx, gy));
        }
      }
      return out;
    }

    /**
     * Tiles whose ground just brightened: repaint the chunk they sit in, plus
     * the one above or to the left when the tile is close enough to that edge
     * for a prop's shadow to reach in.
     */
    function markSeen(indices) {
      for (var i = 0; i < indices.length; i++) {
        var t = level.tiles[indices[i]];
        dirty[chunkIndexOf(t.gx, t.gy)] = true;
        if (t.gx >= CHUNK && t.gx % CHUNK < SHADOW_PAD) dirty[chunkIndexOf(t.gx - CHUNK, t.gy)] = true;
        if (t.gy >= CHUNK && t.gy % CHUNK < SHADOW_PAD) dirty[chunkIndexOf(t.gx, t.gy - CHUNK)] = true;
      }
    }

    // --- cells -------------------------------------------------------------
    var cells = {};                // key -> { objs, minX, maxX, minY, maxY, shown }

    /**
     * Show or hide a registered object and stop whatever it was doing while
     * it is not drawn: Phaser advances a sprite's animation and a tween's
     * target whether the object is visible or not, and the cemetery has
     * dozens of flames and glows off screen at any moment.
     */
    function setActive(obj, on) {
      obj.visible = on;
      if (obj.anims && obj.anims.isPlaying !== undefined) {
        if (on) { if (obj.anims.isPaused) obj.anims.resume(); }
        else if (obj.anims.isPlaying) obj.anims.pause();
      }
      var tw = obj.cemTween;
      if (tw) {
        if (on) { if (tw.isPaused && tw.isPaused()) tw.resume(); }
        else if (tw.isPlaying && tw.isPlaying()) tw.pause();
      }
    }

    function cellFor(gx, gy) {
      var key = cellKey(gx, gy);
      var c = cells[key];
      if (!c) {
        c = cells[key] = { objs: [], minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, shown: true };
      }
      return c;
    }

    /**
     * Register a static sprite: it joins its depth band and its cull cell.
     * @param {Object} obj - Phaser game object, already positioned
     * @param {number} gx - tile it stands on
     * @param {number} gy
     * @param {Object} opts - { light: true to put it in the lights layer,
     *   ground: true to lay it on the floor, over the ground chunks and under everything that stands,
     *   glow: true for an additive light over everything, floorGlow: true for one on the floor }
     */
    function addProp(obj, gx, gy, opts) {
      opts = opts || {};
      if (opts.glow) glowLayer.add(obj);
      else if (opts.floorGlow) floorGlowLayer.add(obj);
      else if (opts.light) lightsLayer.add(obj);
      else if (opts.ground) floorLayer.add(obj);
      else bands[Math.min(bands.length - 1, Math.max(0, bandOf(gx, gy)))].add(obj);
      var c = cellFor(gx, gy);
      c.objs.push(obj);
      var hw = (obj.displayWidth || TILE_W) / 2 + 32;
      var hh = (obj.displayHeight || TILE_H) + 32;
      c.minX = Math.min(c.minX, obj.x - hw);
      c.maxX = Math.max(c.maxX, obj.x + hw);
      c.minY = Math.min(c.minY, obj.y - hh);
      c.maxY = Math.max(c.maxY, obj.y + 32);
      obj.cemCell = c;
      return obj;
    }

    /** A prop laid somewhere else: it leaves its cull cell for the new tile's (same layer) */
    function moveProp(obj, gx, gy) {
      var old = obj.cemCell;
      if (old) {
        var k = old.objs.indexOf(obj);
        if (k !== -1) old.objs.splice(k, 1);
      }
      var c = cellFor(gx, gy);
      c.objs.push(obj);
      var hw = (obj.displayWidth || TILE_W) / 2 + 32;
      var hh = (obj.displayHeight || TILE_H) + 32;
      c.minX = Math.min(c.minX, obj.x - hw);
      c.maxX = Math.max(c.maxX, obj.x + hw);
      c.minY = Math.min(c.minY, obj.y - hh);
      c.maxY = Math.max(c.maxY, obj.y + 32);
      obj.cemCell = c;
      obj.visible = obj.cemShown !== false && c.shown;
      return obj;
    }

    /** A prop taken away for good, or to be moved about by its scene: no longer culled, or shown, with a cell */
    function dropProp(obj) {
      var c = obj.cemCell;
      if (!c) return;
      var k = c.objs.indexOf(obj);
      if (k !== -1) c.objs.splice(k, 1);
      obj.cemCell = null;
    }

    /** Owl and monsters hop between bands as they walk */
    function placeDynamic(obj, gx, gy) {
      var b = Math.min(bands.length - 1, Math.max(0, bandOf(gx, gy)));
      if (obj.cemBand === b) return;
      if (obj.cemBand !== undefined && bands[obj.cemBand]) bands[obj.cemBand].remove(obj);
      bands[b].add(obj);
      obj.cemBand = b;
    }

    function removeDynamic(obj) {
      if (obj.cemBand !== undefined && bands[obj.cemBand]) bands[obj.cemBand].remove(obj);
      obj.cemBand = undefined;
    }

    // --- per-frame ---------------------------------------------------------
    var cullAt = 0;
    var visibleCells = 0;

    /**
     * The world rectangle the camera shows, from its scroll and zoom rather
     * than `worldView`, which is only refreshed when it renders: the scene
     * moves the camera before calling this and needs the chunks under the
     * new view live this frame, not the next.
     */
    function viewRect(margin) {
      var cam = scene.cameras.main;
      var cx = cam.scrollX + cam.width / 2, cy = cam.scrollY + cam.height / 2;
      var hw = cam.width / cam.zoom / 2, hh = cam.height / cam.zoom / 2;
      margin = margin || 0;
      return { left: cx - hw - margin, right: cx + hw + margin, top: cy - hh - margin, bottom: cy + hh + margin };
    }

    function update(force) {
      frameCounter++;
      var acquires = force ? 99 : ACQUIRE_BUDGET;
      var budget = force ? 99 : REBAKE_BUDGET;
      var v = viewRect(PAD);
      var left = v.left, right = v.right, top = v.top, bottom = v.bottom;
      var now = scene.time.now;

      // chunks: the camera wants every chunk near its view, nearest the
      // middle first. The pool holds CHUNK_POOL_MAX of them, or as many as
      // are actually on screen when that is more; past that, the farthest
      // (out in the padding, off screen) wait rather than take a texture
      // from one in view
      var vis = viewRect(0);
      var midX = (vis.left + vis.right) / 2, midY = (vis.top + vis.bottom) / 2;
      var n = chunkRect.length;
      var want = [];
      var onScreen = 0;
      var ci, r, slot;
      for (ci = 0; ci < n; ci++) {
        r = chunkRect[ci];
        var near = r.left < right && r.left + r.w > left && r.top < bottom && r.top + r.h > top;
        slot = byChunk[ci] !== undefined ? pool[byChunk[ci]] : null;
        if (!near) {
          if (slot && frameCounter - slot.used > 600) {
            slot.rt.setVisible(false);
            slot.chunk = -1;
            delete byChunk[ci];
          }
          continue;
        }
        if (r.left < vis.right && r.left + r.w > vis.left && r.top < vis.bottom && r.top + r.h > vis.top) onScreen++;
        var dx = r.left + r.w / 2 - midX, dy = r.top + r.h / 2 - midY;
        want.push({ ci: ci, d: dx * dx + dy * dy });
      }
      want.sort(function(a, b) { return a.d - b.d; });
      var cap = Math.min(n, Math.max(api.poolMax, onScreen + 2));
      if (want.length > cap) want.length = cap;
      var wanted = {};
      for (var w = 0; w < want.length; w++) wanted[want[w].ci] = true;
      for (w = 0; w < want.length; w++) {
        ci = want[w].ci;
        slot = byChunk[ci] !== undefined ? pool[byChunk[ci]] : null;
        if (!slot) {
          if (acquires <= 0) continue;
          slot = acquire(ci, wanted, cap);
          if (!slot) continue;
          acquires--;
        }
        slot.used = frameCounter;
      }
      // repaint dirty chunks, round robin from where the last pass stopped:
      // with the first chunks always first, the last ones would never get
      // their turn while walking keeps dirtying the first. The dirty flag
      // waits, so a chunk is repainted at most every bakeMinMs
      var lastBaked = -1;
      for (var k = 0; k < n && budget > 0; k++) {
        ci = (bakeCursor + k) % n;
        if (!dirty[ci] || !wanted[ci] || byChunk[ci] === undefined) continue;
        slot = pool[byChunk[ci]];
        if (force || now - (slot.bakedAt || 0) >= api.bakeMinMs) { bake(slot); budget--; lastBaked = ci; }
      }
      if (lastBaked !== -1) bakeCursor = (lastBaked + 1) % n;

      if (!force && scene.time.now < cullAt) return;
      cullAt = scene.time.now + CULL_MS;
      visibleCells = 0;
      for (var key in cells) {
        if (!cells.hasOwnProperty(key)) continue;
        var c = cells[key];
        var show = c.maxX > left && c.minX < right && c.maxY > top && c.minY < bottom;
        if (show) visibleCells++;
        if (show === c.shown) continue;
        c.shown = show;
        for (var i = 0; i < c.objs.length; i++) {
          var o = c.objs[i];
          setActive(o, show && o.cemShown !== false);
        }
      }
    }

    /** A prop's own visibility (fog) without fighting the culler */
    function setPropShown(obj, shown) {
      obj.cemShown = shown;
      setActive(obj, shown && (!obj.cemCell || obj.cemCell.shown));
    }

    /**
     * Mark every live chunk for repainting. Used once the scene has settled
     * after boot: on a slow device the first bakes can run before every
     * texture is on the GPU and come out blank, and nothing repaints them
     * until Mr Owl reveals new ground.
     */
    function rebakeAll() {
      for (var i = 0; i < pool.length; i++) if (pool[i].chunk !== -1) dirty[pool[i].chunk] = true;
    }

    /** Is this chunk painted right now (a tile sprite is only needed over a live chunk) */
    function isLive(chunk) {
      return byChunk[chunk] !== undefined;
    }

    function stats() {
      var live = 0;
      for (var i = 0; i < pool.length; i++) if (pool[i].chunk !== -1) live++;
      return { chunks: live, pool: pool.length, bakes: bakes, cells: Object.keys(cells).length, visibleCells: visibleCells, bands: bands.length };
    }

    var api = {
      CHUNK: CHUNK,
      SHADOW_PAD: SHADOW_PAD,
      bakeMinMs: BAKE_MIN_MS,      // settable: the reveal check raises it to stress the tile-sprite handoff
      poolMax: CHUNK_POOL_MAX,     // settable: test:cem:perf lowers it so more chunks are in view than the pool holds
      groundLayer: groundLayer,
      floorLayer: floorLayer,
      lightsLayer: lightsLayer,
      glowLayer: glowLayer,
      floorGlowLayer: floorGlowLayer,
      bands: bands,
      bandOf: bandOf,
      setBakeFn: function(fn) { bakeFn = fn; },
      chunkTiles: chunkTiles,
      chunkIndexOf: chunkIndexOf,
      addProp: addProp,
      moveProp: moveProp,
      dropProp: dropProp,
      placeDynamic: placeDynamic,
      removeDynamic: removeDynamic,
      setPropShown: setPropShown,
      setActive: setActive,
      markSeen: markSeen,
      isLive: isLive,
      viewRect: viewRect,
      rebakeAll: rebakeAll,
      update: update,
      stats: stats
    };
    return api;
  }

  return { attach: attach, bandOf: bandOf, cellKey: cellKey, CHUNK: CHUNK, CHUNK_POOL_MAX: CHUNK_POOL_MAX, SHADOW_PAD: SHADOW_PAD, BAKE_MIN_MS: BAKE_MIN_MS, PAD: PAD };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = CemWorld;
}
