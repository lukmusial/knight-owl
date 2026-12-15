/**
 * XmasSnow
 * The snow of Santa's village, without any drawing: when it falls and how
 * hard, the marks that feet and skates leave behind, how far fallen snow has
 * filled each of them, and where every flake on the screen is. The scene
 * (xmas-scenes.js) draws what this decides. Pure, and the same for the same
 * seed, so it runs under node.
 *
 * A mark remembers how much snow had fallen when it was made. It fills as
 * more comes down, and only then: on a clear evening tracks stay as they are.
 */

var XmasSnow = (function() {
  var CFG = {
    WEATHER: {                  // overrides of CemRain's schedule: the same machinery, slower weather
      FIRST_GAP_MIN_MS: 3000,   // it is soon snowing, and snows about two thirds of the time
      FIRST_GAP_MAX_MS: 8000,
      GAP_MIN_MS: 15000,
      GAP_MAX_MS: 35000,
      EPISODE_MIN_MS: 45000,
      EPISODE_MAX_MS: 90000,
      RAIN_RAMP_MS: 8000,
      RAIN_FADE_MS: 8000
    },
    FILL_S: 40,                 // seconds of full snowfall that fill a mark (it snows often: tracks last most of a spell)
    MAX_MARKS: 700,             // and past this many the oldest give way
    FADE_LAST: 80,              // the oldest this many fade, so none vanishes in plain sight
    STRIDE: 0.4,                // tiles between footprints
    FOOT_SIDE: 0.12,            // how far left or right of his line a foot lands
    GROOVE: 0.25,               // length of one piece of a skate's groove, in tiles
    BLADE_SIDE: 0.08,
    SLED: 0.4,                  // length of one piece of the sleigh's track: both runners and what the dogs trod between them
    JUMP: 1.5,                  // moved farther than this at once: he was put there, no trail leads to it
    HEADINGS: 64,               // directions a mark is drawn in
    FLAKES: 150
  };
  // how plain a fresh mark is on each ground: a lane is trodden already
  var STRENGTH = { snow: 0.95, path: 0.5, ice: 0.85 };

  // how marks follow each other: `side` from the line, two at once for a `pair`, `at` this share of the stride
  var GAITS = {
    foot: { kind: 'foot', stride: CFG.STRIDE, side: CFG.FOOT_SIDE },
    groove: { kind: 'groove', stride: CFG.GROOVE, side: CFG.BLADE_SIDE, pair: true, at: 0.5 },
    sled: { kind: 'sled', stride: CFG.SLED, side: 0, at: 0.5 }
  };

  function create(seed) {
    return {
      sched: CemRain.schedule(GridKit.mixSeed(seed, 977), CFG.WEATHER),
      fallen: 0,                // seconds of full snowfall so far
      strength: 0,
      marks: [],                // ring buffer of `max` slots
      max: CFG.MAX_MARKS,
      made: 0
    };
  }

  /** Marks kept apart from Mr Owl's, `max` of them: set `fallen` to the weather's */
  function prints(max) {
    return { marks: [], max: max, made: 0, fallen: 0 };
  }

  /** Let `dtMs` of weather pass; `clockMs` is the level's clock */
  function tick(snow, clockMs, dtMs) {
    snow.strength = CemRain.strengthAt(snow.sched, clockMs);
    snow.fallen += snow.strength * dtMs / 1000;
    return snow.strength;
  }

  // ---------------------------------------------------------------------------
  // Marks
  // ---------------------------------------------------------------------------

  /** Keep a mark; the slot is the one it takes over when the buffer is full */
  function addMark(snow, mark) {
    mark.slot = snow.made % snow.max;
    mark.no = snow.made++;
    mark.fallen = snow.fallen;
    snow.marks[mark.slot] = mark;
    return mark;
  }

  /** 1 for a mark just made, 0 for one the snow has filled or newer ones have pushed out */
  function freshness(snow, mark) {
    var filled = (snow.fallen - mark.fallen) / CFG.FILL_S;
    var left = snow.max - (snow.made - mark.no);
    return Math.max(0, 1 - filled) * Math.max(0, Math.min(1, left / CFG.FADE_LAST));
  }

  function alphaOf(snow, mark) {
    return STRENGTH[mark.ground] * freshness(snow, mark);
  }

  /** One of HEADINGS directions, for a step (dx, dy) on the grid */
  function headingOf(dx, dy) {
    var n = CFG.HEADINGS;
    return ((Math.round(Math.atan2(dy, dx) / (Math.PI * 2) * n) % n) + n) % n;
  }

  /** Something that leaves a trail: where its last mark was, and which foot it was */
  function trail() {
    return { x: null, y: null, left: false };
  }

  /**
   * Follow a trail to (x, y) and make the marks due on the way: footprints,
   * left and right in turn, the twin grooves of a pair of skates, the broad
   * track of the sleigh, or an animal's prints.
   * @param {string} ground - 'snow', 'path' or 'ice' (XmasModel.groundAt)
   * @param {Object|boolean} [gait] - true: he is on the sleigh; an animal's is
   *   { kind, stride, side, pair (both feet at once) }
   * @returns {Array} the new marks: { x, y, kind, heading, ground, slot, no, fallen }
   */
  function follow(snow, tr, x, y, ground, gait) {
    var out = [];
    var dx = x - tr.x, dy = y - tr.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (tr.x === null || d > CFG.JUMP) {
      tr.x = x;
      tr.y = y;
      return out;
    }
    var g = gait === true ? GAITS.sled : gait || (ground === 'ice' ? GAITS.groove : GAITS.foot);
    if (d < g.stride) return out;
    var ux = dx / d, uy = dy / d, heading = headingOf(dx, dy);
    function mark(side) {
      var along = g.stride * (g.at || 1);
      out.push(addMark(snow, { x: tr.x + ux * along - uy * side, y: tr.y + uy * along + ux * side, kind: g.kind, heading: heading, ground: ground }));
    }
    while (d >= g.stride) {
      if (g.pair) {
        mark(-g.side);
        mark(g.side);
      } else {
        mark(tr.left ? -g.side : g.side);
        tr.left = !tr.left;
      }
      tr.x += ux * g.stride;
      tr.y += uy * g.stride;
      d -= g.stride;
    }
    return out;
  }

  // ---------------------------------------------------------------------------
  // Flakes
  // ---------------------------------------------------------------------------

  function wrap(v, n) {
    return ((v % n) + n) % n;
  }

  /**
   * Where flake `i` is on a screen of w x h px, `t` ms into the level. Near
   * flakes are larger, fall faster and move with the ground as the view
   * scrolls; far ones hang back. They come and go one by one with `strength`.
   * @param {Object} out - filled in place: { x, y, scale, alpha }
   */
  function flakeAt(i, t, w, h, scrollX, scrollY, strength, out) {
    var near = wrap(i * 0.618034, 1);
    var depth = 0.4 + 0.6 * near;
    var pad = 20, s = t / 1000;
    var sway = Math.sin(s * (0.7 + near * 0.9) + i * 2.1) * (8 + 14 * near);
    out.x = wrap(wrap(i * 0.754878, 1) * 4001 + s * 26 * depth + sway - scrollX * depth, w + 2 * pad) - pad;
    out.y = wrap(wrap(i * 0.569840, 1) * 4001 + s * (45 + 85 * depth) - scrollY * depth, h + 2 * pad) - pad;
    out.scale = 0.3 + 0.7 * near * near;
    out.alpha = Math.max(0, Math.min(1, (strength * CFG.FLAKES - i) / 12)) * (0.55 + 0.45 * near);
    return out;
  }

  return {
    CFG: CFG,
    STRENGTH: STRENGTH,
    create: create,
    prints: prints,
    tick: tick,
    addMark: addMark,
    freshness: freshness,
    alphaOf: alphaOf,
    headingOf: headingOf,
    trail: trail,
    follow: follow,
    flakeAt: flakeAt
  };
})();

// Export for testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = XmasSnow;
}
