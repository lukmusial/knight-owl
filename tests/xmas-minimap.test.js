/**
 * XmasMinimap tests: what is marked on the village map, and finding a tile under a tap
 */

TestRunner.suite('XmasMinimap', () => {
  TestRunner.test('only what Mr Owl has come across is marked', () => {
    const L = XmasModel.generate(4);
    function count(kind) { return XmasMinimap.marks(L).filter(m => m.kind === kind).length; }
    TestRunner.assertEqual(count('gift') + count('thanked'), 0, 'no hidden present is given away at the start');
    TestRunner.assert(count('asks') < L.villagers.length, 'nor everybody who needs help');
    for (let i = 0; i < L.seen.length; i++) L.seen[i] = 1;
    TestRunner.assertEqual([count('asks'), count('gift'), count('thanked'), count('santa')].join(), [L.villagers.length + 1, L.presents.length, 0, 1].join(), 'all of it');
    const before = XmasMinimap.stateKey(L);
    XmasQuest.settle(L, 'pola', true);
    L.presents[0].found = true;
    TestRunner.assertEqual([count('asks'), count('gift'), count('thanked')].join(), [L.villagers.length, L.presents.length - 1, 1].join(), 'and what has been done');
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
