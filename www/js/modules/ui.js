/**
 * UI Module
 * Handles all DOM manipulation and rendering
 * Displays bilingual content (English and Polish)
 */

const UI = (function() {
  // DOM element references
  let elements = {};

  // Current navigation state for keyboard control
  let currentNavOptions = [];
  let currentNavCallback = null;

  // Get UI labels
  function getLabels() {
    return Descriptions ? Descriptions.getUILabels() : {};
  }

  /**
   * Safely get a label value for a specific language
   * Avoids optional chaining for older WebView compatibility
   * @param {Object} labels - Labels object from getLabels()
   * @param {string} key - Label key (e.g., 'whereToGo')
   * @param {string} lang - Language code ('en' or 'pl')
   * @param {string} fallback - Fallback value if not found
   * @returns {string} Label value or fallback
   */
  // Streak label of the current boss fight ({en, pl} from the monster) or null for the dragon default
  var bossChallengeLabel = null;

  function challengeLabelText(labels, lang) {
    if (bossChallengeLabel && bossChallengeLabel[lang]) return bossChallengeLabel[lang];
    return getLabel(labels, 'dragonChallenge', lang, lang === 'pl' ? 'Wyzwanie Smoka:' : 'Dragon Challenge:');
  }

  function getLabel(labels, key, lang, fallback) {
    if (labels && labels[key] && labels[key][lang]) {
      return labels[key][lang];
    }
    return fallback;
  }

  /**
   * Extract Polish word from vocabulary question prompt
   * @param {string} prompt - Question prompt like 'What does the Polish word "kot" mean?'
   * @returns {string|null} Polish word or null if not found
   */
  function extractPolishWord(prompt) {
    // Match word in quotes: "kot", "czerwony", etc.
    const match = prompt.match(/"([^"]+)"/);
    return match ? match[1] : null;
  }

  /**
   * Check if AudioAdapter is available
   * @returns {boolean} Whether adapter is configured
   */
  function hasAudioAdapter() {
    return typeof AudioAdapter !== 'undefined' && AudioAdapter.hasImplementation();
  }

  // True while a TTS request is in flight; all speak buttons are disabled meanwhile
  let speechInProgress = false;
  let speechLockTimer = null;
  // Safety net: never leave the buttons locked longer than this
  const SPEECH_LOCK_MAX_MS = 25000;

  /**
   * Whether a TTS request is currently in flight
   * @returns {boolean}
   */
  function isSpeechInProgress() {
    return speechInProgress;
  }

  /**
   * Enable/disable every speak button on the page
   * @param {boolean} disabled - Whether buttons should be disabled
   */
  function setSpeakButtonsDisabled(disabled) {
    if (typeof document === 'undefined') return;
    var buttons = document.querySelectorAll('.btn-speak, .btn-speak-answer, .btn-speak-sentence');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].disabled = disabled;
      if (disabled) {
        buttons[i].classList.add('speaking');
      } else {
        buttons[i].classList.remove('speaking');
      }
    }
  }

  /**
   * Lock speak buttons until the given promise settles (or safety timeout)
   * @param {Promise} promise - Speech promise
   */
  function lockSpeakButtonsUntil(promise) {
    speechInProgress = true;
    setSpeakButtonsDisabled(true);
    if (typeof SFX !== 'undefined') SFX.duck(true);

    var released = false;
    function release() {
      if (released) return;
      released = true;
      if (speechLockTimer) {
        clearTimeout(speechLockTimer);
        speechLockTimer = null;
      }
      speechInProgress = false;
      setSpeakButtonsDisabled(false);
      if (typeof SFX !== 'undefined') SFX.duck(false);
    }

    speechLockTimer = setTimeout(release, SPEECH_LOCK_MAX_MS);
    Promise.resolve(promise).then(release, release);
  }

  /**
   * Speak a Polish word using AudioAdapter (with Web Speech API fallback).
   * Ignored while a previous request is still being processed.
   * @param {string} word - Polish word to speak
   * @returns {boolean} Whether the request was accepted
   */
  function speakPolishWord(word) {
    if (!word) return false;
    if (speechInProgress) return false;

    // Use AudioAdapter if available
    if (hasAudioAdapter()) {
      var promise = AudioAdapter.speak(word, {
        language: 'pl-PL',
        rate: 0.9,
        pitch: 1.2,
        volume: 1.0
      });
      lockSpeakButtonsUntil(promise);
      return true;
    }

    // Fallback to direct Web Speech API
    if (!window.speechSynthesis) return false;

    // Cancel any ongoing speech
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = 'pl-PL';
    utterance.rate = 0.9;   // Slightly slower for learning
    utterance.pitch = 1.2;  // Higher pitch sounds more cheerful/positive
    utterance.volume = 1.0;

    // Try to find a Polish voice (prefer female voices which often sound friendlier)
    const voices = window.speechSynthesis.getVoices();
    const polishVoices = voices.filter(v => v.lang.startsWith('pl'));

    if (polishVoices.length > 0) {
      // Prefer voices with names suggesting female (often sound more positive for kids)
      const preferredVoice = polishVoices.find(v =>
        /zosia|paulina|ewa|anna|female/i.test(v.name)
      ) || polishVoices[0];
      utterance.voice = preferredVoice;
    }

    lockSpeakButtonsUntil(new Promise(function(resolve) {
      utterance.onend = resolve;
      utterance.onerror = resolve;
    }));
    window.speechSynthesis.speak(utterance);
    return true;
  }

  // Track whether answer buttons have been disabled (to prevent double-tap)
  let answerSubmitted = false;

  /**
   * Disable all answer buttons in the answers container
   */
  function disableAnswerButtons() {
    answerSubmitted = true;
    if (elements.answersContainer) {
      elements.answersContainer.querySelectorAll('.answer-btn').forEach(function(btn) {
        btn.disabled = true;
      });
    }
  }

  /**
   * Handle keyboard navigation with arrow keys
   * @param {KeyboardEvent} event - Keyboard event
   */
  function handleKeyboardNavigation(event) {
    // Only handle if we have navigation options and callback
    if (!currentNavOptions.length || !currentNavCallback) return;

    // Don't handle if a modal is open or input is focused
    if (elements.quizModal && !elements.quizModal.classList.contains('hidden')) return;
    if (elements.resultModal && !elements.resultModal.classList.contains('hidden')) return;
    if (elements.matchingModal && !elements.matchingModal.classList.contains('hidden')) return;
    if (elements.treasureModal && !elements.treasureModal.classList.contains('hidden')) return;
    if (document.activeElement && document.activeElement.tagName === 'INPUT') return;

    // Map arrow keys to directions
    const keyToDirection = {
      'ArrowUp': 'North',
      'ArrowDown': 'South',
      'ArrowLeft': 'West',
      'ArrowRight': 'East'
    };

    const direction = keyToDirection[event.key];
    if (!direction) return;

    // Find navigation option matching this direction
    const option = currentNavOptions.find(opt =>
      opt.direction && opt.direction.en === direction
    );

    if (option) {
      event.preventDefault();
      currentNavCallback(option.roomId);
    }
  }

  /**
   * Initialize UI elements
   */
  function init() {
    elements = {
      // Screens
      startScreen: document.getElementById('start-screen'),
      gameScreen: document.getElementById('game-screen'),
      victoryScreen: document.getElementById('victory-screen'),

      // Start screen elements
      playerNameInput: document.getElementById('player-name'),
      newGameBtn: document.getElementById('new-game-btn'),
      loadGameBtn: document.getElementById('load-game-btn'),
      savedGamesList: document.getElementById('saved-games-list'),

      // Game screen elements
      roomImage: document.getElementById('room-image'),
      roomDescription: document.getElementById('room-description'),
      navigationPanel: document.getElementById('navigation-panel'),
      statsPanel: document.getElementById('stats-panel'),
      inventoryPanel: document.getElementById('inventory-panel'),
      dungeonMap: document.getElementById('dungeon-map'),

      // Quiz modal elements
      quizModal: document.getElementById('quiz-modal'),
      monsterName: document.getElementById('monster-name'),
      monsterDescription: document.getElementById('monster-description'),
      monsterImage: document.getElementById('monster-image'),
      questionText: document.getElementById('question-text'),
      speakWordBtn: document.getElementById('speak-word-btn'),
      sentenceText: document.getElementById('sentence-text'),
      hintText: document.getElementById('hint-text'),
      answersContainer: document.getElementById('answers-container'),
      dragonProgress: document.getElementById('dragon-progress'),

      // Result modal elements
      resultModal: document.getElementById('result-modal'),
      resultTitle: document.getElementById('result-title'),
      resultMessage: document.getElementById('result-message'),
      resultExplanation: document.getElementById('result-explanation'),
      lootContainer: document.getElementById('loot-container'),
      continueBtn: document.getElementById('continue-btn'),

      // Treasure modal elements
      treasureModal: document.getElementById('treasure-modal'),
      treasureImage: document.getElementById('treasure-image'),
      treasureLootContainer: document.getElementById('treasure-loot-container'),
      treasureContinueBtn: document.getElementById('treasure-continue-btn'),

      // Victory screen elements
      victoryStats: document.getElementById('victory-stats'),
      playAgainBtn: document.getElementById('play-again-btn'),

      // Direction bar
      directionBar: document.getElementById('direction-bar'),

      // Map panel
      mapPanel: document.getElementById('map-panel'),

      // Profile stats elements
      profileStats: document.getElementById('profile-stats'),
      profileRuns: document.getElementById('profile-runs'),
      profileMastered: document.getElementById('profile-mastered'),
      profileSeen: document.getElementById('profile-seen'),
      profileAccuracy: document.getElementById('profile-accuracy'),

      // Matching modal elements
      matchingModal: document.getElementById('matching-modal'),
      matchingMonsterImage: document.getElementById('matching-monster-image'),
      matchingMonsterName: document.getElementById('matching-monster-name'),
      matchingMonsterDescription: document.getElementById('matching-monster-description'),
      matchingInstruction: document.getElementById('matching-instruction'),
      matchingLeft: document.getElementById('matching-left'),
      matchingRight: document.getElementById('matching-right'),

      // Sentence builder modal elements
      sentenceModal: document.getElementById('sentence-modal'),
      sentenceMonsterImage: document.getElementById('sentence-monster-image'),
      sentenceMonsterName: document.getElementById('sentence-monster-name'),
      sentenceMonsterDescription: document.getElementById('sentence-monster-description'),
      sentencePrompt: document.getElementById('sentence-prompt'),
      sentenceSlots: document.getElementById('sentence-slots'),
      sentenceFeedback: document.getElementById('sentence-feedback'),
      sentencePool: document.getElementById('sentence-pool'),
      sentenceClearBtn: document.getElementById('sentence-clear-btn'),
      sentenceConfirmBtn: document.getElementById('sentence-confirm-btn'),

      // Sound toggle
      sfxToggle: document.getElementById('sfx-toggle')
    };

    // Add keyboard navigation listener
    document.addEventListener('keydown', handleKeyboardNavigation);

    // Sound effects mute toggle
    if (elements.sfxToggle) {
      elements.sfxToggle.addEventListener('click', function() {
        if (typeof SFX !== 'undefined') SFX.toggleMuted();
        if (typeof Music !== 'undefined' && typeof SFX !== 'undefined') Music.setMuted(SFX.isMuted());
        setSfxToggleState();
      });
      setSfxToggleState();
    }

    // Map toggle for collapsible map (mobile only)
    if (elements.mapPanel) {
      // Start collapsed on mobile
      if (window.innerWidth <= 768) {
        elements.mapPanel.classList.add('collapsed');
      }
      var mapToggle = elements.mapPanel.querySelector('.map-toggle');
      if (mapToggle) {
        mapToggle.addEventListener('click', function() {
          if (window.innerWidth <= 768) {
            elements.mapPanel.classList.toggle('collapsed');
          }
        });
      }
    }
  }

  /**
   * Reflect the persisted mute state on the sound toggle button
   */
  function setSfxToggleState() {
    if (!elements.sfxToggle) return;
    var muted = typeof SFX !== 'undefined' && SFX.isMuted();
    elements.sfxToggle.innerHTML = muted ? '&#x1f507;' : '&#x1f50a;';
    elements.sfxToggle.setAttribute('aria-pressed', muted ? 'true' : 'false');
  }

  function hasFx() {
    return typeof FX !== 'undefined';
  }

  /**
   * Someone Mr Owl is helping, not fighting (`friendly` on the encounter's
   * monster): they are glad of a right answer and sorry about a wrong one,
   * and neither hurt nor hurt anybody.
   * @returns {Promise} resolves when they are done
   */
  function friendReacts(img, success) {
    if (typeof MonsterStage === 'undefined') return Promise.resolve();
    return MonsterStage.play(img, success ? 'cheer' : 'sad');
  }

  function playSfx(name, opts) {
    if (typeof SFX !== 'undefined') SFX.play(name, opts);
  }

  // Question currently shown in the quiz modal (for answer feedback)
  var currentQuizQuestion = null;

  // Pending timers of the result modal (cleared on re-show)
  var resultTimers = [];

  // Continue button gates (ms). Failure keeps a longer gate so the explanation gets read.
  var RESULT_DELAY_SUCCESS_MS = 4000;
  var RESULT_DELAY_FAILURE_MS = 6000;
  var RESULT_LOOT_DELAY_MS = 1200;

  /**
   * Play the answer feedback sequence (button flash, monster reaction, sounds, haptics)
   * @param {number} index - Tapped answer index
   * @param {Object} result - Result from Combat.submitAnswer
   * @returns {Promise} Resolves when the sequence is done
   */
  function playAnswerFx(index, result) {
    if (!hasFx() || !elements.answersContainer) return Promise.resolve();

    var btn = elements.answersContainer.querySelector('.answer-btn[data-index="' + index + '"]');
    var correctIdx = currentQuizQuestion ? currentQuizQuestion.correctIndex : -1;
    var correctBtn = elements.answersContainer.querySelector('.answer-btn[data-index="' + correctIdx + '"]');
    var img = elements.monsterImage;
    // the painted scene stays put; the character layer is what reacts
    var actor = (typeof MonsterStage !== 'undefined' && MonsterStage.actorFor(img)) || img;
    var monsterId = currentQuizMonsterId;
    var content = elements.quizModal ? elements.quizModal.querySelector('.modal-content') : null;

    if (currentQuizFriendly) {
      FX.play(result.success ? 'correct' : 'wrong');
      FX.haptic(result.success ? 'onCorrectAnswer' : 'onWrongAnswer');
      return FX.answerFeedback(btn, result.success, result.success ? undefined : correctBtn).then(function() {
        return friendReacts(img, result.success);
      });
    }

    if (result.success) {
      FX.play('correct');
      FX.haptic('onCorrectAnswer');
      return FX.answerFeedback(btn, true).then(function() {
        if (typeof MonsterStage !== 'undefined') MonsterStage.play(img, 'hit');
        if (result.dragonDefeated) {
          FX.play('dragon-roar');
          FX.haptic('onDragonDefeated');
          return monsterLeaves(img, actor, monsterId);
        }
        if (result.defeated) {
          FX.play('hit');
          return FX.monsterHit(actor).then(function() {
            FX.play('defeat-monster');
            FX.haptic('onMonsterDefeated');
            return monsterLeaves(img, actor, monsterId);
          });
        }
        // Dragon fight continues
        FX.play('hit');
        return FX.monsterHit(actor);
      });
    }

    FX.play('wrong');
    FX.haptic('onWrongAnswer');
    return FX.answerFeedback(btn, false, correctBtn).then(function() {
      FX.play('attack');
      if (typeof MonsterStage !== 'undefined') {
        // the lunge is the one move allowed out of the frame
        MonsterStage.allowLunge(img, 1000);
        MonsterStage.play(img, 'attack');
      }
      return FX.monsterAttack(actor, content);
    });
  }

  /** The monster leaves the card in its own way (fades, sinks, vanishes, runs) */
  function monsterLeaves(img, actor, id) {
    if (actor !== img && typeof MonsterStage !== 'undefined') {
      var style = MonsterStage.exitStyleFor(id);
      if (style === 'runaway') {
        // turn its back on the player and break into a walk before it goes
        return MonsterStage.play(img, 'leave').then(function() {
          return FX.monsterExit(actor, style);
        });
      }
      return FX.monsterExit(actor, style);
    }
    return FX.monsterDefeat(img);
  }

  var currentQuizMonsterId = null;
  var currentQuizFriendly = false;
  var shownStreak = 0;       // dots filled on the card now

  /**
   * Show a specific screen
   * @param {string} screenName - 'start', 'game', or 'victory'
   */
  function showScreen(screenName) {
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.toggle('on-start', screenName === 'start');
      document.body.classList.toggle('on-game', screenName === 'game' || screenName === 'victory');
    }
    if (elements.startScreen) elements.startScreen.classList.add('hidden');
    if (elements.gameScreen) elements.gameScreen.classList.add('hidden');
    if (elements.victoryScreen) elements.victoryScreen.classList.add('hidden');

    switch (screenName) {
      case 'start':
        if (elements.startScreen) elements.startScreen.classList.remove('hidden');
        break;
      case 'game':
        if (elements.gameScreen) elements.gameScreen.classList.remove('hidden');
        break;
      case 'victory':
        if (elements.victoryScreen) {
          loadDeferredImages(elements.victoryScreen);
          elements.victoryScreen.classList.remove('hidden');
        }
        break;
    }
  }

  /**
   * Render the start screen
   * @param {Array} savedGames - List of saved games
   */
  function renderStartScreen(savedGames) {
    showScreen('start');

    if (elements.savedGamesList) {
      if (savedGames && savedGames.length > 0) {
        elements.savedGamesList.innerHTML = savedGames.map(save => `
          <div class="saved-game-item" data-name="${save.name}">
            <span class="save-name">${save.name}</span>
            <span class="save-info">${save.monstersDefeated} monsters / potworów</span>
            <button class="delete-save-btn bi" data-name="${save.name}"><span class="bi-en">Delete</span><span class="bi-pl">Usuń</span></button>
          </div>
        `).join('');
      } else {
        elements.savedGamesList.innerHTML = '<p class="no-saves bi">'+'<span class="bi-en">No saved games</span><span class="bi-pl">Brak zapisanych gier</span>'+'</p>';
      }
    }

    // Show profile stats if profile exists for current name
    updateProfileStatsDisplay();

    // Listen for name input changes to update profile stats
    if (elements.playerNameInput) {
      elements.playerNameInput.removeEventListener('input', updateProfileStatsDisplay);
      elements.playerNameInput.addEventListener('input', updateProfileStatsDisplay);
    }
  }

  /**
   * Update profile stats display based on current name input
   */
  function updateProfileStatsDisplay() {
    if (!elements.profileStats) return;

    var name = elements.playerNameInput ? elements.playerNameInput.value.trim() : '';

    if (typeof UserProfile === 'undefined' || !name || !UserProfile.hasProfile(name)) {
      elements.profileStats.classList.add('hidden');
      return;
    }

    // Temporarily load profile to get stats (without changing current game state)
    UserProfile.load(name);
    var stats = UserProfile.getMasteryStats();
    UserProfile.reset();

    if (stats.totalSeen === 0 && stats.runsCompleted === 0) {
      elements.profileStats.classList.add('hidden');
      return;
    }

    elements.profileStats.classList.remove('hidden');
    if (elements.profileRuns) elements.profileRuns.textContent = stats.runsCompleted;
    if (elements.profileMastered) elements.profileMastered.textContent = stats.mastered;
    if (elements.profileSeen) elements.profileSeen.textContent = stats.totalSeen;
    if (elements.profileAccuracy) elements.profileAccuracy.textContent = stats.accuracy + '%';
  }

  /**
   * Get entered player name
   * @returns {string} Player name
   */
  function getPlayerName() {
    return elements.playerNameInput ? elements.playerNameInput.value.trim() : '';
  }

  /**
   * Get direction image path based on room exits
   * @param {Object} room - Room data with x, y, and connections
   * @returns {string} Image path
   */
  function getDirectionImage(room) {
    // Only for regular rooms with coordinates
    if (typeof room.x !== 'number' || typeof room.y !== 'number') {
      return 'assets/knight_owl.jpg';
    }

    const directions = [];

    // Check each connection to determine direction
    room.connections.forEach(connId => {
      // Parse connection room coordinates from ID (e.g., "room_3_2")
      const match = connId.match(/room_(\d+)_(\d+)/);
      if (match) {
        const connX = parseInt(match[1], 10);
        const connY = parseInt(match[2], 10);

        if (connY < room.y) directions.push('n');      // North (up)
        else if (connY > room.y) directions.push('s'); // South (down)
        else if (connX > room.x) directions.push('e'); // East (right)
        else if (connX < room.x) directions.push('w'); // West (left)
      }
    });

    // Sort directions in compass order (n, s, e, w) to match file naming
    const compassOrder = { n: 0, s: 1, e: 2, w: 3 };
    directions.sort((a, b) => compassOrder[a] - compassOrder[b]);
    const key = directions.join('_');

    // Available direction images
    const availableImages = ['e_w', 'n_e', 'n_e_w', 'n_s', 'n_s_e', 'n_s_w', 'n_w', 's_e', 's_e_w', 's_w'];

    if (key && availableImages.includes(key)) {
      return `assets/directions/${key}.png`;
    }

    return 'assets/knight_owl.jpg';
  }

  /**
   * Render the current room with bilingual descriptions
   * @param {Object} room - Room data
   */
  function renderRoom(room) {
    if (elements.roomImage) {
      elements.roomImage.src = getDirectionImage(room);
      elements.roomImage.alt = room.imagePrompt || 'Dungeon room';
      elements.roomImage.dataset.prompt = room.imagePrompt || '';
    }

    if (elements.roomDescription) {
      const title = Descriptions ? Descriptions.getRoomTitle(room) : { en: 'Room', pl: 'Komnata' };
      const descEN = room.descriptionEN || room.description || 'A mysterious dungeon room.';

      elements.roomDescription.innerHTML = `
        <h2 class="room-title">
          <span class="title-en">${title.en}</span>
          <span class="title-pl">${title.pl}</span>
        </h2>
        <p class="room-desc">${descEN}</p>
      `;
    }
  }

  /**
   * Render navigation options with bilingual labels
   * @param {Array} options - Navigation options
   * @param {Function} onNavigate - Callback when navigation selected
   */
  function renderNavigation(options, onNavigate) {
    if (!elements.navigationPanel) return;

    // Store for keyboard navigation
    currentNavOptions = options;
    currentNavCallback = onNavigate;

    const labels = getLabels();

    elements.navigationPanel.innerHTML = `
      <h3 class="nav-header">
        <span class="label-en">${getLabel(labels, 'whereToGo', 'en', 'Where to go?')}</span>
        <span class="label-pl">${getLabel(labels, 'whereToGo', 'pl', 'Dokąd iść?')}</span>
      </h3>
      <div class="nav-options">
        ${options.map((opt, i) => `
          <button class="nav-btn ${opt.explored ? 'explored' : 'unexplored'} ${opt.type === 'boss' ? 'boss-btn' : ''}"
                  data-room="${opt.roomId}">
            <span class="nav-en">${opt.labelEN || opt.label}</span>
            <span class="nav-pl">${opt.labelPL || opt.label}</span>
          </button>
        `).join('')}
      </div>
    `;

    elements.navigationPanel.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const roomId = btn.dataset.room;
        if (onNavigate) onNavigate(roomId);
      });
    });

    // Update direction bar on mobile
    renderDirectionBar(options, onNavigate);
  }

  /**
   * Render the fixed direction bar at the bottom of the screen (mobile)
   * @param {Array} options - Navigation options with direction and roomId
   * @param {Function} onNavigate - Callback when direction selected
   */
  function renderDirectionBar(options, onNavigate) {
    if (!elements.directionBar) return;

    // Show the direction bar
    elements.directionBar.classList.remove('hidden');

    var buttons = elements.directionBar.querySelectorAll('.dir-btn');
    buttons.forEach(function(btn) {
      btn.disabled = true;
      btn.className = btn.className.replace(/\s*(explored|boss-btn|unexplored)/g, '');
      btn.onclick = null;
      btn.dataset.room = '';
    });

    options.forEach(function(opt) {
      if (!opt.direction) return;
      var dir = opt.direction.en;
      var btn = elements.directionBar.querySelector('[data-direction="' + dir + '"]');
      if (!btn) return;

      btn.disabled = false;
      btn.dataset.room = opt.roomId;
      if (opt.explored) btn.className += ' explored';
      if (opt.type === 'boss') btn.className += ' boss-btn';
      if (!opt.explored) btn.className += ' unexplored';

      btn.onclick = function() {
        if (onNavigate) onNavigate(opt.roomId);
      };
    });
  }

  /**
   * Hide the direction bar
   */
  function hideDirectionBar() {
    if (elements.directionBar) {
      elements.directionBar.classList.add('hidden');
    }
  }

  /**
   * Render player stats with bilingual labels
   * @param {Object} stats - Player statistics
   */
  function renderStats(stats) {
    if (!elements.statsPanel) return;

    const labels = getLabels();

    elements.statsPanel.innerHTML = `
      <div class="stat">
        <span class="stat-label">
          <span class="label-en">${getLabel(labels, 'monstersDefeated', 'en', 'Monsters Defeated:')}</span>
          <span class="label-pl">${getLabel(labels, 'monstersDefeated', 'pl', 'Pokonane Potwory:')}</span>
        </span>
        <span class="stat-value">${stats.monstersDefeated}</span>
      </div>
      <div class="stat">
        <span class="stat-label">
          <span class="label-en">${getLabel(labels, 'questions', 'en', 'Questions:')}</span>
          <span class="label-pl">${getLabel(labels, 'questions', 'pl', 'Pytania:')}</span>
        </span>
        <span class="stat-value">${stats.questionsCorrect}/${stats.questionsTotal} (${stats.accuracy}%)</span>
      </div>
      <div class="stat">
        <span class="stat-label">
          <span class="label-en">${getLabel(labels, 'treasure', 'en', 'Treasure:')}</span>
          <span class="label-pl">${getLabel(labels, 'treasure', 'pl', 'Skarb:')}</span>
        </span>
        <span class="stat-value">${stats.totalLoot} gold / złota</span>
      </div>
    `;
  }

  /**
   * Render inventory with bilingual labels
   * @param {Array} inventory - Player's items
   */
  function renderInventory(inventory) {
    if (!elements.inventoryPanel) return;

    const labels = getLabels();

    if (inventory.length === 0) {
      elements.inventoryPanel.innerHTML = `
        <h3 class="inventory-header">
          <span class="label-en">${getLabel(labels, 'recentLoot', 'en', 'Recent Loot')}</span>
          <span class="label-pl">${getLabel(labels, 'recentLoot', 'pl', 'Ostatnie Łupy')}</span>
        </h3>
        <p class="empty-inventory">
          <span class="label-en">${getLabel(labels, 'noItems', 'en', 'No items yet')}</span>
          <span class="label-pl">${getLabel(labels, 'noItems', 'pl', 'Brak przedmiotów')}</span>
        </p>
      `;
      return;
    }

    const recentItems = inventory.slice(-5).reverse();
    elements.inventoryPanel.innerHTML = `
      <h3 class="inventory-header">
        <span class="label-en">${getLabel(labels, 'recentLoot', 'en', 'Recent Loot')}</span>
        <span class="label-pl">${getLabel(labels, 'recentLoot', 'pl', 'Ostatnie Łupy')}</span>
      </h3>
      <ul class="inventory-list">
        ${recentItems.map(item => `
          <li class="inventory-item">
            <span class="item-name">
              <span class="name-en">${item.name}</span>
              <span class="name-pl">${item.namePL || item.name}</span>
            </span>
            <span class="item-value">${item.value}g</span>
          </li>
        `).join('')}
      </ul>
      ${inventory.length > 5 ? `
        <p class="more-items">
          <span class="label-en">...and ${inventory.length - 5} more items</span>
          <span class="label-pl">...i jeszcze ${inventory.length - 5} przedmiotów</span>
        </p>
      ` : ''}
    `;
  }

  /**
   * Render the dungeon map
   * @param {string} svgMarkup - SVG markup from DungeonMap.renderSVG()
   */
  function renderMap(svgMarkup) {
    if (!elements.dungeonMap) return;
    const legendHTML = DungeonMap.renderLegendHTML();
    elements.dungeonMap.innerHTML = svgMarkup + legendHTML;
  }

  /**
   * Point the card's Listen button at this question's Polish word. A boss
   * fight asks three questions on the same card (updateQuizQuestion), and
   * without this the button kept reading the first one out.
   * @param {Object} question - the question now on the card
   */
  /** The Polish word a vocabulary question asks about, to be read out; null for any other question */
  function polishWordOf(question) {
    return question && question.category === 'vocabulary' ? extractPolishWord(question.prompt) : null;
  }

  function wireSpeakWord(question) {
    if (!elements.speakWordBtn) return;
    var polishWord = polishWordOf(question);
    if (polishWord) {
      elements.speakWordBtn.classList.remove('hidden');
      elements.speakWordBtn.onclick = function() { speakPolishWord(polishWord); };
    } else {
      elements.speakWordBtn.classList.add('hidden');
      elements.speakWordBtn.onclick = null;
    }
  }

  /**
   * Show quiz modal for monster encounter
   * @param {Object} encounter - Encounter data
   * @param {Function} onAnswer - Callback when answer selected
   */
  function showQuizModal(encounter, onAnswer) {
    if (!elements.quizModal) return;

    const { monster, question, isDragon, dragonStreak } = encounter;
    currentQuizMonsterId = monster ? monster.id : null;
    currentQuizFriendly = !!(monster && monster.friendly);
    shownStreak = dragonStreak || 0;
    elements.quizModal.classList.toggle('friendly', currentQuizFriendly);
    const labels = getLabels();
    currentQuizQuestion = question;

    if (hasFx()) FX.resetMonster(elements.monsterImage);

    if (elements.monsterName) {
      elements.monsterName.innerHTML = `
        <span class="monster-name-en">${monster.name}</span>
        <span class="monster-name-pl">${monster.namePL || monster.name}</span>
      `;
    }

    if (elements.monsterImage) {
      // Use monster-specific image, fallback to placeholder
      // MonsterStage owns the image's loading and its fallbacks; setting an
      // onerror here as well would replace its retry guard
      if (typeof MonsterStage !== 'undefined') MonsterStage.show(elements.monsterImage, monster.id, monster.stage);
      else {
        elements.monsterImage.onerror = function() {
          this.src = 'assets/placeholder.svg';
          this.onerror = null;
        };
        elements.monsterImage.src = `assets/${monster.id}.jpg`;
      }
      elements.monsterImage.alt = monster.name;
    }

    if (elements.monsterDescription) {
      const descEN = monster.description || '';
      const descPL = monster.descriptionPL || '';
      elements.monsterDescription.innerHTML = `
        <span class="desc-en">${descEN}</span>
        <span class="desc-pl">${descPL}</span>
      `;
    }

    if (elements.questionText) {
      elements.questionText.textContent = question.prompt;
    }

    // Show speak button for vocabulary questions
    wireSpeakWord(question);

    // Show sentence for grammar questions (has separate sentence field)
    if (elements.sentenceText) {
      if (question.sentence) {
        elements.sentenceText.textContent = question.sentence;
        elements.sentenceText.classList.remove('hidden');
      } else {
        elements.sentenceText.textContent = '';
        elements.sentenceText.classList.add('hidden');
      }
    }

    if (elements.hintText) {
      elements.hintText.textContent = question.hint || '';
    }

    if (elements.dragonProgress) {
      if (isDragon) {
        bossChallengeLabel = (monster && monster.challengeLabel) || null;
        elements.dragonProgress.classList.remove('hidden');
        elements.dragonProgress.innerHTML = `
          <div class="dragon-streak">
            <span class="streak-label">
              <span class="label-en">${challengeLabelText(labels, 'en')}</span>
              <span class="label-pl">${challengeLabelText(labels, 'pl')}</span>
            </span>
            ${[0, 1, 2].map(i => `
              <span class="streak-dot ${i < dragonStreak ? 'filled' : ''}"></span>
            `).join('')}
          </div>
        `;
      } else {
        elements.dragonProgress.classList.add('hidden');
      }
    }

    if (elements.answersContainer) {
      elements.answersContainer.innerHTML = question.options.map((opt, i) => `
        <div class="answer-row">
          <button class="answer-btn" data-index="${i}">${opt}</button>
          ${question.category !== 'vocabulary' ? '<button class="btn-speak-answer" data-word="' + opt + '" title="Listen">&#x1f50a;</button>' : ''}
        </div>
      `).join('');

      elements.answersContainer.classList.toggle('with-speak', question.category !== 'vocabulary');
      answerSubmitted = false;
      elements.answersContainer.querySelectorAll('.answer-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          if (answerSubmitted) return;
          playSfx('tap');
          disableAnswerButtons();
          const index = parseInt(btn.dataset.index);
          if (onAnswer) onAnswer(index);
        });
      });

      elements.answersContainer.querySelectorAll('.btn-speak-answer').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          speakPolishWord(btn.dataset.word);
        });
      });
      // Freshly rendered buttons must respect an in-flight TTS request
      if (speechInProgress) setSpeakButtonsDisabled(true);
    }

    hideDirectionBar();
    elements.quizModal.classList.remove('hidden');
    playSfx('reveal');
  }

  /**
   * Hide quiz modal
   */
  function hideQuizModal() {
    if (elements.quizModal) {
      elements.quizModal.classList.add('hidden');
    }
    // the fight is over: stop the card's animation, and let the next monster
    // of this kind roll a fresh room
    if (typeof MonsterStage !== 'undefined') MonsterStage.release(elements.monsterImage);
  }

  /**
   * Update quiz modal with new question (for dragon)
   * @param {Object} question - New question
   * @param {number} streak - Current streak
   * @param {Function} onAnswer - Callback
   */
  function updateQuizQuestion(question, streak, onAnswer) {
    const labels = getLabels();
    currentQuizQuestion = question;

    if (hasFx()) FX.resetMonster(elements.monsterImage);

    if (elements.questionText) {
      elements.questionText.textContent = question.prompt;
    }

    // Show sentence for grammar questions (has separate sentence field)
    if (elements.sentenceText) {
      if (question.sentence) {
        elements.sentenceText.textContent = question.sentence;
        elements.sentenceText.classList.remove('hidden');
      } else {
        elements.sentenceText.textContent = '';
        elements.sentenceText.classList.add('hidden');
      }
    }

    if (elements.hintText) {
      elements.hintText.textContent = question.hint || '';
    }

    // the next challenge of a boss fight has its own word to read out
    wireSpeakWord(question);

    if (elements.dragonProgress) {
      elements.dragonProgress.innerHTML = `
        <div class="dragon-streak">
          <span class="streak-label">
            <span class="label-en">${challengeLabelText(labels, 'en')}</span>
            <span class="label-pl">${challengeLabelText(labels, 'pl')}</span>
          </span>
          ${[0, 1, 2].map(i => `
            <span class="streak-dot ${i < streak ? 'filled' : ''}"></span>
          `).join('')}
        </div>
      `;
      var gained = streak > shownStreak;        // the tug on the ice can also slip back
      shownStreak = streak;
      if (hasFx() && streak > 0 && gained) {
        var dots = elements.dragonProgress.querySelectorAll('.streak-dot');
        FX.streakPulse(dots[streak - 1]);
        playSfx('streak');
        var taunt = MonsterStage && MonsterStage.actorFor(elements.monsterImage);
        if (taunt && !currentQuizFriendly) FX.animateClass(taunt, 'fx-taunt', 700);
      }
    }

    if (hasFx() && elements.quizModal) {
      FX.animate(elements.quizModal.querySelector('.question-section'), 'fx-question-swap', 500);
      FX.animate(elements.answersContainer, 'fx-question-swap', 500);
    }

    if (elements.answersContainer) {
      elements.answersContainer.innerHTML = question.options.map((opt, i) => `
        <div class="answer-row">
          <button class="answer-btn" data-index="${i}">${opt}</button>
          ${question.category !== 'vocabulary' ? '<button class="btn-speak-answer" data-word="' + opt + '" title="Listen">&#x1f50a;</button>' : ''}
        </div>
      `).join('');

      elements.answersContainer.classList.toggle('with-speak', question.category !== 'vocabulary');
      answerSubmitted = false;
      elements.answersContainer.querySelectorAll('.answer-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          if (answerSubmitted) return;
          playSfx('tap');
          disableAnswerButtons();
          const index = parseInt(btn.dataset.index);
          if (onAnswer) onAnswer(index);
        });
      });

      elements.answersContainer.querySelectorAll('.btn-speak-answer').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          speakPolishWord(btn.dataset.word);
        });
      });
      // Freshly rendered buttons must respect an in-flight TTS request
      if (speechInProgress) setSpeakButtonsDisabled(true);
    }
  }

  /**
   * Show result modal after answering with bilingual content
   * @param {Object} result - Result data
   * @param {Function} onContinue - Callback when continue clicked
   */
  function showResultModal(result, onContinue) {
    if (!elements.resultModal) return;

    const labels = getLabels();

    // Cancel timers from a previous result modal
    resultTimers.forEach(function(t) { clearTimeout(t); });
    resultTimers = [];

    if (elements.resultTitle) {
      if (result.dragonDefeated) {
        elements.resultTitle.innerHTML = `
          <span class="title-en">${getLabel(labels, 'victory', 'en', 'VICTORY!')}</span>
          <span class="title-pl">${getLabel(labels, 'victory', 'pl', 'ZWYCIĘSTWO!')}</span>
        `;
        elements.resultTitle.className = 'result-title victory';
      } else if (result.success) {
        elements.resultTitle.innerHTML = `
          <span class="title-en">${getLabel(labels, 'correct', 'en', 'Correct!')}</span>
          <span class="title-pl">${getLabel(labels, 'correct', 'pl', 'Poprawnie!')}</span>
        `;
        elements.resultTitle.className = 'result-title success';
      } else {
        elements.resultTitle.innerHTML = `
          <span class="title-en">${getLabel(labels, 'notQuiteRight', 'en', 'Not quite...')}</span>
          <span class="title-pl">${getLabel(labels, 'notQuiteRight', 'pl', 'Nie całkiem...')}</span>
        `;
        elements.resultTitle.className = 'result-title failure';
      }
    }

    if (elements.resultMessage) {
      const msgEN = (result.message && result.message.en) || result.message || '';
      const msgPL = (result.message && result.message.pl) || result.message || '';

      elements.resultMessage.innerHTML = `
        <span class="msg-en">${msgEN}</span>
        <span class="msg-pl">${msgPL}</span>
      `;
    }

    if (elements.resultExplanation) {
      let explanationHTML = result.explanation || '';

      if (!result.success && result.correctAnswer) {
        const correctLabelEN = getLabel(labels, 'correctAnswer', 'en', 'The correct answer was:');
        const correctLabelPL = getLabel(labels, 'correctAnswer', 'pl', 'Poprawna odpowiedź to:');
        explanationHTML = `
          <span class="explanation-text">${result.explanation || ''}</span>
          <span class="correct-answer">
            <span class="label-en">${correctLabelEN} ${result.correctAnswer}</span>
            <span class="label-pl">${correctLabelPL} ${result.correctAnswer}</span>
          </span>
        `;
      }

      // Add sentence listen button for grammar questions on success
      if (result.success && result.sentence && result.correctAnswer) {
        var fullSentence = result.sentence.replace('___', result.correctAnswer);
        explanationHTML += `
          <div class="sentence-listen">
            <span class="full-sentence">${fullSentence}</span>
            <button class="btn-speak-sentence" title="Listen">&#x1f50a;</button>
          </div>
        `;
      }

      elements.resultExplanation.innerHTML = explanationHTML;

      // Attach sentence speak handler
      var speakSentenceBtn = elements.resultExplanation.querySelector('.btn-speak-sentence');
      if (speakSentenceBtn) {
        speakSentenceBtn.addEventListener('click', function() {
          var sentence = speakSentenceBtn.closest('.sentence-listen').querySelector('.full-sentence').textContent;
          // Strip English hints in parentheses and arrows for TTS
          sentence = sentence.replace(/\s*\([^)]*\)/g, '').replace(/→/g, '').replace(/\s+/g, ' ').trim();
          speakPolishWord(sentence);
        });
        if (speechInProgress) setSpeakButtonsDisabled(true);
      }
    }

    // Hide loot initially - it is laid out (invisible) right away and revealed later
    if (elements.lootContainer) {
      elements.lootContainer.classList.add('hidden');
      elements.lootContainer.classList.remove('loot-pending');
    }

    if (elements.continueBtn) {
      elements.continueBtn.innerHTML = `
        <span class="btn-en">${getLabel(labels, 'continue', 'en', 'Continue')}</span>
        <span class="btn-pl">${getLabel(labels, 'continue', 'pl', 'Kontynuuj')}</span>
      `;

      // Reset button state and restart animation
      elements.continueBtn.classList.remove('btn-progress', 'ready');
      elements.continueBtn.disabled = true;
      elements.continueBtn.onclick = null;

      // Single source of truth for the gate: JS timer and CSS progress bar share it
      var gateMs = result.success ? RESULT_DELAY_SUCCESS_MS : RESULT_DELAY_FAILURE_MS;
      elements.continueBtn.style.setProperty('--continue-delay', gateMs + 'ms');

      // Force reflow to restart CSS animation
      void elements.continueBtn.offsetWidth;

      // Start progress animation
      elements.continueBtn.classList.add('btn-progress');

      // Enable button once the gate elapses
      resultTimers.push(setTimeout(() => {
        elements.continueBtn.classList.add('ready');
        elements.continueBtn.disabled = false;
        elements.continueBtn.onclick = () => {
          hideResultModal();
          if (onContinue) onContinue(result);
        };
      }, gateMs));

      // Reveal loot shortly after the modal opens
      if (elements.lootContainer && result.loot && result.loot.length > 0) {
        // Render now but keep it invisible, so the panel has its final size
        // from the first frame and does not jump when the loot appears
        elements.lootContainer.innerHTML = `
            <h4>
              <span class="label-en">${(result.lootTitle && result.lootTitle.en) || getLabel(labels, 'lootObtained', 'en', 'Loot obtained:')}</span>
              <span class="label-pl">${(result.lootTitle && result.lootTitle.pl) || getLabel(labels, 'lootObtained', 'pl', 'Zdobyte łupy:')}</span>
            </h4>
            <ul class="loot-list">
              ${result.loot.map(item => `
                <li>
                  <span class="loot-pl loot-primary">${item.namePL || item.name}</span>
                  <span class="loot-en loot-secondary">${item.name}</span>
                  ${item.value === undefined ? '' : `<span class="loot-value">(${item.value}g)</span>`}
                </li>
              `).join('')}
            </ul>
          `;
        elements.lootContainer.classList.add('loot-pending');
        elements.lootContainer.classList.remove('hidden');
        resultTimers.push(setTimeout(() => {
          elements.lootContainer.classList.remove('loot-pending');
          if (hasFx()) {
            FX.lootReveal(elements.lootContainer);
            for (var i = 0; i < Math.min(result.loot.length, 4); i++) {
              FX.play('coin', { delay: i * 0.12 });
            }
          }
        }, RESULT_LOOT_DELAY_MS));
      }
    }

    hideDirectionBar();
    elements.resultModal.classList.remove('hidden');

    if (result.dragonDefeated) {
      playSfx('victory');
    } else if (result.success) {
      playSfx('reveal');
    } else {
      playSfx('defeat-sting');
      if (hasFx()) FX.defeatShake(elements.resultModal.querySelector('.modal-content'));
    }

    // Read the correct answer (or the completed sentence) aloud once the
    // result sound has played, so the learner hears the Polish either way
    var toSpeak = textToSpeakForResult(result);
    if (toSpeak) {
      resultTimers.push(setTimeout(function() { speakPolishWord(toSpeak); }, result.success ? 700 : 1200));
    }
  }

  /**
   * Polish text worth reading aloud for a quiz result
   * @param {Object} result - Combat result
   * @returns {string|null}
   */
  function textToSpeakForResult(result) {
    if (!result || !result.correctAnswer) return null;
    if (result.sentence) {
      return result.sentence.replace('___', result.correctAnswer)
        .replace(/\s*\([^)]*\)/g, '').replace(/→/g, '').replace(/\s+/g, ' ').trim();
    }
    // Plain vocabulary asks for the English meaning of a Polish word: read that word,
    // not the English answer. Reverse vocabulary and grammar answers are Polish already.
    if (result.category === 'vocabulary') {
      var prompt = currentQuizQuestion ? currentQuizQuestion.prompt : '';
      return extractPolishWord(prompt) || null;
    }
    return result.correctAnswer;
  }

  /**
   * Hide result modal
   */
  function hideResultModal() {
    if (elements.resultModal) {
      elements.resultModal.classList.add('hidden');
    }
  }

  /**
   * Show treasure modal when entering a treasure room
   * @param {Array} loot - Array of treasure items
   * @param {Function} onCollect - Callback when treasure is collected
   */
  /**
   * Load the pictures a screen keeps in data-src. The treasure and victory
   * paintings sit in hidden markup from the start; with a plain src they were
   * fetched and decoded at boot, 1.6 MB before the first step was taken.
   * @param {Element} root - the screen or modal about to be shown
   */
  function loadDeferredImages(root) {
    if (!root || !root.querySelectorAll) return;
    var imgs = root.querySelectorAll('img[data-src]');
    for (var i = 0; i < imgs.length; i++) {
      if (!imgs[i].getAttribute('src')) imgs[i].setAttribute('src', imgs[i].getAttribute('data-src'));
    }
  }

  function showTreasureModal(loot, onCollect) {
    if (!elements.treasureModal) return;
    loadDeferredImages(elements.treasureModal);

    const labels = getLabels();

    // Render the treasure items
    if (elements.treasureLootContainer) {
      elements.treasureLootContainer.innerHTML = `
        <h4>
          <span class="label-en">${getLabel(labels, 'treasure', 'en', 'Treasure:')}</span>
          <span class="label-pl">${getLabel(labels, 'treasure', 'pl', 'Skarb:')}</span>
        </h4>
        <ul class="loot-list">
          ${loot.map(item => `
            <li>
              <span class="loot-pl loot-primary">${item.namePL || item.name}</span>
              <span class="loot-en loot-secondary">${item.name}</span>
              <span class="loot-value">(${item.value}g)</span>
            </li>
          `).join('')}
        </ul>
      `;
    }

    // Bind continue button
    if (elements.treasureContinueBtn) {
      elements.treasureContinueBtn.onclick = () => {
        playSfx('coins');
        if (hasFx()) FX.haptic('onSelection');
        hideTreasureModal();
        if (onCollect) onCollect(loot);
      };
    }

    elements.treasureModal.classList.remove('hidden');
    playSfx('reveal');

    if (hasFx()) {
      FX.animate(elements.treasureImage, 'fx-treasure-pop', 700);
      setTimeout(function() {
        FX.lootReveal(elements.treasureLootContainer);
        for (var i = 0; i < Math.min(loot.length, 4); i++) {
          FX.play('coin', { delay: i * 0.12 });
        }
      }, 300);
    }
  }

  /**
   * Hide treasure modal
   */
  function hideTreasureModal() {
    if (elements.treasureModal) {
      elements.treasureModal.classList.add('hidden');
    }
  }

  /**
   * Show victory screen with bilingual content
   * @param {Object} summary - Game summary
   * @param {Function} onPlayAgain - Callback for play again
   */
  function showVictoryScreen(summary, onPlayAgain) {
    summary = summary || {};
    // a level may end on a picture of its own
    const picture = summary.picture && document.querySelector('#victory-screen .victory-image');
    if (picture) picture.setAttribute('data-src', summary.picture);
    showScreen('victory');

    const labels = getLabels();

    // what this level counts; the fighting levels count monsters and gold
    const rows = summary.rows || [
      { en: 'Monsters Defeated', pl: 'Pokonane Potwory', value: summary.monstersDefeated },
      { en: 'Questions Answered', pl: 'Udzielone Odpowiedzi', value: `${summary.questionsCorrect} / ${summary.questionsTotal}` },
      { en: 'Accuracy', pl: 'Dokładność', value: `${summary.accuracy}%` },
      { en: 'Total Treasure', pl: 'Całkowity Skarb', value: `${summary.totalLoot} gold / złota` },
      { en: 'Items Collected', pl: 'Zebrane Przedmioty', value: summary.itemsCollected },
      { en: 'Play Time', pl: 'Czas Gry', value: summary.playTime }
    ];

    if (elements.victoryStats) {
      elements.victoryStats.innerHTML = `
        <h2 class="congrats-header">
          <span class="header-en">Congratulations, ${summary.name}!</span>
          <span class="header-pl">Gratulacje, ${summary.name}!</span>
        </h2>
        <p class="victory-message">
          <span class="msg-en">${(summary.victoryMessage && summary.victoryMessage.en) || 'Mr Owl has defeated the dragon and saved the dungeon!'}</span>
          <span class="msg-pl">${(summary.victoryMessage && summary.victoryMessage.pl) || 'Pan Sowa pokonał smoka i uratował loch!'}</span>
        </p>

        <div class="final-stats">
          ${rows.map(r => `
          <div class="final-stat">
            <span class="final-stat-label">
              <span class="label-en">${r.en}</span>
              <span class="label-pl">${r.pl}</span>
            </span>
            <span class="final-stat-value">${r.value}</span>
          </div>`).join('')}
        </div>
      `;
    }

    if (elements.playAgainBtn) {
      elements.playAgainBtn.innerHTML = `
        <span class="btn-en">${getLabel(labels, 'playAgain', 'en', 'Play Again')}</span>
        <span class="btn-pl">${getLabel(labels, 'playAgain', 'pl', 'Zagraj Ponownie')}</span>
      `;
      elements.playAgainBtn.onclick = onPlayAgain;
    }

    if (hasFx()) {
      FX.play('victory');
      FX.haptic('onDragonDefeated');
      FX.victoryCelebration(elements.victoryScreen);
    }
  }

  /**
   * Show a message toast
   * @param {string} message - Message to show
   * @param {string} type - 'info', 'success', or 'error'
   */
  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;

    document.body.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('fade-out');
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  // ---- Matching Modal ----

  /**
   * Show matching modal for a matching encounter
   * @param {Object} encounter - { monster, set }
   * @param {Function} onComplete - Callback with (success) when matching ends
   */
  function showMatchingModal(encounter, onComplete) {
    var monster = encounter.monster;
    var set = encounter.set;

    if (!elements.matchingModal || !set) return;

    // Set monster info
    if (elements.matchingMonsterImage) {
      if (hasFx()) FX.resetMonster(elements.matchingMonsterImage);
      if (typeof MonsterStage !== 'undefined' && monster.id) MonsterStage.show(elements.matchingMonsterImage, monster.id, monster.stage);
      else {
        elements.matchingMonsterImage.onerror = function() {
          elements.matchingMonsterImage.onerror = null;
          elements.matchingMonsterImage.src = 'assets/placeholder.svg';
        };
        elements.matchingMonsterImage.src = (monster.id ? 'assets/' + monster.id + '.jpg' : 'assets/placeholder.svg');
      }
    }
    if (elements.matchingMonsterName) {
      elements.matchingMonsterName.innerHTML =
        '<span class="label-en">' + (monster.name || 'Monster') + '</span>' +
        '<span class="label-pl">' + (monster.namePL || monster.name || 'Potwór') + '</span>';
    }
    if (elements.matchingMonsterDescription) {
      elements.matchingMonsterDescription.innerHTML =
        '<span class="desc-en">' + (monster.description || '') + '</span>' +
        '<span class="desc-pl">' + (monster.descriptionPL || '') + '</span>';
    }

    // Initialize matching session
    if (typeof Matching !== 'undefined') {
      Matching.startMatching(set);
    }

    elements.matchingModal.classList.toggle('friendly', !!monster.friendly);
    renderMatchingColumns(onComplete, !!monster.friendly);

    hideDirectionBar();
    elements.matchingModal.classList.remove('hidden');
    playSfx('reveal');
  }

  /**
   * Render the matching columns with current state
   * @param {Function} onComplete - Callback when matching ends
   * @param {boolean} friendly - they are being helped, not fought
   */
  function renderMatchingColumns(onComplete, friendly) {
    if (!elements.matchingLeft || !elements.matchingRight) return;
    if (typeof Matching === 'undefined') return;

    function renderColumns() {
      var display = Matching.getDisplayItems();

      elements.matchingLeft.innerHTML = display.leftItems.map(function(item) {
        var classes = 'matching-item';
        if (item.matched) classes += ' matched';
        return '<button class="' + classes + '" data-side="left" data-pair-index="' + item.pairIndex + '"' +
          (item.matched ? ' disabled' : '') + '>' + item.text + '</button>';
      }).join('');

      elements.matchingRight.innerHTML = display.rightItems.map(function(item) {
        var classes = 'matching-item';
        if (item.matched) classes += ' matched';
        return '<button class="' + classes + '" data-side="right" data-pair-index="' + item.pairIndex + '"' +
          (item.matched ? ' disabled' : '') + '>' + item.text + '</button>';
      }).join('');

      // Add click handlers to non-matched items
      var activeItems = elements.matchingModal.querySelectorAll('.matching-item:not(.matched)');
      activeItems.forEach(function(btn) {
        btn.addEventListener('click', function() {
          var side = btn.dataset.side;
          var pairIndex = parseInt(btn.dataset.pairIndex);
          handleMatchingClick(side, pairIndex);
        });
      });
    }

    function handleMatchingClick(side, pairIndex) {
      var result = Matching.selectItem(side, pairIndex);

      if (result.type === 'selected') {
        playSfx('tap');
        if (hasFx()) FX.haptic('onSelection');
        // Highlight selected item, clear others
        var allActive = elements.matchingModal.querySelectorAll('.matching-item:not(.matched)');
        allActive.forEach(function(btn) { btn.classList.remove('selected'); });
        // Find and highlight the clicked button
        var clicked = elements.matchingModal.querySelector(
          '.matching-item[data-side="' + side + '"][data-pair-index="' + pairIndex + '"]'
        );
        if (clicked) clicked.classList.add('selected');

      } else if (result.type === 'match') {
        playSfx('correct', { volume: 0.6 });
        // Correct match — animate matched pair
        var matchedButtons = elements.matchingModal.querySelectorAll(
          '[data-pair-index="' + result.pairIndex + '"]'
        );
        matchedButtons.forEach(function(btn) {
          btn.classList.remove('selected');
          btn.classList.add('matched');
          btn.disabled = true;
        });

        // Clear any remaining selection highlights
        var allActive = elements.matchingModal.querySelectorAll('.matching-item:not(.matched)');
        allActive.forEach(function(btn) { btn.classList.remove('selected'); });

      } else if (result.type === 'complete') {
        // All matched — animate last pair then complete
        var lastPair = elements.matchingModal.querySelectorAll(
          '.matching-item:not(.matched)'
        );
        lastPair.forEach(function(btn) {
          btn.classList.remove('selected');
          btn.classList.add('matched');
          btn.disabled = true;
        });

        playSfx(friendly ? 'correct' : 'defeat-monster');
        if (hasFx()) FX.haptic(friendly ? 'onCorrectAnswer' : 'onMonsterDefeated');
        var defeatFx = friendly ? friendReacts(elements.matchingMonsterImage, true)
          : (hasFx() ? FX.monsterDefeat(elements.matchingMonsterImage) : Promise.resolve());
        var minDelay = new Promise(function(resolve) { setTimeout(resolve, 400); });
        Promise.all([defeatFx, minDelay]).then(function() {
          if (onComplete) onComplete(true);
        });

      } else if (result.type === 'mismatch') {
        // Wrong match — flash red and fail
        var allBtns = elements.matchingModal.querySelectorAll('.matching-item:not(.matched)');
        allBtns.forEach(function(btn) {
          btn.classList.remove('selected');
          var idx = parseInt(btn.dataset.pairIndex);
          var btnSide = btn.dataset.side;
          if ((btnSide === 'left' && idx === result.leftPairIndex) ||
              (btnSide === 'right' && idx === result.rightPairIndex)) {
            btn.classList.add('wrong');
          }
        });

        playSfx('wrong');
        if (hasFx()) FX.haptic('onWrongAnswer');
        // the character lunges, not the room, and is let out of the frame
        // for it, as on the quiz card
        var matchImg = elements.matchingMonsterImage;
        var lunger = (typeof MonsterStage !== 'undefined' && MonsterStage.actorFor(matchImg)) || matchImg;
        if (!friendly && typeof MonsterStage !== 'undefined') {
          MonsterStage.allowLunge(matchImg, 1000);
          MonsterStage.play(matchImg, 'attack');
        }
        var attackFx = friendly ? friendReacts(matchImg, false) : (hasFx()
          ? FX.monsterAttack(lunger, elements.matchingModal.querySelector('.modal-content'))
          : Promise.resolve());
        var minWrongDelay = new Promise(function(resolve) { setTimeout(resolve, 800); });
        Promise.all([attackFx, minWrongDelay]).then(function() {
          if (onComplete) onComplete(false);
        });
      }
    }

    renderColumns();
  }

  /**
   * Hide matching modal
   */
  function hideMatchingModal() {
    if (elements.matchingModal) {
      elements.matchingModal.classList.add('hidden');
    }
    if (typeof MonsterStage !== 'undefined') MonsterStage.release(elements.matchingMonsterImage);
  }

  // ---- Sentence Builder Modal ----

  // A press that moves farther than this is a drag, anything shorter a tap
  var SENTENCE_DRAG_PX = 6;
  // How long the marked tiles stay up before the monster strikes on a final miss
  var SENTENCE_WRONG_HOLD_MS = 1400;
  var sentenceSession = null;   // { onComplete, friendly, busy, drag, suppressClickUntil }

  function escapeTileText(text) {
    return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /**
   * Show the sentence builder for an encounter
   * @param {Object} encounter - { monster, question } (question from Sentences.getSentence)
   * @param {Function} onComplete - Called with (success, verdict) once the sentence is judged for good
   */
  function showSentenceModal(encounter, onComplete) {
    var monster = encounter.monster;
    var q = encounter.question;
    if (!elements.sentenceModal || !q || typeof Sentences === 'undefined') return;

    var img = elements.sentenceMonsterImage;
    if (img) {
      if (hasFx()) FX.resetMonster(img);
      if (typeof MonsterStage !== 'undefined' && monster.id) MonsterStage.show(img, monster.id, monster.stage);
      else {
        img.onerror = function() {
          img.onerror = null;
          img.src = 'assets/placeholder.svg';
        };
        img.src = (monster.id ? 'assets/' + monster.id + '.jpg' : 'assets/placeholder.svg');
      }
    }
    if (elements.sentenceMonsterName) {
      elements.sentenceMonsterName.innerHTML =
        '<span class="label-en">' + (monster.name || 'Monster') + '</span>' +
        '<span class="label-pl">' + (monster.namePL || monster.name || 'Potwór') + '</span>';
    }
    if (elements.sentenceMonsterDescription) {
      elements.sentenceMonsterDescription.innerHTML =
        '<span class="desc-en">' + (monster.description || '') + '</span>' +
        '<span class="desc-pl">' + (monster.descriptionPL || '') + '</span>';
    }
    if (elements.sentencePrompt) elements.sentencePrompt.textContent = q.prompt;

    Sentences.start(q);
    sentenceSession = { onComplete: onComplete, friendly: !!monster.friendly, busy: false, drag: null, suppressClickUntil: 0 };
    elements.sentenceModal.classList.toggle('friendly', sentenceSession.friendly);
    wireSentenceModal();
    if (elements.sentenceSlots) elements.sentenceSlots.classList.remove('correct', 'nudge');
    setSentenceFeedback(null);
    renderSentence();

    hideDirectionBar();
    elements.sentenceModal.classList.remove('hidden');
    playSfx('reveal');
  }

  /** Draw the sentence strip and the word pool from the Sentences state */
  function renderSentence() {
    if (!elements.sentenceSlots || !elements.sentencePool || typeof Sentences === 'undefined') return;
    var st = Sentences.getState();
    var words = {};
    st.tiles.forEach(function(t) { words[t.id] = t.word; });
    var locked = st.finished || !sentenceSession || sentenceSession.busy;
    var gapAt = {};
    st.gaps.forEach(function(i) { gapAt[i] = true; });
    var gapHtml = '<span class="sentence-gap" aria-label="missing word"></span>';

    var html = '';
    if (st.placed.length === 0) {
      html = '<span class="sentence-placeholder">' +
        '<span class="label-en">Tap or drag the words here</span>' +
        '<span class="label-pl">Stuknij lub przeciągnij słowa tutaj</span></span>';
    } else {
      st.placed.forEach(function(id, i) {
        if (gapAt[i]) html += gapHtml;
        var cls = 'sentence-tile' + (i === 0 ? ' first' : '') + (st.marks[id] ? ' mark-' + st.marks[id] : '');
        html += '<button type="button" class="' + cls + '" data-tile="' + id + '"' + (locked ? ' disabled' : '') + '>' +
          escapeTileText(words[id]) + '</button>';
      });
      if (gapAt[st.placed.length]) html += gapHtml;
      html += '<span class="sentence-stop">.</span>';
    }
    html += '<span class="sentence-caret hidden"></span>';
    elements.sentenceSlots.innerHTML = html;

    elements.sentencePool.innerHTML = st.tiles.map(function(t) {
      if (t.placed) return '<span class="sentence-tile used" aria-hidden="true">' + escapeTileText(t.word) + '</span>';
      return '<button type="button" class="sentence-tile" data-tile="' + t.id + '"' + (locked ? ' disabled' : '') + '>' +
        escapeTileText(t.word) + '</button>';
    }).join('');

    var empty = st.placed.length === 0;
    if (elements.sentenceConfirmBtn) elements.sentenceConfirmBtn.disabled = locked || empty;
    if (elements.sentenceClearBtn) elements.sentenceClearBtn.disabled = locked || empty;
  }

  /** @param {string|null} kind - 'near', 'wrong' or null to clear */
  function setSentenceFeedback(kind) {
    var el = elements.sentenceFeedback;
    if (!el) return;
    var text = {
      near: ['Almost! Fix the marked words.', 'Prawie! Popraw zaznaczone słowa.'],
      wrong: ['Not quite...', 'Nie całkiem...']
    }[kind];
    el.className = 'sentence-feedback' + (kind ? ' ' + kind : '');
    el.innerHTML = text
      ? '<span class="label-en">' + text[0] + '</span><span class="label-pl">' + text[1] + '</span>'
      : '';
  }

  /** Bind the modal's handlers once per DOM (UI.init may run again on the same markup) */
  function wireSentenceModal() {
    var modal = elements.sentenceModal;
    if (!modal || modal.dataset.wired === '1') return;
    modal.dataset.wired = '1';

    modal.addEventListener('click', function(e) {
      var tile = e.target.closest ? e.target.closest('button.sentence-tile') : null;
      if (!tile || !sentenceSession || sentenceSession.busy) return;
      if (Date.now() < sentenceSession.suppressClickUntil) return;
      var id = tile.dataset.tile;
      var inSentence = !!tile.closest('#sentence-slots');
      var changed = inSentence ? Sentences.remove(id) : Sentences.append(id);
      if (changed) {
        playSfx('tap');
        if (hasFx()) FX.haptic('onSelection');
        renderSentence();
      }
    });

    modal.addEventListener('pointerdown', function(e) {
      var tile = e.target.closest ? e.target.closest('button.sentence-tile') : null;
      if (!tile || tile.disabled || !sentenceSession || sentenceSession.busy) return;
      if (e.button !== undefined && e.button > 0) return;
      var r = tile.getBoundingClientRect();
      sentenceSession.drag = {
        id: tile.dataset.tile, el: tile, pointerId: e.pointerId,
        startX: e.clientX, startY: e.clientY,
        offsetX: e.clientX - r.left, offsetY: e.clientY - r.top,
        active: false, ghost: null
      };
      try { tile.setPointerCapture(e.pointerId); } catch (err) { /* older WebViews */ }
    });

    modal.addEventListener('pointermove', function(e) {
      var d = sentenceSession && sentenceSession.drag;
      if (!d || d.pointerId !== e.pointerId) return;
      if (!d.active) {
        if (Math.abs(e.clientX - d.startX) + Math.abs(e.clientY - d.startY) < SENTENCE_DRAG_PX) return;
        d.active = true;
        var ghost = d.el.cloneNode(true);
        ghost.className = d.el.className.replace(/\bmark-\w+/g, '') + ' sentence-ghost';
        ghost.removeAttribute('data-tile');
        ghost.style.width = d.el.offsetWidth + 'px';
        elements.sentenceModal.appendChild(ghost);
        d.ghost = ghost;
        d.el.classList.add('dragging');
      }
      e.preventDefault();
      d.ghost.style.left = (e.clientX - d.offsetX) + 'px';
      d.ghost.style.top = (e.clientY - d.offsetY) + 'px';
      showSentenceCaret(sentenceDropTarget(e.clientX, e.clientY));
    });

    function endDrag(e, cancelled) {
      var d = sentenceSession && sentenceSession.drag;
      if (!d || d.pointerId !== e.pointerId) return;
      sentenceSession.drag = null;
      if (d.ghost && d.ghost.parentNode) d.ghost.parentNode.removeChild(d.ghost);
      if (!d.active) return;   // a tap: the click handler does the rest
      sentenceSession.suppressClickUntil = Date.now() + 400;
      var target = cancelled ? null : sentenceDropTarget(e.clientX, e.clientY);
      var changed = false;
      if (target && target.zone === 'slots') changed = Sentences.place(d.id, target.index);
      else if (target && target.zone === 'pool') changed = Sentences.remove(d.id);
      if (changed) {
        playSfx('tap');
        if (hasFx()) FX.haptic('onSelection');
      }
      renderSentence();
    }
    modal.addEventListener('pointerup', function(e) { endDrag(e, false); });
    modal.addEventListener('pointercancel', function(e) { endDrag(e, true); });

    if (elements.sentenceClearBtn) {
      elements.sentenceClearBtn.addEventListener('click', function() {
        if (!sentenceSession || sentenceSession.busy) return;
        if (Sentences.clear()) { playSfx('tap'); renderSentence(); }
      });
    }
    if (elements.sentenceConfirmBtn) {
      elements.sentenceConfirmBtn.addEventListener('click', confirmSentence);
    }
  }

  /**
   * Where a dragged tile would land
   * @returns {{zone: 'slots', index: number}|{zone: 'pool'}|null}
   */
  function sentenceDropTarget(x, y) {
    function near(el, pad) {
      if (!el) return false;
      var r = el.getBoundingClientRect();
      return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
    }
    if (near(elements.sentenceSlots, 16)) {
      var others = elements.sentenceSlots.querySelectorAll('button.sentence-tile:not(.dragging)');
      var index = 0;
      for (var i = 0; i < others.length; i++) {
        var r = others[i].getBoundingClientRect();
        if (y > r.bottom || (y >= r.top && x > r.left + r.width / 2)) index = i + 1;
      }
      return { zone: 'slots', index: index };
    }
    if (near(elements.sentencePool, 8)) return { zone: 'pool' };
    return null;
  }

  /** Show the insertion caret for a drop target (hidden for anything but the strip) */
  function showSentenceCaret(target) {
    var slots = elements.sentenceSlots;
    var caret = slots && slots.querySelector('.sentence-caret');
    if (!caret) return;
    if (!target || target.zone !== 'slots') { caret.classList.add('hidden'); return; }
    var others = slots.querySelectorAll('button.sentence-tile:not(.dragging)');
    var box = slots.getBoundingClientRect();
    var left, top, height;
    if (others.length === 0) {
      left = 8; top = 6; height = box.height - 12;
    } else {
      var ref = others[Math.min(target.index, others.length - 1)].getBoundingClientRect();
      left = (target.index < others.length ? ref.left - 4 : ref.right + 2) - box.left;
      top = ref.top - box.top;
      height = ref.height;
    }
    caret.style.left = left + 'px';
    caret.style.top = top + 'px';
    caret.style.height = height + 'px';
    caret.classList.remove('hidden');
  }

  function confirmSentence() {
    if (!sentenceSession || sentenceSession.busy) return;
    var verdict = Sentences.confirm();
    if (!verdict) return;
    var session = sentenceSession;

    if (verdict.verdict === 'near') {
      playSfx('wrong', { volume: 0.5 });
      if (hasFx()) FX.haptic('onWrongAnswer');
      setSentenceFeedback('near');
      renderSentence();
      var slots = elements.sentenceSlots;
      if (slots) {
        slots.classList.remove('nudge');
        void slots.offsetWidth;
        slots.classList.add('nudge');
      }
      return;
    }

    session.busy = true;
    renderSentence();
    var img = elements.sentenceMonsterImage;
    if (verdict.verdict === 'correct') {
      if (elements.sentenceSlots) elements.sentenceSlots.classList.add('correct');
      setSentenceFeedback(null);
      playSfx(session.friendly ? 'correct' : 'defeat-monster');
      if (hasFx()) FX.haptic(session.friendly ? 'onCorrectAnswer' : 'onMonsterDefeated');
      var defeatFx = session.friendly ? friendReacts(img, true) : (hasFx() ? FX.monsterDefeat(img) : Promise.resolve());
      var minDelay = new Promise(function(resolve) { setTimeout(resolve, 600); });
      Promise.all([defeatFx, minDelay]).then(function() {
        if (session.onComplete) session.onComplete(true, verdict);
      });
      return;
    }

    setSentenceFeedback('wrong');
    playSfx('wrong');
    if (hasFx()) FX.haptic('onWrongAnswer');
    // let the marked tiles be read, then the character lunges out of its frame
    setTimeout(function() {
      if (sentenceSession !== session) return;
      var lunger = (typeof MonsterStage !== 'undefined' && MonsterStage.actorFor(img)) || img;
      if (!session.friendly && typeof MonsterStage !== 'undefined') {
        MonsterStage.allowLunge(img, 1000);
        MonsterStage.play(img, 'attack');
      }
      var attackFx = session.friendly ? friendReacts(img, false) : (hasFx()
        ? FX.monsterAttack(lunger, elements.sentenceModal.querySelector('.modal-content'))
        : Promise.resolve());
      var minWrongDelay = new Promise(function(resolve) { setTimeout(resolve, 800); });
      Promise.all([attackFx, minWrongDelay]).then(function() {
        if (session.onComplete) session.onComplete(false, verdict);
      });
    }, SENTENCE_WRONG_HOLD_MS);
  }

  /**
   * Hide the sentence builder modal
   */
  function hideSentenceModal() {
    if (elements.sentenceModal) elements.sentenceModal.classList.add('hidden');
    if (sentenceSession && sentenceSession.drag && sentenceSession.drag.ghost) {
      var g = sentenceSession.drag.ghost;
      if (g.parentNode) g.parentNode.removeChild(g);
    }
    sentenceSession = null;
    if (typeof MonsterStage !== 'undefined') MonsterStage.release(elements.sentenceMonsterImage);
  }

  /**
   * Bind event handlers
   * @param {Object} handlers - Object with handler functions
   */
  function bindHandlers(handlers) {
    if (elements.newGameBtn && handlers.onNewGame) {
      // Use both click and touchend for better mobile WebView compatibility
      elements.newGameBtn.addEventListener('click', handlers.onNewGame);
      elements.newGameBtn.addEventListener('touchend', function(e) {
        e.preventDefault();
        handlers.onNewGame();
      });
    }

    if (elements.loadGameBtn && handlers.onLoadGame) {
      // Use both click and touchend for better mobile WebView compatibility
      elements.loadGameBtn.addEventListener('click', handlers.onLoadGame);
      elements.loadGameBtn.addEventListener('touchend', function(e) {
        e.preventDefault();
        handlers.onLoadGame();
      });
    }

    if (elements.savedGamesList && handlers.onDeleteSave) {
      elements.savedGamesList.addEventListener('click', (e) => {
        if (e.target.classList.contains('delete-save-btn')) {
          const name = e.target.dataset.name;
          handlers.onDeleteSave(name);
        }
      });
    }

    if (elements.savedGamesList && handlers.onSelectSave) {
      elements.savedGamesList.addEventListener('click', (e) => {
        const item = e.target.closest('.saved-game-item');
        if (item && !e.target.classList.contains('delete-save-btn')) {
          const name = item.dataset.name;
          if (elements.playerNameInput) {
            elements.playerNameInput.value = name;
          }
          handlers.onSelectSave(name);
        }
      });
    }
  }

  // Public API
  return {
    init,
    showScreen,
    renderStartScreen,
    getPlayerName,
    renderRoom,
    renderNavigation,
    renderStats,
    renderInventory,
    renderMap,
    showQuizModal,
    hideQuizModal,
    updateQuizQuestion,
    showResultModal,
    hideResultModal,
    showTreasureModal,
    hideTreasureModal,
    showVictoryScreen,
    showToast,
    showMatchingModal,
    hideMatchingModal,
    showSentenceModal,
    hideSentenceModal,
    bindHandlers,
    renderDirectionBar,
    hideDirectionBar,
    speakPolishWord,
    polishWordOf,
    isSpeechInProgress,
    playAnswerFx,
    setSfxToggleState,
    textToSpeakForResult
  };
})();

// Export for testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = UI;
}
