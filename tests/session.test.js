/**
 * ProtoSession + Music tests
 */

TestRunner.suite('ProtoSession', () => {
  TestRunner.test('view choice persists and rejects unknown views', () => {
    TestRunner.assertEqual(ProtoSession.setView('iso'), true, 'iso accepted');
    TestRunner.assertEqual(ProtoSession.getView(), 'iso', 'iso stored');
    TestRunner.assertEqual(ProtoSession.setView('bogus'), false, 'unknown rejected');
    TestRunner.assertEqual(ProtoSession.getView(), 'iso', 'unchanged after rejection');
    ProtoSession.setView('classic');
  });

  TestRunner.test('pages and launch URLs', () => {
    TestRunner.assertEqual(ProtoSession.pageFor('fp'), 'first-person.html', 'fp page');
    TestRunner.assertEqual(ProtoSession.pageFor('nope'), 'index.html', 'fallback page');
    TestRunner.assertEqual(ProtoSession.launchUrl('iso', 'Zosia Ł', 'continue'),
      'isometric.html?name=Zosia%20%C5%81&action=continue', 'encoded url');
    TestRunner.assertEqual(ProtoSession.launchUrl('classic', 'Bob', 'new'),
      'index.html?name=Bob&action=new', 'classic page, relative to www/ (the view pages set <base href="../">)');
  });

  TestRunner.test('launcherUrl returns to the launch screen with the name', () => {
    TestRunner.assertEqual(ProtoSession.launcherUrl('Zosia Ł'), 'index.html?launcher=1&name=Zosia%20%C5%81', 'with name');
    TestRunner.assertEqual(ProtoSession.launcherUrl(''), 'index.html?launcher=1', 'without name');
    var p = ProtoSession.parseParams('?launcher=1&name=Bob');
    TestRunner.assertEqual(p.launcher, true, 'launcher flag parsed');
    TestRunner.assertEqual(p.name, 'Bob', 'name parsed');
    TestRunner.assert(!ProtoSession.parseParams('?name=Bob').launcher, 'flag absent by default');
  });

  TestRunner.test('parseParams reads name and action', () => {
    var p = ProtoSession.parseParams('?name=Zosia%20%C5%81&action=continue');
    TestRunner.assertEqual(p.name, 'Zosia Ł', 'decoded name');
    TestRunner.assertEqual(p.action, 'continue', 'action');
    var q = ProtoSession.parseParams('?name=Bob&action=whatever');
    TestRunner.assertEqual(q.action, 'new', 'unknown action becomes new');
    TestRunner.assertEqual(ProtoSession.parseParams('').name, '', 'empty query');
    TestRunner.assertEqual(ProtoSession.parseParams('?name=' + encodeURIComponent('x'.repeat(40))).name.length, 20, 'name capped');
  });

  TestRunner.test('startNew, autoSave and restore round-trip', () => {
    Questions.init();
    var fresh = ProtoSession.startNew('Tester');
    TestRunner.assertEqual(fresh.loaded, false, 'new run');
    TestRunner.assertEqual(Player.getName(), 'Tester', 'player created');
    var entrance = Dungeon.getEntranceId();
    var next = Dungeon.getConnectedRooms(entrance)[0].id;
    Player.moveTo(next);
    DungeonMap.exploreRoom(entrance);
    DungeonMap.exploreRoom(next);
    TestRunner.assertEqual(ProtoSession.autoSave(), true, 'saved');
    TestRunner.assert(Save.hasSave('Tester'), 'save exists');

    // Wipe in-memory state, then restore
    ProtoSession.startNew('Someone Else');
    var restored = ProtoSession.restore('Tester');
    TestRunner.assertTruthy(restored, 'restored');
    TestRunner.assertEqual(restored.loaded, true, 'loaded flag');
    TestRunner.assertEqual(Player.getName(), 'Tester', 'name restored');
    TestRunner.assertEqual(Player.getCurrentRoom(), next, 'room restored');
    TestRunner.assert(DungeonMap.isExplored(next), 'explored state restored');
    TestRunner.assertEqual(ProtoSession.restore('Nobody'), null, 'no save returns null');
    Save.deleteSave('Tester');
    Save.deleteSave('Someone Else');
  });

  TestRunner.test('a run in Santa\'s village saves, and comes back only in a view that plays it', () => {
    Questions.init();
    var fresh = ProtoSession.startNewLevel('christmas', 'Snow Tester', 12);
    TestRunner.assertEqual(fresh.level, 'christmas', 'a village run');
    TestRunner.assertEqual(fresh.state, fresh.christmas, 'the flow gets its state');
    TestRunner.assertEqual(ProtoSession.getCemetery(), null, 'and it is no cemetery');
    ProtoSession.autoSave();
    TestRunner.assertEqual(ProtoSession.savedLevel('Snow Tester'), 'christmas', 'the save knows its level');
    TestRunner.assertEqual(Save.loadGame('Snow Tester').christmas.seed, 12, 'and keeps the village');
    TestRunner.assertEqual(ProtoSession.restore('Snow Tester').unsupportedLevel, 'christmas', 'the dungeon views hand it over');
    var back = ProtoSession.restore('Snow Tester', { levels: ['dungeon', 'christmas'] });
    TestRunner.assertEqual(back.loaded + ' ' + back.level + ' ' + back.state.seed, 'true christmas 12', 'restored');
    TestRunner.assertEqual(ProtoSession.playsIn('christmas', 'iso'), true, 'isometric view');
    TestRunner.assertEqual(ProtoSession.playsIn('christmas', 'classic'), false, 'not the classic page');
    TestRunner.assertEqual(ProtoSession.playsIn('dungeon', 'classic'), true, 'the dungeon plays anywhere');
    Save.deleteSave('Snow Tester');
  });

  TestRunner.test('cemetery runs save their level and restore only in views that play it', () => {
    Questions.init();
    var fresh = ProtoSession.startNewCemetery('Grave Tester', 77);
    TestRunner.assertEqual(fresh.level, 'cemetery', 'cemetery run');
    TestRunner.assertEqual(ProtoSession.currentRunLevel(), 'cemetery', 'current level');
    var level = ProtoSession.getCemetery();
    TestRunner.assertEqual(level.seed, 77, 'seeded level');
    CemModel.defeatMonster(level, 'g1');
    var porch = level.tombs[1].porch;
    level.owl = { gx: porch.gx, gy: porch.gy };
    CemModel.updateVisibility(level);
    TestRunner.assertEqual(ProtoSession.autoSave(), true, 'saved');
    TestRunner.assertEqual(ProtoSession.savedLevel('Grave Tester'), 'cemetery', 'save knows its level');
    var raw = Save.loadGame('Grave Tester');
    TestRunner.assertEqual(raw.version, 4, 'save version 4');
    TestRunner.assertEqual(raw.cemetery.seed, 77, 'cemetery state stored');

    ProtoSession.startNew('Someone Else');
    TestRunner.assertEqual(ProtoSession.currentRunLevel(), 'dungeon', 'dungeon run resets the level');
    var refused = ProtoSession.restore('Grave Tester');
    TestRunner.assertEqual(refused.unsupportedLevel, 'cemetery', 'dungeon-only caller is told to hand over');
    TestRunner.assertEqual(refused.loaded, false, 'nothing loaded');

    var restored = ProtoSession.restore('Grave Tester', { levels: ['dungeon', 'cemetery'] });
    TestRunner.assertEqual(restored.loaded, true, 'restored in the iso view');
    TestRunner.assertEqual(restored.level, 'cemetery', 'level restored');
    var L = ProtoSession.getCemetery();
    TestRunner.assertEqual(L.owl.gx + ',' + L.owl.gy, porch.gx + ',' + porch.gy, 'owl position restored');
    TestRunner.assert(L.keyParts[0] && !L.keyParts[1], 'key parts restored');
    TestRunner.assertEqual(Player.getName(), 'Grave Tester', 'player restored');
    TestRunner.assertEqual(ProtoSession.savedLevel('Nobody At All'), null, 'no save, no level');
    Save.deleteSave('Grave Tester');
    Save.deleteSave('Someone Else');
  });

  TestRunner.test('level choice persists and parseParams reads ?level=', () => {
    TestRunner.assertEqual(ProtoSession.setLevel('cemetery'), true, 'set');
    TestRunner.assertEqual(ProtoSession.getLevel(), 'cemetery', 'remembered');
    TestRunner.assertEqual(ProtoSession.setLevel('moon'), false, 'unknown level rejected');
    TestRunner.assertEqual(ProtoSession.getLevel(), 'cemetery', 'still cemetery');
    ProtoSession.setLevel('dungeon');
    TestRunner.assertEqual(ProtoSession.parseParams('?name=A&level=cemetery').level, 'cemetery', 'level param');
    TestRunner.assertEqual(ProtoSession.parseParams('?name=A&level=nope').level, undefined, 'unknown level ignored');
  });

  TestRunner.test('a site locked to one level plays it whatever the query asks', () => {
    TestRunner.assertEqual(ProtoSession.getSiteLevel(), null, 'unlocked by default');
    ProtoSession.setSiteLevel('cemetery');
    TestRunner.assertEqual(ProtoSession.parseParams('?name=A&level=dungeon').level, 'cemetery', 'query level overridden');
    TestRunner.assertEqual(ProtoSession.parseParams('?name=A&action=continue').level, 'cemetery', 'continue without a level');
    TestRunner.assertEqual(ProtoSession.parseParams('').level, 'cemetery', 'empty query');
    ProtoSession.setSiteLevel('moon');
    TestRunner.assertEqual(ProtoSession.getSiteLevel(), null, 'unknown level unlocks');
    TestRunner.assertEqual(ProtoSession.parseParams('?name=A').level, undefined, 'no level once unlocked');
  });

  TestRunner.test('continuing another level\'s save hands the player over instead of playing the dungeon over it', () => {
    Questions.init();
    ProtoSession.startNewCemetery('Two Sites', 5);
    ProtoSession.autoSave();
    // the village's site asks to continue a name whose save is a cemetery run
    ProtoSession.setSiteLevel('christmas');
    var s = ProtoSession.restore('Two Sites', { levels: ['dungeon', 'christmas'] });
    TestRunner.assertEqual(s.unsupportedLevel, 'cemetery', 'the save is not this site\'s level');
    TestRunner.assertEqual(ProtoSession.handOverUrl(s.name, s.unsupportedLevel), 'index.html?launcher=1&name=Two%20Sites', 'back to the start page');
    ProtoSession.setSiteLevel(null);
    TestRunner.assertEqual(ProtoSession.handOverUrl(s.name, s.unsupportedLevel), 'isometric.html?name=Two%20Sites&action=continue&level=cemetery', 'unlocked: on to its own level');
    TestRunner.assertEqual(ProtoSession.savedLevel('Two Sites'), 'cemetery', 'the save is untouched');
    Save.deleteSave('Two Sites');
  });
});

TestRunner.suite('Music Module', () => {
  TestRunner.test('is a no-op without a DOM', () => {
    Music.init();
    TestRunner.assertEqual(Music.play(), false, 'no Audio in node');
    Music.stop();
    Music.setMuted(true);
    TestRunner.assertEqual(Music.isMuted(), true, 'mute flag');
    TestRunner.assertEqual(Music.isPlaying(), false, 'not playing');
    Music.setMuted(false);
  });
});
