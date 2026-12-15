/**
 * XmasSleigh tests: the team in harness, driving, getting on and off, saving
 */

// villages are slow to lay out, so the village suites share them; whichever loads first makes the cache
var XmasVillages = (typeof XmasVillages !== 'undefined' && XmasVillages) ||
  { laid: {}, of: function(seed) { return this.laid[seed] || (this.laid[seed] = XmasModel.generate(seed)); } };

TestRunner.suite('XmasSleigh', () => {
  const C = XmasSleigh.CFG;
  function withDogs(seed, n) {
    const L = XmasModel.generate(seed);
    for (let i = 0; i < n; i++) L.huskies.push('dog' + i);
    return L;
  }
  function tick(L, steer, seconds) {
    let last = null;
    for (let t = 0; t < seconds * 60; t++) last = XmasModel.tickOwl(L, steer, 1000 / 60);
    return last;
  }
  function mount(L) {
    const p = XmasSleigh.place(L);
    L.owl = { gx: Math.round(p.x), gy: Math.round(p.y), x: p.x, y: p.y, path: [] };
    return XmasSleigh.board(L);
  }
  function apart(a, b) { return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)); }

  TestRunner.test('the sleigh stands free in the square, on every map', () => {
    for (let seed = 1; seed <= 120; seed++) {
      const L = XmasVillages.of(seed);
      L.huskies = ['a', 'b', 'c', 'd', 'e'];
      L.sleigh.gap = XmasSleigh.lengthOf(5);
      [XmasSleigh.place(L), L.sleigh.front].concat(XmasSleigh.team(L)).forEach(p => {
        TestRunner.assert(GridKit.fitsCircle(L, p.x, p.y, 0.05, XmasSleigh.canDrive), 'seed ' + seed + ': on free ground');
      });
      TestRunner.assert(GridKit.euclid(L.kennel, XmasModel.landmark(L, 'square')) < 7, 'seed ' + seed + ': by the tree');
      L.huskies = [];
      L.sleigh.gap = XmasSleigh.lengthOf(1);
    }
  });

  TestRunner.test('no sleigh before the first husky, and only for an owl beside it', () => {
    const L = withDogs(3, 0);
    TestRunner.assert(!mount(L), 'nothing to ride yet');
    L.huskies.push('a');
    TestRunner.assert(mount(L) && XmasSleigh.riding(L), 'on it goes');
    TestRunner.assert(!XmasSleigh.canBoard(L), 'already on');
    XmasSleigh.leave(L);
    TestRunner.assert(!XmasSleigh.riding(L), 'off again');
    TestRunner.assert(GridKit.fitsCircle(L, L.owl.x, L.owl.y, L.cfg.OWL_RADIUS, XmasModel.canEnter), 'onto free ground');
    TestRunner.assert(XmasSleigh.canBoard(L), 'and can get back on');
    L.owl = { gx: L.start.gx, gy: L.start.gy, x: L.start.gx, y: L.start.gy, path: [] };
    TestRunner.assert(!XmasSleigh.canBoard(L), 'not from the other end of the village');
  });

  TestRunner.test('huskies run in pairs, the odd one in the lead', () => {
    const L = withDogs(3, 5);
    L.sleigh.gap = XmasSleigh.lengthOf(5);
    const t = XmasSleigh.team(L), s = XmasSleigh.place(L);
    TestRunner.assertEqual(t.map(d => d.row + (d.single ? 'x' : '')).join(), '0,0,1,1,2x', 'rows');
    TestRunner.assert(apart(t[4], L.sleigh.front) < 0.01, 'the leader is what is steered');
    for (let i = 0; i < 5; i++) {
      for (let k = i + 1; k < 5; k++) TestRunner.assert(apart(t[i], t[k]) > 0.5, i + ' and ' + k + ' do not run in each other');
      TestRunner.assert(apart(t[i], s) > 1, i + ' is clear of the sleigh');
    }
  });

  TestRunner.test('one more husky, a little faster, and always faster than walking', () => {
    let before = XmasModel.CONFIG.OWL_SPEED;
    for (let n = 1; n <= 5; n++) {
      const now = XmasSleigh.topSpeed(withDogs(2, n));
      TestRunner.assert(now > before, n + ' dogs: ' + now);
      before = now;
    }
  });

  TestRunner.test('wherever it is driven, the whole team stays off trees, houses and the ice', () => {
    const turns = [{ x: 1, y: 0 }, { x: 0.7, y: 0.7 }, { x: 0, y: 1 }, { x: -0.7, y: 0.7 }, { x: -1, y: 0 }, { x: 0, y: -1 }, { x: 0.7, y: -0.7 }];
    for (let seed = 1; seed <= 12; seed++) {
      const L = withDogs(seed, 5), rng = GridKit.makeRng(seed);
      mount(L);
      let far = 0, last = { x: L.owl.x, y: L.owl.y };
      for (let leg = 0; leg < 30; leg++) {
        const steer = turns[rng.int(turns.length)];
        for (let t = 0; t < 40; t++) {
          XmasModel.tickOwl(L, steer, 25);
          [L.owl, L.sleigh.front].forEach(p => TestRunner.assert(GridKit.fitsCircle(L, p.x, p.y, 0.25, XmasSleigh.canDrive), 'seed ' + seed + ': ran into something'));
          far += apart(L.owl, last);
          last = { x: L.owl.x, y: L.owl.y };
        }
      }
      TestRunner.assert(far > 40, 'seed ' + seed + ': it gets about: ' + far.toFixed(0) + ' tiles');
    }
  });

  TestRunner.test('it picks up speed, and rolls to a stop when let go', () => {
    const L = withDogs(5, 3);
    mount(L);
    tick(L, { x: 1, y: 0 }, 0.1);
    const slow = L.sleigh.speed;
    tick(L, { x: 1, y: 0 }, 0.4);
    TestRunner.assert(L.sleigh.speed > slow && slow > 0, 'gathering speed');
    tick(L, null, 2);
    TestRunner.assertEqual(L.sleigh.speed, 0, 'standing');
  });

  TestRunner.test('a tap sends it there, from the square to every place a lane leads to', () => {
    for (let seed = 1; seed <= 8; seed++) {
      ['santa', 'stable', 'bears', 'start', 'fort'].forEach(id => {
        const L = withDogs(seed, 5), to = XmasModel.spot(L, id);
        mount(L);
        TestRunner.assert(XmasSleigh.goTo(L, to.gx, to.gy), 'seed ' + seed + ': a way to ' + id);
        for (let t = 0; t < 60 * 60 && L.sleigh.path.length; t++) XmasModel.tickOwl(L, null, 1000 / 60);
        tick(L, null, 2);
        const left = apart(L.sleigh.front, { x: to.gx, y: to.gy });
        TestRunner.assert(left < 3.2, 'seed ' + seed + ', ' + id + ': ' + left.toFixed(1) + ' tiles short');
      });
    }
  });

  TestRunner.test('it stops at the lake and says why', () => {
    const L = withDogs(4, 2), pier = XmasModel.spot(L, 'pier'), lake = L.plan.lake;
    mount(L);
    XmasSleigh.goTo(L, pier.gx, pier.gy);
    for (let t = 0; t < 60 * 60 && L.sleigh.path.length; t++) XmasModel.tickOwl(L, null, 1000 / 60);
    let why = null;
    for (let t = 0; t < 400 && why !== 'ice'; t++) {
      const f = L.sleigh.front, d = apart(f, { x: lake.gx, y: lake.gy });
      why = XmasModel.tickOwl(L, { x: (lake.gx - f.x) / d, y: (lake.gy - f.y) / d }, 1000 / 60).barrier || why;
    }
    TestRunner.assertEqual(why, 'ice', 'the ice is for skates');
    TestRunner.assert(XmasModel.groundAt(L, L.sleigh.front.x, L.sleigh.front.y) !== 'ice', 'and the team is not on it');
    // where he gets off to skate: beside the sleigh, never onto the ice
    const seat = XmasSleigh.place(L);
    TestRunner.assert(XmasSleigh.leave(L), 'he gets off');
    TestRunner.assert(!L.sleigh.riding, 'off it');
    TestRunner.assert(XmasModel.groundAt(L, L.owl.x, L.owl.y) !== 'ice', 'on the bank');
    TestRunner.assert(apart({ x: L.owl.x, y: L.owl.y }, seat) > 0.5, 'stepped off to the side, not left in the seat');
  });

  TestRunner.test('from the sleigh he meets whoever the lead dog has reached, and it finds presents', () => {
    const L = withDogs(6, 1), p = L.presents[0];
    L.sleigh.riding = true;
    L.owl = { gx: p.gx + 3, gy: p.gy, x: p.gx + 3, y: p.gy, path: [] };
    TestRunner.assertEqual(XmasQuest.pickUp(L), null, 'too far for him');
    L.sleigh.front = { x: p.gx + 0.3, y: p.gy };
    TestRunner.assertEqual(XmasQuest.pickUp(L), p, 'under its nose');
  });

  TestRunner.test('a road is faster than open snow', () => {
    const L = withDogs(3, 5);
    TestRunner.assertEqual(XmasSleigh.topSpeed(L, true), XmasSleigh.topSpeed(L) * XmasSleigh.CFG.ROAD, 'top speed on a road');
    mount(L);
    const to = XmasModel.spot(L, 'stable');
    XmasSleigh.goTo(L, to.gx, to.gy);
    let best = 0;
    for (let t = 0; t < 60 * 30 && L.sleigh.path.length; t++) { XmasModel.tickOwl(L, null, 1000 / 60); best = Math.max(best, L.sleigh.speed); }
    TestRunner.assert(best > XmasSleigh.topSpeed(L) * 1.1, 'the team gets up to it: ' + best.toFixed(1));
  });

  /** The lead dog run on into a corner, its next step behind the wall: found by driving routes with `watch` switched off */
  const CORNER = { seed: 13, x: 24.8821, y: 38.1395, heading: 2.362, next: { gx: 23, gy: 40 }, to: { gx: 18, gy: 78 } };
  function inTheCorner() {
    const L = withDogs(CORNER.seed, 5), s = L.sleigh;
    tick(L, null, 1.5);
    s.riding = true;
    s.front = { x: CORNER.x, y: CORNER.y };
    s.heading = CORNER.heading;
    s.way = [{ x: CORNER.x - 3 * Math.cos(CORNER.heading), y: CORNER.y - 3 * Math.sin(CORNER.heading) }, { x: CORNER.x, y: CORNER.y }];
    return { L: L, s: s, to: CORNER.to };
  }

  TestRunner.test('a team caught in a corner finds another way and still arrives', () => {
    const c = inTheCorner();
    c.s.path = [CORNER.next, c.to];
    tick(c.L, null, 20);
    TestRunner.assertEqual(c.s.path.length, 0, 'still on its way after 20 seconds');
    TestRunner.assert(apart(c.s.front, { x: c.to.gx, y: c.to.gy }) < 3.2, 'it gave up instead of arriving');
  });

  TestRunner.test('steered into a corner it stands still, without shaking', () => {
    const c = inTheCorner(), push = { x: Math.cos(CORNER.heading), y: Math.sin(CORNER.heading) };
    tick(c.L, push, 1);
    const at = { x: c.s.front.x, y: c.s.front.y };
    for (let i = 0; i < 60; i++) {
      XmasModel.tickOwl(c.L, push, 16);
      TestRunner.assert(apart(c.s.front, at) < 0.005, 'shakes by ' + apart(c.s.front, at).toFixed(3) + ' tiles');
    }
    tick(c.L, { x: -push.x, y: -push.y }, 1.5);
    TestRunner.assert(apart(c.s.front, at) > 1, 'and drives off again when steered away');
  });

  TestRunner.test('a save made anywhere on the way comes back in the same place', () => {
    for (let seed = 1; seed <= 4; seed++) {
      const L = withDogs(seed, 5), rng = GridKit.makeRng(seed + 50);
      const back = withDogs(seed, 5), home = XmasSleigh.exportState(back);
      tick(L, null, 1.5);                    // the team has just grown: let the sleigh roll back
      mount(L);
      for (let leg = 0; leg < 60; leg++) {
        const a = rng() * Math.PI * 2;
        for (let t = 0; t < 30; t++) XmasModel.tickOwl(L, { x: Math.cos(a), y: Math.sin(a) }, 25);
        XmasSleigh.loadState(back, home);
        XmasSleigh.loadState(back, JSON.parse(JSON.stringify(XmasSleigh.exportState(L))));
        TestRunner.assert(apart(back.sleigh.front, L.sleigh.front) < 0.02 && apart(XmasSleigh.place(back), XmasSleigh.place(L)) < 0.15, 'seed ' + seed + ', leg ' + leg + ': put ' + apart(XmasSleigh.place(back), XmasSleigh.place(L)).toFixed(2) + ' tiles off');
      }
    }
  });

  TestRunner.test('a save keeps where the sleigh stands and whether he is on it', () => {
    const L = XmasModel.generate(7);
    XmasQuest.settle(L, 'bruno', true);
    XmasQuest.settle(L, 'renia', true);
    XmasQuest.settle(L, 'lost_husky', true);
    mount(L);
    const to = XmasModel.spot(L, 'stable');
    XmasSleigh.goTo(L, to.gx, to.gy);
    tick(L, null, 3);
    const back = XmasModel.loadState(JSON.parse(JSON.stringify(XmasModel.exportState(L))));
    TestRunner.assert(XmasSleigh.riding(back), 'still on it');
    TestRunner.assert(apart(back.owl, L.owl) < 0.1 && apart(back.sleigh.front, L.sleigh.front) < 0.02, 'in the same place');
    XmasSleigh.leave(L);
    TestRunner.assert(!XmasSleigh.riding(XmasModel.loadState(JSON.parse(JSON.stringify(XmasModel.exportState(L))))), 'or beside it');
    const odd = JSON.parse(JSON.stringify(XmasModel.exportState(L)));
    odd.quest.sleigh.line[0] = 0;
    odd.quest.sleigh.line[1] = 0;
    const safe = XmasModel.loadState(odd);
    TestRunner.assert(Math.abs(safe.sleigh.front.x - safe.kennel.gx) < 6, 'a line inside a tree puts it back in the square');
  });
});
