/**
 * XmasSleigh
 * Mr Owl's dog sleigh in Santa's village (pure, no Phaser, no DOM). It stands
 * in the square from the moment the first husky is won, and every husky after
 * that is harnessed to it: in pairs, the odd one out in the lead.
 *
 * What is steered is the lead dog. It leaves a line behind it (`way`) and the
 * rest of the team and the sleigh run along that line, each at its own
 * distance, so the whole train goes wherever the lead dog could go and never
 * cuts a corner through a tree. While Mr Owl rides, `level.owl` is where the
 * sleigh is. The more huskies, the faster.
 *
 * It keeps to snow and lanes: not onto the ice, nor where the trees stand
 * close (canDrive).
 */

var XmasSleigh = (function() {
  var CFG = {
    HITCH: 1.3,                 // tiles from the middle of the sleigh to the first pair
    ROW: 0.9,                   // and from one pair to the next
    SIDE: 0.3,                  // how far from the line each dog of a pair runs
    SPEED: 3.8,                 // tiles per second: none of it yet ...
    PER_DOG: 0.55,              // ... and this for each husky (Mr Owl walks at 3.2)
    ROAD: 1.3,                  // a trodden road is this much faster than open snow
    ACCEL: 4.5,
    BRAKE: 7,
    TURN: 4.2,                  // radians per second the lead dog can turn
    RADIUS: 0.38,               // kept clear on either side of the line
    NUDGE: 2.6,                 // tiles per second it slips sideways round a corner it has caught on
    PINNED_MS: 400,             // no nearer to anywhere for this long: look for another way from here
    STUCK_MS: 1500,             // and after this long without one, the route is given up
    PROGRESS: 0.25,             // tiles it has to get away by to count as moving
    LET_GO: 0.15,               // radians the reins have to turn by to start it again
    THICK: 4,                   // trees round a tile that make it too thick to drive through
    BOARD: 2.1,                 // how near Mr Owl has to be to get on
    WAY: 5.5,                   // tiles of line remembered behind the lead dog
    POINT: 0.1,                 // between two points of it
    EASE: 2                     // tiles per second the sleigh drops back by when the team grows
  };

  function rows(n) {
    return Math.ceil(n / 2);
  }

  /** From the lead dog to the middle of the sleigh, for a team of `n` */
  function lengthOf(n) {
    return CFG.HITCH + Math.max(0, rows(n) - 1) * CFG.ROW;
  }

  function create(level) {
    var k = level.kennel, way = [];
    for (var x = 0.4; x <= 4.6001; x += 0.2) way.push({ x: k.gx + x, y: k.gy + 0.5 });
    level.sleigh = { way: way, front: { x: k.gx + 4.6, y: k.gy + 0.5 }, heading: 0, speed: 0, gap: lengthOf(1), riding: false, path: [] };
    level.drivable = level.tiles.map(function(t) { return drivable(level, t); });
    return level.sleigh;
  }

  function drivable(level, t) {
    if (!t.walk || t.kind === 'ice' || t.kind === 'door') return false;
    if (t.kind === 'path') return true;
    var trees = 0;
    for (var d = 0; d < GridKit.DIRS8.length; d++) {
      var n = GridKit.tileAt(level, t.gx + GridKit.DIRS8[d].dx, t.gy + GridKit.DIRS8[d].dy);
      if (n && n.kind === 'tree') trees++;
    }
    return trees < CFG.THICK;
  }

  function canDrive(level, gx, gy) {
    return GridKit.inside(level, gx, gy) && level.drivable[GridKit.index(level, gx, gy)];
  }

  function ready(level) {
    return level.huskies.length > 0;
  }

  function riding(level) {
    return !!(level.sleigh && level.sleigh.riding);
  }

  /** The point of the line `back` tiles behind the lead dog */
  function pointAt(s, back) {
    var a = s.front, left = Math.max(0, back);
    for (var i = s.way.length - 1; i >= 0; i--) {
      var b = s.way[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d >= left && d > 0) return { x: a.x + dx / d * left, y: a.y + dy / d * left };
      left -= d;
      a = b;
    }
    return { x: a.x, y: a.y };
  }

  /** A point of the line and the way it runs there, taken over `reach` tiles to either side */
  function along(s, back, reach) {
    var p = pointAt(s, back), a = pointAt(s, back + reach), b = pointAt(s, back - reach);
    var dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy);
    p.dx = d > 1e-6 ? dx / d : Math.cos(s.heading);
    p.dy = d > 1e-6 ? dy / d : Math.sin(s.heading);
    return p;
  }

  /** The middle of the sleigh, and where it points */
  function place(level) {
    return along(level.sleigh, level.sleigh.gap, 0.55);
  }

  /**
   * The huskies in harness, in the order they were won.
   * @returns {Array} { x, y, dx, dy, row, single } - row 0 runs next to the sleigh
   */
  function team(level) {
    var n = level.huskies.length, s = level.sleigh, out = [];
    for (var i = 0; i < n; i++) {
      var row = i >> 1, single = i === n - 1 && n % 2 === 1;
      var p = along(s, s.gap - CFG.HITCH - row * CFG.ROW, 0.3);
      var side = single ? 0 : (i % 2 ? CFG.SIDE : -CFG.SIDE);
      out.push({ x: p.x - p.dy * side, y: p.y + p.dx * side, dx: p.dx, dy: p.dy, row: row, single: single });
    }
    return out;
  }

  /** Whatever of them may touch something: Mr Owl, and the lead dog when he rides */
  function reach(level) {
    var o = GridKit.owlPos(level);
    return riding(level) ? [{ x: o.x, y: o.y }, level.sleigh.front] : [{ x: o.x, y: o.y }];
  }

  // ---------------------------------------------------------------------------
  // On and off
  // ---------------------------------------------------------------------------

  function canBoard(level) {
    if (!ready(level) || riding(level)) return false;
    var o = GridKit.owlPos(level), p = place(level), dx = o.x - p.x, dy = o.y - p.y;
    return dx * dx + dy * dy <= CFG.BOARD * CFG.BOARD;
  }

  function setOwl(level, x, y) {
    level.owl = { gx: Math.round(x), gy: Math.round(y), x: x, y: y, path: [], vx: 0, vy: 0 };
    GridKit.updateVisibility(level);
  }

  function board(level) {
    if (!canBoard(level)) return false;
    var p = place(level);
    level.sleigh.riding = true;
    level.sleigh.speed = 0;
    level.sleigh.path = [];
    setOwl(level, p.x, p.y);
    return true;
  }

  /** He steps off to the side with room for him, at worst where he sits */
  function leave(level) {
    if (!riding(level)) return false;
    var s = level.sleigh, p = place(level), at = null;
    s.riding = false;
    s.speed = 0;
    s.path = [];
    [[-p.dy, p.dx], [p.dy, -p.dx], [-p.dx, -p.dy]].forEach(function(d) {
      var x = p.x + d[0], y = p.y + d[1];
      if (!at && GridKit.fitsCircle(level, x, y, level.cfg.OWL_RADIUS, XmasModel.canEnter) && XmasModel.groundAt(level, x, y) !== 'ice') at = { x: x, y: y };
    });
    at = at || p;
    setOwl(level, at.x, at.y);
    return true;
  }

  // ---------------------------------------------------------------------------
  // Driving
  // ---------------------------------------------------------------------------

  /** What the team can do on open snow, or on a road */
  function topSpeed(level, road) {
    return (CFG.SPEED + CFG.PER_DOG * level.huskies.length) * (road ? CFG.ROAD : 1);
  }

  function speedHere(level) {
    var f = level.sleigh.front;
    return topSpeed(level, XmasModel.groundAt(level, f.x, f.y) === 'path');
  }

  function wayCost(tile, level, gx, gy) {
    if (!canDrive(level, gx, gy)) return Infinity;
    return tile.kind === 'path' ? 1 / CFG.ROAD : 1;
  }

  /** Send the team to a tile, or as near as a sleigh gets; false when there is no way */
  function goTo(level, gx, gy) {
    var s = level.sleigh, to = null, best = Infinity;
    for (var y = -2; y <= 2; y++) {
      for (var x = -2; x <= 2; x++) {
        var d = x * x + y * y;
        if (d < best && canDrive(level, gx + x, gy + y)) { best = d; to = { gx: gx + x, gy: gy + y }; }
      }
    }
    if (!to) return false;
    s.pin = null;
    plan(level, s, to);
    return s.path.length > 0;
  }

  function plan(level, s, to) {
    s.path = GridKit.astar(level, { gx: Math.round(s.front.x), gy: Math.round(s.front.y) }, to, wayCost, true).slice(1);
  }

  /**
   * Is it getting anywhere? Turning round it may run on into a corner, with
   * the next step of its route behind the wall: there it shakes from one wall
   * to the other, moving every frame and never leaving. So what counts is how
   * far it has got from where it last was, not whether it moved.
   */
  function watch(level, s, dtMs) {
    var p = s.pin, dx = p ? s.front.x - p.x : 0, dy = p ? s.front.y - p.y : 0;
    if (!p || dx * dx + dy * dy > CFG.PROGRESS * CFG.PROGRESS) {
      s.pin = { x: s.front.x, y: s.front.y, ms: 0 };
      return;
    }
    var before = p.ms;
    p.ms += dtMs;
    if (!s.path.length) {
      if (p.ms <= CFG.PINNED_MS) return;
      if (p.heading === undefined) p.heading = s.heading;
      else if (Math.abs(s.heading - p.heading) > CFG.LET_GO) s.pin = null;      // steered another way
      return;
    }
    if (p.ms > CFG.STUCK_MS) { s.path = []; s.pin = null; }
    else if (p.ms > CFG.PINNED_MS && before <= CFG.PINNED_MS) plan(level, s, s.path[s.path.length - 1]);
  }

  /** Steered at a wall with nowhere to go: it stands there, where it would shake otherwise */
  function pinned(s) {
    return !!s.pin && s.pin.ms > CFG.PINNED_MS && !s.path.length;
  }

  /** Where the route asks the lead dog to run, slower toward its end; null without one */
  function alongRoute(level, s) {
    var p = s.path;
    function away(step) {
      var ax = step.gx - s.front.x, ay = step.gy - s.front.y;
      return Math.sqrt(ax * ax + ay * ay);
    }
    while (p.length > 1 && (away(p[0]) < 0.5 || away(p[1]) < away(p[0]))) p.shift();
    if (!p.length) return null;
    var d = away(p[0]);
    if (p.length === 1 && d < 0.35) { s.path = []; return null; }
    var rest = d + p.length - 1;
    return { x: (p[0].gx - s.front.x) / d, y: (p[0].gy - s.front.y) / d, share: Math.min(1, Math.max(0.18, Math.sqrt(2 * CFG.BRAKE * 0.6 * rest) / speedHere(level))) };
  }

  /**
   * Caught on something while running along one axis: the gap beside it, when
   * there is one a step to the side, and how to slip over to it. Without
   * this the team had to hit every one-tile gap dead centre.
   * @param {string} main - the axis it was stopped on, 'x' or 'y'
   * @param {number} dir - which way it was running there, 1 or -1
   * @returns {number} the side to slip to along the other axis (0: no gap)
   */
  function gapBeside(level, f, main, dir, lean) {
    var cross = main === 'x' ? 'y' : 'x', here = Math.round(f[cross]), ahead = Math.round(f[main]) + dir;
    function free(a, c) { return main === 'x' ? canDrive(level, a, c) : canDrive(level, c, a); }
    if (free(ahead, here)) return here - f[cross];             // straight ahead is open: only off its middle
    var best = 0, bestScore = 0.95;
    [-1, 1].forEach(function(side) {
      if (!free(ahead, here + side) || !free(ahead - dir, here + side)) return;
      var score = Math.abs(here + side - f[cross]) - (lean * side > 0 ? 0.4 : 0);
      if (score < bestScore) { bestScore = score; best = here + side - f[cross]; }
    });
    return best;
  }

  /** Why the team stopped where Mr Owl could walk on: 'ice', 'forest', or null when something solid is in the way */
  function barrier(level, s) {
    var t = GridKit.tileAt(level, Math.round(s.front.x + Math.cos(s.heading) * 0.9), Math.round(s.front.y + Math.sin(s.heading) * 0.9));
    if (t && t.kind === 'ice') return 'ice';
    return t && t.walk && t.kind === 'snow' && !canDrive(level, t.gx, t.gy) ? 'forest' : null;
  }

  function remember(s) {
    var last = s.way[s.way.length - 1];
    if (last) {
      var dx = s.front.x - last.x, dy = s.front.y - last.y;
      if (dx * dx + dy * dy < CFG.POINT * CFG.POINT) return;
    }
    s.way.push({ x: s.front.x, y: s.front.y });
    if (s.way.length > CFG.WAY / CFG.POINT) s.way.shift();
  }

  /** Every frame, ridden or not: the sleigh drops back along the line when a husky has joined */
  function settle(level, dtMs) {
    var s = level.sleigh, want = lengthOf(Math.max(1, level.huskies.length));
    if (s.gap !== want) s.gap = Math.min(want, s.gap + CFG.EASE * dtMs / 1000);
  }

  /**
   * One frame at the reins. `push` is the steering direction { x, y, share }
   * or null; without it the team follows its route. Fills in `out` as
   * XmasModel.tickOwl returns it, with `sleigh` and, where the way is barred,
   * `barrier` besides.
   */
  function drive(level, push, dtMs, out) {
    var s = level.sleigh, dt = dtMs / 1000;
    if (push) s.path = [];
    var want = push || alongRoute(level, s);
    var target = 0;
    if (want) {
      var diff = Math.atan2(want.y, want.x) - s.heading;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      s.heading += Math.max(-CFG.TURN * dt, Math.min(CFG.TURN * dt, diff));
      target = speedHere(level) * want.share * Math.max(0.25, Math.cos(diff));
      out.pushing = true;
    }
    if (pinned(s)) target = s.speed = 0;
    s.speed = target > s.speed ? Math.min(target, s.speed + CFG.ACCEL * dt) : Math.max(target, s.speed - CFG.BRAKE * dt);
    out.sleigh = true;
    if (s.speed > 0.01) {
      var b = { x: s.front.x, y: s.front.y, gx: Math.round(s.front.x), gy: Math.round(s.front.y) };
      var r = GridKit.moveCircle(level, b, Math.cos(s.heading) * s.speed, Math.sin(s.heading) * s.speed, dtMs, CFG.RADIUS, canDrive);
      if (r.hitX !== r.hitY) {
        var main = r.hitX ? 'x' : 'y', cos = Math.cos(s.heading), sin = Math.sin(s.heading);
        if (Math.abs(r.hitX ? cos : sin) > 0.6) {
          var lean = want ? (r.hitX ? want.y : want.x) : 0;
          var off = gapBeside(level, b, main, (r.hitX ? cos : sin) > 0 ? 1 : -1, Math.abs(lean) > 0.1 ? lean : 0);
          var slip = Math.max(-CFG.NUDGE, Math.min(CFG.NUDGE, off / dt));
          if (off && want) GridKit.moveCircle(level, b, r.hitX ? 0 : slip, r.hitX ? slip : 0, dtMs, CFG.RADIUS, canDrive);
        }
      }
      var mx = b.x - s.front.x, my = b.y - s.front.y, went = Math.sqrt(mx * mx + my * my) / dt;
      if (r.hitX || r.hitY) {
        out.bump = s.speed - went;
        out.barrier = barrier(level, s);
        s.speed = Math.min(s.speed, went + 0.4);            // a little push is kept, or the team could not slide along it
      }
      s.front.x = b.x;
      s.front.y = b.y;
      remember(s);
    }
    if (want) watch(level, s, dtMs);
    else s.pin = null;
    var o = GridKit.owlPos(level), p = place(level);
    var gx = Math.round(p.x), gy = Math.round(p.y);
    out.vx = (p.x - o.x) / dt;
    out.vy = (p.y - o.y) / dt;
    out.moved = Math.abs(p.x - o.x) + Math.abs(p.y - o.y) > 1e-6;
    out.tileChanged = gx !== o.gx || gy !== o.gy;
    o.x = p.x;
    o.y = p.y;
    o.gx = gx;
    o.gy = gy;
    o.vx = o.vy = 0;
  }

  // ---------------------------------------------------------------------------
  // Save state
  // ---------------------------------------------------------------------------

  function round(v) {
    return Math.round(v * 100) / 100;
  }

  function exportState(level) {
    var s = level.sleigh, line = [round(s.front.x), round(s.front.y)];      // newest first, point for point: a coarser line cuts the turns short
    for (var i = s.way.length - 1; i >= 0; i--) line.push(round(s.way[i].x), round(s.way[i].y));
    return { line: line, heading: round(s.heading), riding: s.riding };
  }

  /** Call once the huskies are known. A line the map no longer allows leaves the sleigh in the square */
  function loadState(level, state) {
    var s = level.sleigh;
    s.gap = lengthOf(Math.max(1, level.huskies.length));
    if (!state || !ready(level) || !state.line || state.line.length < 4) return;
    var way = [];
    for (var i = state.line.length - 2; i >= 0; i -= 2) {
      var x = state.line[i], y = state.line[i + 1];
      if (!GridKit.fitsCircle(level, x, y, CFG.RADIUS - 0.02, canDrive)) return;
      way.push({ x: x, y: y });
    }
    s.way = way;
    s.front = { x: way[way.length - 1].x, y: way[way.length - 1].y };
    s.heading = state.heading || 0;
    s.riding = !!state.riding;
    if (s.riding) {
      var p = place(level);
      setOwl(level, p.x, p.y);
    }
  }

  return {
    CFG: CFG,
    create: create,
    canDrive: canDrive,
    ready: ready,
    riding: riding,
    lengthOf: lengthOf,
    place: place,
    team: team,
    reach: reach,
    canBoard: canBoard,
    board: board,
    leave: leave,
    topSpeed: topSpeed,
    goTo: goTo,
    settle: settle,
    drive: drive,
    exportState: exportState,
    loadState: loadState
  };
})();

// Export for testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = XmasSleigh;
}
