/**
 * XmasWildlife tests (the forest animals: where they live, how they move, what frightens them)
 */

TestRunner.suite('XmasWildlife', () => {
  const W = XmasWildlife, CFG = W.CFG;

  function forest(seed) {
    const level = XmasModel.generate(seed);
    return { level: level, wild: W.create(level), snow: XmasSnow.create(seed) };
  }

  function gap(a, b) {
    return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
  }

  /** Run `s` seconds with Mr Owl where `at` says; calls `each` after every frame */
  function run(f, s, at, each) {
    for (let t = 0; t < s; t += 0.05) {
      const owl = typeof at === 'function' ? at(t) : at;
      const out = W.tick(f.wild, f.level, owl, 50, f.snow);
      if (each) each(out, owl, t);
    }
  }

  function first(f, kind) {
    return f.wild.list.filter(a => a.kind === kind)[0];
  }

  TestRunner.test('every forest has its animals, the same ones for the same seed', () => {
    [3, 7, 21, 99].forEach(seed => {
      const a = forest(seed), b = forest(seed);
      W.ORDER.forEach(kind => {
        const n = a.wild.list.filter(x => x.kind === kind).length;
        TestRunner.assert(n >= W.KINDS[kind].count * 0.7, seed + ': ' + n + ' of kind ' + kind);
      });
      TestRunner.assertEqual(JSON.stringify(a.wild.list), JSON.stringify(b.wild.list), 'the same places');
    });
  });

  TestRunner.test('they live on the snow in sight of a road, not on top of anybody', () => {
    const f = forest(7), L = f.level;
    f.wild.list.forEach(a => {
      TestRunner.assertEqual(GridKit.tileAt(L, a.x, a.y).kind, 'snow', a.kind + ' on snow');
      const road = L.tiles.filter(t => t.kind === 'path').reduce((m, t) => Math.min(m, gap(a, { x: t.gx, y: t.gy })), 99);
      TestRunner.assert(road >= CFG.ROAD_MIN && road <= CFG.ROAD_MAX, a.kind + ' ' + road.toFixed(1) + ' from a road');
      L.villagers.forEach(v => TestRunner.assert(gap(a, { x: v.gx, y: v.gy }) >= 3, 'not beside ' + v.id));
    });
  });

  TestRunner.test('left alone they go about, on free ground only, and stay near home', () => {
    const f = forest(7);
    W.ORDER.forEach(kind => {
      const a = first(f, kind), from = { x: a.x, y: a.y }, owl = { x: a.x + 9, y: a.y + 9 };
      let far = 0, moved = 0, was = { x: a.x, y: a.y };
      run(f, 60, owl, () => {
        // a straight way may shave the corner of a tile by a hair
        if (a.up === 0) TestRunner.assert([[0, 0], [0.07, 0], [-0.07, 0], [0, 0.07], [0, -0.07]].some(o => W.ground(f.level, a.x + o[0], a.y + o[1])), kind + ' stands on free ground');
        moved += gap(a, was);
        was = { x: a.x, y: a.y };
        if (!W.KINDS[kind].wings) far = Math.max(far, gap(a, from));
      });
      TestRunner.assert(moved > 1, kind + ' moved ' + moved.toFixed(1));
      TestRunner.assert(far <= W.KINDS[kind].roam + 0.1, kind + ' at most ' + far.toFixed(1) + ' from home');
    });
  });

  TestRunner.test('whoever walks up to one never gets hold of it', () => {
    W.ORDER.forEach(kind => {
      const f = forest(21), a = first(f, kind);
      const owl = { x: a.x + 6, y: a.y };
      let away = false;
      run(f, 8, () => {
        // straight at it, at walking speed, right through the trees
        const d = gap(a, owl);
        if (d > 1.2) { owl.x += (a.x - owl.x) / d * 0.1; owl.y += (a.y - owl.y) / d * 0.1; }
        return owl;
      }, () => { if (['fly', 'run', 'hide'].indexOf(a.state) !== -1) away = true; });
      TestRunner.assert(away, kind + ' is off');
      if (W.KINDS[kind].wings) TestRunner.assert(a.up > 0 || gap(a, owl) > 1, kind + ' is out of reach');
    });
  });

  TestRunner.test('a fox stops to look at him before it runs', () => {
    const f = forest(7), a = first(f, 'fox'), seen = [];
    const owl = { x: a.x + W.KINDS.fox.look + 1.5, y: a.y };
    run(f, 12, () => { const d = gap(a, owl); if (d > 1) { owl.x += (a.x - owl.x) / d * 0.06; owl.y += (a.y - owl.y) / d * 0.06; } return owl; },
      () => { if (seen[seen.length - 1] !== a.state) seen.push(a.state); });
    const look = seen.indexOf('look'), off = seen.indexOf('run');
    TestRunner.assert(look !== -1 && off > look, 'looks, then runs: ' + seen.join(' '));
  });

  TestRunner.test('a squirrel slips under a tree and comes out when he has gone', () => {
    let hid = 0, back = 0;
    [3, 7, 21].forEach(seed => {
      const f = forest(seed);
      f.wild.list.filter(a => a.kind === 'squirrel').forEach(a => {
        run(f, 2.5, { x: a.x + 1.5, y: a.y });
        if (a.state !== 'hide') return;
        hid++;
        TestRunner.assert(GridKit.tileAt(f.level, a.hid.x, a.hid.y).kind === 'tree' && gap(a, a.hid) < 0.8, 'at the edge of a tree');
        const at = { x: a.x, y: a.y };
        run(f, CFG.HIDE_MAX_S + 1, { x: a.x + 1.5, y: a.y });
        TestRunner.assertEqual(a.state, 'hide', 'not while he stands there');
        run(f, 1, { x: at.x + 10, y: at.y });
        if (a.state !== 'hide') back++;
      });
    });
    TestRunner.assert(hid > 12, hid + ' hid');
    TestRunner.assertEqual(back, hid, 'and all came out again');
  });

  TestRunner.test('a bird flies up and comes down well away from him, as a rule on a treetop', () => {
    let trees = 0, flights = 0;
    [3, 7, 21].forEach(seed => {
      const f = forest(seed);
      f.wild.list.filter(a => W.KINDS[a.kind].wings).forEach(a => {
        if (a.up) return;                                  // up already, after one of the others
        const owl = { x: a.x + 0.9, y: a.y };
        let top = 0;
        run(f, 0.1, owl);
        if (a.state !== 'fly') return;
        flights++;
        while (a.state === 'fly') { W.tick(f.wild, f.level, owl, 50, f.snow); top = Math.max(top, a.up); }
        TestRunner.assert(top > 1, 'over the trees: ' + top.toFixed(2));
        TestRunner.assert(gap(a, owl) >= CFG.FLY_FROM - 1, 'down ' + gap(a, owl).toFixed(1) + ' away');
        if (a.perch) { trees++; TestRunner.assertEqual(a.up, 1, 'on its tip'); } else TestRunner.assertEqual(a.up, 0, 'on the snow');
      });
    });
    TestRunner.assert(flights > 50 && trees > flights * 0.8, trees + ' of ' + flights + ' on a tree');
  });

  TestRunner.test('the sleigh frightens them from farther off', () => {
    const near = W.KINDS.crow.flee * 1.5;
    function startled(speed) {
      const f = forest(7), a = first(f, 'crow');
      f.level.sleigh = { riding: true, speed: speed };
      run(f, 0.1, { x: a.x + near, y: a.y });
      return a.state === 'fly' || a.state === 'run';
    }
    TestRunner.assertEqual(startled(0), false, 'a sleigh standing still is nothing');
    TestRunner.assertEqual(startled(4), true, 'one at speed is');
  });

  TestRunner.test('they leave prints of their own kind, which snow fills and which never run out of room', () => {
    const f = forest(7), a = first(f, 'fox'), kinds = {};
    run(f, 60, { x: a.x + 9, y: a.y + 9 }, out => out.marks.forEach(m => { kinds[m.kind] = (kinds[m.kind] || 0) + 1; }));
    TestRunner.assert(kinds.fox > 5, 'fox prints: ' + JSON.stringify(kinds));
    TestRunner.assert(!kinds.foot && !kinds.groove, 'and none like his');
    TestRunner.assertEqual(f.snow.made, 0, 'his own tracks are untouched');
    const last = f.wild.prints.marks[f.wild.prints.marks.length - 1];
    TestRunner.assert(XmasSnow.alphaOf(f.wild.prints, last) > 0.4, 'plain while it is clear');
    f.snow.fallen += XmasSnow.CFG.FILL_S;
    W.tick(f.wild, f.level, { x: 1, y: 1 }, 50, f.snow);
    TestRunner.assertEqual(XmasSnow.alphaOf(f.wild.prints, last), 0, 'gone after a snowfall');
    for (let i = 0; i < 1000; i++) XmasSnow.addMark(f.wild.prints, { x: 0, y: 0, kind: 'fox', heading: 0, ground: 'snow' });
    TestRunner.assertEqual(f.wild.prints.marks.length, CFG.MARKS, 'never more');
  });

  TestRunner.test('far from him nothing moves, and while the game waits neither', () => {
    const f = forest(7), was = JSON.stringify(f.wild.list);
    run(f, 5, { x: -100, y: -100 });
    TestRunner.assertEqual(JSON.stringify(f.wild.list), was, 'asleep');
    const a = first(f, 'fox');
    for (let i = 0; i < 50; i++) W.tick(f.wild, f.level, { x: a.x + 5, y: a.y }, 0, f.snow);
    TestRunner.assertEqual(JSON.stringify(f.wild.list), was, 'no time, no step');
  });

  TestRunner.test('the sheet has every clip an animal can be seen in', () => {
    if (typeof require !== 'function') return;             // the browser runner has no files
    const fs = require('fs'), path = require('path');
    const sheet = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'www/assets/proto/iso/forest_animals.json'), 'utf8'));
    W.ORDER.forEach(kind => {
      const spec = W.KINDS[kind], clips = ['idle', spec.busy];
      if (spec.wings) clips.push('hop', 'flap'); else clips.push('run');
      if (kind === 'fox') clips.push('walk');
      if (kind === 'crow') clips.push('caw');
      clips.forEach(clip => {
        const n = sheet.meta.animals[kind].clips[clip];
        TestRunner.assert(n > 0, kind + ' ' + clip);
        sheet.meta.animals[kind].facings.forEach(f => TestRunner.assertTruthy(sheet.frames[kind + '_' + f + '_' + clip + '_' + (n - 1)], kind + ' ' + f + ' ' + clip));
      });
    });
  });
});
