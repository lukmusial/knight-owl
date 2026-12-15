/**
 * XmasQuest
 * What there is to do in Santa's village (pure, no Phaser, no DOM): where the
 * characters stand and what each asks for, where the elves hid the presents
 * and which of them left footprints, the husky out on the ice, and how far
 * Mr Owl has got. XmasModel lays the village out and hands it over (place);
 * the flow (xmas-main.js) asks what is near him and reports how he did.
 *
 * Characters come from VILLAGERS (data/village.js). Nobody attacks: whoever
 * needs help can be turned down, and a wrong answer only means a short wait.
 */

var XmasQuest = (function() {
  var CFG = {
    PRESENTS: 15,               // there are this many in the village
    QUOTA: 12,                  // and Santa needs this many of them
    HUSKIES: 5,                 // there are this many to win
    HUSKIES_NEEDED: 4,          // and Santa needs this many of them
    HIDDEN: 5,                  // presents lying about; the other ten are thanks for help (nine characters and the husky on the ice)
    IN_VILLAGE: 2,              // this many of them within VILLAGE_R of the tree
    VILLAGE_R: 17,
    OFF_ROAD: 9,                // none lies farther than this from a road: the forest between them is too big to comb through
    TRAILS: 3,                  // hidden presents an elf's footprints lead to
    TRAIL_MIN: 5,               // tiles long
    TRAIL_MAX: 13,
    ASTRAY: { min: 8, max: 14, lane: 3, way: 22 },   // the lost husky: tiles from where its lane ends, off any lane, and its paw prints at most
    APART: 6,                   // tiles between two hidden presents
    TALK: 1.75,                 // how near he has to come to be spoken to
    LEAVE: 3,                   // turned down, they ask again once he has been this far away
    LAKE_TALK: 2.4,             // he arrives on skates
    PICK: 0.85,                 // and to a present, to pick it up
    RETRY_MS: 15000,            // after a wrong answer
    PULLS: 3,                   // right answers that free the present in the ice
    QUIZ_SHARE: 0.4,
    MATCHING_SHARE: 0.3,        // the rest build a sentence
    COLOURS: 6,                 // present_0 .. present_5 of the kit
    // the penguins (`wanders` in data/village.js) stroll about their place and block nobody
    STROLL: { roam: 3, speed: 0.75, stop: 3.5, restMin: 1800, restMax: 5500, apart: 1.6, longest: 7 }
  };
  var SOLID = { tree: 1, rock: 1, house: 1, fort: 1, snowman: 1, xmas_tree: 1 };

  function people() {
    return typeof VILLAGERS !== 'undefined' ? VILLAGERS : [];
  }

  // ---------------------------------------------------------------------------
  // Laying it out
  // ---------------------------------------------------------------------------

  /** Open ground on all eight sides, so that standing there never blocks a way */
  function open(level, gx, gy) {
    for (var y = -1; y <= 1; y++) {
      for (var x = -1; x <= 1; x++) {
        var t = GridKit.tileAt(level, gx + x, gy + y);
        if (!t || !t.walk || t.kind === 'door') return false;
      }
    }
    return true;
  }

  // how much a tree on the tiles in front (nearer the viewer) covers of what stands here: [dx, dy, share]
  var IN_FRONT = [[1, 1, 1], [2, 2, 0.8], [1, 0, 0.4], [0, 1, 0.4], [2, 1, 0.35], [1, 2, 0.35], [3, 3, 0.2], [3, 2, 0.1], [2, 3, 0.1]];
  var LOW = { rock: 1, snowman: 1, fort: 1 };          // cover only what is right behind them

  /** 0 for a spot in plain view, 1 and more for one behind a tree or a house */
  function hiddenFromView(level, gx, gy) {
    var n = 0;
    for (var i = 0; i < IN_FRONT.length; i++) {
      var t = GridKit.tileAt(level, gx + IN_FRONT[i][0], gy + IN_FRONT[i][1]);
      if (!t || !SOLID[t.kind] || (LOW[t.kind] && i > 0)) continue;
      n += t.kind === 'house' ? 1 : IN_FRONT[i][2];
    }
    // a house is twice a tree's height
    for (var d = 3; d <= 5; d++) {
      var h = GridKit.tileAt(level, gx + d, gy + d);
      if (h && h.kind === 'house') n += 0.7;
    }
    return n;
  }

  /** Where a character is met: in front of the door of a house, or by the landmark */
  function homeOf(level, place) {
    for (var i = 0; i < level.buildings.length; i++) {
      var b = level.buildings[i];
      if (b.id === place && b.role === 'cottage') return { gx: b.door.gx, gy: b.door.gy, door: true };
    }
    return XmasModel.spot(level, place);
  }

  /**
   * The best free tile for someone: near `home`, with room to walk round them,
   * apart from the others and not behind trees.
   */
  function standNear(level, rng, home, taken, reach) {
    // lanes end at the landmarks and the doors: nobody stands on one
    var clear = XmasModel.LANDMARKS.map(function(l) { return XmasModel.spot(level, l.id); })
      .concat(level.buildings.map(function(b) { return b.door; }));
    // nobody speaks to Mr Owl before he has taken a step
    var ideal = home.gx === level.start.gx && home.gy === level.start.gy ? 4 : 2.4;
    var best = null, bestScore = Infinity;
    for (var gy = home.gy - reach; gy <= home.gy + reach; gy++) {
      for (var gx = home.gx - reach; gx <= home.gx + reach; gx++) {
        var jitter = rng() * 1.2;                 // drawn for every tile, so one tile's fate never shifts another's luck
        if (home.door && gy <= home.gy) continue;                      // behind the front of the house
        if (!open(level, gx, gy)) continue;
        var here = { gx: gx, gy: gy };
        var d = GridKit.euclid(here, home), crowd = 0;
        if (d < ideal - 0.9 || clear.some(function(c) { return GridKit.euclid(here, c) < 1.5; })) continue;
        for (var i = 0; i < taken.length; i++) {
          var apart = GridKit.euclid(here, taken[i]);
          if (apart < 3) { crowd = -1; break; }
          if (apart < 5) crowd += 5 - apart;
        }
        if (crowd === -1) continue;
        var t = GridKit.tileAt(level, gx, gy), hidden = hiddenFromView(level, gx, gy);
        var score = Math.abs(d - ideal) + crowd + 2.5 * hidden + (hidden >= 1 ? 10 : 0) + (t.kind === 'path' ? 0.6 : 0) + jitter;
        if (score < bestScore) { bestScore = score; best = here; }
      }
    }
    return best;
  }

  function occupy(level, spot) {
    GridKit.tileAt(level, spot.gx, spot.gy).walk = false;
  }

  function encounterType(rng) {
    var r = rng();
    if (r < CFG.QUIZ_SHARE) return 'quiz';
    return r < CFG.QUIZ_SHARE + CFG.MATCHING_SHARE ? 'matching' : 'sentence';
  }

  /** Somewhere off in the forest round the lost husky's place: { gx, gy, trail } with the paw prints that lead there */
  function goAstray(level, rng, taken) {
    var from = XmasModel.spot(level, 'lost_husky'), A = CFG.ASTRAY, best = null, bestScore = Infinity;
    function laneNear(gx, gy) {
      for (var y = -A.lane; y <= A.lane; y++) {
        for (var x = -A.lane; x <= A.lane; x++) {
          var t = GridKit.tileAt(level, gx + x, gy + y);
          if (t && t.kind === 'path') return true;
        }
      }
      return false;
    }
    for (var gy = from.gy - A.max; gy <= from.gy + A.max; gy++) {
      for (var gx = from.gx - A.max; gx <= from.gx + A.max; gx++) {
        var luck = rng() * 4, here = { gx: gx, gy: gy }, t = GridKit.tileAt(level, gx, gy);
        if (!t || t.kind !== 'snow' || !open(level, gx, gy)) continue;
        var d = GridKit.euclid(here, from);
        if (d < 4 || d > A.max) continue;
        var hidden = hiddenFromView(level, gx, gy);
        var score = luck + Math.max(0, A.min - d) * 2 + (laneNear(gx, gy) ? 6 : 0) + 4 * hidden + (hidden >= 1 ? 10 : 0);
        if (score >= bestScore || taken.some(function(o) { return GridKit.euclid(here, o) < 5; })) continue;
        var way = GridKit.astar(level, from, here, function(tile) { return tile.walk && tile.kind !== 'ice' ? 1 : Infinity; }, true);
        if (way.length < 4 || way.length > A.way) continue;
        best = { gx: gx, gy: gy, trail: way };
        bestScore = score;
      }
    }
    return best;
  }

  /** The gang's leader stands at the back of the fort, a mate on either side, clear of the towers at the ends of its arms */
  function manFort(level) {
    var f = XmasModel.landmark(level, 'fort'), back = { dx: 0, dy: 0 };
    GridKit.DIRS.forEach(function(d) {
      if (GridKit.tileAt(level, f.gx + 3 * d.dx, f.gy + 3 * d.dy).kind === 'fort' && GridKit.tileAt(level, f.gx - 3 * d.dx, f.gy - 3 * d.dy).kind !== 'fort') back = d;
    });
    return { gx: f.gx + back.dx, gy: f.gy + back.dy, mates: [-1, 1].map(function(side) { return { gx: f.gx - back.dy * side, gy: f.gy + back.dx * side }; }) };
  }

  function placeVillagers(level, rng, taken) {
    level.villagers = people().map(function(def) {
      var home = homeOf(level, def.place);
      var at = def.stands === 'astray' ? goAstray(level, rng, taken) : def.stands === 'fort' ? manFort(level) : null;
      at = at || standNear(level, rng, home, taken, 5) || standNear(level, rng, home, taken, 9);
      var v = { id: def.id, def: def, gx: at ? at.gx : home.gx, gy: at ? at.gy : home.gy,
        request: rng.int(def.requests.length), type: encounterType(rng), helped: false, retryAt: 0 };
      v.mates = (at && at.mates) || [];
      v.trail = (at && at.trail) || null;
      if (at) {
        [v].concat(v.mates).forEach(function(w) {
          occupy(level, w);
          taken.push(w);
        });
      }
      if (def.wanders) {
        v.home = { gx: v.gx, gy: v.gy };
        v.x = v.gx;
        v.y = v.gy;
        v.stroll = { path: [], restMs: 0, dx: 0, dy: 1, walking: false };
      }
      return v;
    });
  }

  /** The husky stands in the middle of the lake, the hole in the ice in front of its nose */
  function placeLakeHusky(level) {
    var l = level.plan.lake;
    var dog = { id: 'lake_husky', def: typeof LAKE_HUSKY !== 'undefined' ? LAKE_HUSKY : null, gx: l.gx, gy: l.gy, pulled: 0, helped: false, retryAt: 0 };
    dog.hole = { x: l.gx + 0.52, y: l.gy - 0.52 };       // straight to its right on the screen, the ribbon's length off
    occupy(level, dog);
    occupy(level, { gx: l.gx + 1, gy: l.gy - 1 });
    level.lakeHusky = dog;
  }

  /** Something solid beside it, and nothing much before it: tucked away, yet there to be seen */
  function hidingPlace(level, t) {
    if (t.kind !== 'snow' || !t.walk || !(t.dist > 0)) return 0;
    // the lanterns' surroundings are on the map from the start: nothing is hidden there
    if (level.lights.some(function(l) { return GridKit.euclid(l, t) <= level.cfg.VIS_LANTERN + 0.5; })) return 0;
    var shelter = 0;
    for (var d = 0; d < GridKit.DIRS8.length; d++) {
      var n = GridKit.tileAt(level, t.gx + GridKit.DIRS8[d].dx, t.gy + GridKit.DIRS8[d].dy);
      if (!n) return 0;
      if (n.kind === 'path' || n.kind === 'door') return 0;         // in plain sight of the lane
      if (SOLID[n.kind]) shelter++;
    }
    if (shelter < 1 || shelter > 5 || hiddenFromView(level, t.gx, t.gy) > 0.75) return 0;
    return shelter;
  }

  function nearRoad(level, t) {
    var r = CFG.OFF_ROAD;
    for (var y = -r; y <= r; y++) {
      for (var x = -r; x <= r; x++) {
        var o = x * x + y * y <= r * r && GridKit.tileAt(level, t.gx + x, t.gy + y);
        if (o && o.kind === 'path') return true;
      }
    }
    return false;
  }

  function shuffled(list, rng) {
    for (var i = list.length - 1; i > 0; i--) {
      var k = rng.int(i + 1), held = list[i];
      list[i] = list[k];
      list[k] = held;
    }
    return list;
  }

  function placePresents(level, rng, taken) {
    var square = XmasModel.landmark(level, 'square');
    var spots = shuffled(level.tiles.filter(function(t) { return hidingPlace(level, t) > 0 && nearRoad(level, t); }), rng);
    level.presents = [];
    function pick(wanted, apart, accept) {
      for (var i = 0; i < spots.length && wanted > 0; i++) {
        var t = spots[i];
        if (!accept(t) || GridKit.euclid(t, level.start) < level.cfg.VIS_OWL + level.cfg.SEEN_EXTRA + 0.5) continue;      // nor in sight of the start
        var free = taken.every(function(o) { return GridKit.euclid(t, o) >= 3; }) &&
          level.presents.every(function(p) { return GridKit.euclid(t, p) >= apart; });
        if (!free) continue;
        level.presents.push({ id: level.presents.length, gx: t.gx, gy: t.gy, colour: rng.int(CFG.COLOURS), found: false, trail: null });
        wanted--;
      }
      return wanted;
    }
    function near(t) { return GridKit.euclid(t, square) <= CFG.VILLAGE_R; }
    pick(CFG.IN_VILLAGE, CFG.APART, near);
    pick(CFG.HIDDEN - level.presents.length, CFG.APART, function(t) { return !near(t); });
    // a village with few corners: take what there is, closer together
    for (var apart = CFG.APART - 1; level.presents.length < CFG.HIDDEN && apart >= 1; apart--) {
      pick(CFG.HIDDEN - level.presents.length, apart, function() { return true; });
    }
  }

  /** An elf's way from the nearest lane to a present, as tiles; null when it is too short or too long to follow */
  function elfTrail(level, p) {
    function cost(tile) { return tile.walk ? (tile.kind === 'ice' ? 4 : 1) : Infinity; }
    var reach = CFG.TRAIL_MAX, best = null, bestD = Infinity;
    for (var gy = p.gy - reach; gy <= p.gy + reach; gy++) {
      for (var gx = p.gx - reach; gx <= p.gx + reach; gx++) {
        var t = GridKit.tileAt(level, gx, gy);
        if (!t || t.kind !== 'path' || !t.walk) continue;
        var d = GridKit.euclid(t, p);
        if (d >= CFG.TRAIL_MIN - 1 && d < bestD) { bestD = d; best = t; }
      }
    }
    if (!best) return null;
    var way = GridKit.astar(level, { gx: best.gx, gy: best.gy }, { gx: p.gx, gy: p.gy }, cost, true);
    // only the part past the lane: on trodden snow a footprint says nothing
    while (way.length > 1 && GridKit.tileAt(level, way[1].gx, way[1].gy).kind === 'path') way.shift();
    return way.length >= CFG.TRAIL_MIN && way.length <= CFG.TRAIL_MAX + 3 ? way : null;
  }

  function layTrails(level) {
    var left = CFG.TRAILS;
    // the farthest from the square first: those in the village are easier to come across
    var square = XmasModel.landmark(level, 'square');
    level.presents.slice().sort(function(a, b) { return GridKit.euclid(b, square) - GridKit.euclid(a, square); }).forEach(function(p) {
      if (left <= 0) return;
      p.trail = elfTrail(level, p);
      if (p.trail) left--;
    });
  }

  /** Where the sleigh stands and the huskies wait for it: by the tree, in the square */
  function placeKennel(level, rng, taken) {
    var sq = XmasModel.landmark(level, 'square');
    var at = null, bestScore = Infinity;
    for (var dy = -4; dy <= 4; dy++) {
      for (var dx = -4; dx <= 4; dx++) {
        var ok = true;
        // a strip of six tiles along gx, two deep, all trodden and free
        for (var y = 0; y <= 1 && ok; y++) {
          for (var x = 0; x <= 5 && ok; x++) ok = open(level, sq.gx + dx + x, sq.gy + dy + y);
        }
        if (!ok) continue;
        var score = Math.abs(dx + 2.5) + Math.abs(dy - 3) * 1.5 + rng() * 0.5;
        if (taken.some(function(t) { return GridKit.euclid(t, { gx: sq.gx + dx + 2.5, gy: sq.gy + dy + 0.5 }) < 4; })) score += 6;
        if (score < bestScore) { bestScore = score; at = { gx: sq.gx + dx, gy: sq.gy + dy }; }
      }
    }
    level.kennel = at || { gx: sq.gx - 3, gy: sq.gy + 3 };
  }

  /**
   * Put the story into a village XmasModel has laid out. Draws from a stream
   * of its own, so the map of a seed stays what it was.
   */
  function place(level) {
    var rng = GridKit.makeRng(GridKit.mixSeed(GridKit.mixSeed(level.seed, level.attempt), 202));
    var taken = [];
    placeKennel(level, rng, taken);
    for (var n = 0; n <= 5; n++) taken.push({ gx: level.kennel.gx + n, gy: level.kennel.gy + n % 2 });
    placeVillagers(level, rng, taken);
    placeLakeHusky(level);
    placePresents(level, rng, taken);
    layTrails(level);
    level.presentsFound = 0;
    level.huskies = [];                // ids of whoever they were won from
    level.letterRead = false;
    level.trixieBeaten = false;        // the duel on Santa's steps
    level.spokeTo = null;              // who he has just turned down and is still beside
    // the penguins held their tiles while the rest was laid out, so a seed's village is what it was;
    // now they let go of them, to walk about
    level.strollRng = GridKit.makeRng(GridKit.mixSeed(level.seed, 303));   // not saved: a stroll starts again from home
    level.villagers.forEach(function(v) {
      if (!v.stroll) return;
      GridKit.tileAt(level, v.gx, v.gy).walk = true;
      v.stroll.restMs = CFG.STROLL.restMin * level.strollRng();
    });
    XmasSleigh.create(level);
    return level;
  }

  // ---------------------------------------------------------------------------
  // Playing it
  // ---------------------------------------------------------------------------

  function byId(level, id) {
    if (id === 'lake_husky') return level.lakeHusky;
    for (var i = 0; i < level.villagers.length; i++) if (level.villagers[i].id === id) return level.villagers[i];
    return null;
  }

  function away(level, who) {
    return Math.min.apply(null, XmasSleigh.reach(level).map(function(p) {
      var dx = p.x - (who.x === undefined ? who.gx : who.x), dy = p.y - (who.y === undefined ? who.gy : who.y);
      return Math.sqrt(dx * dx + dy * dy);
    }));
  }

  /** Cannot be asked again yet, after a wrong answer */
  function thinking(level, who) {
    return !who.helped && level.clockMs < who.retryAt;
  }

  /**
   * Who speaks to Mr Owl now: the nearest character beside him who still
   * needs help, has not just been turned down and is not thinking it over.
   */
  function approached(level) {
    if (level.spokeTo) {
      var last = byId(level, level.spokeTo);
      if (!last || away(level, last) > CFG.LEAVE) level.spokeTo = null;
    }
    var best = null, bestD = Infinity;
    level.villagers.concat(level.lakeHusky).forEach(function(v) {
      if (v.helped || v.id === level.spokeTo || thinking(level, v)) return;
      var d = away(level, v);
      if (d <= (v === level.lakeHusky ? CFG.LAKE_TALK : CFG.TALK) && d < bestD) { bestD = d; best = v; }
    });
    return best;
  }

  /** Somewhere near home a penguin may walk to: snow, a lane or the ice (it is a penguin), off the doorsteps, clear of the others */
  function strollTarget(level, v) {
    var S = CFG.STROLL, rng = level.strollRng;
    for (var tries = 0; tries < 12; tries++) {
      var gx = v.home.gx + Math.round((rng() * 2 - 1) * S.roam), gy = v.home.gy + Math.round((rng() * 2 - 1) * S.roam);
      var t = GridKit.tileAt(level, gx, gy);
      if (!t || !t.walk || t.kind === 'door' || (gx === v.gx && gy === v.gy)) continue;
      var here = { gx: gx, gy: gy };
      var crowded = level.villagers.some(function(o) {
        return o !== v && GridKit.euclid(here, o.stroll ? { gx: o.x, gy: o.y } : o) < S.apart;
      });
      if (crowded) continue;
      var way = GridKit.astar(level, { gx: v.gx, gy: v.gy }, here, function(tile) { return tile.walk && tile.kind !== 'door' ? 1 : Infinity; }, true);
      if (way.length > 1 && way.length <= S.longest) return way.slice(1);
    }
    return null;
  }

  /**
   * The penguins' walk about their place, one frame of it: a few tiles at a
   * waddle, a rest, another way. One stops when Mr Owl comes near, so he can
   * speak to it, and goes on once he has left. They block nobody.
   * @param {Object} owl - { x, y } where Mr Owl is
   */
  function stroll(level, owl, ms) {
    var S = CFG.STROLL;
    level.villagers.forEach(function(v) {
      var st = v.stroll;
      if (!st) return;
      var ox = owl.x - v.x, oy = owl.y - v.y;
      st.walking = false;
      if (ox * ox + oy * oy <= S.stop * S.stop) return;
      if (!st.path.length) {
        if (st.restMs > 0) { st.restMs -= ms; return; }
        st.path = strollTarget(level, v) || [];
        if (!st.path.length) { st.restMs = S.restMin; return; }
      }
      var step = S.speed * ms / 1000;
      while (step > 0 && st.path.length) {
        var next = st.path[0], dx = next.gx - v.x, dy = next.gy - v.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d <= step) {
          v.x = next.gx;
          v.y = next.gy;
          st.path.shift();
          step -= d;
        } else {
          v.x += dx / d * step;
          v.y += dy / d * step;
          step = 0;
        }
        if (d > 1e-6) { st.dx = dx; st.dy = dy; }
      }
      st.walking = true;
      v.gx = Math.round(v.x);
      v.gy = Math.round(v.y);
      if (!st.path.length) st.restMs = S.restMin + (S.restMax - S.restMin) * level.strollRng();
    });
  }

  /** "Not now": they stay quiet until he has walked off and come back */
  function decline(level, id) {
    level.spokeTo = id;
  }

  /**
   * How a request went.
   * @returns {Object|null} { reward: 'present'|'husky'|null } - null on failure
   */
  function settle(level, id, success) {
    var v = byId(level, id);
    if (!v || v.helped) return null;
    if (!success) {
      v.retryAt = level.clockMs + CFG.RETRY_MS;
      level.spokeTo = id;
      return null;
    }
    v.helped = true;
    var reward = v.def ? v.def.reward : null;
    if (reward === 'husky') level.huskies.push(id);
    if (reward === 'present' || v === level.lakeHusky) level.presentsFound++;
    return { reward: reward };
  }

  /**
   * One answer in the tug on the ice.
   * @returns {Object} { pulled: how far out it is now, free: whether it came loose }
   */
  function pull(level, success) {
    var dog = level.lakeHusky;
    dog.pulled = Math.max(0, Math.min(CFG.PULLS, dog.pulled + (success ? 1 : -1)));
    var free = dog.pulled === CFG.PULLS;
    if (free) settle(level, dog.id, true);
    return { pulled: dog.pulled, free: free };
  }

  /** The hidden present at his feet (or under the lead dog's nose), taken up; null when there is none */
  function pickUp(level) {
    for (var i = 0; i < level.presents.length; i++) {
      var p = level.presents[i];
      if (p.found || away(level, p) > CFG.PICK) continue;
      p.found = true;
      level.presentsFound++;
      return p;
    }
    return null;
  }

  function helpedCount(level) {
    return level.villagers.concat(level.lakeHusky).filter(function(v) { return v.helped; }).length;
  }

  /** What Santa is still waiting for */
  function missing(level) {
    return { presents: Math.max(0, CFG.QUOTA - level.presentsFound), huskies: Math.max(0, CFG.HUSKIES_NEEDED - level.huskies.length) };
  }

  function doorOpens(level) {
    var m = missing(level);
    return m.presents === 0 && m.huskies === 0;
  }

  /**
   * Everything still to be had that Santa needs: hidden presents not yet
   * found, whoever gives a present or a husky for help, and once he has
   * enough of both, Santa's door. A kind he has enough of drops out.
   * @returns {Array} [{ kind: 'present'|'husky'|'santa', gx, gy, id }]
   */
  function goals(level) {
    var m = missing(level), list = [];
    if (!m.presents && !m.huskies) {
      var santa = level.buildings.filter(function(b) { return b.role === 'santa'; })[0];
      return santa ? [{ kind: 'santa', gx: santa.door.gx, gy: santa.door.gy, id: 'santa' }] : [];
    }
    if (m.presents) {
      level.presents.forEach(function(p) {
        if (!p.found) list.push({ kind: 'present', gx: p.gx, gy: p.gy, id: 'present_' + p.id });
      });
    }
    level.villagers.concat(level.lakeHusky).forEach(function(v) {
      var reward = v === level.lakeHusky ? 'husky' : v.def && v.def.reward;
      var wanted = v === level.lakeHusky ? m.huskies || m.presents : reward === 'present' ? m.presents : reward === 'husky' ? m.huskies : 0;      // the husky on the ice brings a present too
      if (!v.helped && wanted) list.push({ kind: reward, gx: v.gx, gy: v.gy, id: v.id });
    });
    return list;
  }

  /**
   * The nearest of `goals`, as the crow flies from Mr Owl (or the lead dog)
   * @returns {Object|null} { kind, gx, gy, id, dist }
   */
  function nearestGoal(level) {
    var best = null;
    goals(level).forEach(function(g) {
      var d = away(level, g);
      if (!best || d < best.dist) { best = g; best.dist = d; }
    });
    return best;
  }

  /**
   * Which way something lies on the screen, from Mr Owl: degrees clockwise
   * from straight up. A step along +gx goes right and down the screen, one
   * along +gy left and down (tiles are twice as wide as they are tall).
   */
  function bearing(level, to) {
    var o = GridKit.owlPos(level), dx = to.gx - o.x, dy = to.gy - o.y;
    var sx = dx - dy, sy = (dx + dy) / 2;
    return (Math.atan2(sx, -sy) * 180 / Math.PI + 360) % 360;
  }

  /** Everything is found, and Trixie stands in the way */
  function trixieWaits(level) {
    return doorOpens(level) && !level.trixieBeaten;
  }

  // ---------------------------------------------------------------------------
  // Save state
  // ---------------------------------------------------------------------------

  function exportState(level) {
    return {
      helped: level.villagers.filter(function(v) { return v.helped; }).map(function(v) { return v.id; }),
      found: level.presents.filter(function(p) { return p.found; }).map(function(p) { return p.id; }),
      huskies: level.huskies.slice(),
      pulled: level.lakeHusky.pulled,
      letterRead: level.letterRead,
      trixieBeaten: level.trixieBeaten,
      sleigh: XmasSleigh.ready(level) ? XmasSleigh.exportState(level) : null
    };
  }

  /** The counts are worked out again from what was done, so they can never disagree with it */
  function loadState(level, state) {
    if (!state) return level;
    level.letterRead = !!state.letterRead;
    level.trixieBeaten = !!state.trixieBeaten;
    level.lakeHusky.pulled = Math.max(0, Math.min(CFG.PULLS, state.pulled || 0));
    (state.found || []).forEach(function(id) {
      var p = level.presents[id];
      if (p && !p.found) { p.found = true; level.presentsFound++; }
    });
    (state.helped || []).forEach(function(id) { settle(level, id, true); });
    // the lake husky is no villager, so `helped` leaves it out: it is free once pulled all the way
    if (level.lakeHusky.pulled === CFG.PULLS) settle(level, 'lake_husky', true);
    XmasSleigh.loadState(level, state.sleigh);
    return level;
  }

  return {
    CFG: CFG,
    place: place,
    byId: byId,
    hiddenFromView: hiddenFromView,
    away: away,
    thinking: thinking,
    approached: approached,
    stroll: stroll,
    decline: decline,
    settle: settle,
    pull: pull,
    pickUp: pickUp,
    helpedCount: helpedCount,
    missing: missing,
    doorOpens: doorOpens,
    goals: goals,
    nearestGoal: nearestGoal,
    bearing: bearing,
    trixieWaits: trixieWaits,
    exportState: exportState,
    loadState: loadState
  };
})();

// Export for testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = XmasQuest;
}
