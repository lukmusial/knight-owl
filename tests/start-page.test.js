/**
 * Tests for StartPage (www/js/proto/start-page.js), the start pages of the
 * Halloween and Christmas sites, and for what the Pages build puts in each
 * site (tools/pages/build.js, node only).
 */
TestRunner.suite('StartPage', () => {
  TestRunner.test('the game URL names the level only outside a built site', () => {
    TestRunner.assertEqual(StartPage.playUrl('christmas', 'Ala Kot', 'new', false), 'isometric.html?name=Ala%20Kot&action=new&level=christmas', 'plain www/');
    TestRunner.assertEqual(StartPage.playUrl('christmas', 'Ala', 'continue', true), 'isometric.html?name=Ala&action=continue', 'the site is locked to it');
    TestRunner.assertEqual(StartPage.playUrl('cemetery', 'Ala', 'bogus', false), 'isometric.html?name=Ala&action=new&level=cemetery', 'anything else starts a new run');
  });

  TestRunner.test('each start page links to the other level', () => {
    TestRunner.assertEqual(StartPage.otherUrl('cemetery', true), 'christmas/', 'the village sits under the Halloween site');
    TestRunner.assertEqual(StartPage.otherUrl('christmas', true), '../', 'and links back up to it');
    TestRunner.assertEqual(StartPage.otherUrl('cemetery', false), 'christmas.html', 'pages side by side in www/');
    TestRunner.assertEqual(StartPage.otherUrl('christmas', false), 'halloween.html', 'pages side by side in www/');
  });

  TestRunner.test('a level without a start page is refused', () => {
    var threw = false;
    try { StartPage.playUrl('dungeon', 'Ala', 'new', false); } catch (e) { threw = true; }
    TestRunner.assert(threw, 'the dungeon has the main launcher');
  });

  TestRunner.test('the continue buttons say how far each player got, in both languages', () => {
    TestRunner.assertEqual(StartPage.continueLabel('cemetery', 'Ala', { player: { monstersDefeated: 3 } }),
      'Continue as Ala (3 monsters beaten) / Kontynuuj jako Ala (pokonane potwory: 3)');
    var save = { player: {}, christmas: { quest: { found: ['p1'], huskies: ['lake', 'fort'] } } };
    TestRunner.assertEqual(StartPage.continueLabel('christmas', 'Ola', save), 'Continue as Ola (1 present, 2 huskies) / Kontynuuj jako Ola (prezenty: 1, psy: 2)');
    TestRunner.assert(StartPage.continueLabel('christmas', 'Ola', { player: {} }).indexOf('(0 presents, 0 huskies)') !== -1, 'a save from before the quest state');
    TestRunner.assert(StartPage.continueLabel('christmas', 'Ola', null).indexOf('(0 presents, 0 huskies)') !== -1, 'an unreadable save');
  });

  TestRunner.test('a name with an adventure in the other level is warned that New Adventure replaces it', () => {
    TestRunner.assertEqual(StartPage.noteFor('christmas', 'Ala', null), '', 'no save, nothing to say');
    TestRunner.assertEqual(StartPage.noteFor('christmas', '', 'christmas'), '', 'no name');
    TestRunner.assert(/^New Adventure starts over; Continue picks up where Ala left off\. \/ Nowa/.test(StartPage.noteFor('christmas', 'Ala', 'christmas')), 'this level\'s save');
    var other = StartPage.noteFor('christmas', 'Ala', 'cemetery');
    TestRunner.assert(other.indexOf('Ala already has an adventure in the Halloween Cemetery: New Adventure here replaces it.') === 0, other);
    TestRunner.assert(other.indexOf('Cmentarz na Halloween') !== -1 && other.indexOf('zastąpi') !== -1, 'and in Polish');
    TestRunner.assert(StartPage.noteFor('cemetery', 'Ala', 'dungeon').indexOf('replaces it') !== -1, 'a dungeon save too');
  });

  TestRunner.test('the two levels remember their last player apart', () => {
    TestRunner.assert(StartPage.LEVELS.cemetery.nameKey !== StartPage.LEVELS.christmas.nameKey, 'own keys');
  });

  if (typeof require === 'function') {
    var build = require(__dirname + '/../tools/pages/build.js');
    var site = function(level) { return build.SITES.filter(function(s) { return s.level === level; })[0]; };

    TestRunner.test('the Halloween site leaves the village out and the village leaves the cemetery out', () => {
      var hw = site('cemetery').exclude, xm = site('christmas').exclude;
      [['js/proto/xmas-model.js', true, false], ['assets/proto/iso/forest_animals.png', true, false],
       ['assets/proto/card/husky.png', true, false], ['assets/proto/backdrops/village_lake_1.jpg', true, false],
       ['assets/music/cemetery-solveig.mp3', false, true], ['assets/music/christmas-sleighbells.mp3', true, false], ['assets/proto/iso/monsters/ghost.png', false, true],
       ['assets/proto/card/ghost.png', false, true], ['assets/proto/backdrops/cemetery_gate_1.jpg', false, true],
       ['assets/zombie.jpg', false, true], ['assets/proto/monsters/ghost.png', false, true],
       ['assets/proto/monsters/index.json', false, false], ['assets/proto/card/index.json', false, false],
       ['js/proto/cem-world.js', false, false], ['js/proto/start-page.js', false, false],
       ['assets/music/start-theme.mp3', false, false], ['assets/proto/iso/owl3d.png', false, false],
       ['assets/proto/fp/mr_owl.glb', true, true], ['first-person.html', true, true], ['assets/proto/iso/pick-christmas.jpg', true, true]
      ].forEach(function(c) {
        TestRunner.assertEqual(build.excludedBy(hw, c[0]), c[1], 'Halloween: ' + c[0]);
        TestRunner.assertEqual(build.excludedBy(xm, c[0]), c[2], 'village: ' + c[0]);
      });
    });

    TestRunner.test('the two sites keep their own caches and the root leaves the village to its own worker', () => {
      var hw = site('cemetery'), xm = site('christmas');
      TestRunner.assertEqual(hw.dir, '', 'Halloween at the root');
      TestRunner.assertEqual(xm.dir + '/', hw.skip[0], 'the root skips the village folder');
      TestRunner.assert(hw.cachePrefix.indexOf(xm.cachePrefix) !== 0 && xm.cachePrefix.indexOf(hw.cachePrefix) !== 0,
        'neither prefix starts the other, or one site would delete the other\'s cache');
      var fs = require('fs');
      ['icon-192.png', 'icon-512.png', 'apple-touch-icon.png'].forEach(function(f) {
        TestRunner.assert(fs.existsSync(__dirname + '/../tools/pages/' + xm.manifest.icons + '/' + f), 'village icon ' + f);
      });
      TestRunner.assert(fs.existsSync(__dirname + '/../www/' + xm.start) && fs.existsSync(__dirname + '/../www/' + hw.start), 'both start pages');
    });
  }
});
