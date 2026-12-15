/**
 * ProtoXmas tests: what of the village flow runs without Phaser
 */

TestRunner.suite('ProtoXmas', () => {
  TestRunner.test('the village plays its sleigh-bells loop unless the music is switched off', () => {
    TestRunner.assertEqual(ProtoXmas.musicTrack('', null), 'assets/music/christmas-sleighbells.mp3', 'the default');
    TestRunner.assertEqual(ProtoXmas.musicTrack('?name=A&music=none', null), null, 'off by the URL');
    TestRunner.assertEqual(ProtoXmas.musicTrack('', 'none'), null, 'off as remembered');
    TestRunner.assertEqual(ProtoXmas.musicTrack('?music=sleighbells', 'none'), 'assets/music/christmas-sleighbells.mp3', 'the URL wins over the remembered choice');
    TestRunner.assertEqual(ProtoXmas.musicTrack('', 'solveig'), 'assets/music/christmas-sleighbells.mp3', 'a cemetery tune falls back to the village default');
    if (typeof require !== 'function') return;
    const fs = require('fs'), path = require('path');
    TestRunner.assert(fs.existsSync(path.join(__dirname, '..', 'www', ProtoXmas.musicTrack('', null))), 'the file is there');
  });
});
