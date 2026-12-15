/**
 * XmasFights
 * The rules of the two fights of Santa's village (pure, no DOM). The answer
 * alone decides: nothing has to be aimed or timed.
 *
 * The snowball fight: elves pop up along the wall of their fort. A right
 * answer hits the one whose turn it is, who ducks and comes up elsewhere; a
 * wrong one misses, and a snowball comes back and costs a heart. There are
 * five snowballs, so five questions: whoever has a heart left after them has
 * won. With the hearts gone it can be tried again, and nothing is lost.
 *
 * The duel: three right answers in a row, as with every boss. Each drives
 * Trixie back a step, a wrong one sends both of them back to the middle.
 */

var XmasFights = (function() {
  var CFG = {
    THROWS: 5,
    HEARTS: 3,
    ELVES: 3,
    TOUCHES: 3,
    READ: { base: 1500, perChar: 35, max: 5500 }   // ms a line of the duel stays up: long enough for a child to read it in both languages
  };
  // where an elf can look over the wall, in the units of the painted scene (1280 x 720): x, the top of the
  // wall there, and how tall the elf is drawn
  var SPOTS = [
    { x: 548, wall: 350, h: 158 }, { x: 675, wall: 340, h: 158 }, { x: 775, wall: 326, h: 164 },
    { x: 890, wall: 324, h: 164 }, { x: 1010, wall: 316, h: 168 }
  ];

  function shuffled(list, rng) {
    var out = list.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1)), t = out[i];
      out[i] = out[j];
      out[j] = t;
    }
    return out;
  }

  // ---------------------------------------------------------------------------
  // Snowballs
  // ---------------------------------------------------------------------------

  /**
   * @param {Function} [rng] - 0..1, Math.random by default
   * @returns {Object} { throws: [was it a hit], hits, hearts, elves: [spot index], target: which elf is thrown at next, over: null | 'won' | 'lost' }
   */
  function snowballs(rng) {
    rng = rng || Math.random;
    var spots = shuffled(SPOTS.map(function(s, i) { return i; }), rng).slice(0, CFG.ELVES);
    return { throws: [], hits: 0, hearts: CFG.HEARTS, elves: spots, target: 0, over: null, rng: rng };
  }

  /**
   * @returns {Object} { hit, elf: who was thrown at, from, to: the spots the elf leaves and goes to (a hit only),
   *   thrower: who throws back (a miss only) }
   */
  function throwAt(f, right) {
    var elf = f.target, out = { hit: !!right, elf: elf };
    if (f.over) return null;
    f.throws.push(!!right);
    if (right) {
      f.hits++;
      var free = SPOTS.map(function(s, i) { return i; }).filter(function(i) { return f.elves.indexOf(i) === -1; });
      out.from = f.elves[elf];
      out.to = free[Math.floor(f.rng() * free.length)];
      f.elves[elf] = out.to;
      f.target = (elf + 1 + Math.floor(f.rng() * (CFG.ELVES - 1))) % CFG.ELVES;      // never the same one twice
    } else {
      f.hearts--;
      out.thrower = elf;
      if (f.hearts <= 0) f.over = 'lost';
    }
    if (!f.over && f.throws.length >= CFG.THROWS) f.over = 'won';
    return out;
  }

  // ---------------------------------------------------------------------------
  // The duel
  // ---------------------------------------------------------------------------

  /** @param {Array} taunts - what Trixie can say, each with Mr Owl's reply; they come in any order, none twice in a round */
  function duel(taunts, rng) {
    rng = rng || Math.random;
    return { touches: 0, over: null, taunts: taunts || [], left: [], rng: rng };
  }

  function nextTaunt(f) {
    if (!f.left.length) f.left = shuffled(f.taunts, f.rng);
    return f.left.pop() || null;
  }

  /** How long a line in both languages wants to stay on the screen */
  function readingMs(en, pl) {
    var R = CFG.READ;
    return Math.min(R.max, R.base + R.perChar * ((en || '').length + (pl || '').length));
  }

  /** @returns {Object} { hit, lost: how many steps were lost again } */
  function touch(f, right) {
    if (f.over) return null;
    var lost = right ? 0 : f.touches;
    f.touches = right ? f.touches + 1 : 0;
    if (f.touches >= CFG.TOUCHES) f.over = 'won';
    return { hit: !!right, lost: lost };
  }

  // ---------------------------------------------------------------------------
  // A ball through the air
  // ---------------------------------------------------------------------------

  /** Where a ball is at 0..1 of its way from a to b, thrown in an arc `rise` high */
  function flight(a, b, k, rise) {
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k - rise * 4 * k * (1 - k) };
  }

  return { CFG: CFG, SPOTS: SPOTS, snowballs: snowballs, throwAt: throwAt, duel: duel, nextTaunt: nextTaunt, readingMs: readingMs, touch: touch, flight: flight };
})();

// Export for testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = XmasFights;
}
