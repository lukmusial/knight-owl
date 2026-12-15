/**
 * XmasSnow tests (snowfall, tracks and how they fill)
 */

TestRunner.suite('XmasSnow', () => {
  const C = XmasSnow.CFG;

  function walk(snow, trail, from, to, ground, steps) {
    var out = [];
    for (var i = 0; i <= steps; i++) {
      out = out.concat(XmasSnow.follow(snow, trail, from[0] + (to[0] - from[0]) * i / steps, from[1] + (to[1] - from[1]) * i / steps, ground));
    }
    return out;
  }

  TestRunner.test('it snows in spells, the same ones for the same seed', () => {
    var a = XmasSnow.create(9), b = XmasSnow.create(9), dry = 0, hard = 0;
    for (var t = 0; t < 600000; t += 500) {
      var s = XmasSnow.tick(a, t, 500);
      TestRunner.assertEqual(s, XmasSnow.tick(b, t, 500), 'same seed, same sky');
      if (s === 0) dry++;
      if (s === 1) hard++;
    }
    TestRunner.assert(dry > 200 && hard > 200, 'clear spells and full snowfall both: ' + dry + ', ' + hard);
    TestRunner.assertEqual(XmasSnow.tick(XmasSnow.create(9), 0, 16), 0, 'the evening starts clear');
  });

  TestRunner.test('footprints fall left and right of his line, a stride apart, whatever the frame rate', () => {
    [7, 60].forEach(function(steps) {
      var marks = walk(XmasSnow.create(1), XmasSnow.trail(), [10, 10], [14, 10], 'snow', steps);
      TestRunner.assert(Math.abs(marks.length - 4 / C.STRIDE) <= 1, marks.length + ' prints over 4 tiles in ' + steps + ' frames');
      marks.forEach(function(m, i) {
        TestRunner.assertEqual(m.kind, 'foot', 'a foot');
        if (i) TestRunner.assert((m.y - 10) * (marks[i - 1].y - 10) < 0, 'left, right, left');
        if (i) TestRunner.assert(Math.abs(m.x - marks[i - 1].x - C.STRIDE) < 1e-6, 'even strides');
      });
    });
  });

  TestRunner.test('skates leave two lines without gaps', () => {
    var marks = walk(XmasSnow.create(1), XmasSnow.trail(), [10, 10], [10, 13], 'ice', 25);
    TestRunner.assert(marks.length >= 2 * Math.floor(3 / C.GROOVE) - 2, marks.length + ' pieces');
    TestRunner.assert(marks.every(function(m) { return m.kind === 'groove' && m.heading === C.HEADINGS / 4; }), 'all running down the grid');
    var left = marks.filter(function(m) { return m.x > 10; });
    TestRunner.assertEqual(left.length * 2, marks.length, 'as many on either side');
    for (var i = 1; i < left.length; i++) TestRunner.assert(Math.abs(left[i].y - left[i - 1].y - C.GROOVE) < 1e-6, 'end to end');
  });

  TestRunner.test('the sleigh leaves one track a piece apart, on a road as on open snow', () => {
    var snow = XmasSnow.create(1), tr = XmasSnow.trail(), marks = [];
    for (var i = 0; i <= 40; i++) marks = marks.concat(XmasSnow.follow(snow, tr, 10 + 4 * i / 40, 10, 'path', true));
    TestRunner.assert(Math.abs(marks.length - 4 / C.SLED) <= 1, marks.length + ' pieces over 4 tiles');
    marks.forEach(function(m, i) {
      TestRunner.assertEqual(m.kind, 'sled', 'the sleigh\'s own track, not footprints');
      TestRunner.assert(Math.abs(m.y - 10) < 1e-6, 'down the middle of its line');
      if (i) TestRunner.assert(Math.abs(m.x - marks[i - 1].x - C.SLED) < 1e-6, 'end to end');
    });
  });

  TestRunner.test('no trail leads to where he was put', () => {
    var snow = XmasSnow.create(1), tr = XmasSnow.trail();
    walk(snow, tr, [10, 10], [12, 10], 'snow', 20);
    var before = snow.made;
    TestRunner.assertEqual(XmasSnow.follow(snow, tr, 40, 40, 'snow').length, 0, 'nothing on the way');
    TestRunner.assertEqual(snow.made, before, 'nothing kept');
    TestRunner.assert(walk(snow, tr, [40, 40], [42, 40], 'snow', 20).length > 0, 'and he leaves tracks from there on');
  });

  TestRunner.test('tracks stay while it is clear and are gone after enough snow', () => {
    var snow = XmasSnow.create(1);
    var mark = walk(snow, XmasSnow.trail(), [10, 10], [12, 10], 'snow', 20)[0];
    var fresh = XmasSnow.alphaOf(snow, mark);
    TestRunner.assertEqual(fresh, XmasSnow.STRENGTH.snow, 'plain to see');
    XmasSnow.tick(snow, 0, 60000);
    TestRunner.assertEqual(XmasSnow.alphaOf(snow, mark), fresh, 'a minute of clear sky changes nothing');
    snow.fallen += C.FILL_S / 2;
    TestRunner.assert(Math.abs(XmasSnow.alphaOf(snow, mark) - fresh / 2) < 1e-9, 'half filled');
    snow.fallen += C.FILL_S;
    TestRunner.assertEqual(XmasSnow.alphaOf(snow, mark), 0, 'covered');
    TestRunner.assert(C.FILL_S * 1000 < C.WEATHER.EPISODE_MIN_MS, 'even a short spell covers them');
  });

  TestRunner.test('the number of tracks is capped, and the oldest fade before they go', () => {
    var snow = XmasSnow.create(1), tr = XmasSnow.trail();
    for (var lap = 0; lap < 60; lap++) walk(snow, tr, [10, 10], [17, 10], 'snow', 60).concat(walk(snow, tr, [17, 10], [10, 10], 'snow', 60));
    TestRunner.assertEqual(snow.marks.length, C.MAX_MARKS, 'never more');
    var ages = snow.marks.slice().sort(function(a, b) { return a.no - b.no; });
    TestRunner.assert(XmasSnow.freshness(snow, ages[0]) < 0.05, 'the next to go is all but gone');
    TestRunner.assertEqual(XmasSnow.freshness(snow, ages[C.FADE_LAST]), 1, 'younger ones are untouched');
  });

  TestRunner.test('headings go round the compass', () => {
    var n = C.HEADINGS;
    TestRunner.assertEqual([[1, 0], [0, 1], [-1, 0], [0, -1]].map(function(d) { return XmasSnow.headingOf(d[0], d[1]); }).join(), [0, n / 4, n / 2, n * 3 / 4].join(), 'quarters');
    TestRunner.assertEqual(XmasSnow.headingOf(1, -1e-9), 0, 'a hair below zero is still zero');
  });

  TestRunner.test('flakes stay on the screen, fall, and come with the strength of the snow', () => {
    var p = {}, q = {}, shown = [0, 0.5, 1].map(function(strength) {
      var n = 0;
      for (var i = 0; i < C.FLAKES; i++) if (XmasSnow.flakeAt(i, 5000, 400, 800, 0, 0, strength, p).alpha > 0) n++;
      return n;
    });
    TestRunner.assertEqual(shown[0], 0, 'none on a clear evening');
    TestRunner.assert(shown[1] > C.FLAKES * 0.4 && shown[1] < C.FLAKES * 0.6 && shown[2] > C.FLAKES * 0.9, 'half, then all: ' + shown);
    for (var i = 0; i < C.FLAKES; i++) {
      XmasSnow.flakeAt(i, 123456, 400, 800, 5000, -3000, 1, p);
      TestRunner.assert(p.x >= -20 && p.x <= 420 && p.y >= -20 && p.y <= 820, 'on the screen');
      XmasSnow.flakeAt(i, 123472, 400, 800, 5000, -3000, 1, q);
      TestRunner.assert(q.y > p.y || q.y < -10, 'falling');
    }
  });
});
