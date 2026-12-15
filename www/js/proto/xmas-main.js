/**
 * ProtoXmas
 * Game flow of the Christmas level on the isometric page: walking about
 * Santa's village, helping its characters, picking up hidden presents, the
 * husky's tug on the ice, the two fights (XmasBattles), Santa's door, the HUD
 * and autosave. What there is to do and how far Mr Owl has got is XmasQuest's;
 * iso-main.js hands over to start().
 */

var ProtoXmas = (function() {
  var SAVE_EVERY_MS = 5000;       // at most, and only once he has stood still a moment
  var SETTLED_MS = 800;
  var XMAS_SHARE = 0.45;          // of the quiz questions are about Christmas
  var MISSES_TO_REST = 3;         // wrong answers in a row after which the husky takes a breather
  var AMBUSH_NEAR = 6;            // and this near, Trixie jumps out
  var DOOR_NEAR = 1.6;            // tiles from Santa's doorstep
  var PASSING_SPEED = 2;          // faster than this on the sleigh, he is driving past and nobody stops him
  var BARRED_EVERY_MS = 6000;     // how often the sleigh says why it has stopped
  var WAIT_FOR_HIM_MS = 15000;    // a penguin he has tapped stays put this long for him to walk up
  // Background loops (www/assets/music/): ?music=<name> picks one and is
  // remembered in localStorage; 'none' switches the music off
  var MUSIC_TRACKS = { sleighbells: 'christmas-sleighbells' };
  var MUSIC_DEFAULT = 'sleighbells';
  var MUSIC_KEY = 'mrowl_xmas_music';
  var DUEL_TRACK = 'assets/music/christmas-duel.mp3';   // the candy-cane duel is fought to a sleigh-ride gallop
  var level = null;
  var game = null;
  var scene = null;
  var stick = null;
  var gameInProgress = false;
  var busy = false;               // a card is up
  var steer = { x: 0, y: 0 };
  var saveDirty = false;
  var lastSave = 0;
  var lastMove = 0;
  var mapKey = null;
  var ribbon = null;
  var placeTitle = null;
  var atDoor = false;
  var toSleigh = false;           // he was sent to the sleigh, to get on it
  var barredAt = 0;
  var pawsTold = false;
  var trixieOut = false;

  function toast(en, pl, type) {
    UI.showToast(en + ' ' + pl, type || 'info');
  }

  function fx(name, opts) {
    if (typeof FX !== 'undefined' && FX.play) FX.play(name, opts);
  }

  function loading(show) {
    var el = document.getElementById('iso-loading');
    if (!el) return;
    el.querySelector('.bi-en').textContent = 'On the way to Santa’s village…';
    el.querySelector('.bi-pl').textContent = 'W drodze do wioski Świętego Mikołaja…';
    el.classList.toggle('hidden', !show);
  }

  /**
   * Called by iso-main.js once the shared HUD and modals are mounted
   * @param {Object} session - ProtoSession result; `state` is the XmasModel level
   * @param {Object} opts - { onGame(game) } lets the caller keep the Phaser game
   */
  /**
   * The village loop to play, as a file under assets/music/, or null for none.
   * @param {string} search - location.search
   * @param {string|null} stored - the remembered choice
   */
  function musicTrack(search, stored) {
    var m = /[?&]music=([a-z]+)/.exec(search || '');
    var choice = m ? m[1] : stored;
    if (choice === 'none') return null;
    return 'assets/music/' + (MUSIC_TRACKS[choice] || MUSIC_TRACKS[MUSIC_DEFAULT]) + '.mp3';
  }

  var villageTrack = null;        // what plays while he walks about; null with the music off

  function startMusic() {
    if (typeof Music === 'undefined') return;
    var search = typeof location !== 'undefined' ? location.search : '', stored = null;
    try {
      var m = /[?&]music=([a-z]+)/.exec(search);
      if (m) localStorage.setItem(MUSIC_KEY, m[1]);
      stored = localStorage.getItem(MUSIC_KEY);
    } catch (e) { /* storage blocked */ }
    villageTrack = musicTrack(search, stored);
    if (!villageTrack) return;
    Music.init();
    Music.play(villageTrack);
  }

  /** The duel's own tune, or back to the village's; nothing when the music is off */
  function duelMusic(on) {
    if (typeof Music === 'undefined' || !villageTrack) return;
    Music.play(on ? DUEL_TRACK : villageTrack);
  }

  function start(session, opts) {
    level = session.state;
    loading(true);
    MonsterStage.setTheme('christmas');
    Questions.addQuestions(VOCABULARY_XMAS_QUESTIONS);
    ProtoHud.setName(session.name);
    ProtoHud.setPortrait('assets/proto/iso/owl_xmas_portrait.png');
    ProtoHud.setNote({ en: 'Find the presents and help whoever has a question mark.', pl: 'Szukaj prezentów i pomagaj tym, którzy mają znak zapytania.' });
    if (typeof SFX !== 'undefined' && SFX.warm) SFX.warm();
    startMusic();
    game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: 'iso-canvas',
      backgroundColor: XmasScenes.HAZE,
      banner: false,
      scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.CENTER_BOTH, width: '100%', height: '100%' },
      render: { antialias: true, pixelArt: false, roundPixels: true },
      input: { activePointers: 3 },
      audio: { noAudio: true },
      scene: [XmasScenes.BootScene, XmasScenes.VillageScene]
    });
    game.registry.set('xmasLevel', level);
    game.registry.set('xmasCallbacks', { onReady: onReady, onTileTap: onTileTap, onSteer: onSteer, onFrame: onFrame });
    var el = document.getElementById('cem-stick');
    if (el) {
      el.hidden = false;
      stick = CemStick.mount(el, { onChange: onSteer });
    }
    ProtoHud.onMinimapTap(openMap);
    if (opts && opts.onGame) opts.onGame(game);
    return game;
  }

  function onReady(s) {
    scene = s;
    loading(false);
    gameInProgress = true;
    lastSave = lastMove = Date.now();
    saveDirty = true;
    scene.time.addEvent({ delay: 250, loop: true, callback: tick });
    UI.hideDirectionBar();
    updateHud();
    console.log('ProtoXmas: renderer ' + (game.renderer.type === Phaser.WEBGL ? 'WebGL' : 'Canvas') + ', seed ' + level.seed);
    updateSleigh();
    if (!level.letterRead) readLetter();
    document.addEventListener('keydown', function(e) {
      if (e.code !== 'Space' || e.repeat || busy || !gameInProgress) return;
      if (XmasSleigh.riding(level)) getOff(); else if (XmasSleigh.canBoard(level)) getOn();
    });
  }

  /** A card goes up (or away): the village holds still behind it */
  function setBusy(on) {
    busy = on;
    level.paused = on;
    document.body.classList.toggle('modal-open', on);
    scene.setInputEnabled(!on);
    if (stick) {
      stick.reset();
      stick.setEnabled(!on);
    }
    onSteer(0, 0);
    if (on) {
      level.owl.path = [];
      level.owl.vx = level.owl.vy = 0;
      level.sleigh.path = [];
      level.sleigh.speed = 0;
    }
  }

  function readLetter() {
    setBusy(true);
    XmasCards.letter(SANTA_LETTER, { presents: XmasQuest.CFG.QUOTA, huskies: XmasQuest.CFG.HUSKIES_NEEDED, team: XmasQuest.CFG.HUSKIES }, function() {
      level.letterRead = true;
      saveDirty = true;
      setBusy(false);
    });
  }

  // ---------------------------------------------------------------------------
  // Walking about
  // ---------------------------------------------------------------------------

  /** Screen-space push from the stick, a drag or the keys */
  function onSteer(x, y) {
    steer = CemStick.toGrid(x, y);
  }

  /** One frame of the model; the scene animates him from the velocity returned */
  function onFrame(dt) {
    if (!gameInProgress || busy) return null;
    var r = XmasModel.tickOwl(level, steer, dt);
    if (r.barrier) barred(r.barrier);
    if (r.moved) {
      lastMove = Date.now();
      saveDirty = true;
      var p = XmasQuest.pickUp(level);
      if (p) found(p);
    }
    if (r.tileChanged) {
      scene.onTilesRevealed();
      level.newlySeen.length = 0;
      level.visChanged.length = 0;
      updateRibbon();
      checkAmbush();
      checkDoor();
      checkPaws();
      updateSleigh();
    }
    return r;
  }

  function tick() {
    if (!gameInProgress) return;
    drawMinimap();
    if (busy) return;
    updateRibbon();
    scene.folk.refresh();
    updateSleigh();              // it rolls back a little when a husky joins
    var who = XmasQuest.approached(level);
    if (who && !passingBy(who) && !(XmasSleigh.riding(level) && level.sleigh.speed > PASSING_SPEED)) { meet(who); return; }
    var now = Date.now();
    if (saveDirty && now - lastMove > SETTLED_MS && now - lastSave > SAVE_EVERY_MS) save();
  }

  function save() {
    ProtoSession.autoSave();
    lastSave = Date.now();
    saveDirty = false;
  }

  /** On his way somewhere else after a tap: nobody stops him */
  function passingBy(who) {
    var path = XmasSleigh.riding(level) ? level.sleigh.path : level.owl.path;
    return !!path && path.length > 0 && GridKit.euclid(path[path.length - 1], who) > XmasQuest.CFG.LEAVE;
  }

  /** The character or husky standing on (or drawn over) a tile */
  function someoneAt(gx, gy) {
    return level.villagers.concat(level.lakeHusky).filter(function(v) {
      return !v.helped && (v.gx === gx && v.gy === gy || v.gx === gx + 1 && v.gy === gy + 1);      // a tap on the head lands on the tile behind
    })[0] || null;
  }

  function walkTo(gx, gy) {
    toSleigh = false;
    if (XmasSleigh.riding(level)) {
      onSteer(0, 0);
      if (stick) stick.reset();
      if (!XmasSleigh.goTo(level, gx, gy)) return false;
      scene.showTap(gx, gy);
      return true;
    }
    var path = XmasModel.pathTo(level, { gx: level.owl.gx, gy: level.owl.gy }, { gx: gx, gy: gy });
    if (!path.length) return false;
    onSteer(0, 0);
    if (stick) stick.reset();
    scene.showTap(gx, gy);
    XmasModel.setPath(level, path);
    return true;
  }

  function onTileTap(gx, gy) {
    if (!gameInProgress || busy) return;
    var i = GridKit.inside(level, gx, gy) ? XmasModel.index(level, gx, gy) : -1;
    if (i === -1 || !(level.vis[i] || level.seen[i])) {
      toast('Too much haze to see there.', 'Mgła śnieżna, nic tam nie widać.');
      return;
    }
    var who = someoneAt(gx, gy);
    if (who) { goAndSpeak(who); return; }
    if (tappedSleigh(gx, gy)) { goToSleigh(); return; }
    if (XmasModel.canEnter(level, gx, gy)) walkTo(gx, gy);
  }

  /** Tapped on somebody: he is asked at once when beside them, or walks up to them */
  function goAndSpeak(who) {
    if (XmasQuest.thinking(level, who)) {
      toast('Still thinking it over. Come back in a moment.', 'Jeszcze się zastanawia. Wróć za chwilę.');
      return;
    }
    level.spokeTo = null;
    if (XmasQuest.approached(level) === who) { meet(who); return; }
    // a strolling penguin waits where it is for him to come
    if (who.stroll) { who.stroll.path = []; who.stroll.restMs = Math.max(who.stroll.restMs, WAIT_FOR_HIM_MS); }
    var near = null, bestD = Infinity;
    GridKit.DIRS8.forEach(function(d) {
      var gx = who.gx + d.dx, gy = who.gy + d.dy;
      var away = GridKit.euclid({ gx: gx, gy: gy }, level.owl);
      if (XmasModel.canEnter(level, gx, gy) && away < bestD) { bestD = away; near = { gx: gx, gy: gy }; }
    });
    if (near) walkTo(near.gx, near.gy);
  }

  // ---------------------------------------------------------------------------
  // The sleigh
  // ---------------------------------------------------------------------------

  function getOn() {
    toSleigh = false;
    if (!XmasSleigh.board(level)) return;
    onSteer(0, 0);
    fx('bark');
    fx('sleigh-bells');
    afterMount();
  }

  function getOff() {
    if (!XmasSleigh.leave(level)) return;
    onSteer(0, 0);
    if (stick) stick.reset();
    fx('crunch');
    afterMount();
  }

  function afterMount() {
    saveDirty = true;
    scene.onTilesRevealed();
    updateSleigh();
    updateRibbon();
    checkDoor();
  }

  /** The button in the dock: on when he is beside it, off while he rides */
  function updateSleigh() {
    if (XmasSleigh.riding(level)) ProtoHud.setAction({ id: 'off', en: 'Get off', pl: 'Zejdź z sań', onTap: function() { if (!busy) getOff(); } });
    else if (XmasSleigh.canBoard(level)) {
      if (toSleigh) { getOn(); return; }
      ProtoHud.setAction({ id: 'on', en: 'Ride the sleigh', pl: 'Wsiadaj na sanie', onTap: function() { if (!busy) getOn(); } });
    } else ProtoHud.setAction(null);
  }

  /** The sleigh stands over two or three tiles, and its picture over more */
  function tappedSleigh(gx, gy) {
    if (!XmasSleigh.ready(level) || XmasSleigh.riding(level)) return false;
    var p = XmasSleigh.place(level);
    return [0, 1].some(function(up) { return Math.abs(gx + up - p.x) < 0.9 && Math.abs(gy + up - p.y) < 0.9; });
  }

  function goToSleigh() {
    if (XmasSleigh.canBoard(level)) { getOn(); return; }
    var p = XmasSleigh.place(level);
    if (walkTo(Math.round(p.x), Math.round(p.y))) toSleigh = true;
  }

  /** The team will not go on: say why, now and then */
  function barred(why) {
    var now = Date.now();
    if (now - barredAt < BARRED_EVERY_MS) return;
    barredAt = now;
    if (why === 'ice') toast('The huskies will not pull the sleigh onto the ice. Get off and skate!', 'Psy nie wciągną sań na lód. Zejdź i jedź na łyżwach!');
    else toast('The trees are too close here. Get off and walk!', 'Drzewa rosną tu za gęsto. Zejdź i idź pieszo!');
  }

  /** Where the lane to the lost husky ends, its paw prints begin */
  function checkPaws() {
    var dog = XmasQuest.byId(level, 'lost_husky');
    if (pawsTold || !dog || dog.helped || !dog.trail || GridKit.euclid(level.owl, dog.trail[0]) > 4) return;
    pawsTold = true;
    toast('Paw prints in the snow! A husky went this way.', 'Ślady łap na śniegu! Tędy poszedł pies.');
  }

  /** A swipe or arrow key nudges him one tile (the stick is the main control) */
  function handleDirection(direction) {
    if (!gameInProgress || busy) return;
    var d = { North: [0, -1], East: [1, 0], South: [0, 1], West: [-1, 0] }[direction];
    if (d && XmasSleigh.riding(level)) {
      XmasSleigh.goTo(level, Math.round(level.sleigh.front.x) + 3 * d[0], Math.round(level.sleigh.front.y) + 3 * d[1]);
      return;
    }
    if (d && XmasModel.canEnter(level, level.owl.gx + d[0], level.owl.gy + d[1])) {
      XmasModel.setPath(level, [{ gx: level.owl.gx + d[0], gy: level.owl.gy + d[1] }]);
    }
  }

  /** A hidden present at his feet */
  function found(p) {
    fx('chest');
    if (typeof FX !== 'undefined') FX.haptic('onCorrectAnswer');
    scene.folk.pickUp(p, gained);
    lastSave = 0;
  }

  // ---------------------------------------------------------------------------
  // Helping
  // ---------------------------------------------------------------------------

  /** A character as the shared encounter cards take a monster */
  function personOf(who, request) {
    var def = who.def, stage = { scene: def.scene, variant: (who.gx + who.gy) % 2 ? 0.9 : 0.1 };
    if (who === level.lakeHusky) stage.rest = { clip: 'tug', facing: 'right' };
    return {
      id: def.kind, name: def.name, namePL: def.namePL, description: request.ask, descriptionPL: request.askPL,
      friendly: true, stage: stage, challengeLabel: { en: 'Pull!', pl: 'Ciągnij!' }
    };
  }

  function meet(who) {
    setBusy(true);
    if (typeof FX !== 'undefined') FX.haptic('onEncounter');
    var lake = who === level.lakeHusky;
    var request = lake ? who.def : who.def.requests[who.request];
    var person = personOf(who, request);
    if (who.def.fight) person.yes = FIGHT;
    XmasCards.request(person, {
      help: function() {
        if (lake) tugOfWar(who, person);
        else if (who.def.fight) snowballFight(who, request);
        else challenge(who, person, request);
      },
      later: function() {
        XmasQuest.decline(level, who.id);
        setBusy(false);
      }
    });
  }

  /** A quiz question, some of them about Christmas */
  function drawQuestion(difficulty, boss) {
    return (Math.random() < XMAS_SHARE && Complexity.question(difficulty, false, 'xmas')) || Complexity.question(difficulty, boss);
  }

  function record(id, success) {
    Player.recordQuestion(success);
    if (id && typeof UserProfile !== 'undefined' && UserProfile.recordAttempt) UserProfile.recordAttempt(id, success);
  }

  /** One challenge of the kind this character has; `settle` takes it from there */
  function challenge(who, person, request) {
    var kind = Combat.encounterKind(who.type), difficulty = who.def.difficulty;
    var set = kind === 'matching' ? Complexity.matchingSet(difficulty, 'matching') : null;
    var sentence = kind === 'sentence' ? Complexity.sentence(difficulty) : null;
    if (set) {
      UI.showMatchingModal({ monster: person, set: set }, function(success) {
        UI.hideMatchingModal();
        record(null, success);
        settle(who, request, success, { explanation: set.explanation });
      });
    } else if (sentence) {
      UI.showSentenceModal({ monster: person, question: sentence }, function(success) {
        UI.hideSentenceModal();
        record(sentence.id, success);
        settle(who, request, success, { explanation: sentence.explanation, correctAnswer: Sentences.canonical(sentence), sentence: '___', category: 'sentence' });
      });
    } else {
      var q = drawQuestion(difficulty);
      UI.showQuizModal({ monster: person, question: q }, function(i) {
        var success = Questions.checkAnswer(q, i);
        record(q.id, success);
        UI.playAnswerFx(i, { success: success }).then(function() {
          UI.hideQuizModal();
          settle(who, request, success, { explanation: q.explanation, correctAnswer: q.options[q.correctIndex], sentence: q.sentence, category: q.category });
        });
      });
    }
  }

  var FIGHT = { en: 'Let us fight!', pl: 'Do boju!' };

  /** The elves at the fort: their screen, then the usual thanks or a rest */
  function snowballFight(who, request) {
    XmasBattles.snowballs({
      question: function() { return drawQuestion(who.def.difficulty); },
      record: function(q, right) { record(q.id, right); },
      done: function(won) {
        settle(who, request, won, won ? {} : { message: { en: SNOW_FIGHT.again, pl: SNOW_FIGHT.againPL } });
      },
      leave: function(e) { leaveFight(who.id, e); }
    });
  }

  function leaveFight(id, e) {
    if (id) XmasQuest.decline(level, id);
    setBusy(false);
    updateQuestions();
    if (e) toast('The pictures did not load. Please try again.', 'Obrazki się nie wczytały. Spróbuj jeszcze raz.');
  }

  var REWARD_TITLE = { en: 'You get:', pl: 'Dostajesz:' };
  var REWARD = {
    present: { name: 'A present for Santa', namePL: 'Prezent dla Mikołaja' },
    husky: { name: 'A husky for the sleigh', namePL: 'Husky do zaprzęgu' }
  };

  /** The result card, then the thanks and what they brought */
  function settle(who, request, success, answer) {
    var got = XmasQuest.settle(level, who.id, success);
    var result = {
      success: success,
      message: success ? { en: request.thanks, pl: request.thanksPL }
        : answer.message || { en: 'That was not quite it. Come back in a moment and try again!', pl: 'To nie było całkiem to. Wróć za chwilę i spróbuj jeszcze raz!' },
      explanation: answer.explanation || '',
      correctAnswer: answer.correctAnswer || null,
      sentence: answer.sentence || null,
      category: answer.category || null,
      loot: got ? [REWARD[got.reward]] : [],
      lootTitle: REWARD_TITLE
    };
    save();
    UI.showResultModal(result, function() {
      setBusy(false);
      scene.folk.refresh();
      updateQuestions();
      if (!got) return;
      scene.folk.cheer(who.id);
      if (got.reward === 'present') scene.folk.rise('present_' + who.gx % XmasQuest.CFG.COLOURS, scene.folk.placeOf(who.id), gained);
      else huskyWon();
    });
  }

  /**
   * The husky on the ice: a right answer pulls the present out a notch, a
   * wrong one lets it slip back. How far it is out is kept when they stop.
   */
  function tugOfWar(who, person) {
    var misses = 0;
    var q = drawQuestion(who.def.difficulty);
    UI.showQuizModal({ monster: person, question: q, isDragon: true, dragonStreak: who.pulled }, onAnswer);

    function onAnswer(i) {
      var success = Questions.checkAnswer(q, i);
      record(q.id, success);
      misses = success ? 0 : misses + 1;
      UI.playAnswerFx(i, { success: success }).then(function() {
        var r = XmasQuest.pull(level, success);
        scene.folk.showTug(Math.min(r.pulled, XmasQuest.CFG.PULLS), true);
        if (r.free || misses >= MISSES_TO_REST) { finish(r.free); return; }
        q = drawQuestion(who.def.difficulty);
        UI.updateQuizQuestion(q, r.pulled, onAnswer);
      });
    }

    function finish(free) {
      UI.hideQuizModal();
      if (!free) XmasQuest.settle(level, who.id, false);
      save();
      UI.showResultModal({
        success: free,
        message: free ? { en: who.def.thanks, pl: who.def.thanksPL }
          : { en: 'The husky needs a rest, but it is still holding on. Come back in a moment!', pl: 'Pies musi odpocząć, ale wciąż trzyma. Wróć za chwilę!' },
        loot: free ? [REWARD.present, REWARD.husky] : [],
        lootTitle: REWARD_TITLE
      }, function() {
        setBusy(false);
        updateQuestions();
        if (!free) return;
        scene.folk.freeLake(gained);
        huskyWon();
      });
    }
  }

  function huskyWon() {
    fx('streak');
    fx('bark');
    scene.folk.refresh();
    gained();
    updateSleigh();
    if (level.huskies.length === 1) {
      toast('Your first husky! Your sleigh is waiting by the Christmas tree.', 'Twój pierwszy pies! Sanie czekają przy choince.', 'success');
      return;
    }
    var have = level.huskies.length, need = XmasQuest.CFG.HUSKIES_NEEDED;
    if (have > need) {
      toast('One more husky for the team! The sleigh goes faster still.', 'Jeszcze jeden pies w zaprzęgu! Sanie jadą jeszcze szybciej.', 'success');
      return;
    }
    // counted against what Santa asked for, as in the top bar
    toast('A husky joins your team: ' + have + ' of ' + need + '! The sleigh goes faster now.',
      'Husky dołącza do zaprzęgu: ' + have + ' z ' + need + '! Sanie jadą teraz szybciej.', 'success');
  }

  /** Something more in the top bar; the last of it opens Santa's door */
  function gained() {
    fx('coin');
    updateGoals();
    if (XmasQuest.doorOpens(level) && !level.doorTold) {
      level.doorTold = true;
      toast('You have everything! Santa is waiting for you.', 'Masz już wszystko! Święty Mikołaj czeka na ciebie.', 'success');
    }
  }

  // ---------------------------------------------------------------------------
  // Santa's door
  // ---------------------------------------------------------------------------

  function santaDoor() {
    return level.buildings.filter(function(b) { return b.role === 'santa'; })[0].door;
  }

  /** Once each time he comes to the doorstep */
  function checkDoor() {
    var door = santaDoor();
    var near = XmasQuest.away(level, door) <= DOOR_NEAR;
    if (near === atDoor) return;
    atDoor = near;
    if (!near) return;
    if (XmasQuest.trixieWaits(level)) { meetTrixie(); return; }
    if (XmasQuest.doorOpens(level)) { enterSanta(); return; }
    var m = XmasQuest.missing(level);
    fx('creak', { volume: 0.4 });
    toast('Santa’s door is locked. Still to find: presents ' + m.presents + ', huskies ' + m.huskies + '.',
      'Drzwi Mikołaja są zamknięte. Do znalezienia: prezenty ' + m.presents + ', psy ' + m.huskies + '.');
  }

  /** With everything found, somebody is still in the way */
  function checkAmbush() {
    if (!XmasQuest.trixieWaits(level) || trixieOut || XmasQuest.away(level, santaDoor()) > AMBUSH_NEAR) return;
    trixieOut = true;
    scene.folk.ambush(santaDoor());
    fx('reveal');
    toast('Trixie jumps out in front of Santa’s door!', 'Trixie wyskakuje przed drzwi Mikołaja!');
  }

  function cardOf(def, yes, no) {
    return { id: def.id, name: def.name, namePL: def.namePL, description: def.ask, descriptionPL: def.askPL, stage: { scene: def.scene, variant: 0.1 }, yes: yes, no: no };
  }

  function meetTrixie() {
    setBusy(true);
    if (typeof FX !== 'undefined') FX.haptic('onEncounter');
    XmasCards.request(cardOf(DUEL, { en: 'En garde!', pl: 'Do broni!' }), {
      help: function() {
        duelMusic(true);
        XmasBattles.duel({
          question: function() { return drawQuestion(3, true); },
          record: function(q, right) { record(q.id, right); },
          done: function() {
            duelMusic(false);
            level.trixieBeaten = true;
            scene.folk.standAside();
            save();
            setBusy(false);
            enterSanta();
          },
          leave: function(e) { duelMusic(false); leaveFight(null, e); }
        });
      },
      later: function() { setBusy(false); }
    });
  }

  function enterSanta() {
    setBusy(true);
    fx('door-creak');
    XmasCards.request(cardOf(SANTA, SANTA.bye, false), { help: finish });
  }

  function finish() {
    gameInProgress = false;
    if (typeof Music !== 'undefined') Music.stop(1500);
    level.completed = true;
    ProtoSession.finishRun();
    var s = Player.getGameSummary();
    s.picture = 'assets/proto/iso/victory-christmas.jpg';
    s.victoryMessage = { en: 'The presents are safe, the huskies are home, and Christmas is saved!', pl: 'Prezenty są bezpieczne, psy wróciły do domu, a święta uratowane!' };
    s.rows = [
      { en: 'Presents Found', pl: 'Znalezione prezenty', value: level.presentsFound },
      { en: 'Huskies', pl: 'Psy', value: level.huskies.length },
      { en: 'Characters Helped', pl: 'Pomoc mieszkańcom', value: XmasQuest.helpedCount(level) },
      { en: 'Questions Answered', pl: 'Udzielone odpowiedzi', value: s.questionsCorrect + ' / ' + s.questionsTotal },
      { en: 'Accuracy', pl: 'Dokładność', value: s.accuracy + '%' },
      { en: 'Play Time', pl: 'Czas gry', value: s.playTime }
    ];
    UI.showVictoryScreen(s, function() { location.href = ProtoSession.launcherUrl(Player.getName()); });
  }

  // ---------------------------------------------------------------------------
  // HUD
  // ---------------------------------------------------------------------------

  function updateGoals() {
    var C = XmasQuest.CFG;
    ProtoHud.setGoals([
      { id: 'presents', icon: 'present', title: 'Presents / Prezenty', have: level.presentsFound, want: C.QUOTA },
      { id: 'huskies', icon: 'husky', title: 'Huskies / Psy', have: level.huskies.length, want: C.HUSKIES_NEEDED }
    ]);
  }

  function updateQuestions() {
    var stats = Player.getQuestionStats();
    ProtoHud.updateStats({ questionsCorrect: stats.correct, questionsTotal: stats.total });
  }

  function updateHud() {
    updateGoals();
    updateQuestions();
    drawMinimap();
    updateRibbon();
  }

  var GUIDE = {
    present: { icon: 'present', en: 'Nearest present', pl: 'Najbliższy prezent' },
    gift: { icon: 'present', en: 'Help for a present', pl: 'Pomoc za prezent' },
    husky: { icon: 'husky', en: 'Nearest husky', pl: 'Najbliższy pies' },
    helpHusky: { icon: 'husky', en: 'Help for a husky', pl: 'Pomoc za psa' },
    santa: { icon: 'door', en: 'Santa’s door', pl: 'Drzwi Mikołaja' }
  };

  /** What the needle in the dock points at, and how it is called */
  function guideOf(goal) {
    if (!goal) return null;
    var who = goal.kind === 'santa' || goal.kind === 'present' && goal.id.indexOf('present_') === 0 ? null : XmasQuest.byId(level, goal.id);
    var words = goal.kind === 'santa' ? GUIDE.santa
      : goal.kind === 'present' ? (who ? GUIDE.gift : GUIDE.present)
      : (who && who.def && who.def.kind === 'husky' ? GUIDE.husky : GUIDE.helpHusky);
    return { icon: words.icon, en: words.en, pl: words.pl, dist: goal.dist, angle: XmasQuest.bearing(level, goal) };
  }

  /** The dock: where he is, and which way the nearest thing Santa needs lies */
  function updateRibbon() {
    var place = XmasModel.placeAt(level, level.owl.gx, level.owl.gy);
    if (place !== ribbon) {
      ribbon = place;
      placeTitle = Descriptions.getVillageTitle(place);
    }
    ProtoHud.setGuide({ place: placeTitle, goal: guideOf(XmasQuest.nearestGoal(level)) });
  }

  function drawMinimap() {
    var key = XmasMinimap.stateKey(level);
    if (key === mapKey) return;
    var canvas = ProtoHud.minimapCanvas(360, 200);
    if (!canvas) return;
    XmasMinimap.draw(level, canvas.getContext('2d'));
    mapKey = key;
  }

  function openMap() {
    if (!gameInProgress || busy || OutdoorMap.isOpen()) return;
    setBusy(true);
    OutdoorMap.open({
      level: level,
      background: XmasMinimap.HAZE,
      drawer: XmasMinimap,
      title: { en: 'Map of Santa’s village', pl: 'Mapa wioski Świętego Mikołaja' },
      hint: { en: 'Two fingers zoom. Tap a place you have seen to go there.', pl: 'Przybliżaj dwoma palcami. Dotknij miejsca, które już znasz, by tam pójść.' },
      legend: [
        { dot: 'owl-red', en: 'Mr Owl', pl: 'Pan Sowa' },
        { dot: 'gift', en: 'a present', pl: 'prezent' },
        { dot: 'asks', en: 'a present for help', pl: 'prezent za pomoc' },
        { dot: 'husky', en: 'a husky', pl: 'pies husky' },
        { dot: 'thanked', en: 'already helped', pl: 'już po pomocy' },
        { dot: 'sleigh', en: 'your sleigh', pl: 'twoje sanie' },
        { dot: 'santa', en: 'Santa’s house', pl: 'dom Mikołaja' }
      ],
      canWalk: function(gx, gy) {
        return GridKit.inside(level, gx, gy) && !!level.seen[GridKit.index(level, gx, gy)] && (XmasModel.canEnter(level, gx, gy) || !!someoneAt(gx, gy));
      },
      onWalk: onTileTap,
      onClose: function() { setBusy(false); }
    });
  }

  /** For tests and debugging */
  function teleport(gx, gy) {
    if (XmasSleigh.riding(level)) XmasSleigh.leave(level);
    level.owl = { gx: gx, gy: gy, x: gx, y: gy, path: [] };
    GridKit.updateVisibility(level);
    scene.placeOwl(level.owl, true);
    scene.onTilesRevealed();
    updateSleigh();
    updateHud();
  }

  return {
    start: start,
    musicTrack: musicTrack,
    handleDirection: handleDirection,
    onTileTap: onTileTap,
    setSteer: function(gx, gy) { steer = { x: gx, y: gy }; },
    teleport: teleport,
    openMap: openMap,
    isBusy: function() { return busy; },
    getLevel: function() { return level; },
    getScene: function() { return scene; }
  };
})();
