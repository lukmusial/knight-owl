/**
 * XmasWildlife
 * The animals of the snowy forest round Santa's village, without any drawing:
 * foxes trotting among the trees, squirrels that dive under the branches,
 * robins, crows and jays that hop about and fly up into a treetop. They keep
 * away from Mr Owl, each kind at its own distance, and from a sleigh sooner.
 * Only those near him move. XmasAnimals draws what this decides. Pure, and
 * the same animals in the same places for the same seed, so it runs under node.
 *
 * Nothing in the game depends on them: they block nobody and are not saved.
 * Habits, sizes and speeds follow the wildlife of Chislehurst Bears.
 */

var XmasWildlife = (function() {
  var CFG = {
    AWAKE: 15,                  // tiles from Mr Owl within which an animal goes about its life
    APART: 7,                   // tiles between two of a kind at the start
    FROM_START: 6,              // and from where he starts
    ROAD_MIN: 2,                // how far from a road or lane they live: near enough to be seen from it
    ROAD_MAX: 7,
    LOUD: 1.9,                  // the sleigh frightens them from this many times as far
    LOUD_SPEED: 1.5,            // tiles per second from which it does
    LOOK_S: 2.2,                // how long a fox stands looking at him before it goes on
    FLY_SPEED: 5.2,
    FLY_UP: 1.5,                // how high a flight bulges, in tiles
    FLY_FROM: 6,                // where a bird comes down: this far from him at least ...
    FLY_TO: 12,                 // ... and at most from where it was
    HIDE_MIN_S: 4,
    HIDE_MAX_S: 9,
    CALM: 1.7,                  // a hidden squirrel comes out when he is this many times its flight distance away
    MARKS: 360                  // prints kept of all of them together
  };

  /**
   * flee: tiles he may come near; look: a fox stops and looks from here;
   * walk, run: tiles per second; roam: tiles from home; rest: seconds between
   * two outings, [least, most]; busy: what it does at rest besides standing;
   * gait: the prints it leaves (XmasSnow.follow)
   */
  var KINDS = {
    fox: { count: 7, flee: 2.9, look: 5.2, walk: 0.95, run: 3.5, roam: 7, rest: [1.5, 5], busy: 'sniff', gait: { kind: 'fox', stride: 0.3, side: 0.045 } },
    squirrel: { count: 12, flee: 2.7, walk: 1.5, run: 3.1, roam: 3, rest: [1.2, 4], busy: 'nibble', tree: true, gait: { kind: 'bound', stride: 0.46, side: 0 } },
    robin: { count: 12, flee: 1.5, walk: 0.7, roam: 2.5, rest: [0.6, 2.4], busy: 'peck', wings: true, gait: { kind: 'claw', stride: 0.22, side: 0.05, pair: true } },
    crow: { count: 9, flee: 3.1, walk: 0.5, roam: 3, rest: [1, 4], busy: 'peck', wings: true, gait: { kind: 'claw', stride: 0.2, side: 0.05 } },
    jay: { count: 6, flee: 2.9, walk: 0.7, roam: 2.5, rest: [0.8, 3], busy: 'peck', wings: true, gait: { kind: 'claw', stride: 0.26, side: 0.05, pair: true } }
  };
  var ORDER = ['fox', 'squirrel', 'robin', 'crow', 'jay'];

  function dist(a, b) {
    var dx = a.x - b.x, dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /** Snow or a trodden way; not the ice, where a paw leaves no print, nor a doorstep */
  function ground(level, x, y) {
    var t = GridKit.tileAt(level, Math.round(x), Math.round(y));
    return !!t && t.walk && (t.kind === 'snow' || t.kind === 'path');
  }

  /** The whole straight way is free for something small */
  function clearWay(level, a, b) {
    var d = dist(a, b), n = Math.max(1, Math.ceil(d / 0.1));
    for (var i = 1; i <= n; i++) {
      if (!ground(level, a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n)) return false;
    }
    return true;
  }

  /** The nearest tile of a kind within r of a point, as { x, y, d }, or null */
  function nearest(level, p, r, kind) {
    var best = null, cx = Math.round(p.x), cy = Math.round(p.y);
    for (var y = cy - r; y <= cy + r; y++) {
      for (var x = cx - r; x <= cx + r; x++) {
        var t = GridKit.tileAt(level, x, y);
        if (!t || t.kind !== kind) continue;
        var d = dist(p, { x: x, y: y });
        if (d <= r && (!best || d < best.d)) best = { x: x, y: y, d: d };
      }
    }
    return best;
  }

  function between(rng, range) {
    return range[0] + rng() * (range[1] - range[0]);
  }

  // ---------------------------------------------------------------------------
  // Who lives where
  // ---------------------------------------------------------------------------

  function create(level) {
    var rng = GridKit.makeRng(GridKit.mixSeed(level.seed, 1543));
    var wild = { rng: rng, list: [], prints: XmasSnow.prints(CFG.MARKS), events: [] };
    var rim = level.cfg.RIM, people = (level.villagers || []).concat(level.lakeHusky || []);
    ORDER.forEach(function(kind) {
      var spec = KINDS[kind];
      for (var tries = 0, placed = 0; tries < spec.count * 60 && placed < spec.count; tries++) {
        var p = { x: rim + rng.int(level.W - 2 * rim), y: rim + rng.int(level.H - 2 * rim) };
        if (!ground(level, p.x, p.y) || GridKit.tileAt(level, p.x, p.y).kind !== 'snow') continue;
        if (dist(p, { x: level.start.gx, y: level.start.gy }) < CFG.FROM_START) continue;
        var road = nearest(level, p, CFG.ROAD_MAX, 'path');
        if (!road || road.d < CFG.ROAD_MIN) continue;
        var tree = nearest(level, p, 3, 'tree');
        if (!tree) continue;                                 // they live in the forest, not on the open square
        var free = wild.list.every(function(o) { return o.kind !== kind || dist(o, p) >= CFG.APART; }) &&
          people.every(function(v) { return dist(p, { x: v.gx, y: v.gy }) >= 3; });
        if (!free) continue;
        wild.list.push(animal(wild, kind, p));
        placed++;
      }
    });
    return wild;
  }

  function animal(wild, kind, p) {
    return {
      id: wild.list.length, kind: kind, x: p.x, y: p.y, home: { x: p.x, y: p.y },
      dx: 1, dy: 0,                   // the way it faces
      state: 'rest',                  // rest, walk, run, look, hide, fly
      clip: 'idle',                   // what it is seen doing
      left: between(wild.rng, KINDS[kind].rest),    // seconds of this state still to go
      to: null,                       // where it is bound for
      perch: null,                    // the tree it sits on top of
      under: null,                    // the tree it is running to hide under, and
      hid: null,                      // the last one it did
      flight: null,                   // { from, to, t, s, perch, lift }
      up: 0,                          // how high it is: 0 on the ground, 1 on its treetop, more in the air
      looked: false,                  // a fox looks once each time he comes by
      trail: XmasSnow.trail()
    };
  }

  // ---------------------------------------------------------------------------
  // What they do
  // ---------------------------------------------------------------------------

  function rest(wild, a) {
    var spec = KINDS[a.kind];
    a.state = 'rest';
    a.to = null;
    a.left = between(wild.rng, spec.rest);
    a.clip = a.perch || wild.rng() < 0.35 ? 'idle' : spec.busy;
    if (a.kind === 'crow' && wild.rng() < 0.3) {
      a.clip = 'caw';
      a.left = 1.3;
      wild.events.push({ type: 'caw', a: a });
    } else if (a.kind === 'robin' && wild.rng() < 0.3) {
      wild.events.push({ type: 'chirp', a: a });
    }
  }

  /** A short way off from here, somewhere about its home */
  function stroll(level, wild, a) {
    var spec = KINDS[a.kind], rng = wild.rng;
    for (var tries = 0; tries < 8; tries++) {
      var r = spec.roam * Math.sqrt(rng()), ang = rng() * Math.PI * 2;
      var p = { x: a.home.x + Math.cos(ang) * r, y: a.home.y + Math.sin(ang) * r };
      if (dist(a, p) < 0.5 || !clearWay(level, a, p)) continue;
      go(a, p, 'walk');
      return;
    }
    rest(wild, a);
  }

  function go(a, p, state) {
    var d = dist(a, p) || 1;
    a.state = state;
    a.to = p;
    a.dx = (p.x - a.x) / d;
    a.dy = (p.y - a.y) / d;
    a.clip = KINDS[a.kind].wings ? 'hop' : (state === 'run' || a.kind === 'squirrel' ? 'run' : 'walk');
  }

  /** Off, the clearest way that leads farthest from him */
  function bolt(level, wild, a, owl) {
    var best = null, score = -Infinity, away = Math.atan2(a.y - owl.y, a.x - owl.x);
    for (var i = 0; i < 16; i++) {
      var ang = away + i / 16 * Math.PI * 2;
      for (var far = 6; far >= 1.5; far -= 1.5) {
        var p = { x: a.x + Math.cos(ang) * far, y: a.y + Math.sin(ang) * far };
        // not past him: what counts is how far it keeps off on the way, too
        var s = Math.min(dist(p, owl), dist({ x: (a.x + p.x) / 2, y: (a.y + p.y) / 2 }, owl) + far / 3);
        if (s <= score || !clearWay(level, a, p)) continue;
        score = s;
        best = p;
      }
    }
    if (!best) { rest(wild, a); a.left = 0.4; return; }      // cornered: it stays where it is
    go(a, best, 'run');
  }

  /** A squirrel's way out: under the branches of a tree it can get to */
  function dive(level, wild, a, owl) {
    var cx = Math.round(a.x), cy = Math.round(a.y), best = null;
    for (var y = cy - 4; y <= cy + 4; y++) {
      for (var x = cx - 4; x <= cx + 4; x++) {
        var t = GridKit.tileAt(level, x, y);
        if (!t || t.kind !== 'tree') continue;
        var d = dist(a, { x: x, y: y });
        // the edge of the branches on the side it comes from
        var edge = { x: x + (a.x - x) / d * 0.62, y: y + (a.y - y) / d * 0.62 };
        if (dist(edge, owl) < dist(a, owl) * 0.7 || !clearWay(level, a, edge)) continue;
        if (!best || d < best.d) best = { d: d, x: x, y: y, edge: edge };
      }
    }
    if (!best) { bolt(level, wild, a, owl); return; }
    go(a, best.edge, 'run');
    a.under = { x: best.x, y: best.y };
  }

  /** A bird takes wing: to a treetop, or down on the snow somewhere else */
  function fly(level, wild, a, owl) {
    var rng = wild.rng, best = null;
    for (var tries = 0; tries < 40; tries++) {
      var ang = rng() * Math.PI * 2, r = 4 + rng() * (CFG.FLY_TO - 4);
      var gx = Math.round(a.x + Math.cos(ang) * r), gy = Math.round(a.y + Math.sin(ang) * r);
      var t = GridKit.tileAt(level, gx, gy);
      if (!t || (t.kind !== 'tree' && !ground(level, gx, gy))) continue;
      if (dist({ x: gx, y: gy }, owl) < CFG.FLY_FROM) continue;
      var tree = t.kind === 'tree';
      if (!best || (tree && !best.perch)) best = { x: gx, y: gy, perch: tree ? { x: gx, y: gy } : null };
      if (best.perch && tries > 5) break;                   // a treetop, if there is one
    }
    if (!best) return false;
    var d = dist(a, best);
    a.state = 'fly';
    a.clip = 'flap';
    a.dx = (best.x - a.x) / d;
    a.dy = (best.y - a.y) / d;
    a.flight = { from: { x: a.x, y: a.y }, to: best, t: 0, s: d / CFG.FLY_SPEED + 0.25, up0: a.up, up1: best.perch ? 1 : 0, off: a.perch };
    a.perch = null;
    wild.events.push({ type: 'flight', a: a, off: a.flight.off });
    return true;
  }

  function airborne(level, wild, a, dt) {
    var f = a.flight;
    f.t = Math.min(1, f.t + dt / f.s);
    var k = f.t * f.t * (3 - 2 * f.t);                      // off gently, down gently
    a.x = f.from.x + (f.to.x - f.from.x) * k;
    a.y = f.from.y + (f.to.y - f.from.y) * k;
    a.up = f.up0 + (f.up1 - f.up0) * k + Math.sin(Math.PI * f.t) * CFG.FLY_UP * (1 - 0.4 * f.up1);
    if (f.t < 1) return;
    a.flight = null;
    a.up = f.up1;
    a.perch = f.to.perch;
    a.home = { x: a.x, y: a.y };
    a.trail = XmasSnow.trail();
    rest(wild, a);
    if (a.perch) a.left += 3;
  }

  /** On foot toward `to`; true when it is there */
  function step(a, dt) {
    var spec = KINDS[a.kind], d = dist(a, a.to);
    var s = (a.state === 'run' ? spec.run || spec.walk : spec.walk) * dt;
    if (d <= s) { a.x = a.to.x; a.y = a.to.y; return true; }
    a.x += (a.to.x - a.x) / d * s;
    a.y += (a.to.y - a.y) / d * s;
    return false;
  }

  function startled(level, wild, a, owl) {
    var spec = KINDS[a.kind];
    if (spec.wings) { if (!fly(level, wild, a, owl)) bolt(level, wild, a, owl); } else if (spec.tree) dive(level, wild, a, owl);
    else bolt(level, wild, a, owl);
  }

  function live(level, wild, a, owl, loud, dt) {
    if (a.state === 'fly') { airborne(level, wild, a, dt); return; }
    var spec = KINDS[a.kind], d = dist(a, owl);
    var flee = spec.flee * (loud ? CFG.LOUD : 1);
    if (a.state === 'hide') {
      a.left -= dt;
      if (a.left > 0 || d < flee * CFG.CALM) return;
      a.home = { x: a.x, y: a.y };
      a.trail = XmasSnow.trail();
      rest(wild, a);
      return;
    }
    if (a.state === 'run') {
      if (!step(a, dt)) return;
      if (a.under) {
        a.hid = a.under;
        a.under = null;
        a.state = 'hide';
        a.left = CFG.HIDE_MIN_S + wild.rng() * (CFG.HIDE_MAX_S - CFG.HIDE_MIN_S);
        wild.events.push({ type: 'hide', a: a });
        return;
      }
      if (d < flee * 1.5) { startled(level, wild, a, owl); return; }
      a.home = { x: a.x, y: a.y };
      rest(wild, a);
      return;
    }
    // sitting on a treetop it feels safe, unless the sleigh goes by right below
    if (d < (a.perch ? (loud ? 2.2 : 0.8) : flee)) { startled(level, wild, a, owl); return; }
    if (spec.look) {
      if (d > spec.look * 1.4) a.looked = false;
      if (!a.looked && d < spec.look) {
        a.looked = true;
        a.state = 'look';
        a.clip = 'idle';
        a.left = CFG.LOOK_S;
        a.dx = (owl.x - a.x) / d;
        a.dy = (owl.y - a.y) / d;
      }
    }
    if (a.state === 'walk') {
      if (step(a, dt)) rest(wild, a);
      return;
    }
    a.left -= dt;
    if (a.left > 0) return;
    if (a.perch) { if (d < CFG.FLY_FROM || !fly(level, wild, a, owl)) rest(wild, a); return; }
    stroll(level, wild, a);
  }

  /**
   * One frame of everybody near Mr Owl.
   * @param {Object} owl - { x, y }
   * @param {Object} snow - XmasSnow state: prints fill as it falls
   * @returns {Object} { marks: [new prints], events: [{ type: 'flight', 'hide', 'caw' or 'chirp', a, off }] }, good until the next call
   */
  function tick(wild, level, owl, dtMs, snow) {
    var out = wild.out || (wild.out = { marks: [], events: wild.events });
    out.marks.length = wild.events.length = 0;
    if (!(dtMs > 0)) return out;
    var loud = XmasSleigh.riding(level) && level.sleigh.speed > CFG.LOUD_SPEED;
    var dt = Math.min(dtMs, 100) / 1000;
    wild.prints.fallen = snow.fallen;
    for (var i = 0; i < wild.list.length; i++) {
      var a = wild.list[i];
      if (a.state !== 'fly' && dist(a, owl) > CFG.AWAKE) continue;
      live(level, wild, a, owl, loud, dt);
      if (a.state !== 'walk' && a.state !== 'run') continue;
      var made = XmasSnow.follow(wild.prints, a.trail, a.x, a.y, XmasModel.groundAt(level, a.x, a.y), KINDS[a.kind].gait);
      for (var m = 0; m < made.length; m++) out.marks.push(made[m]);
    }
    return out;
  }

  return { CFG: CFG, KINDS: KINDS, ORDER: ORDER, create: create, tick: tick, clearWay: clearWay, ground: ground };
})();

// Export for testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = XmasWildlife;
}
