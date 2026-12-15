/**
 * XmasQuest tests (characters, hidden presents, the husky on the ice), and
 * the words and people of the village
 */

// villages are slow to lay out, so the village suites share them; whichever loads first makes the cache
var XmasVillages = (typeof XmasVillages !== 'undefined' && XmasVillages) ||
  { laid: {}, of: function(seed) { return this.laid[seed] || (this.laid[seed] = XmasModel.generate(seed)); } };

TestRunner.suite('XmasQuest', () => {
  const C = XmasQuest.CFG;
  function gen(seed) { return XmasModel.generate(seed); }
  function put(level, gx, gy) { level.owl = { gx: Math.round(gx), gy: Math.round(gy), x: gx, y: gy, path: [] }; }
  function eachSeed(n, fn) { for (var s = 1; s <= n; s++) fn(XmasVillages.of(s), 'seed ' + s + ': '); }

  TestRunner.test('everybody and everything is there, on every map, and the quota can be met', () => {
    eachSeed(120, function(L, seed) {
      TestRunner.assertEqual(L.villagers.length, VILLAGERS.length, seed + 'characters');
      TestRunner.assertEqual(L.presents.length, C.HIDDEN, seed + 'hidden presents');
      var given = VILLAGERS.filter(function(v) { return v.reward === 'present'; }).length + 1;
      TestRunner.assert(given + C.HIDDEN >= C.QUOTA + 4, 'a few may be missed: ' + (given + C.HIDDEN));
    });
  });

  TestRunner.test('every character and present can be reached on foot, and nobody blocks a way', () => {
    eachSeed(120, function(L, seed) {
      var dist = GridKit.bfsDistances(L, L.start);
      for (var i = 0; i < L.tiles.length; i++) TestRunner.assert(!L.tiles[i].walk || dist[i] >= 0, seed + 'cut off at ' + i);
      L.villagers.concat(L.lakeHusky).forEach(function(v) {
        TestRunner.assert(!XmasModel.canEnter(L, v.gx, v.gy), seed + v.id + ' stands on their tile');
        var near = GridKit.DIRS.some(function(d) { return XmasModel.canEnter(L, v.gx + d.dx, v.gy + d.dy); });
        TestRunner.assert(near, seed + v.id + ' can be walked up to');
      });
      L.presents.forEach(function(p) { TestRunner.assert(XmasModel.canEnter(L, p.gx, p.gy), seed + 'present ' + p.id); });
    });
  });

  TestRunner.test('characters stand by the place they belong to, apart from each other', () => {
    eachSeed(60, function(L, seed) {
      L.villagers.forEach(function(v, i) {
        TestRunner.assert(XmasQuest.hiddenFromView(L, v.gx, v.gy) < 1, seed + v.id + ' hidden: ' + XmasQuest.hiddenFromView(L, v.gx, v.gy));
        var b = L.buildings.filter(function(x) { return x.id === v.def.place && x.role === 'cottage'; })[0];
        var home = b ? b.door : XmasModel.spot(L, v.def.place);
        TestRunner.assert(GridKit.euclid(v, home) < (v.def.stands === 'astray' ? C.ASTRAY.max + 0.1 : 8), seed + v.id + ' is ' + GridKit.euclid(v, home).toFixed(1) + ' tiles from ' + v.def.place);
        L.villagers.slice(i + 1).forEach(function(w) { TestRunner.assert(GridKit.euclid(v, w) >= 3, seed + v.id + ' and ' + w.id); });
      });
    });
  });

  TestRunner.test('presents are tucked away: beside something solid and off the lanes', () => {
    eachSeed(40, function(L, seed) {
      var near = 0, trails = 0;
      L.presents.forEach(function(p) {
        var kinds = GridKit.DIRS8.map(function(d) { return GridKit.tileAt(L, p.gx + d.dx, p.gy + d.dy).kind; });
        TestRunner.assert(kinds.indexOf('path') === -1, seed + 'next to a lane');
        TestRunner.assert(kinds.some(function(k) { return ['tree', 'rock', 'house', 'fort', 'snowman'].indexOf(k) !== -1; }), seed + 'in the open');
        TestRunner.assert(XmasQuest.hiddenFromView(L, p.gx, p.gy) <= 0.75, seed + 'present ' + p.id + ' behind a tree');
        if (GridKit.euclid(p, XmasModel.landmark(L, 'square')) <= C.VILLAGE_R) near++;
        if (p.trail) {
          trails++;
          var end = p.trail[p.trail.length - 1];
          TestRunner.assert(end.gx === p.gx && end.gy === p.gy, seed + 'the footprints lead to it');
        }
      });
      TestRunner.assert(near >= 2, seed + near + ' in the village');
      TestRunner.assert(trails >= 1 && trails <= C.TRAILS, seed + trails + ' trails');
    });
  });

  TestRunner.test('the seed decides who asks for what, and how', () => {
    function story(s) { return gen(s).villagers.map(function(v) { return v.request + v.type; }).join(); }
    TestRunner.assertEqual(story(3), story(3), 'same seed');
    TestRunner.assert(story(3) !== story(4), 'another game');
    var types = {};
    for (var s = 1; s <= 10; s++) gen(s).villagers.forEach(function(v) { types[v.type] = 1; });
    TestRunner.assertEqual(Object.keys(types).sort().join(), 'matching,quiz,sentence', 'all three kinds come up');
  });

  TestRunner.test('a character speaks when he comes near, not again until he has walked off', () => {
    eachSeed(60, function(L, seed) { TestRunner.assertEqual(XmasQuest.approached(L), null, seed + 'nobody at the start'); });
    var L = gen(2), v = L.villagers[0];
    put(L, v.gx + 1, v.gy);
    TestRunner.assertEqual(XmasQuest.approached(L).id, v.id, 'spoken to');
    XmasQuest.decline(L, v.id);
    TestRunner.assertEqual(XmasQuest.approached(L), null, 'not now means not now');
    put(L, v.gx + 2.5, v.gy);
    TestRunner.assertEqual(XmasQuest.approached(L), null, 'still beside them');
    put(L, v.gx + 10, v.gy);
    XmasQuest.approached(L);
    put(L, v.gx + 1, v.gy);
    TestRunner.assertEqual(XmasQuest.approached(L).id, v.id, 'and asked again on coming back');
  });

  TestRunner.test('a wrong answer costs a wait and nothing else', () => {
    var L = gen(2), v = L.villagers[0];
    put(L, v.gx + 1, v.gy);
    TestRunner.assertEqual(XmasQuest.settle(L, v.id, false), null, 'no reward');
    put(L, v.gx + 10, v.gy);
    XmasQuest.approached(L);
    put(L, v.gx + 1, v.gy);
    TestRunner.assertEqual(XmasQuest.approached(L), null, 'thinking it over');
    L.clockMs += C.RETRY_MS;
    TestRunner.assertEqual(XmasQuest.approached(L).id, v.id, 'another try');
    TestRunner.assertEqual(XmasQuest.settle(L, v.id, true).reward, 'present', 'helped');
    TestRunner.assertEqual(L.presentsFound, 1, 'counted');
    TestRunner.assertEqual(XmasQuest.settle(L, v.id, true), null, 'only once');
    TestRunner.assertEqual(L.presentsFound, 1, 'and not twice');
  });

  TestRunner.test('the tug on the ice: three pulls, a wrong answer slips one back', () => {
    var L = gen(2);
    put(L, L.lakeHusky.gx, L.lakeHusky.gy + 2);
    TestRunner.assertEqual(XmasQuest.approached(L).id, 'lake_husky', 'he skates up to it');
    TestRunner.assertEqual(XmasQuest.pull(L, false).pulled, 0, 'never below the ice');
    TestRunner.assertEqual([true, true, false, true].map(function(ok) { return XmasQuest.pull(L, ok).pulled; }).join(), '1,2,1,2', 'out, out, back, out');
    TestRunner.assert(!L.lakeHusky.helped, 'not yet');
    TestRunner.assert(XmasQuest.pull(L, true).free, 'free');
    TestRunner.assertEqual(L.huskies.length + ',' + L.presentsFound, '1,1', 'a husky and a present');
  });

  TestRunner.test('a hidden present is picked up once, by walking over it', () => {
    var L = gen(2), p = L.presents[3];
    put(L, p.gx + 2, p.gy);
    TestRunner.assertEqual(XmasQuest.pickUp(L), null, 'not from afar');
    put(L, p.gx + 0.4, p.gy);
    TestRunner.assertEqual(XmasQuest.pickUp(L).id, p.id, 'taken');
    TestRunner.assertEqual(XmasQuest.pickUp(L), null, 'once');
    TestRunner.assertEqual(L.presentsFound, 1, 'counted');
  });

  TestRunner.test('Santa opens with every husky and enough presents', () => {
    var L = gen(2);
    TestRunner.assertEqual(JSON.stringify(XmasQuest.missing(L)), '{"presents":15,"huskies":5}', 'all to do');
    L.presentsFound = C.QUOTA + 2;
    L.huskies = ['a', 'b', 'c', 'd'];
    TestRunner.assert(!XmasQuest.doorOpens(L), 'one husky short');
    L.huskies.push('e');
    TestRunner.assert(XmasQuest.doorOpens(L), 'open');
    TestRunner.assertEqual(XmasQuest.missing(L).presents, 0, 'more than enough is enough');
  });

  TestRunner.test('a save keeps what was done, and the same village comes back', () => {
    var L = gen(6);
    L.letterRead = true;
    XmasQuest.settle(L, 'pola', true);
    XmasQuest.settle(L, 'renia', true);
    XmasQuest.pull(L, true);
    put(L, L.presents[1].gx, L.presents[1].gy);
    XmasQuest.pickUp(L);
    var back = XmasModel.loadState(JSON.parse(JSON.stringify(XmasModel.exportState(L))));
    TestRunner.assertEqual(back.presentsFound + ',' + back.huskies.join() + ',' + back.lakeHusky.pulled + ',' + back.letterRead, '2,renia,1,true', 'progress');
    TestRunner.assert(back.presents[1].found && !back.presents[0].found, 'the right present');
    TestRunner.assert(XmasQuest.byId(back, 'pola').helped && !XmasQuest.byId(back, 'pepe').helped, 'the right character');
    TestRunner.assertEqual(back.villagers.map(function(v) { return v.gx + ',' + v.gy + v.type; }).join(), L.villagers.map(function(v) { return v.gx + ',' + v.gy + v.type; }).join(), 'same places');
    var old = XmasModel.exportState(L);
    delete old.quest;
    TestRunner.assertEqual(XmasModel.loadState(old).presentsFound, 0, 'a save from before there was anything to do still loads');
  });

  TestRunner.test('the husky freed from the ice stays free after a reload, and is not won twice', () => {
    var L = gen(6);
    for (var i = 0; i < XmasQuest.CFG.PULLS; i++) XmasQuest.pull(L, true);
    TestRunner.assert(L.lakeHusky.helped, 'out of the ice');
    var saved = JSON.parse(JSON.stringify(XmasModel.exportState(L)));
    TestRunner.assertEqual(saved.quest.helped.indexOf('lake_husky'), -1, 'the save lists villagers only');
    var back = XmasModel.loadState(saved);
    TestRunner.assert(back.lakeHusky.helped, 'still free');
    TestRunner.assertEqual(back.presentsFound + ',' + back.huskies.join(), L.presentsFound + ',' + L.huskies.join(), 'its present and the husky, once');
    saved.quest.huskies = ['lake_husky', 'nobody'];          // a list no deed backs counts for nothing
    TestRunner.assertEqual(XmasModel.loadState(saved).huskies.join(), 'lake_husky', 'counted from what was done');
  });

  // --- the people and the words ---------------------------------------------------

  TestRunner.test('every character is whole: both languages, two requests, a place, a reward', () => {
    var places = XmasModel.LANDMARKS.concat(XmasModel.BUILDINGS).map(function(p) { return p.id; });
    var ids = {};
    VILLAGERS.forEach(function(v) {
      TestRunner.assert(!ids[v.id], 'two called ' + v.id);
      ids[v.id] = 1;
      TestRunner.assert(v.name && v.namePL && v.name !== v.namePL, v.id + ' has both names');
      TestRunner.assert(places.indexOf(v.place) !== -1, v.id + ' lives at ' + v.place);
      TestRunner.assert(v.difficulty >= 1 && v.difficulty <= 3, v.id + ' difficulty');
      TestRunner.assert(v.reward === 'present' || v.reward === 'husky', v.id + ' reward');
      TestRunner.assertEqual(v.requests.length, 2, v.id + ' requests');
      v.requests.concat(LAKE_HUSKY).forEach(function(r) {
        ['ask', 'askPL', 'thanks', 'thanksPL'].forEach(function(k) { TestRunner.assertTruthy(r[k], v.id + ' ' + k); });
        TestRunner.assert(r.ask !== r.askPL && r.thanks !== r.thanksPL, v.id + ' is translated');
      });
    });
  });

  TestRunner.test('the Christmas words make sound questions in both directions', () => {
    TestRunner.assertEqual(VOCABULARY_XMAS_QUESTIONS.length, XMAS_WORDS.length * 2, 'two for each word');
    var ids = {};
    VOCABULARY_XMAS_QUESTIONS.forEach(function(q) {
      TestRunner.assert(!ids[q.id], 'twice ' + q.id);
      ids[q.id] = 1;
      TestRunner.assertEqual(q.options.length, 4, q.id + ' has four answers');
      TestRunner.assertEqual(q.options.filter(function(o, i) { return q.options.indexOf(o) === i; }).length, 4, q.id + ' answers differ');
      var word = XMAS_WORDS[parseInt(q.id.slice(-3), 10) - 1];
      TestRunner.assertEqual(q.options[q.correctIndex], q.category === 'vocabulary' ? word[1] : word[0], q.id + ' right answer');
    });
    [1, 2, 3].forEach(function(d) {
      TestRunner.assert(XMAS_WORDS.filter(function(w) { return w[2] === d; }).length >= 8, 'enough of difficulty ' + d);
    });
  });

  TestRunner.test('the lost husky is off in the forest, and its paw prints lead to it from where the lane ends', () => {
    eachSeed(120, function(L, seed) {
      var v = XmasQuest.byId(L, 'lost_husky'), from = XmasModel.spot(L, 'lost_husky');
      TestRunner.assert(v.trail && v.trail.length >= 5, seed + 'paw prints');
      var first = v.trail[0], last = v.trail[v.trail.length - 1];
      TestRunner.assertEqual([first.gx, first.gy, last.gx, last.gy].join(), [from.gx, from.gy, v.gx, v.gy].join(), seed + 'from the lane to the husky');
    });
  });

  TestRunner.test('the elves man their fort, behind its wall and all inside it', () => {
    eachSeed(120, function(L, seed) {
      var g = XmasQuest.byId(L, 'gang'), f = XmasModel.landmark(L, 'fort');
      TestRunner.assertEqual(g.mates.length, 2, seed + 'two mates');
      [g].concat(g.mates).forEach(function(e) { TestRunner.assert(GridKit.euclid(e, f) <= 2.01, seed + 'inside'); });
      var wall = GridKit.DIRS8.filter(function(d) { return GridKit.tileAt(L, g.gx + 2 * d.dx, g.gy + 2 * d.dy).kind === 'fort'; });
      TestRunner.assert(wall.length >= 1, seed + 'the wall at his back');
    });
  });
});
