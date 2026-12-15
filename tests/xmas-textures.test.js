/**
 * XmasTextures tests: the frames the village's ground and props are drawn
 * with are ones the painted ground sheet and the kit actually hold
 */

// villages are slow to lay out, so the village suites share them; whichever loads first makes the cache
var XmasVillages = (typeof XmasVillages !== 'undefined' && XmasVillages) ||
  { laid: {}, of: function(seed) { return this.laid[seed] || (this.laid[seed] = XmasModel.generate(seed)); } };

TestRunner.suite('XmasTextures', () => {
  const painted = {};
  XmasTextures.groundFrameList().forEach(function(f) { painted[f[0]] = true; });

  TestRunner.test('the ground sheet holds every frame a village asks for, and the villages use them all', () => {
    const used = {};
    for (let seed = 1; seed <= 4; seed++) {
      const L = XmasVillages.of(seed), frames = XmasTextures.groundFrames(L);
      TestRunner.assertEqual(frames.length, L.tiles.length, 'one a tile');
      frames.forEach(function(name, i) {
        if (!painted[name]) TestRunner.assert(false, 'seed ' + seed + ' tile ' + i + ' wants ' + name);
        used[name] = true;
      });
    }
    ['snow_0', 'path_0_0', 'ice_0_0'].forEach(function(n) { TestRunner.assert(used[n], n + ' is used'); });
    TestRunner.assert(Object.keys(used).some(function(n) { return /^path_[1-9]/.test(n); }), 'and lane edges');
  });

  TestRunner.test('a lane tile is shaped by its neighbours: an edge wherever the snow begins', () => {
    const L = XmasVillages.of(2), frames = XmasTextures.groundFrames(L);
    let checked = 0;
    for (let i = 0; i < L.tiles.length && checked < 50; i++) {
      const t = L.tiles[i];
      if (t.kind !== 'path') continue;
      const north = GridKit.tileAt(L, t.gx, t.gy - 1);
      const lane = north && (north.kind === 'path' || north.kind === 'door' || north.kind === 'xmas_tree');
      const mask = Number(frames[i].split('_')[1]);
      TestRunner.assertEqual(!!(mask & 1), !lane, t.gx + ',' + t.gy + ' north side');
      checked++;
    }
    TestRunner.assert(checked > 0, 'some lane looked at');
  });

  TestRunner.test('every prop the villages stand up is a sprite in the kit', () => {
    if (typeof require !== 'function') return;
    const fs = require('fs'), path = require('path');
    const kit = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'www/assets/proto/iso/christmas/christmas.json'), 'utf8')).sprites;
    const kinds = {};
    for (let seed = 1; seed <= 4; seed++) {
      XmasVillages.of(seed).tiles.forEach(function(t) {
        const spec = XmasTextures.propFor(t);
        if (!spec) return;
        kinds[t.kind] = true;
        if (!kit[spec.name]) TestRunner.assert(false, t.kind + ' variant ' + t.variant + ' wants ' + spec.name);
      });
    }
    ['tree', 'rock', 'lantern', 'xmas_tree', 'fort'].forEach(function(k) { TestRunner.assert(kinds[k], 'a ' + k + ' was stood up'); });
    for (let v = 0; v < 12; v++) {
      ['tree', 'rock', 'snowman', 'fort'].forEach(function(kind) {
        TestRunner.assert(kit[XmasTextures.propFor({ kind: kind, variant: v }).name], kind + ' variant ' + v);
      });
    }
    TestRunner.assertEqual(XmasTextures.propFor({ kind: 'snow', variant: 1 }), null, 'bare snow stands nothing up');
  });
});
