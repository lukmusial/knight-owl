/**
 * XmasFights tests (the snowball fight and the duel: rules only), and that the fights have what they show
 */

TestRunner.suite('XmasFights', () => {
  const F = XmasFights, C = F.CFG;
  function rng(seed) { return GridKit.makeRng(seed); }

  TestRunner.test('the snowball fight is five questions long', () => {
    const f = F.snowballs(rng(1));
    TestRunner.assertEqual(C.THROWS, 5, 'five snowballs');
    for (let i = 1; i < C.THROWS; i++) {
      TestRunner.assertEqual(F.throwAt(f, true).hit, true, 'hit ' + i);
      TestRunner.assertEqual(f.over, null, 'not over after ' + i);
    }
    F.throwAt(f, true);
    TestRunner.assertEqual(f.over, 'won', 'over with the fifth');
    TestRunner.assertEqual(f.hearts, C.HEARTS, 'no heart lost');
    TestRunner.assertEqual(F.throwAt(f, true), null, 'nothing more is thrown');
  });

  TestRunner.test('two misses are forgiven, even the last snowball', () => {
    const f = F.snowballs(rng(4));
    [false, true, true, true, false].forEach(r => F.throwAt(f, r));
    TestRunner.assertEqual(f.over, 'won', 'a heart is left');
    TestRunner.assertEqual(f.hits, 3, 'three hits');
    TestRunner.assertEqual(f.throws.join(), 'false,true,true,true,false', 'every snowball is remembered');
  });

  TestRunner.test('three wrong answers lose it at once, whatever was hit before', () => {
    const f = F.snowballs(rng(2));
    [false, true, false].forEach(r => F.throwAt(f, r));
    TestRunner.assertEqual(f.over, null, 'one heart left');
    TestRunner.assertEqual(F.throwAt(f, false).hit, false, 'a miss');
    TestRunner.assertEqual(f.over, 'lost', 'the third miss ends it');
    TestRunner.assertEqual(f.hits, 1, 'the hit still counts');
    const last = F.snowballs(rng(3));
    [true, true, false, false, false].forEach(r => F.throwAt(last, r));
    TestRunner.assertEqual(last.over, 'lost', 'also with the fifth');
  });

  TestRunner.test('an elf that is hit comes up where nobody stands, and another one is next', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const f = F.snowballs(rng(seed));
      while (!f.over) {
        const before = f.elves.slice(), r = F.throwAt(f, true);
        TestRunner.assertEqual(r.from, before[r.elf], 'it was where it was thrown at');
        TestRunner.assert(before.indexOf(r.to) === -1, 'seed ' + seed + ': two elves in one place');
        TestRunner.assertEqual(Object.keys(f.elves.reduce((o, s) => { o[s] = 1; return o; }, {})).length, C.ELVES, 'all in different places');
        TestRunner.assert(f.target !== r.elf, 'the same elf twice running');
        TestRunner.assert(f.target >= 0 && f.target < C.ELVES, 'somebody to throw at');
      }
    }
  });

  TestRunner.test('three touches in a row win the duel, a wrong answer starts it again', () => {
    const f = F.duel([]);
    F.touch(f, true);
    F.touch(f, true);
    const r = F.touch(f, false);
    TestRunner.assertEqual(r.lost, 2, 'two steps lost');
    TestRunner.assertEqual(f.touches, 0, 'back in the middle');
    F.touch(f, true);
    F.touch(f, true);
    TestRunner.assertEqual(f.over, null, 'two are not enough');
    F.touch(f, true);
    TestRunner.assertEqual(f.over, 'won', 'three in a row are');
    TestRunner.assertEqual(F.touch(f, false), null, 'and then it is over');
  });

  TestRunner.test('every taunt is heard once before one comes again', () => {
    const f = F.duel(DUEL.taunts, rng(5)), heard = DUEL.taunts.map(() => F.nextTaunt(f));
    DUEL.taunts.forEach(t => TestRunner.assertEqual(heard.filter(h => h === t).length, 1, t.en));
    TestRunner.assertTruthy(F.nextTaunt(f), 'and they go on');
    TestRunner.assertEqual(F.nextTaunt(F.duel([])), null, 'nothing to say, nothing said');
  });

  TestRunner.test('a ball leaves the hand, rises and lands where it was aimed', () => {
    const a = { x: 100, y: 500 }, b = { x: 700, y: 300 };
    TestRunner.assertEqual(JSON.stringify(F.flight(a, b, 0, 90)), JSON.stringify(a), 'from the hand');
    TestRunner.assertEqual(JSON.stringify(F.flight(a, b, 1, 90)), JSON.stringify(b), 'to the target');
    TestRunner.assertEqual(F.flight(a, b, 0.5, 90).y, 310, 'over the straight line by the arc');
  });

  TestRunner.test('everything said in the fights is there in both languages', () => {
    const lines = [SNOW_FIGHT.start, SNOW_FIGHT.giveUp, SNOW_FIGHT.won, SNOW_FIGHT.lost, { en: SNOW_FIGHT.again, pl: SNOW_FIGHT.againPL }, DUEL.back, DUEL.beaten, DUEL.won, SANTA.bye]
      .concat(SNOW_FIGHT.ouch, DUEL.taunts, DUEL.taunts.map(t => ({ en: t.reply, pl: t.replyPL })), [DUEL, SANTA].map(d => ({ en: d.ask, pl: d.askPL })));
    lines.forEach(l => TestRunner.assert(l.en && l.pl && l.en !== l.pl, 'both languages: ' + JSON.stringify(l)));
    TestRunner.assert(DUEL.taunts.length >= C.TOUCHES * 2, 'enough taunts for a duel that starts again');
  });

  TestRunner.test('a riposte stays up long enough to be read, longer the more there is to read', () => {
    const R = C.READ;
    const shortest = Math.min.apply(null, DUEL.taunts.map(t => XmasFights.readingMs(t.reply, t.replyPL)));
    TestRunner.assert(shortest >= 3500, 'every reply of Mr Owl stays up at least 3.5 s: ' + shortest);
    TestRunner.assert(XmasFights.readingMs('Ha!', 'Ha!') < XmasFights.readingMs(DUEL.taunts[0].reply, DUEL.taunts[0].replyPL), 'a short line goes sooner');
    TestRunner.assertEqual(XmasFights.readingMs(new Array(400).join('a'), ''), R.max, 'but none holds up the duel for ever');
  });

  TestRunner.test('Trixie waits once everything is found, until she is beaten, and a save knows it', () => {
    const L = XmasModel.generate(3);
    TestRunner.assertEqual(XmasQuest.trixieWaits(L), false, 'not at the start');
    L.presentsFound = XmasQuest.CFG.QUOTA;
    L.huskies = ['a', 'b', 'c', 'd', 'e'];
    TestRunner.assertEqual(XmasQuest.trixieWaits(L), true, 'with everything found');
    L.trixieBeaten = true;
    TestRunner.assertEqual(XmasQuest.trixieWaits(L), false, 'not after the duel');
    const back = XmasModel.generate(3);
    XmasQuest.loadState(back, JSON.parse(JSON.stringify(XmasQuest.exportState(L))));
    TestRunner.assertEqual(back.trixieBeaten, true, 'kept in the save');
    XmasQuest.loadState(back, { helped: [] });
    TestRunner.assertEqual(back.trixieBeaten, false, 'an older save has not fought her');
  });

  if (typeof require !== 'undefined') {
    TestRunner.test('the fights have their scenes and every clip they play', () => {
      const fs = require('fs'), path = require('path');
      const dir = path.join(__dirname, '..', 'www', 'assets', 'proto');
      const need = { snow_owl: ['stand', 'throw', 'hurt', 'cheer'], snow_elf: ['stand', 'throw', 'hurt', 'cheer'],
        duel_owl: ['guard', 'thrust', 'parry', 'hurt', 'cheer'], duel_trixie: ['guard', 'thrust', 'parry', 'hurt', 'beaten', 'cheer'] };
      Object.keys(need).forEach(name => {
        const j = JSON.parse(fs.readFileSync(path.join(dir, 'iso', 'fights', name + '.json'), 'utf8'));
        TestRunner.assert(fs.existsSync(path.join(dir, 'iso', 'fights', name + '.png')), name + ' has its picture');
        need[name].forEach(clip => {
          TestRunner.assert(j.meta.clips[clip] > 0, name + ' can ' + clip);
          for (let i = 0; i < j.meta.clips[clip]; i++) TestRunner.assertTruthy(j.frames['side_' + clip + '_' + i], name + ' ' + clip + ' ' + i);
        });
      });
      ['iso/fights/fort.jpg', 'iso/fights/steps.jpg', 'iso/victory-christmas.jpg', 'backdrops/' + DUEL.scene + '_1.jpg', 'backdrops/' + SANTA.scene + '_1.jpg',
        'card/trixie.png', 'card/santa.png', 'iso/villagers/trixie.png'].forEach(f => TestRunner.assert(fs.existsSync(path.join(dir, f)), f));
    });
  }
});
