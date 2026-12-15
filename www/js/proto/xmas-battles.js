/**
 * XmasBattles
 * How the two fights of Santa's village go, move by move: the snowball fight
 * at the elves' fort and the duel with Trixie on Santa's steps. The rules are
 * XmasFights', the screen is XmasArena's; questions come from whoever starts
 * the fight, who also hears how it ended.
 *
 *   XmasBattles.snowballs({ question(), record(q, right), done(won), leave() })
 *   XmasBattles.duel({ ... the same })
 */

var XmasBattles = (function() {
  var LEAVE = { en: 'Not now', pl: 'Nie teraz' };

  function fx(name, opts) {
    if (typeof FX !== 'undefined' && FX.play) FX.play(name, opts);
  }

  function row(n, full, on, off) {
    var out = '';
    for (var i = 0; i < n; i++) out += '<i class="' + (i < full ? on : off) + '"></i>';
    return out;
  }

  /** One question after another until the fight is over */
  function rounds(a, f, opts, move) {
    var q = opts.question();
    return a.ask(q).then(function(given) {
      var right = Questions.checkAnswer(q, given);
      opts.record(q, right);
      var seen = a.mark(q, given);
      return Promise.all([seen, right ? seen.then(function() { return move(right); }) : move(right)]);
    }).then(function() {
      return f.over ? f.over : rounds(a, f, opts, move);
    });
  }

  // ---------------------------------------------------------------------------
  // Snowballs
  // ---------------------------------------------------------------------------

  var OWL = { x: 330, y: 655, h: 240 };
  var WING = { x: 50, y: -150 };                    // where a ball leaves his wing
  var ELF_UP = 0.62;                                // how much of an elf shows over the wall
  var DUCK_MS = 210;

  function snowballs(opts) {
    XmasArena.open({
      id: 'snow', backdrop: 'fort.jpg', sheets: { owl: 'snow_owl', elf: 'snow_elf' }, leave: LEAVE, onLeave: opts.leave
    }).then(function(a) {
      var C = XmasFights.CFG, f = XmasFights.snowballs();
      var owl = a.actor('owl', { x: OWL.x, y: OWL.y, h: OWL.h, clip: 'stand' });
      var elves = f.elves.map(function(spot) {
        var e = a.actor('elf', { x: 0, y: 0, h: 1, clip: 'stand', under: 0, shade: false });
        stand(e, spot);
        return e;
      });

      function stand(e, spot) {
        var s = XmasFights.SPOTS[spot];
        e.x = s.x;
        e.h = s.h;
        e.y = s.wall + s.h * (1 - ELF_UP);
        e.under = s.wall;
      }

      /** The hearts left, and the five snowballs: hit, missed, still to throw */
      function score() {
        var balls = '';
        for (var i = 0; i < C.THROWS; i++) balls += '<i class="ball' + (i >= f.throws.length ? '' : f.throws[i] ? ' hit' : ' missed') + '"></i>';
        a.score('<span class="arena-hearts">' + row(C.HEARTS, f.hearts, 'heart', 'heart gone') + '</span>' +
          '<span class="arena-throws">' + balls + '</span>');
      }

      function headOf(e) { return { x: e.x, y: e.y - e.h * 0.68 }; }

      function owlThrows(to, ms) {
        owl.play('throw', 'stand');
        return a.wait(owl.lasts('throw') * 0.5).then(function() {
          fx('whoosh');
          return a.ball({ x: owl.x + WING.x, y: owl.y + WING.y }, to, ms, 90, 15);
        });
      }

      function hit(r) {
        var e = elves[r.elf], at = headOf(e);
        return owlThrows(at, 430).then(function() {
          fx('snow-splat');
          a.burst(at.x, at.y, 16);
          score();
          e.play('hurt');
          a.say(e, SNOW_FIGHT.ouch[f.hits % SNOW_FIGHT.ouch.length], 1000);
          return a.wait(380);
        }).then(function() {
          return e.to({ sink: e.h * 0.8 }, DUCK_MS);
        }).then(function() {
          if (f.over) return null;
          stand(e, r.to);
          e.play('stand');
          return e.to({ sink: 0 }, DUCK_MS);
        });
      }

      /** It sails over the wall, and one comes back */
      function miss(r) {
        var e = elves[r.thrower], s = XmasFights.SPOTS[f.elves[r.thrower]];
        return owlThrows({ x: s.x + 46, y: s.wall + 46 }, 430).then(function(p) {
          fx('snow-splat', { volume: 0.5 });
          a.burst(p.x, p.y, 8, { speed: 150 });
          e.play('throw', 'stand');
          return a.wait(e.lasts('throw') * 0.5);
        }).then(function() {
          fx('whoosh');
          return a.ball({ x: e.x - 24, y: e.y - e.h * 0.75 }, { x: owl.x + 8, y: owl.y - owl.h * 0.62 }, 520, 110, 12);
        }).then(function(p) {
          fx('snow-splat');
          a.burst(p.x, p.y, 22);
          a.shake();
          score();
          elves.forEach(function(one) { one.play('cheer'); });
          return owl.play('hurt', 'stand');
        }).then(function() {
          return a.wait(250);
        }).then(function() {
          elves.forEach(function(one) { one.play('stand'); });
        });
      }

      score();
      a.say(elves[0], SNOW_FIGHT.start, 2600);
      return rounds(a, f, opts, function(right) {
        var r = XmasFights.throwAt(f, right);
        return r.hit ? hit(r) : miss(r);
      }).then(function(end) {
        a.noLeaving();
        a.clearBar(end === 'won' ? SNOW_FIGHT.won : SNOW_FIGHT.lost);
        if (end === 'won') {
          fx('victory');
          owl.play('cheer');
          a.say(elves.filter(function(e) { return !e.sink; })[0], SNOW_FIGHT.giveUp, 0);
        } else {
          elves.forEach(function(e) { e.play('cheer'); });
        }
        return a.wait(2300).then(function() {
          XmasArena.close();
          opts.done(end === 'won');
        });
      });
    }).catch(function(e) { failed(e, opts); });
  }

  // ---------------------------------------------------------------------------
  // The duel
  // ---------------------------------------------------------------------------

  var GROUND = 652;
  var MIDDLE = { owl: 520, trixie: 730 };
  var STEP = 70;                                    // how far each touch drives her back
  var OWL_H = 250, TRIXIE_H = 262;
  var SUGAR = ['#ffffff', '#e8283c', '#ffd9de'];
  var readingMs = XmasFights.readingMs;

  function duel(opts) {
    XmasArena.open({
      id: 'duel', backdrop: 'steps.jpg', sheets: { owl: 'duel_owl', trixie: 'duel_trixie' }, leave: LEAVE, onLeave: opts.leave
    }).then(function(a) {
      var f = XmasFights.duel(DUEL.taunts), taunt = null;
      var owl = a.actor('owl', { x: MIDDLE.owl, y: GROUND, h: OWL_H, clip: 'guard' });
      var trixie = a.actor('trixie', { x: MIDDLE.trixie, y: GROUND, h: TRIXIE_H, clip: 'guard' });

      function score() {
        a.score('<span class="arena-touches">' + row(XmasFights.CFG.TOUCHES, f.touches, 'cane', 'cane gone') + '</span>');
      }

      function tease() {
        taunt = XmasFights.nextTaunt(f);
        if (taunt) a.say(trixie, taunt, 0);
      }

      /** Cane on cane, half way between them */
      function clash() {
        fx('cane-clash');
        a.burst((owl.x + trixie.x) / 2 + 6, GROUND - 150, 9, { speed: 210, size: 4, colours: SUGAR });
      }

      /** They feel each other out first: a thrust and a parry */
      function pass() {
        owl.play('thrust', 'guard');
        return a.wait(owl.lasts('thrust') * 0.36).then(function() {
          var held = trixie.play('parry', 'guard');
          return a.wait(60).then(function() { clash(); return held; });
        });
      }

      function steps(ms) {
        return Promise.all([owl.to({ x: MIDDLE.owl + STEP * f.touches }, ms), trixie.to({ x: MIDDLE.trixie + STEP * f.touches }, ms)]);
      }

      function touched() {
        var said = 0, reading = 0;
        return pass().then(function() {
          if (taunt) {
            reading = readingMs(taunt.reply, taunt.replyPL);
            said = Date.now();
            a.say(owl, { en: taunt.reply, pl: taunt.replyPL }, reading);
          }
          owl.play('thrust', 'guard');
          return a.wait(owl.lasts('thrust') * 0.4);
        }).then(function() {
          fx('hit');
          a.burst(trixie.x - 20, GROUND - 140, 12, { colours: SUGAR, size: 5 });
          score();
          if (f.over) {
            fx('snow-bump');
            trixie.play('beaten');
            return a.wait(1500);
          }
          trixie.play('hurt', 'guard');
          return steps(520).then(function() { return a.wait(1100); });
        }).then(function() {
          // Mr Owl's riposte stays up until it can have been read, in both languages, before Trixie answers back
          var left = said + reading - Date.now();
          return left > 0 ? a.wait(left) : null;
        });
      }

      function parried() {
        return pass().then(function() {
          trixie.play('thrust', 'guard');
          return a.wait(trixie.lasts('thrust') * 0.4);
        }).then(function() {
          clash();
          fx('knockback');
          a.shake();
          score();
          owl.play('hurt', 'guard');
          return steps(520);
        }).then(function() {
          a.say(trixie, DUEL.back, 0);
          trixie.play('cheer');
          return a.wait(readingMs(DUEL.back.en, DUEL.back.pl));
        }).then(function() { trixie.play('guard'); });
      }

      score();
      tease();
      return rounds(a, f, opts, function(right) {
        var r = XmasFights.touch(f, right);
        a.hush();
        return (r.hit ? touched() : parried()).then(function() { if (!f.over) tease(); });
      }).then(function() {
        a.noLeaving();
        a.clearBar(DUEL.won);
        fx('victory');
        owl.play('cheer');
        a.say(trixie, DUEL.beaten, 0);
        return a.wait(3600);
      }).then(function() {
        XmasArena.close();
        opts.done(true);
      });
    }).catch(function(e) { failed(e, opts); });
  }

  /** A picture that would not load must not leave the player stuck behind an empty screen */
  function failed(e, opts) {
    console.error('XmasBattles:', e);
    if (!XmasArena.isOpen()) return;
    XmasArena.close();
    opts.leave(e);
  }

  return { snowballs: snowballs, duel: duel };
})();
