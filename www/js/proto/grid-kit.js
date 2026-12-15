/**
 * GridKit
 * What the isometric outdoor levels (cemetery, Christmas village) share, with
 * no Phaser and no DOM: seeded random numbers, grid helpers and noise, the
 * path searches, and a circle sliding along whatever it may not enter.
 * The light map (computeLightMap) uses IsoModel's lantern falloff, so
 * iso-model.js must be loaded before it is called.
 *
 * A level here is anything with { W, H, tiles }, the tiles in row order
 * (index = gy * W + gx) and each carrying at least { gx, gy, walk }.
 */

var GridKit = (function() {
  // Grid directions: north is gy-1 (up-right on screen), east is gx+1 (down-right)
  var DIRS = [
    { id: 'n', dx: 0, dy: -1 },
    { id: 'e', dx: 1, dy: 0 },
    { id: 's', dx: 0, dy: 1 },
    { id: 'w', dx: -1, dy: 0 }
  ];

  /**
   * The eight a roaming character may take. The first four are DIRS, so a
   * saved direction index from the four-way days still means the same
   * thing; the diagonals follow, and each needs both of its neighbouring
   * straight steps to be clear so nothing cuts a corner through an obstacle.
   */
  var DIRS8 = DIRS.concat([
    { id: 'ne', dx: 1, dy: -1 },
    { id: 'se', dx: 1, dy: 1 },
    { id: 'sw', dx: -1, dy: 1 },
    { id: 'nw', dx: -1, dy: -1 }
  ]);
  // opposite index, for the "do not turn straight back" weighting
  var OPPOSITE8 = [2, 3, 0, 1, 6, 7, 4, 5];

  // ---------------------------------------------------------------------------
  // Seeded random numbers (mulberry32)
  // ---------------------------------------------------------------------------

  function makeRng(seed) {
    var a = (seed >>> 0) || 1;
    function next() {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    next.getState = function() { return a; };
    next.setState = function(s) { a = s >>> 0; };
    next.int = function(n) { return Math.floor(next() * n); };
    next.pick = function(arr) { return arr[Math.floor(next() * arr.length)]; };
    return next;
  }

  /** FNV-1a hash of a string to a uint32 seed */
  function seedFromString(str) {
    var h = 0x811c9dc5;
    str = String(str || '');
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }

  function mixSeed(seed, attempt) {
    var h = (seed ^ Math.imul(attempt + 1, 0x9E3779B9)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x85EBCA6B) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xC2B2AE35) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
  }

  // ---------------------------------------------------------------------------
  // Grid helpers
  // ---------------------------------------------------------------------------

  function index(level, gx, gy) {
    return gy * level.W + gx;
  }

  function inside(level, gx, gy) {
    return gx >= 0 && gy >= 0 && gx < level.W && gy < level.H;
  }

  function tileAt(level, gx, gy) {
    if (!inside(level, gx, gy)) return null;
    return level.tiles[gy * level.W + gx];
  }

  function manhattan(a, b) {
    return Math.abs(a.gx - b.gx) + Math.abs(a.gy - b.gy);
  }

  function chebyshev(a, b) {
    return Math.max(Math.abs(a.gx - b.gx), Math.abs(a.gy - b.gy));
  }

  function euclid(a, b) {
    var dx = a.gx - b.gx, dy = a.gy - b.gy;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function samePos(a, b) {
    return a.gx === b.gx && a.gy === b.gy;
  }

  function positionNoise(gx, gy, salt) {
    // the formula cem-model.js had (and IsoModel's private positionHash); a test pins its values
    var h = ((gx + salt) * 374761393 + (gy + (salt >> 3)) * 668265263) >>> 0;
    h = ((h ^ (h >>> 13)) * 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) % 10000 / 10000;
  }

  /**
   * Smooth value noise on a lattice of `cell` tiles: low frequency, so a path
   * following cheap ground curves in long arcs instead of zig-zagging.
   */
  function valueNoise(gx, gy, cell, salt) {
    var fx = gx / cell, fy = gy / cell;
    var ix = Math.floor(fx), iy = Math.floor(fy);
    var tx = fx - ix, ty = fy - iy;
    tx = tx * tx * (3 - 2 * tx);
    ty = ty * ty * (3 - 2 * ty);
    var a = positionNoise(ix, iy, salt), b = positionNoise(ix + 1, iy, salt);
    var c = positionNoise(ix, iy + 1, salt), d = positionNoise(ix + 1, iy + 1, salt);
    return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
  }

  // ---------------------------------------------------------------------------
  // Binary heap for the path searches
  // ---------------------------------------------------------------------------

  function Heap() {
    this.items = [];
  }
  Heap.prototype.push = function(item) {
    var a = this.items;
    a.push(item);
    var i = a.length - 1;
    while (i > 0) {
      var p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      var tmp = a[p]; a[p] = a[i]; a[i] = tmp;
      i = p;
    }
  };
  Heap.prototype.pop = function() {
    var a = this.items;
    var top = a[0];
    var last = a.pop();
    if (a.length) {
      a[0] = last;
      var i = 0;
      for (;;) {
        var l = 2 * i + 1, r = l + 1, m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        var tmp = a[m]; a[m] = a[i]; a[i] = tmp;
        i = m;
      }
    }
    return top;
  };
  Heap.prototype.size = function() { return this.items.length; };

  /**
   * Weighted shortest path. costFn(tile, level, gx, gy) returns the cost of
   * stepping onto a tile (Infinity = impassable). Returns the tile list from
   * `from` to `to` inclusive, or [] when unreachable.
   * @param {Object} level - { W, H, tiles }
   * @param {Object} from - {gx, gy}
   * @param {Object} to - {gx, gy}
   * @param {Function} costFn
   * @param {boolean} [diag] - allow diagonal steps (walking, not carving)
   */
  function astar(level, from, to, costFn, diag) {
    if (!inside(level, from.gx, from.gy) || !inside(level, to.gx, to.gy)) return [];
    var n = level.W * level.H;
    // one scratch buffer per level: a generation runs A* dozens of times
    var sc = level._scratch;
    if (!sc || sc.dist.length !== n) {
      sc = level._scratch = { dist: new Float64Array(n), prev: new Int32Array(n), closed: new Uint8Array(n) };
    }
    var dist = sc.dist, prev = sc.prev, closed = sc.closed;
    dist.fill(Infinity); prev.fill(-1); closed.fill(0);
    var start = index(level, from.gx, from.gy), goal = index(level, to.gx, to.gy);
    dist[start] = 0;
    var heap = new Heap();
    heap.push({ f: 0, i: start });
    // Costs can be below 1 (existing lanes), so scale the heuristic to the
    // cheapest possible step to keep it admissible
    var hScale = 0.25;
    while (heap.size()) {
      var cur = heap.pop();
      var ci = cur.i;
      if (closed[ci]) continue;
      closed[ci] = 1;
      if (ci === goal) break;
      var cx = ci % level.W, cy = (ci - cx) / level.W;
      var dirs = diag ? DIRS8 : DIRS;
      for (var d = 0; d < dirs.length; d++) {
        var nx = cx + dirs[d].dx, ny = cy + dirs[d].dy;
        if (!inside(level, nx, ny)) continue;
        var ni = ny * level.W + nx;
        if (closed[ni]) continue;
        var tile = level.tiles[ni];
        var c = costFn(tile, level, nx, ny);
        if (!(c < Infinity)) continue;
        if (dirs[d].dx && dirs[d].dy) {
          // no squeezing diagonally past the corner of an obstacle
          if (!(costFn(level.tiles[cy * level.W + nx], level, nx, cy) < Infinity)) continue;
          if (!(costFn(level.tiles[ny * level.W + cx], level, cx, ny) < Infinity)) continue;
          c *= 1.4142;
        }
        var nd = dist[ci] + c;
        if (nd < dist[ni]) {
          dist[ni] = nd;
          prev[ni] = ci;
          var h = (Math.abs(nx - to.gx) + Math.abs(ny - to.gy)) * hScale;
          heap.push({ f: nd + h, i: ni });
        }
      }
    }
    if (dist[goal] === Infinity) return [];
    var out = [];
    for (var k = goal; k !== -1; k = prev[k]) {
      var kx = k % level.W;
      out.push({ gx: kx, gy: (k - kx) / level.W });
    }
    out.reverse();
    return out;
  }

  /** BFS distances over walkable tiles from a start tile; blocked = map of indices */
  function bfsDistances(level, from, blocked) {
    var n = level.W * level.H;
    var dist = new Array(n);
    for (var i = 0; i < n; i++) dist[i] = -1;
    var s = index(level, from.gx, from.gy);
    dist[s] = 0;
    var queue = [s], head = 0;
    while (head < queue.length) {
      var ci = queue[head++];
      var cx = ci % level.W, cy = (ci - cx) / level.W;
      for (var d = 0; d < 4; d++) {
        var nx = cx + DIRS[d].dx, ny = cy + DIRS[d].dy;
        if (!inside(level, nx, ny)) continue;
        var ni = ny * level.W + nx;
        if (dist[ni] !== -1) continue;
        if (!level.tiles[ni].walk) continue;
        if (blocked && blocked[ni]) continue;
        dist[ni] = dist[ci] + 1;
        queue.push(ni);
      }
    }
    return dist;
  }

  // ---------------------------------------------------------------------------
  // Moving a circle over the grid
  //
  // A body has a float position `{x, y}` in tile units; `{gx, gy}` is the tile
  // it stands on (rounded). A tile is the square centred on its integer
  // coordinates, so tile (3,4) spans x in [2.5, 3.5).
  // ---------------------------------------------------------------------------

  /** Would a circle of radius r centred on (x, y) stay on ground canEnter allows? */
  function fitsCircle(level, x, y, r, canEnter) {
    var x0 = Math.round(x - r), x1 = Math.round(x + r);
    var y0 = Math.round(y - r), y1 = Math.round(y + r);
    for (var gy = y0; gy <= y1; gy++) {
      for (var gx = x0; gx <= x1; gx++) {
        if (!canEnter(level, gx, gy)) return false;
      }
    }
    return true;
  }

  /**
   * Slide a body by a velocity (tiles per second) for dtMs, one axis at a time
   * so it grazes along a wall instead of sticking to it.
   * @param {Object} level
   * @param {Object} body - { x, y, gx, gy }, moved in place
   * @param {number} vx
   * @param {number} vy
   * @param {number} dtMs
   * @param {number} r - radius in tiles
   * @param {Function} canEnter - (level, gx, gy)
   * @returns {Object} { moved, tileChanged, blockedBy (tile or null), hitX, hitY }
   */
  function moveCircle(level, body, vx, vy, dtMs, r, canEnter) {
    var dt = dtMs / 1000;
    var blockedBy = null;
    var hitX = false, hitY = false;
    var startGx = body.gx, startGy = body.gy;

    var nx = body.x + vx * dt;
    if (vx !== 0) {
      if (fitsCircle(level, nx, body.y, r, canEnter)) {
        body.x = nx;
      } else {
        var wallX = Math.round(nx + (vx > 0 ? r : -r));
        hitX = true;
        blockedBy = tileAt(level, wallX, Math.round(body.y));
        body.x = wallX + (vx > 0 ? -0.5 : 0.5) + (vx > 0 ? -1 : 1) * (r + 1e-3);
        if (!fitsCircle(level, body.x, body.y, r, canEnter)) body.x = startGx;
      }
    }
    var ny = body.y + vy * dt;
    if (vy !== 0) {
      if (fitsCircle(level, body.x, ny, r, canEnter)) {
        body.y = ny;
      } else {
        var wallY = Math.round(ny + (vy > 0 ? r : -r));
        hitY = true;
        if (!blockedBy) blockedBy = tileAt(level, Math.round(body.x), wallY);
        body.y = wallY + (vy > 0 ? -0.5 : 0.5) + (vy > 0 ? -1 : 1) * (r + 1e-3);
        if (!fitsCircle(level, body.x, body.y, r, canEnter)) body.y = startGy;
      }
    }
    body.gx = Math.round(body.x);
    body.gy = Math.round(body.y);
    return {
      moved: body.gx !== startGx || body.gy !== startGy || Math.abs(body.x - startGx) > 1e-6 || Math.abs(body.y - startGy) > 1e-6,
      tileChanged: body.gx !== startGx || body.gy !== startGy,
      blockedBy: blockedBy,
      hitX: hitX,
      hitY: hitY
    };
  }

  // ---------------------------------------------------------------------------
  // Mr Owl's place and what he sees
  // ---------------------------------------------------------------------------

  /** Float position, filled in from the tile when a caller only set gx/gy */
  function owlPos(level) {
    var o = level.owl;
    if (typeof o.x !== 'number' || typeof o.y !== 'number') { o.x = o.gx; o.y = o.gy; }
    return o;
  }

  /**
   * Recompute `vis` for every tile. The new values are built in a scratch
   * array and compared with the old ones, so `visChanged` lists only the
   * tiles that actually changed: the renderer touches those instead of
   * walking the whole grid on every step.
   */
  function updateVisibility(level) {
    var cfg = level.cfg;
    var n = level.W * level.H;
    var vis = level.vis;
    var next = level._visNext;
    if (!next || next.length !== n) next = level._visNext = new Array(n);
    for (var i = 0; i < n; i++) next[i] = level.seen[i] ? 1 : 0;
    function light(gx, gy) {
      var idx = index(level, gx, gy);
      next[idx] = 2;
      if (!level.seen[idx]) {
        level.seen[idx] = 1;
        level.seenVersion++;
        level.newlySeen.push(idx);   // the renderer drains this to reveal ground and props
      }
    }
    function remember(gx, gy) {
      var idx = index(level, gx, gy);
      if (level.seen[idx]) return;
      level.seen[idx] = 1;
      next[idx] = Math.max(next[idx], 1);
      level.seenVersion++;
      level.newlySeen.push(idx);
    }
    var o = owlPos(level);
    var r = cfg.VIS_OWL;
    var rs = r + (cfg.SEEN_EXTRA || 0);      // remembered, not yet lit
    var cr = Math.ceil(rs);
    for (var dy = -cr; dy <= cr; dy++) {
      for (var dx = -cr; dx <= cr; dx++) {
        var gx = Math.round(o.x) + dx, gy = Math.round(o.y) + dy;
        if (!inside(level, gx, gy)) continue;
        var ox = gx - o.x, oy = gy - o.y;
        var d2 = ox * ox + oy * oy;
        if (d2 <= r * r) light(gx, gy);
        else if (d2 <= rs * rs) remember(gx, gy);
      }
    }
    var lr = cfg.VIS_LANTERN;
    cr = Math.ceil(lr);
    for (var li = 0; li < level.lights.length; li++) {
      var L = level.lights[li];
      for (var ly = -cr; ly <= cr; ly++) {
        for (var lx = -cr; lx <= cr; lx++) {
          if (lx * lx + ly * ly > lr * lr) continue;
          var ggx = L.gx + lx, ggy = L.gy + ly;
          if (inside(level, ggx, ggy)) light(ggx, ggy);
        }
      }
    }
    var changed = level.visChanged;
    for (var c = 0; c < n; c++) {
      if (next[c] !== vis[c]) { vis[c] = next[c]; changed.push(c); }
    }
  }

  /**
   * The point a lantern's light comes from: the lamp head, which hangs off
   * the post by `cfg.LAMP_OFFSET`. `light.gx/gy` stay the post's tile (the
   * reveal, the minimap and the tile visibility work on tiles); this is what
   * the light map, the cast shadows and the floor pool use.
   * @returns {Object} { gx, gy, height } in tiles
   */
  function lampPoint(level, light) {
    var off = (level.cfg && level.cfg.LAMP_OFFSET) || { gx: 0, gy: 0 };
    return { gx: light.gx + off.gx, gy: light.gy + off.gy, height: light.height };
  }

  /**
   * Per-tile lantern light (0 dark .. 1 lit) and the two nearest lanterns,
   * computed once so the renderer never scans every lantern per frame.
   */
  function computeLightMap(level) {
    var n = level.W * level.H;
    level.lightMap = new Float32Array(n);
    level.nearLights = new Array(n);
    var range = IsoModel.LIGHT.range;
    var lamps = [];
    for (var lp = 0; lp < level.lights.length; lp++) lamps.push(lampPoint(level, level.lights[lp]));
    for (var i = 0; i < n; i++) {
      var t = level.tiles[i];
      level.lightMap[i] = IsoModel.lightLevel(t.gx, t.gy, lamps);
      var best = [], bestD = [];
      for (var li = 0; li < lamps.length; li++) {
        var dx = t.gx - lamps[li].gx, dy = t.gy - lamps[li].gy;
        var d = dx * dx + dy * dy;
        if (d > range * range) continue;
        if (best.length < 2) { best.push(li); bestD.push(d); }
        else if (d < bestD[0] || d < bestD[1]) {
          var worst = bestD[0] > bestD[1] ? 0 : 1;
          best[worst] = li; bestD[worst] = d;
        }
      }
      level.nearLights[i] = best;
    }
    return level.lightMap;
  }

  return {
    DIRS: DIRS,
    DIRS8: DIRS8,
    OPPOSITE8: OPPOSITE8,
    makeRng: makeRng,
    seedFromString: seedFromString,
    mixSeed: mixSeed,
    index: index,
    inside: inside,
    tileAt: tileAt,
    manhattan: manhattan,
    chebyshev: chebyshev,
    euclid: euclid,
    samePos: samePos,
    positionNoise: positionNoise,
    valueNoise: valueNoise,
    astar: astar,
    bfsDistances: bfsDistances,
    fitsCircle: fitsCircle,
    moveCircle: moveCircle,
    owlPos: owlPos,
    updateVisibility: updateVisibility,
    lampPoint: lampPoint,
    computeLightMap: computeLightMap
  };
})();

// Export for testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = GridKit;
}
