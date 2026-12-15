/**
 * XmasModel tests (Santa's village: layout, forest, walking, save)
 */

/** The village of a seed, laid out once (a tenth of a second) and shared by every test that only looks at it */
// villages are slow to lay out, so the village suites share them; whichever loads first makes the cache
var XmasVillages = (typeof XmasVillages !== 'undefined' && XmasVillages) ||
  { laid: {}, of: function(seed) { return this.laid[seed] || (this.laid[seed] = XmasModel.generate(seed)); } };

TestRunner.suite('XmasModel', () => {
  var K = XmasModel.KIND;
  function gen(seed) { return XmasModel.generate(seed); }
  function shared(seed) { return XmasVillages.of(seed); }
  function kinds(level) { return level.tiles.map(function(t) { return t.kind; }).join(','); }
  function count(level, kind) { return level.tiles.filter(function(t) { return t.kind === kind; }).length; }
  function walkTo(level, target, maxMs) {
    XmasModel.setPath(level, XmasModel.pathTo(level, { gx: level.owl.gx, gy: level.owl.gy }, target));
    for (var ms = 0; ms < maxMs; ms += 40) if (XmasModel.tickOwl(level, null, 40).arrived) return true;
    return false;
  }

  TestRunner.test('the same seed gives the same village, another seed another forest', () => {
    TestRunner.assertEqual(kinds(gen(11)), kinds(gen(11)), 'same seed');
    TestRunner.assert(kinds(gen(11)) !== kinds(gen(12)), 'other seed');
  });

  TestRunner.test('every landmark, door and walkable tile can be reached, whatever the seed', () => {
    for (var s = 1; s <= 200; s++) {
      var v = XmasModel.validate(shared(s));
      TestRunner.assert(v.ok, 'seed ' + s + ': ' + v.reason);
    }
  });

  TestRunner.test('every place turns up on every side of the village', () => {
    var sides = {};
    for (var s = 1; s <= 150; s++) {
      var L = shared(s), taken = {};
      for (var id in L.plan.sides) {
        var side = L.plan.sides[id];
        TestRunner.assert(!taken[side], id + ' shares a side, seed ' + s);
        taken[side] = 1;
        (sides[id] = sides[id] || {})[side] = 1;
      }
      var apart = Math.abs(L.plan.sides.start - L.plan.sides.santa);
      TestRunner.assert(Math.min(apart, 8 - apart) >= 2, 'Santa next to the start, seed ' + s);
    }
    ['lake'].concat(XmasModel.SIDE_PLACES).forEach(function(id) {
      TestRunner.assertEqual(Object.keys(sides[id]).length, XmasModel.SIDES.length, id + ' on all eight sides');
    });
  });

  TestRunner.test('what the plan says is what stands on the map', () => {
    for (var s = 1; s <= 40; s++) {
      var L = shared(s);
      TestRunner.assertEqual(L.buildings.map(function(b) { return b.id; }).join(), XmasModel.BUILDINGS.map(function(b) { return b.id; }).join(), 'every building once');
      var sq = XmasModel.landmark(L, 'square');
      L.buildings.forEach(function(b) {
        TestRunner.assertEqual(XmasModel.tileAt(L, b.x0, b.y0).building, b.id, b.id + ' stands where the plan says');
        TestRunner.assertEqual(XmasModel.tileAt(L, b.door.gx, b.door.gy).kind, K.door, b.id + ' has its door');
        var far = Math.sqrt(Math.pow(b.x0 + 1 - sq.gx, 2) + Math.pow(b.y0 + 1 - sq.gy, 2));
        if (b.role === 'cottage') TestRunner.assert(far < XmasModel.COTTAGE_RING.max + 1, b.id + ' strays from the square, seed ' + s);
      });
      TestRunner.assertEqual(XmasModel.tileAt(L, sq.gx, sq.gy).kind, K.xmas_tree, 'the tree in the square');
      TestRunner.assertEqual(XmasModel.tileAt(L, L.plan.lake.gx, L.plan.lake.gy).kind, K.ice, 'ice in the middle of the lake');
      TestRunner.assertEqual(count(L, K.fort), 11, 'the whole fort, seed ' + s);
      // a castle like the snowball fight's: four towers, walls that run the way the fort is turned
      var forts = L.tiles.filter(function(t) { return t.kind === K.fort; });
      TestRunner.assertEqual(forts.filter(function(t) { return t.piece === 'tower'; }).length, 4, 'four towers, seed ' + s);
      forts.forEach(function(t) {
        if (t.piece === 'tower') return;
        var dx = t.piece === 'x' ? 1 : 0, dy = 1 - dx;
        var run = [XmasModel.tileAt(L, t.gx + dx, t.gy + dy), XmasModel.tileAt(L, t.gx - dx, t.gy - dy)];
        TestRunner.assert(run.some(function(n) { return n && n.kind === K.fort; }), 'a wall runs on along ' + t.piece + ' at ' + t.gx + ',' + t.gy + ', seed ' + s);
      });
      var pier = XmasModel.landmark(L, 'pier'), ice = false;
      for (var y = -2; y <= 2; y++) for (var x = -2; x <= 2; x++) if (XmasModel.tileAt(L, pier.gx + x, pier.gy + y).kind === K.ice) ice = true;
      TestRunner.assert(ice, 'the shore lies by the ice, seed ' + s);
    }
  });

  TestRunner.test('the forest closes the whole map and leaves the clearings free', () => {
    var L = shared(5), rim = L.cfg.RIM;
    L.tiles.forEach(function(t) {
      var edge = Math.min(t.gx, t.gy, L.W - 1 - t.gx, L.H - 1 - t.gy);
      if (edge < rim) TestRunner.assertEqual(t.kind, K.tree, 'rim at ' + t.gx + ',' + t.gy);
    });
    L.plan.landmarks.forEach(function(l) {
      L.tiles.forEach(function(t) {
        var d = Math.sqrt(Math.pow(t.gx - l.gx, 2) + Math.pow(t.gy - l.gy, 2));
        var edge = Math.min(t.gx, t.gy, L.W - 1 - t.gx, L.H - 1 - t.gy);
        if (d < l.clear - 0.01 && edge >= rim) TestRunner.assert(t.kind !== K.tree, 'tree in the clearing of ' + l.id);
      });
    });
  });

  TestRunner.test('roads are wide enough for a dog team, and go all the way round', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const L = gen(seed), path = L.tiles.filter(t => t.kind === 'path');
      // a tile in the middle of a road has trodden snow on all eight sides
      const middle = path.filter(t => GridKit.DIRS8.every(d => { const n = GridKit.tileAt(L, t.gx + d.dx, t.gy + d.dy); return n && (n.kind === 'path' || n.kind === 'door' || n.kind === 'xmas_tree'); }));
      TestRunner.assert(path.length > 800, 'seed ' + seed + ': ' + path.length + ' tiles of road');
      TestRunner.assert(middle.length > path.length * 0.35, 'seed ' + seed + ': narrow, ' + middle.length + ' of ' + path.length);
      // with the square closed off, every place but the lost husky can still be reached by road or lane
      const sq = XmasModel.landmark(L, 'square');
      const way = t => (t.kind === 'path' || t.kind === 'door') && GridKit.euclid(t, sq) > 5 ? 1 : Infinity;
      const joined = ['stable', 'fort', 'bears'].filter(id => GridKit.astar(L, L.start, XmasModel.spot(L, id), way, true).length > 0);
      TestRunner.assertEqual(joined.length, 3, 'seed ' + seed + ': no way round to all of them, only ' + joined);
    }
  });

  TestRunner.test('open snow can be walked, not only the lanes', () => {
    var L = shared(5);
    TestRunner.assert(L.tiles.filter(function(t) { return t.kind === K.snow && t.walk; }).length > count(L, K.path), 'more open snow than lane');
    TestRunner.assert(count(L, K.lantern) >= 12, 'lanterns along the lanes: ' + count(L, K.lantern));
    TestRunner.assertEqual(L.lights.length, count(L, K.lantern), 'one light per lantern');
  });

  TestRunner.test('Mr Owl walks from the start to Santa\'s door and sees the way', () => {
    var L = gen(7);
    var door = L.buildings.filter(function(b) { return b.id === 'santa'; })[0].door;
    var before = L.seen.join('').split('1').length;
    TestRunner.assert(walkTo(L, door, 60000), 'arrives within a minute');
    TestRunner.assertEqual(L.owl.gx + ',' + L.owl.gy, door.gx + ',' + door.gy, 'at the door');
    TestRunner.assert(L.seen.join('').split('1').length > before, 'more of the village is known');
  });

  TestRunner.test('steering cancels a route and never enters a tree', () => {
    var L = gen(7);
    XmasModel.setPath(L, XmasModel.pathTo(L, L.start, XmasModel.spot(L, 'square')));
    for (var i = 0; i < 400; i++) XmasModel.tickOwl(L, { x: 0, y: 1 }, 40);
    TestRunner.assertEqual(L.owl.path.length, 0, 'route dropped');
    TestRunner.assert(XmasModel.canEnter(L, L.owl.gx, L.owl.gy), 'still on open ground');
    TestRunner.assert(L.owl.gy < L.H - L.cfg.RIM, 'stopped by the forest');
  });

  TestRunner.test('a tap on something solid gives no route, and a paused level stands still', () => {
    var L = gen(7);
    TestRunner.assertEqual(XmasModel.pathTo(L, L.start, { gx: 0, gy: 0 }).length, 0, 'into the rim');
    L.paused = true;
    TestRunner.assert(!XmasModel.tickOwl(L, { x: 1, y: 0 }, 40).moved, 'paused');
  });

  TestRunner.test('the ground under Mr Owl is told apart', () => {
    var L = shared(5), sq = XmasModel.spot(L, 'square');
    TestRunner.assertEqual(XmasModel.groundAt(L, L.plan.lake.gx, L.plan.lake.gy), K.ice, 'ice');
    TestRunner.assertEqual(XmasModel.groundAt(L, sq.gx + 0.3, sq.gy), K.path, 'trodden');
    var snow = L.tiles.filter(function(t) { return t.kind === K.snow; })[0];
    TestRunner.assertEqual(XmasModel.groundAt(L, snow.gx, snow.gy), K.snow, 'deep snow');
  });

  // --- skating -----------------------------------------------------------------

  /** Mr Owl standing still on the lake of a village, a little below the husky in the middle */
  function onLake(seed) {
    var L = gen(seed), lake = L.plan.lake;
    L.owl = { gx: lake.gx, gy: lake.gy + 2, x: lake.gx, y: lake.gy + 2, path: [] };
    return L;
  }

  function speedOf(r) {
    return Math.sqrt(r.vx * r.vx + r.vy * r.vy);
  }

  TestRunner.test('on the ice he gathers speed, glides on when let go and comes to rest', () => {
    var L = onLake(5), C = L.cfg, r, i;
    r = XmasModel.tickOwl(L, { x: 1, y: 0 }, 16);
    TestRunner.assert(r.skating && r.pushing && speedOf(r) < 0.2, 'a gentle start');
    for (i = 0; i < 30; i++) r = XmasModel.tickOwl(L, { x: 1, y: 0 }, 16);
    var pushed = speedOf(r), x = L.owl.x;
    TestRunner.assert(pushed > 2 && pushed < C.ICE_SPEED, 'half a second on he is moving: ' + pushed.toFixed(2));
    r = XmasModel.tickOwl(L, { x: 0, y: 0 }, 16);
    TestRunner.assert(!r.pushing && speedOf(r) > pushed * 0.95, 'and does not stop when let go');
    for (i = 0; i < 600 && speedOf(r) > 0; i++) r = XmasModel.tickOwl(L, null, 16);
    TestRunner.assertEqual(speedOf(r), 0, 'he does come to rest');
    TestRunner.assert(L.owl.x - x > 1, 'well past where he let go: ' + (L.owl.x - x).toFixed(2));
  });

  TestRunner.test('he cannot turn on the spot: the old direction lingers', () => {
    var L = onLake(5), r, i;
    for (i = 0; i < 25; i++) XmasModel.tickOwl(L, { x: 1, y: 0 }, 16);
    r = XmasModel.tickOwl(L, { x: -1, y: 0 }, 16);
    TestRunner.assert(r.vx > 0, 'still carried forward');
    for (i = 0; i < 90; i++) r = XmasModel.tickOwl(L, { x: -1, y: 0 }, 16);
    TestRunner.assert(r.vx < 0, 'and round in the end');
  });

  TestRunner.test('gliding he stays on the lake, however fast he comes at the bank', () => {
    for (var seed = 1; seed <= 12; seed++) {
      var L = onLake(seed), bumped = 0;
      var a = seed * 0.9;
      L.owl.vx = Math.cos(a) * L.cfg.ICE_SPEED;
      L.owl.vy = Math.sin(a) * L.cfg.ICE_SPEED;
      for (var i = 0; i < 500; i++) {
        var vx0 = L.owl.vx, vy0 = L.owl.vy;
        var r = XmasModel.tickOwl(L, null, 33);
        bumped = Math.max(bumped, r.bump);
        if (r.bump > 0) TestRunner.assert(vx0 * L.owl.vx < 0 || vy0 * L.owl.vy < 0, 'seed ' + seed + ' frame ' + i + ': the bank sends him back');
        TestRunner.assertEqual(XmasModel.groundAt(L, L.owl.x, L.owl.y), K.ice, 'seed ' + seed + ' frame ' + i);
      }
      TestRunner.assert(bumped > 0 || L.plan.lake.rx > 7, 'seed ' + seed + ' met the bank');
    }
  });

  TestRunner.test('pushing he steps off onto the snow and walks at once', () => {
    var L = onLake(5), r, sq = XmasModel.landmark(L, 'square');
    var dx = sq.gx - L.owl.x, dy = sq.gy - L.owl.y, d = Math.sqrt(dx * dx + dy * dy);        // the bank there is free of trees
    for (var i = 0; i < 1500; i++) {
      r = XmasModel.tickOwl(L, { x: dx / d, y: dy / d }, 16);
      if (!r.skating) break;
    }
    TestRunner.assert(!r.skating, 'ashore');
    r = XmasModel.tickOwl(L, { x: 0, y: 0 }, 16);
    TestRunner.assertEqual(r.vx + r.vy, 0, 'on snow he stops when let go');
  });

  TestRunner.test('a tap takes him over the ice and he comes to rest where it was', () => {
    for (var seed = 1; seed <= 12; seed++) {
      var L = gen(seed), lake = L.plan.lake, to = { gx: lake.gx, gy: lake.gy + 2 }, r;
      var from = XmasModel.spot(L, 'pier');
      L.owl = { gx: from.gx, gy: from.gy, x: from.gx, y: from.gy, path: [] };
      XmasModel.setPath(L, XmasModel.pathTo(L, from, to));
      var arrived = false;
      for (var i = 0; i < 2400; i++) {
        r = XmasModel.tickOwl(L, null, 16);
        arrived = arrived || r.arrived;
        if (arrived && !r.vx && !r.vy) break;
      }
      var off = Math.sqrt(Math.pow(L.owl.x - to.gx, 2) + Math.pow(L.owl.y - to.gy, 2));
      TestRunner.assert(arrived && off < 0.7, 'seed ' + seed + ': ' + off.toFixed(2) + ' tiles off, arrived ' + arrived);
    }
  });

  TestRunner.test('every place has a name of its own', () => {
    var L = shared(5), names = {};
    ['start', 'square', 'santa', 'stable', 'fort', 'bears', 'pier', 'lost_husky', 'bakery', 'toyshop', 'post', 'inn', 'carpenter'].forEach(function(id) {
      var house = L.buildings.filter(function(b) { return b.id === id; })[0];
      var s = house ? house.door : XmasModel.spot(L, id);
      TestRunner.assertEqual(XmasModel.placeAt(L, s.gx, s.gy), id, 'standing at ' + id);
      names[Descriptions.getVillageTitle(id).en + Descriptions.getVillageTitle(id).pl] = true;
    });
    TestRunner.assertEqual(XmasModel.placeAt(L, L.plan.lake.gx, L.plan.lake.gy), 'lake', 'on the ice');
    TestRunner.assertEqual(XmasModel.placeAt(L, 0, 0), 'forest', 'the far corner');
    names[Descriptions.getVillageTitle('lake').en] = names[Descriptions.getVillageTitle('forest').en] = true;
    TestRunner.assertEqual(Object.keys(names).length, 15, 'no two alike');
  });

  if (typeof require === 'function') {
    TestRunner.test('every sprite of the village and Mr Owl\'s sheet are there', () => {
      var fs = require('fs'), dir = __dirname + '/../www/assets/proto/iso/';
      var kit = JSON.parse(fs.readFileSync(dir + 'christmas/christmas.json', 'utf8')).sprites;
      ['cottage_0', 'cottage_4', 'santa_house', 'stable', 'tree_5', 'rock_2', 'snowman_1', 'fort_wall_x', 'fort_wall_y', 'fort_tower', 'lantern', 'xmas_tree'].forEach(function(n) {
        TestRunner.assert(kit[n] && fs.existsSync(dir + 'christmas/' + kit[n].file), n);
      });
      TestRunner.assert(kit.lantern.light, 'the lantern says where its flame is');
      var owl = JSON.parse(fs.readFileSync(dir + 'owl_xmas.json', 'utf8'));
      TestRunner.assertEqual(owl.meta.facings.length, 5, 'five facings');
      owl.meta.facings.forEach(function(f) {
        Object.keys(owl.meta.clips).forEach(function(c) {
          for (var i = 0; i < owl.meta.clips[c]; i++) TestRunner.assert(owl.frames[f + '_' + c + '_' + i], f + ' ' + c + ' ' + i);
        });
      });
    });
  }

  TestRunner.test('a save brings back the same village, place and memory', () => {
    var L = gen(21);
    walkTo(L, XmasModel.spot(L, 'square'), 60000);
    var back = XmasModel.loadState(JSON.parse(JSON.stringify(XmasModel.exportState(L))));
    TestRunner.assertEqual(kinds(back), kinds(L), 'same map');
    TestRunner.assertEqual(back.owl.x + ',' + back.owl.y, L.owl.x + ',' + L.owl.y, 'same place');
    TestRunner.assert(L.seen.every(function(s, i) { return !s || back.seen[i]; }), 'nothing he has seen is forgotten');
    TestRunner.assert(count(back, K.tree) > 0 && back.seen.join('').split('1').length < L.seen.join('').split('1').length * 1.05, 'and little is added');
  });

  TestRunner.test('a save with a place that is no longer free starts him at the start', () => {
    var state = XmasModel.exportState(gen(21));
    state.owl = { gx: 1, gy: 1, x: 1, y: 1 };
    var back = XmasModel.loadState(state);
    TestRunner.assertEqual(back.owl.gx + ',' + back.owl.gy, back.start.gx + ',' + back.start.gy, 'not inside a tree');
    TestRunner.assertEqual(XmasModel.loadState(null), null, 'nothing to load');
  });
});
