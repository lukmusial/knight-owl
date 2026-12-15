/**
 * XmasModel
 * Pure model of the Christmas level, Santa's village (no Phaser, no DOM). The
 * square with its tree is always near the middle; everything else is dealt
 * anew for every game: the icy lake, Santa's house, the reindeer stable, the
 * elves' snow fort, the polar bears' camp, the lost husky and the place Mr
 * Owl starts from each take one of the eight sides of the map (SIDES), and
 * the cottages stand in a ring round the square at angles of their own. The
 * seed also decides how the lanes wind, where the forest closes in, the
 * trees, rocks, lanterns and snowmen. `level.plan` holds where things are.
 *
 * Unlike the cemetery, where only the lanes can be walked, every tile of open
 * snow can: a lane is only an easier, trodden line through it.
 *
 * XmasQuest then puts in the characters, the presents and the husky on the
 * ice. Uses GridKit for the grid, the random numbers and the movement, and
 * IsoModel for the isometric maths.
 */

var XmasModel = (function() {
  var index = GridKit.index;
  var inside = GridKit.inside;
  var tileAt = GridKit.tileAt;
  var euclid = GridKit.euclid;
  var owlPos = GridKit.owlPos;

  var CONFIG = {
    W: 104,
    H: 92,
    RIM: 3,                     // tiles of solid forest round the whole map
    VIS_OWL: 5,                 // Euclidean tile radius seen clearly around Mr Owl: snow is bright, so a little more than in the cemetery
    SEEN_EXTRA: 3,
    VIS_LANTERN: 3,
    OWL_SPEED: 3.2,             // tiles per second
    OWL_RADIUS: 0.3,
    ARRIVE_EPS: 0.08,
    ICE_SPEED: 5.4,             // tiles per second, flat out on skates
    ICE_GRIP: 5,                // tiles per second squared: how fast his speed can change on the ice
    ICE_DRAG: 0.8,              // share of his speed a glide loses in a second
    ICE_STILL: 0.12,            // a glide slower than this has stopped
    ICE_BOUNCE: 0.35,           // share of his speed the bank gives back
    TREE_DENSITY_MIN: 0.12,     // at the forest's edge
    TREE_DENSITY_MAX: 0.34,     // deep inside; the open share stays well over what keeps a grid connected
    GLADE_NOISE: 0.45,          // how raggedly the forest closes in round the clearings
    ROCKS: 46,
    SNOWMEN: 5,
    LANTERN_EVERY: 9,
    LANTERN_HEIGHT: 1.45,
    LAMP_OFFSET: { gx: 0, gy: 0 },   // the kit's lantern carries its lamp on top of the post
    MAX_ATTEMPTS: 120           // most are dropped while the plan is drawn, which costs next to nothing
  };

  var KIND = {
    snow: 'snow', path: 'path', ice: 'ice', tree: 'tree', rock: 'rock', lantern: 'lantern',
    house: 'house', door: 'door', xmas_tree: 'xmas_tree', snowman: 'snowman', fort: 'fort'
  };
  var WALKABLE = { snow: 1, path: 1, ice: 1, door: 1 };

  /**
   * Buildings. `w` and `h` are the footprint, `doorDx` the column of the door,
   * which stands in front of the house: they all open toward +gy (screen
   * down-left), like the tombs, wherever they are put.
   */
  var BUILDINGS = [
    { id: 'santa', role: 'santa', w: 5, h: 3, doorDx: 2 },
    { id: 'stable', role: 'stable', w: 3, h: 2, doorDx: 1 },
    { id: 'bakery', role: 'cottage', w: 2, h: 2, doorDx: 0 },
    { id: 'toyshop', role: 'cottage', w: 2, h: 2, doorDx: 0 },
    { id: 'post', role: 'cottage', w: 2, h: 2, doorDx: 0 },
    { id: 'inn', role: 'cottage', w: 2, h: 2, doorDx: 0 },
    { id: 'carpenter', role: 'cottage', w: 2, h: 2, doorDx: 0 }
  ];

  /** Where things happen; `clear` is the radius kept free of trees */
  var LANDMARKS = [
    { id: 'square', clear: 9 },
    { id: 'start', clear: 5 },
    { id: 'santa', clear: 6 },
    { id: 'stable', clear: 5 },
    { id: 'fort', clear: 6 },
    { id: 'bears', clear: 5 },
    { id: 'lost_husky', clear: 3 },
    { id: 'pier', clear: 4 }
  ];

  /** The eight sides of the map, clockwise, in tiles; neighbours in the list are neighbours on the map */
  var SIDES = [
    { gx: 52, gy: 14 }, { gx: 87, gy: 14 }, { gx: 89, gy: 46 }, { gx: 87, gy: 77 },
    { gx: 52, gy: 79 }, { gx: 16, gy: 77 }, { gx: 14, gy: 46 }, { gx: 16, gy: 14 }
  ];
  var SIDE_REACH = 3;                       // and each place is shifted this much on its side
  var SIDE_PLACES = ['santa', 'stable', 'fort', 'bears', 'lost_husky', 'start'];
  var SQUARE = { gx: 52, gy: 46, reach: 4 };
  var COTTAGE_RING = { min: 8.5, max: 12.5 };   // how far from the tree the cottages stand
  var LAKE = { across: 12, deep: 10, stretch: 0.12 };
  // roads for a dog team: half their width, how long their bends are, and how far apart the points are that a bend is drawn through
  var ROAD = { half: 1.9, bend: 11, wander: 3.4, smooth: 5, round: 16 };
  // `round`: the road that goes round the village keeps this far from the tree
  var COTTAGE_CLEAR = 3.5;                  // free of trees round a cottage's door
  var SQUARE_R = 4.5;                       // trodden snow round the Christmas tree
  // the fort's walls, relative to its landmark: a horseshoe open toward +gx, turned to face the square
  var FORT_WALL = [[-2, -2], [-1, -3], [0, -3], [1, -3], [-3, -1], [-3, 0], [-3, 1], [-2, 2], [-1, 3], [0, 3], [1, 3]];
  // what stands on each: a tower at the back corners and at the ends of the arms, a wall running along the arms (`side`) or across the back
  var FORT_PIECE = ['tower', 'side', 'side', 'tower', 'back', 'back', 'back', 'tower', 'side', 'side', 'tower'];

  function landmark(level, id) {
    return level.plan.byId[id] || null;
  }

  /** The tile a lane to a landmark ends on: beside the tree in the square */
  function spot(level, id) {
    var l = landmark(level, id);
    return id === 'square' ? { gx: l.gx, gy: l.gy + 2 } : { gx: l.gx, gy: l.gy };
  }

  // ---------------------------------------------------------------------------
  // The plan: where this village's places ended up
  // ---------------------------------------------------------------------------

  /** Whole tiles in [-reach, reach] */
  function shift(rng, reach) {
    return rng.int(2 * reach + 1) - reach;
  }

  function sidesApart(a, b) {
    var d = Math.abs(a - b);
    return Math.min(d, SIDES.length - d);
  }

  /** A building by the tile its middle stands on */
  function building(def, gx, gy) {
    var b = { id: def.id, role: def.role, w: def.w, h: def.h, x0: gx - (def.w >> 1), y0: gy - (def.h >> 1) };
    b.door = { gx: b.x0 + def.doorDx, gy: b.y0 + def.h };
    return b;
  }

  /**
   * Deal the places out for this game.
   * @param {Function} rng - a stream of its own, so the plan and the forest
   *   can change independently of each other
   * @param {number} salt - the lake outline's noise
   * @returns {Object|null} null when the deal breaks one of the story's few rules
   */
  function drawPlan(rng, salt) {
    var plan = { buildings: [], landmarks: [], byId: {}, sides: {}, lake: null, lanes: [], salt: salt };
    var i, p, side;
    var sq = { gx: SQUARE.gx + shift(rng, SQUARE.reach), gy: SQUARE.gy + shift(rng, SQUARE.reach) };

    var sides = SIDES.map(function(s, n) { return n; });
    for (i = sides.length - 1; i > 0; i--) {
      var k = rng.int(i + 1);
      var held = sides[i]; sides[i] = sides[k]; sides[k] = held;
    }
    plan.sides.lake = sides[0];
    for (i = 0; i < SIDE_PLACES.length; i++) plan.sides[SIDE_PLACES[i]] = sides[i + 1];   // one side is left to the forest
    // Santa's door is the end of the story and the lost husky a search: neither is next to the start
    if (sidesApart(plan.sides.start, plan.sides.santa) < 2 || sidesApart(plan.sides.start, plan.sides.lost_husky) < 2) return null;

    side = SIDES[plan.sides.lake];
    // the longer way lies along the edge of the map
    var tall = Math.abs(side.gx - SQUARE.gx) > Math.abs(side.gy - SQUARE.gy);
    plan.lake = {
      gx: side.gx + shift(rng, 1), gy: side.gy + shift(rng, 1),
      rx: (tall ? LAKE.deep : LAKE.across) * (1 + (rng() * 2 - 1) * LAKE.stretch),
      ry: (tall ? LAKE.across : LAKE.deep) * (1 + (rng() * 2 - 1) * LAKE.stretch)
    };

    var at = { square: sq };
    for (i = 0; i < SIDE_PLACES.length; i++) {
      side = SIDES[plan.sides[SIDE_PLACES[i]]];
      at[SIDE_PLACES[i]] = { gx: side.gx + shift(rng, SIDE_REACH), gy: side.gy + shift(rng, SIDE_REACH) };
    }

    // the cottages: evenly round the square, the whole ring turned, each a little out of line
    var turn = rng() * Math.PI * 2, n = 0;
    var cottages = BUILDINGS.filter(function(b) { return b.role === 'cottage'; });
    for (i = 0; i < BUILDINGS.length; i++) {
      var def = BUILDINGS[i];
      if (def.role !== 'cottage') {
        p = building(def, at[def.id].gx, at[def.id].gy);
        at[def.id] = { gx: p.door.gx, gy: p.door.gy + 1 };      // the place is in front of the door
      } else {
        var angle = turn + (n + (rng() - 0.5) * 0.5) / cottages.length * Math.PI * 2;
        var far = COTTAGE_RING.min + rng() * (COTTAGE_RING.max - COTTAGE_RING.min);
        p = building(def, Math.round(sq.gx + Math.cos(angle) * far), Math.round(sq.gy + Math.sin(angle) * far));
        n++;
      }
      plan.buildings.push(p);
    }
    at.pier = pierOf(plan, sq);
    for (i = 0; i < LANDMARKS.length; i++) {
      p = at[LANDMARKS[i].id];
      p.id = LANDMARKS[i].id;
      p.clear = LANDMARKS[i].clear;
      plan.landmarks.push(p);
      plan.byId[p.id] = p;
    }
    plan.lanes = drawLanes(plan, rng);
    return plan;
  }

  /** The bank of the lake facing the square */
  function pierOf(plan, sq) {
    var dx = sq.gx - plan.lake.gx, dy = sq.gy - plan.lake.gy;
    var d = Math.sqrt(dx * dx + dy * dy);
    var r = 0;
    while (r < d && lakeField(plan, Math.round(plan.lake.gx + dx / d * r), Math.round(plan.lake.gy + dy / d * r)) < 1) r += 0.5;
    r += 1;
    return { gx: Math.round(plan.lake.gx + dx / d * r), gy: Math.round(plan.lake.gy + dy / d * r) };
  }

  /**
   * Which places a road joins, in the order they are trodden: first all the
   * way round through the places at the edge, so a sleigh can be driven in
   * rounds and not only out and back, then every place to the square, but the
   * lost husky only to a neighbour.
   * @returns {Array} [from, to, true on the way round]
   */
  function drawLanes(plan, rng) {
    var lanes = [];
    var all = SIDE_PLACES.slice().sort(function(a, b) { return plan.sides[a] - plan.sides[b]; });
    var ring = all.filter(function(id) { return id !== 'lost_husky'; });
    for (var i = 0; i < ring.length; i++) lanes.push([ring[i], ring[(i + 1) % ring.length], true]);
    ring.concat('pier').forEach(function(id) { lanes.push([id, 'square', false]); });
    var lost = all.indexOf('lost_husky');
    lanes.push([all[(lost + (rng() < 0.5 ? 1 : all.length - 1)) % all.length], 'lost_husky', false]);
    return lanes;
  }

  /** 0 at the lake's middle, 1 at its bank; the outline is a little ragged */
  function lakeField(plan, gx, gy) {
    var dx = (gx - plan.lake.gx) / plan.lake.rx, dy = (gy - plan.lake.gy) / plan.lake.ry;
    var wobble = (GridKit.valueNoise(gx, gy, 4, plan.salt) - 0.5) * 0.28;
    return Math.sqrt(dx * dx + dy * dy) + wobble;
  }

  // ---------------------------------------------------------------------------
  // Generation
  // ---------------------------------------------------------------------------

  function makeLevel(seed, attempt, cfg) {
    var W = cfg.W, H = cfg.H, n = W * H;
    var level = {
      id: 'christmas', W: W, H: H, cfg: cfg, seed: seed, attempt: attempt,
      tiles: new Array(n), vis: new Array(n), seen: new Array(n),
      visChanged: [], newlySeen: [], seenVersion: 0,
      lights: [], buildings: [], clockMs: 0, paused: false, completed: false
    };
    for (var gy = 0; gy < H; gy++) {
      for (var gx = 0; gx < W; gx++) {
        var i = gy * W + gx;
        level.tiles[i] = { gx: gx, gy: gy, kind: KIND.snow, walk: true, variant: Math.floor(GridKit.positionNoise(gx, gy, 7) * 12) };
        level.vis[i] = 0;
        level.seen[i] = 0;
      }
    }
    return level;
  }

  function setKind(level, gx, gy, kind) {
    var t = tileAt(level, gx, gy);
    if (!t) return null;
    t.kind = kind;
    t.walk = !!WALKABLE[kind];
    return t;
  }

  function onRim(level, gx, gy) {
    var r = level.cfg.RIM;
    return gx < r || gy < r || gx >= level.W - r || gy >= level.H - r;
  }

  function layLake(level) {
    for (var i = 0; i < level.tiles.length; i++) {
      var t = level.tiles[i];
      if (onRim(level, t.gx, t.gy)) continue;
      if (lakeField(level.plan, t.gx, t.gy) < 1) setKind(level, t.gx, t.gy, KIND.ice);
    }
  }

  /** @returns {boolean} false when a building or the ground round it runs into something */
  function layBuildings(level) {
    var plan = level.plan, x, y, b;
    for (var i = 0; i < plan.buildings.length; i++) {
      b = plan.buildings[i];
      for (y = -1; y <= b.h + 1; y++) {
        for (x = -1; x <= b.w; x++) {
          var t = tileAt(level, b.x0 + x, b.y0 + y);
          if (!t || t.kind !== KIND.snow || onRim(level, t.gx, t.gy) || euclid(t, landmark(level, 'square')) < SQUARE_R + 1) return false;
        }
      }
      for (y = 0; y < b.h; y++) {
        for (x = 0; x < b.w; x++) setKind(level, b.x0 + x, b.y0 + y, KIND.house).building = b.id;
      }
      setKind(level, b.door.gx, b.door.gy, KIND.door).building = b.id;
    }
    level.buildings = plan.buildings;
    return true;
  }

  function layFort(level) {
    var f = landmark(level, 'fort'), sq = landmark(level, 'square');
    var dx = sq.gx - f.gx, dy = sq.gy - f.gy;
    var wide = Math.abs(dx) >= Math.abs(dy);
    for (var i = 0; i < FORT_WALL.length; i++) {
      var out = FORT_WALL[i][0] * ((wide ? dx : dy) < 0 ? -1 : 1), along = FORT_WALL[i][1];
      var t = setKind(level, f.gx + (wide ? out : along), f.gy + (wide ? along : out), KIND.fort);
      // the arms run along `out`, the back along `along`: which of gx and gy that is depends on how the fort is turned
      if (t) t.piece = FORT_PIECE[i] === 'tower' ? 'tower' : (FORT_PIECE[i] === 'side') === wide ? 'x' : 'y';
    }
  }

  function laySquare(level) {
    var sq = landmark(level, 'square');
    var r = Math.ceil(SQUARE_R);
    for (var dy = -r; dy <= r; dy++) {
      for (var dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > SQUARE_R * SQUARE_R) continue;
        var t = tileAt(level, sq.gx + dx, sq.gy + dy);
        if (t && t.kind === KIND.snow) setKind(level, t.gx, t.gy, KIND.path);
      }
    }
    setKind(level, sq.gx, sq.gy, KIND.xmas_tree);
  }

  /** GridKit.valueNoise, worked out once for a tile: the ways cross the same snow again and again */
  function unevenness(level, gx, gy, cell, salt) {
    var key = cell + '_' + salt, field = level.uneven[key] || (level.uneven[key] = []), i = index(level, gx, gy);
    if (field[i] === undefined) field[i] = GridKit.valueNoise(gx, gy, cell, salt);
    return field[i];
  }

  /** Tread a two-tile lane along the cheapest way over uneven snow */
  function layLane(level, from, to, salt) {
    function cost(tile, lv, gx, gy) {
      if (tile.kind === KIND.path) return 0.45;
      if (tile.kind === KIND.door) return 1;
      if (tile.kind !== KIND.snow || onRim(lv, gx, gy)) return Infinity;
      return 1 + 2.2 * unevenness(level, gx, gy, 5, salt);
    }
    var lane = GridKit.astar(level, from, to, cost, false);
    for (var i = 0; i < lane.length; i++) {
      var c = lane[i];
      if (tileAt(level, c.gx, c.gy).kind === KIND.snow) setKind(level, c.gx, c.gy, KIND.path);
      // widen toward one side, so the lane is walked two abreast
      var prev = lane[i - 1] || lane[i + 1] || c;
      var along = prev.gx !== c.gx;
      var side = tileAt(level, c.gx + (along ? 0 : 1), c.gy + (along ? 1 : 0));
      if (side && side.kind === KIND.snow && !onRim(level, side.gx, side.gy)) setKind(level, side.gx, side.gy, KIND.path);
    }
    return lane;
  }

  /**
   * A road wide enough for a dog team. It takes its way as a lane does, but
   * over snow that rises and falls slowly, so it swings wide, and its corners
   * are drawn out into bends before it is trodden.
   */
  function layRoad(level, from, to, round, salt) {
    var sq = landmark(level, 'square');
    function cost(tile, lv, gx, gy) {
      if (tile.kind !== KIND.path && tile.kind !== KIND.door && (tile.kind !== KIND.snow || onRim(lv, gx, gy))) return Infinity;
      if (round && euclid(sq, { gx: gx, gy: gy }) < ROAD.round) return 12;
      if (tile.kind === KIND.path) return 0.7;
      return tile.kind === KIND.door ? 1 : 1 + ROAD.wander * unevenness(level, gx, gy, ROAD.bend, salt);
    }
    var way = GridKit.astar(level, from, to, cost, true), road = [], i, k;
    for (i = 0; i < way.length; i++) {
      // the way itself is always trodden: a bend drawn out over a house would break the road there
      if (tileAt(level, way[i].gx, way[i].gy).kind === KIND.snow) setKind(level, way[i].gx, way[i].gy, KIND.path);
      var x = 0, y = 0, n = 0, reach = Math.min(ROAD.smooth, i, way.length - 1 - i);
      for (k = -reach; k <= reach; k++) { x += way[i + k].gx; y += way[i + k].gy; n++; }
      road.push({ gx: Math.round(x / n), gy: Math.round(y / n) });
      tread(level, x / n, y / n, ROAD.half);
    }
    return road;
  }

  function tread(level, x, y, r) {
    for (var gy = Math.ceil(y - r); gy <= y + r; gy++) {
      for (var gx = Math.ceil(x - r); gx <= x + r; gx++) {
        var dx = gx - x, dy = gy - y, t = tileAt(level, gx, gy);
        if (dx * dx + dy * dy <= r * r && t && t.kind === KIND.snow && !onRim(level, gx, gy)) setKind(level, gx, gy, KIND.path);
      }
    }
  }

  /** How deep in the forest a tile lies: 0 in a clearing, rising to 1 */
  function forestDepth(level, gx, gy, salt) {
    var plan = level.plan;
    var best = (lakeField(plan, gx, gy) - 1) * plan.lake.rx - 1.5;
    for (var i = 0; i < plan.landmarks.length; i++) {
      best = Math.min(best, euclid({ gx: gx, gy: gy }, plan.landmarks[i]) - plan.landmarks[i].clear);
    }
    for (i = 0; i < plan.buildings.length; i++) {
      best = Math.min(best, euclid({ gx: gx, gy: gy }, plan.buildings[i].door) - COTTAGE_CLEAR);
    }
    if (best <= 0) return 0;
    var ragged = (GridKit.valueNoise(gx, gy, 5, salt + 17) - 0.5) * 2 * level.cfg.GLADE_NOISE;
    return Math.max(0, Math.min(1, best / 7 + ragged));
  }

  function besideLane(level, gx, gy) {
    for (var d = 0; d < GridKit.DIRS.length; d++) {
      var t = tileAt(level, gx + GridKit.DIRS[d].dx, gy + GridKit.DIRS[d].dy);
      if (t && (t.kind === KIND.path || t.kind === KIND.door)) return true;
    }
    return false;
  }

  function plantForest(level, rng, salt) {
    var cfg = level.cfg;
    for (var i = 0; i < level.tiles.length; i++) {
      var t = level.tiles[i];
      var roll = rng();                       // one draw per tile, so the plan of one spot never shifts another
      if (onRim(level, t.gx, t.gy)) { setKind(level, t.gx, t.gy, KIND.tree); continue; }
      if (t.kind !== KIND.snow) continue;
      var depth = forestDepth(level, t.gx, t.gy, salt);
      if (depth <= 0 || besideLane(level, t.gx, t.gy)) continue;
      if (roll < cfg.TREE_DENSITY_MIN + (cfg.TREE_DENSITY_MAX - cfg.TREE_DENSITY_MIN) * depth) setKind(level, t.gx, t.gy, KIND.tree);
    }
  }

  /** Free snow with nothing solid round it, so a prop never plugs a gap */
  function roomy(level, gx, gy) {
    for (var y = -1; y <= 1; y++) {
      for (var x = -1; x <= 1; x++) {
        var t = tileAt(level, gx + x, gy + y);
        if (!t || !t.walk || t.kind === KIND.door || t.kind === KIND.ice) return false;
      }
    }
    return tileAt(level, gx, gy).kind === KIND.snow;
  }

  function placeLanterns(level, lanes) {
    function far(c) {
      for (var i = 0; i < level.lights.length; i++) {
        if (euclid(level.lights[i], c) < level.cfg.LANTERN_EVERY - 1) return false;
      }
      return true;
    }
    for (var l = 0; l < lanes.length; l++) {
      for (var i = 2; i < lanes[l].length; i++) {
        var c = lanes[l][i];
        if (!far(c)) continue;
        for (var d = 0; d < GridKit.DIRS.length * 3; d++) {
          var dir = GridKit.DIRS[d % GridKit.DIRS.length], out = 2 + Math.floor(d / GridKit.DIRS.length);      // the first free verge, beside a lane or a road
          var gx = c.gx + dir.dx * out, gy = c.gy + dir.dy * out;
          if (!roomy(level, gx, gy)) continue;
          setKind(level, gx, gy, KIND.lantern);
          level.lights.push({ gx: gx, gy: gy, height: level.cfg.LANTERN_HEIGHT });
          break;
        }
      }
    }
  }

  function scatter(level, rng, kind, count, accept) {
    var rim = level.cfg.RIM, placed = 0;
    for (var tries = 0; tries < count * 40 && placed < count; tries++) {
      var gx = rim + rng.int(level.W - 2 * rim), gy = rim + rng.int(level.H - 2 * rim);
      if (!roomy(level, gx, gy) || !accept(gx, gy)) continue;
      setKind(level, gx, gy, kind);
      placed++;
    }
  }

  /**
   * Distances from the start over walkable ground. Pockets of snow the forest
   * has closed off are planted over, so whatever looks open can be reached.
   */
  function closePockets(level) {
    var dist = GridKit.bfsDistances(level, level.start);
    for (var i = 0; i < level.tiles.length; i++) {
      var t = level.tiles[i];
      if (t.kind === KIND.snow && dist[i] < 0) setKind(level, t.gx, t.gy, KIND.tree);
      t.dist = dist[i];
    }
  }

  /** @returns {Object|null} null when the places do not fit together */
  function tryGenerate(seed, attempt, cfg) {
    var mixed = GridKit.mixSeed(seed, attempt);
    var rng = GridKit.makeRng(mixed);
    var salt = mixed % 9973;
    var level = makeLevel(seed, attempt, cfg);
    level.plan = drawPlan(GridKit.makeRng(GridKit.mixSeed(mixed, 101)), salt);
    if (!level.plan) return null;
    level.start = spot(level, 'start');
    layLake(level);
    if (!layBuildings(level)) return null;
    layFort(level);
    laySquare(level);
    var lanes = [];
    level.uneven = {};
    for (var l = 0; l < level.plan.lanes.length; l++) {
      lanes.push(layRoad(level, spot(level, level.plan.lanes[l][0]), spot(level, level.plan.lanes[l][1]), level.plan.lanes[l][2], salt + 3));
    }
    for (var b = 0; b < level.buildings.length; b++) {
      lanes.push(layLane(level, level.buildings[b].door, spot(level, 'square'), salt + 3));
    }
    delete level.uneven;
    plantForest(level, rng, salt);
    placeLanterns(level, lanes);
    scatter(level, rng, KIND.rock, cfg.ROCKS, function(gx, gy) { return forestDepth(level, gx, gy, salt) > 0; });
    scatter(level, rng, KIND.snowman, cfg.SNOWMEN, function(gx, gy) { return euclid(landmark(level, 'square'), { gx: gx, gy: gy }) < 14; });
    closePockets(level);
    level.owl = { gx: level.start.gx, gy: level.start.gy, x: level.start.gx, y: level.start.gy, path: [] };
    level.bounds = computeBounds(level);
    return level;
  }

  /** Everything the story needs can be walked to, and nothing walkable is cut off */
  function validate(level) {
    var i, plan = level.plan;
    function reached(p) {
      var t = tileAt(level, p.gx, p.gy);
      return t.walk && t.dist >= 0;
    }
    for (i = 0; i < LANDMARKS.length; i++) {
      var id = LANDMARKS[i].id;
      if (!reached(spot(level, id))) return { ok: false, reason: 'landmark ' + id };
      // the lake may lean toward a camp, not swallow it
      if (tileAt(level, plan.byId[id].gx, plan.byId[id].gy).kind === KIND.ice) return { ok: false, reason: id + ' on the ice' };
    }
    for (i = 0; i < level.buildings.length; i++) {
      if (!reached(level.buildings[i].door)) return { ok: false, reason: 'door ' + level.buildings[i].id };
    }
    if (!reached({ gx: plan.lake.gx, gy: plan.lake.gy + 2 })) return { ok: false, reason: 'lake' };
    for (i = 0; i < level.tiles.length; i++) {
      if (level.tiles[i].walk && level.tiles[i].dist < 0) return { ok: false, reason: 'pocket' };
    }
    return { ok: true };
  }

  function computeBounds(level) {
    var tw = IsoModel.CONFIG.TILE_W, th = IsoModel.CONFIG.TILE_H;
    var left = IsoModel.gridToIso(0, level.H - 1).x - tw / 2;
    var right = IsoModel.gridToIso(level.W - 1, 0).x + tw / 2;
    var top = IsoModel.gridToIso(0, 0).y - th / 2 - 160;
    var bottom = IsoModel.gridToIso(level.W - 1, level.H - 1).y + th / 2;
    return { x: left, y: top, width: right - left, height: bottom - top };
  }

  function generate(seed, opts) {
    var cfg = {};
    for (var k in CONFIG) if (CONFIG.hasOwnProperty(k)) cfg[k] = CONFIG[k];
    for (var o in opts || {}) if (opts.hasOwnProperty(o)) cfg[o] = opts[o];
    var level = null;
    for (var attempt = 0; attempt < cfg.MAX_ATTEMPTS; attempt++) {
      level = tryGenerate(seed >>> 0, attempt, cfg) || level;
      if (level && level.attempt === attempt && validate(level).ok) break;
    }
    // never seen in practice (at most attempt 10 of 120 over 600 seeds), but say so rather than hand back a broken village
    if (!level) throw new Error('XmasModel.generate: no village for seed ' + seed + ' in ' + cfg.MAX_ATTEMPTS + ' attempts');
    if (!validate(level).ok && typeof console !== 'undefined') console.warn('XmasModel.generate: seed ' + seed + ' kept a village that failed validate(): ' + validate(level).reason);
    XmasQuest.place(level);
    GridKit.computeLightMap(level);
    GridKit.updateVisibility(level);
    return level;
  }

  // ---------------------------------------------------------------------------
  // Walking
  // ---------------------------------------------------------------------------

  function canEnter(level, gx, gy) {
    var t = tileAt(level, gx, gy);
    return !!(t && t.walk);
  }

  function walkCost(tile, level, gx, gy) {
    if (!canEnter(level, gx, gy)) return Infinity;
    return tile.kind === KIND.path ? 0.9 : 1;        // the lane when it is no detour
  }

  function pathTo(level, from, to) {
    if (!canEnter(level, to.gx, to.gy)) return [];
    return GridKit.astar(level, from, to, walkCost, true);
  }

  /** Give Mr Owl a route to follow (from pathTo); steering cancels it */
  function setPath(level, path) {
    var o = owlPos(level);
    o.path = [];
    for (var i = 0; i < (path || []).length; i++) {
      if (i === 0 && path[i].gx === o.gx && path[i].gy === o.gy) continue;
      o.path.push({ gx: path[i].gx, gy: path[i].gy });
    }
    return o.path;
  }

  /**
   * Advance Mr Owl for one frame: `steer` is a grid-space direction (magnitude
   * 0..1) from the thumb-stick, drag or keys; without it he follows setPath.
   * On the lake he skates instead of walking (see skate); on the sleigh he
   * drives (XmasSleigh.drive).
   * @returns {Object} { moved, tileChanged, arrived, vx, vy, skating, pushing, bump }
   */
  function tickOwl(level, steer, dtMs) {
    var out = { moved: false, tileChanged: false, arrived: false, vx: 0, vy: 0, skating: false, pushing: false, bump: 0 };
    if (level.paused || level.completed || !(dtMs > 0)) return out;
    level.clockMs += dtMs;
    var o = owlPos(level);
    var sx = steer ? steer.x || 0 : 0, sy = steer ? steer.y || 0 : 0;
    var mag = Math.sqrt(sx * sx + sy * sy);
    var push = mag > 0.01 ? { x: sx / mag, y: sy / mag, share: Math.min(1, mag) } : null;
    if (push) o.path = [];
    XmasSleigh.settle(level, dtMs);
    if (XmasSleigh.riding(level)) XmasSleigh.drive(level, push, dtMs, out);
    else if (groundAt(level, o.x, o.y) === KIND.ice) skate(level, o, push, dtMs, out);
    else walk(level, o, push, dtMs, out);
    if (out.tileChanged) GridKit.updateVisibility(level);
    return out;
  }

  function walk(level, o, push, dtMs, out) {
    var cfg = level.cfg, vx = 0, vy = 0;
    if (push) {
      vx = push.x * cfg.OWL_SPEED * push.share;
      vy = push.y * cfg.OWL_SPEED * push.share;
    } else if (o.path && o.path.length) {
      var step = o.path[0];
      if (!canEnter(level, step.gx, step.gy)) { o.path = []; return; }
      var dx = step.gx - o.x, dy = step.gy - o.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d <= cfg.ARRIVE_EPS) {
        o.x = step.gx; o.y = step.gy; o.gx = step.gx; o.gy = step.gy;
        o.path.shift();
        out.arrived = !o.path.length;
      } else {
        // full speed toward the next tile, slowing on the last step so he lands on it
        var speedTo = Math.min(cfg.OWL_SPEED, d / (dtMs / 1000));
        vx = dx / d * speedTo;
        vy = dy / d * speedTo;
      }
    }
    o.vx = vx;                  // what he carries onto the ice
    o.vy = vy;
    o.braking = false;
    if (vx === 0 && vy === 0) return;
    var r = GridKit.moveCircle(level, o, vx, vy, dtMs, cfg.OWL_RADIUS, canEnter);
    out.moved = r.moved;
    out.tileChanged = r.tileChanged;
    out.vx = vx;
    out.vy = vy;
  }

  /**
   * Skating: what he asks for is a speed, and the ice lets his own come round
   * to it only slowly (ICE_GRIP), so he starts gently, swings wide in a turn
   * and glides on when let go. Left to glide he stays on the lake: the bank
   * turns him softly back. Pushing, or on a route, he steps off onto the snow.
   */
  function skate(level, o, push, dtMs, out) {
    var cfg = level.cfg, dt = dtMs / 1000;
    var vx = o.vx || 0, vy = o.vy || 0;
    var routed = !push && !!(o.path && o.path.length);
    var want = push ? { x: push.x * cfg.ICE_SPEED * push.share, y: push.y * cfg.ICE_SPEED * push.share } : alongPath(level, o, out);
    if (push || (o.path && o.path.length)) o.braking = false;
    if (want) {
      var dx = want.x - vx, dy = want.y - vy;
      var d = Math.sqrt(dx * dx + dy * dy);
      var k = d > 0 ? Math.min(1, cfg.ICE_GRIP * dt / d) : 0;
      vx += dx * k;
      vy += dy * k;
      out.pushing = want.x * want.x + want.y * want.y > 0.01;
    } else {
      var keep = Math.exp(-cfg.ICE_DRAG * dt);
      vx *= keep;
      vy *= keep;
      if (vx * vx + vy * vy < cfg.ICE_STILL * cfg.ICE_STILL) vx = vy = 0;
    }
    out.skating = true;
    if (vx !== 0 || vy !== 0) {
      var hitX = false, hitY = false;
      if (!push && !routed) {
        hitX = groundAt(level, o.x + vx * dt, o.y) !== KIND.ice;
        hitY = groundAt(level, o.x, o.y + vy * dt) !== KIND.ice;
        if (!hitX && !hitY && groundAt(level, o.x + vx * dt, o.y + vy * dt) !== KIND.ice) hitX = hitY = true;    // a corner of the bank
      }
      var r = GridKit.moveCircle(level, o, hitX ? 0 : vx, hitY ? 0 : vy, dtMs, cfg.OWL_RADIUS, canEnter);
      hitX = hitX || r.hitX;
      hitY = hitY || r.hitY;
      out.bump = Math.max(hitX ? Math.abs(vx) : 0, hitY ? Math.abs(vy) : 0);
      if (hitX) vx *= -cfg.ICE_BOUNCE;
      if (hitY) vy *= -cfg.ICE_BOUNCE;
      out.moved = r.moved;
      out.tileChanged = r.tileChanged;
    }
    o.vx = out.vx = vx;
    o.vy = out.vy = vy;
  }

  /**
   * The speed that takes a skater along his route: toward the next tile of
   * it, slower the nearer its end, and nothing at all once there until he
   * has come to rest. Null when he has no route.
   */
  function alongPath(level, o, out) {
    var p = o.path, cfg = level.cfg;
    if (!p || !p.length) return o.braking ? { x: 0, y: 0 } : null;
    if (!canEnter(level, p[0].gx, p[0].gy)) { o.path = []; return null; }
    function away(step) {
      var ax = step.gx - o.x, ay = step.gy - o.y;
      return Math.sqrt(ax * ax + ay * ay);
    }
    while (p.length > 1 && (away(p[0]) < 0.6 || away(p[1]) < away(p[0]))) p.shift();
    var d = away(p[0]);
    if (p.length === 1 && d < 0.2) {
      p.shift();
      out.arrived = true;
      o.braking = true;
      return { x: 0, y: 0 };
    }
    var speed = Math.min(cfg.ICE_SPEED, Math.sqrt(cfg.ICE_GRIP * (d + p.length - 1)));
    return { x: (p[0].gx - o.x) / d * speed, y: (p[0].gy - o.y) / d * speed };
  }

  /** 'ice', 'path' or 'snow' under a float position: what a step sounds and looks like */
  function groundAt(level, x, y) {
    var t = tileAt(level, Math.round(x), Math.round(y));
    if (t && t.kind === KIND.ice) return KIND.ice;
    if (t && (t.kind === KIND.path || t.kind === KIND.door)) return KIND.path;
    return KIND.snow;
  }

  /**
   * What the place a tile lies in is called by: 'lake', the id of a house or
   * landmark close by, or 'forest'.
   */
  function placeAt(level, gx, gy) {
    var t = tileAt(level, gx, gy), here = { gx: gx, gy: gy };
    if (t && t.kind === KIND.ice) return 'lake';
    var best = 'forest', bestD = Infinity, i, d;
    for (i = 0; i < level.buildings.length; i++) {
      d = euclid(here, level.buildings[i].door);
      if (d < COTTAGE_CLEAR && d < bestD) { best = level.buildings[i].id; bestD = d; }
    }
    if (best !== 'forest') return best;
    for (i = 0; i < level.plan.landmarks.length; i++) {
      var l = level.plan.landmarks[i];
      d = euclid(here, l) / l.clear;
      if (d < 1 && d < bestD) { best = l.id; bestD = d; }
    }
    return best;
  }

  // ---------------------------------------------------------------------------
  // Save state
  // ---------------------------------------------------------------------------

  function exportState(level) {
    var o = owlPos(level);
    return {
      seed: level.seed,
      owl: { gx: o.gx, gy: o.gy, x: o.x, y: o.y },
      seen: level.seen.join(''),
      quest: XmasQuest.exportState(level),
      completed: !!level.completed
    };
  }

  function loadState(state, opts) {
    if (!state || typeof state.seed !== 'number') return null;
    var level = generate(state.seed, opts);
    var o = state.owl;
    // a save from a build whose map differed may have left him inside a tree
    if (o && GridKit.fitsCircle(level, o.x, o.y, level.cfg.OWL_RADIUS, canEnter)) {
      level.owl = { gx: Math.round(o.x), gy: Math.round(o.y), x: o.x, y: o.y, path: [] };
    }
    if (state.seen && state.seen.length === level.seen.length) {
      for (var i = 0; i < level.seen.length; i++) if (state.seen.charAt(i) === '1') level.seen[i] = 1;
    }
    level.completed = !!state.completed;
    XmasQuest.loadState(level, state.quest);
    GridKit.updateVisibility(level);
    return level;
  }

  return {
    CONFIG: CONFIG,
    KIND: KIND,
    BUILDINGS: BUILDINGS,
    LANDMARKS: LANDMARKS,
    SIDES: SIDES,
    SIDE_PLACES: SIDE_PLACES,
    COTTAGE_RING: COTTAGE_RING,
    landmark: landmark,
    spot: spot,
    generate: generate,
    validate: validate,
    tileAt: tileAt,
    index: index,
    inside: inside,
    canEnter: canEnter,
    pathTo: pathTo,
    setPath: setPath,
    tickOwl: tickOwl,
    owlPos: owlPos,
    groundAt: groundAt,
    placeAt: placeAt,
    exportState: exportState,
    loadState: loadState
  };
})();

// Export for testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = XmasModel;
}
