/**
 * GridKit tests: the searches and the circle movement both outdoor levels use
 */

TestRunner.suite('GridKit', () => {
  // '#' is solid, anything else can be walked
  function map(rows) {
    var level = { W: rows[0].length, H: rows.length, tiles: [] };
    rows.forEach(function(row, gy) {
      row.split('').forEach(function(ch, gx) { level.tiles.push({ gx: gx, gy: gy, walk: ch !== '#' }); });
    });
    return level;
  }
  function open(level, gx, gy) { var t = GridKit.tileAt(level, gx, gy); return !!(t && t.walk); }
  function cost(tile) { return tile.walk ? 1 : Infinity; }

  TestRunner.test('astar goes round a wall and gives up when there is no way', () => {
    var level = map(['.....', '.###.', '.....']);
    var path = GridKit.astar(level, { gx: 2, gy: 0 }, { gx: 2, gy: 2 }, cost, false);
    TestRunner.assertEqual(path.length, 7, 'round the end of the wall');
    TestRunner.assert(path.every(function(p) { return open(level, p.gx, p.gy); }), 'never through it');
    var shut = map(['..#..', '..#..']);
    TestRunner.assertEqual(GridKit.astar(shut, { gx: 0, gy: 0 }, { gx: 4, gy: 0 }, cost, true).length, 0, 'no way through');
  });

  TestRunner.test('a diagonal step never squeezes past a corner', () => {
    var level = map(['.#', '..']);
    var path = GridKit.astar(level, { gx: 0, gy: 0 }, { gx: 1, gy: 1 }, cost, true);
    TestRunner.assertEqual(path.length, 3, 'walks round the corner instead of cutting it');
  });

  TestRunner.test('a circle stops at a wall, reports it and slides along it', () => {
    var level = map(['.....', '.....', '..#..', '.....']);
    var body = { x: 1, y: 2, gx: 1, gy: 2 };
    var r;
    for (var i = 0; i < 12; i++) r = GridKit.moveCircle(level, body, 3, 0, 40, 0.3, open);
    TestRunner.assert(body.x < 1.2 && body.x > 1.1, 'edge of the circle against the wall, x ' + body.x);
    TestRunner.assert(r.hitX && !r.hitY, 'says which axis was stopped');
    TestRunner.assertEqual(r.blockedBy, GridKit.tileAt(level, 2, 2), 'and by what');
    var slide = GridKit.moveCircle(level, body, 3, -3, 200, 0.3, open);
    TestRunner.assert(body.y < 1.5, 'the free axis still moves');
    TestRunner.assert(slide.tileChanged, 'into the next tile');
  });

  TestRunner.test('what has been seen stays seen, what is near is clear', () => {
    var level = map(['..........', '..........', '..........']);
    var n = level.tiles.length;
    level.cfg = { VIS_OWL: 2, SEEN_EXTRA: 1, VIS_LANTERN: 0 };
    level.vis = new Array(n).fill(0); level.seen = new Array(n).fill(0);
    level.visChanged = []; level.newlySeen = []; level.seenVersion = 0; level.lights = [];
    level.owl = { gx: 1, gy: 1 };
    GridKit.updateVisibility(level);
    TestRunner.assertEqual(level.vis[GridKit.index(level, 1, 1)], 2, 'clear round him');
    TestRunner.assertEqual(level.vis[GridKit.index(level, 4, 1)], 1, 'dim just beyond');
    TestRunner.assertEqual(level.vis[GridKit.index(level, 8, 1)], 0, 'unknown far off');
    level.owl = { gx: 8, gy: 1 };
    level.visChanged.length = 0;
    GridKit.updateVisibility(level);
    TestRunner.assertEqual(level.vis[GridKit.index(level, 1, 1)], 1, 'remembered once he has left');
    TestRunner.assert(level.visChanged.indexOf(GridKit.index(level, 1, 1)) !== -1, 'and reported as changed');
  });
  TestRunner.test('the noise is the cemetery\'s old formula, so its levels look as they did', () => {
    // values from cem-model.js before GridKit took the noise over
    [[0, 0, 0, 0], [5, 7, 17, 0.903], [33, 12, 41, 0.334], [-3, 20, 3, 0.9474], [59, 51, 99, 0.8188]].forEach(function(c) {
      TestRunner.assertEqual(GridKit.positionNoise(c[0], c[1], c[2]), c[3], c.slice(0, 3).join());
    });
  });
});
