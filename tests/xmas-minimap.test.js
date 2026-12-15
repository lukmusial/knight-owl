/**
 * XmasMinimap tests: what is marked on the village map, and finding a tile under a tap
 */

TestRunner.suite('XmasMinimap', () => {
  TestRunner.test('every present and husky still to be had is marked, faint until seen', () => {
    const L = XmasModel.generate(4);
    function of(kind) { return XmasMinimap.marks(L).filter(m => m.kind === kind); }
    function count(kind) { return of(kind).length; }
    const givesHusky = L.villagers.filter(v => v.def.reward === 'husky').length;
    TestRunner.assertEqual(count('gift'), L.presents.length, 'every hidden present');
    TestRunner.assertEqual(count('husky'), givesHusky + 1, 'every husky, the one on the ice too');
    TestRunner.assertEqual(count('asks'), L.villagers.length - givesHusky, 'and whoever gives a present');
    TestRunner.assert(of('gift').every(m => m.faint), 'the hidden presents faint, out in the haze');
    TestRunner.assertEqual(count('thanked') + count('santa'), 0, 'nothing done and Santa not yet seen');
    for (let i = 0; i < L.seen.length; i++) L.seen[i] = 1;
    TestRunner.assert(XmasMinimap.marks(L).every(m => !m.faint), 'all of it plain once seen');
    TestRunner.assertEqual(count('santa'), 1, 'Santa’s house');
    const before = XmasMinimap.stateKey(L);
    XmasQuest.settle(L, 'pola', true);
    XmasQuest.settle(L, 'bruno', true);
    L.presents[0].found = true;
    TestRunner.assertEqual([count('asks'), count('husky'), count('gift'), count('thanked')].join(),
      [L.villagers.length - givesHusky - 1, givesHusky, L.presents.length - 1, 2].join(), 'and what has been done');
    TestRunner.assert(XmasMinimap.stateKey(L) !== before, 'which redraws the little map');
  });

  TestRunner.test('a point of the map leads back to its tile', () => {
    const fit = { scale: 1.7, left: -500, top: -7, ox: 12, oy: 30 };
    [[0, 0], [10, 50], [71, 3]].forEach(function(t) {
      const p = XmasMinimap.project(t[0], t[1]);
      const g = XmasMinimap.gridAt(fit, (p.x - fit.left) * fit.scale + fit.ox, (p.y - fit.top) * fit.scale + fit.oy);
      TestRunner.assertEqual(g.gx + ',' + g.gy, t.join(), 'there and back');
    });
  });
});
