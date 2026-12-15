/**
 * StartPage - the standalone start pages of one level (www/halloween.html,
 * www/christmas.html), which the GitHub Pages build serves as the index.html
 * of each site (tools/pages/build.js): name, complexity, new and continue,
 * the saves of that level, Add to Home Screen and the offline line.
 *
 * The URL helpers and labels are pure and node-tested; init() wires the page.
 */
const StartPage = (function() {
  'use strict';

  var PLAY = 'isometric.html';

  // what each level's start page needs to know about the level
  var LEVELS = {
    cemetery: {
      nameKey: 'mrowl_cem_last_name',
      // the other site: under the Halloween root once built, a page beside it in www/
      other: { site: 'christmas/', www: 'christmas.html' },
      progress: function(data) {
        var n = (data && data.player && data.player.monstersDefeated) || 0;
        return { en: n + ' monsters beaten', pl: 'pokonane potwory: ' + n };
      }
    },
    christmas: {
      nameKey: 'mrowl_xmas_last_name',
      other: { site: '../', www: 'halloween.html' },
      progress: function(data) {
        var q = data && data.christmas && data.christmas.quest;
        var n = q && q.found ? q.found.length : 0;
        var h = q && q.huskies ? q.huskies.length : 0;
        return { en: n + (n === 1 ? ' present, ' : ' presents, ') + h + (h === 1 ? ' husky' : ' huskies'), pl: 'prezenty: ' + n + ', psy: ' + h };
      }
    }
  };

  function config(level) {
    if (!LEVELS[level]) throw new Error('StartPage: no start page for ' + level);
    return LEVELS[level];
  }

  /** The game's URL for a player; a built site is locked to its level, so only a plain www/ names it */
  function playUrl(level, name, action, siteLocked) {
    config(level);
    return PLAY + '?name=' + encodeURIComponent(name) + '&action=' + (action === 'continue' ? 'continue' : 'new') +
      (siteLocked ? '' : '&level=' + level);
  }

  /** Where the link to the other level's start page points */
  function otherUrl(level, siteLocked) {
    var o = config(level).other;
    return siteLocked ? o.site : o.www;
  }

  /** "Continue as Ala (3 monsters beaten) / Kontynuuj jako Ala (...)" for a save of this level */
  function continueLabel(level, name, data) {
    var p = config(level).progress(data);
    return 'Continue as ' + name + ' (' + p.en + ') / Kontynuuj jako ' + name + ' (' + p.pl + ')';
  }

  /**
   * The line under the buttons for a typed name. Both sites share one
   * origin, so one localStorage, and a save is kept under the name alone: a
   * name with an adventure in another level would lose it to New Adventure
   * here, so the line says so.
   * @param {string} saved - the level of the name's save (ProtoSession.savedLevel), or null
   */
  function noteFor(level, name, saved) {
    if (!name || !saved) return '';
    if (saved === level) {
      return 'New Adventure starts over; Continue picks up where ' + name + ' left off. / ' +
        'Nowa przygoda zaczyna od początku; Kontynuuj wraca do zapisanej gry.';
    }
    var other = ProtoSession.LEVELS[saved] || { label: saved, labelPL: saved };
    return name + ' already has an adventure in ' + (/^Santa/.test(other.label) ? '' : 'the ') + other.label + ': New Adventure here replaces it. / ' +
      name + ' ma już przygodę (' + other.labelPL + '): Nowa przygoda tutaj ją zastąpi.';
  }

  function stored(key) { try { return localStorage.getItem(key) || ''; } catch (e) { return ''; } }
  function store(key, val) { try { localStorage.setItem(key, val); } catch (e) { /* storage blocked */ } }

  /**
   * Wire the start page of a level. The page holds the elements halloween.html
   * and christmas.html share (#player-name, #new-game-btn, #load-game-btn,
   * #hw-note, #hw-saves, #sfx-toggle, #complexity-picker, #hw-veil,
   * #install-btn, #install-help, #offline-note, and #other-site if it links
   * to the other level).
   */
  function init(level) {
    var cfg = config(level);
    var input = document.getElementById('player-name');
    var newBtn = document.getElementById('new-game-btn');
    var loadBtn = document.getElementById('load-game-btn');
    var note = document.getElementById('hw-note');
    var savesBox = document.getElementById('hw-saves');
    var sfxBtn = document.getElementById('sfx-toggle');
    var siteLocked = !!ProtoSession.getSiteLevel();
    // first, so nothing that fails later leaves the link pointing at a page the site lacks
    var other = document.getElementById('other-site');
    if (other) other.href = otherUrl(level, siteLocked);
    // the start-screen theme of the main launcher (www/index.html); browsers
    // hold it back until the first tap or key, which Music waits for
    var THEME = 'assets/music/start-theme.mp3';

    function showMute() {
      var muted = SFX.isMuted();
      sfxBtn.innerHTML = muted ? '&#x1f507;' : '&#x1f50a;';
      sfxBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    }
    SFX.init();
    Music.init();
    Music.play(THEME);
    showMute();
    Complexity.bindPicker(document.getElementById('complexity-picker'));
    var veil = document.getElementById('hw-veil');
    function enter() {
      if (veil.classList.contains('hidden')) return;
      veil.classList.add('hidden');
    }
    // Music unlocks on the same tap or key (its listeners run in the capture phase)
    veil.addEventListener('click', enter);
    veil.addEventListener('keydown', function(e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enter(); } });
    veil.focus();
    sfxBtn.addEventListener('click', function() {
      SFX.setMuted(!SFX.isMuted());
      Music.setMuted(SFX.isMuted());
      showMute();
    });

    function hasSave(name) {
      return !!name && ProtoSession.savedLevel(name) === level;
    }

    function play(name, action) {
      store(cfg.nameKey, name);
      var url = playUrl(level, name, action, siteLocked);
      // the theme fades out as the level loads
      if (Music.isPlaying()) {
        Music.stop(300);
        setTimeout(function() { location.href = url; }, 300);
      } else {
        location.href = url;
      }
    }

    function currentName() {
      return input.value.trim().substring(0, 20);
    }

    function refresh() {
      var name = currentName();
      loadBtn.disabled = !hasSave(name);
      note.textContent = noteFor(level, name, name ? ProtoSession.savedLevel(name) : null);
    }

    function listSaves() {
      savesBox.innerHTML = '';
      Save.listSaves().forEach(function(s) {
        if (!hasSave(s.name) || s.name === currentName()) return;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'hud-btn-wide';
        b.textContent = continueLabel(level, s.name, Save.loadGame(s.name));
        b.addEventListener('click', function() { play(s.name, 'continue'); });
        savesBox.appendChild(b);
      });
    }

    // installable app and offline play: the site build adds the manifest and
    // the service worker, so only there
    if (siteLocked) setUpApp();

    var p = ProtoSession.parseParams();
    input.value = p.name || stored(cfg.nameKey);
    refresh();
    listSaves();

    input.addEventListener('input', function() { refresh(); listSaves(); });
    input.addEventListener('keydown', function(e) {
      if (e.key === 'Enter') { e.preventDefault(); (loadBtn.disabled ? newBtn : loadBtn).click(); }
    });
    newBtn.addEventListener('click', function() {
      var name = currentName();
      if (!name) { input.focus(); note.textContent = 'Type your name first / Wpisz swoje imię'; return; }
      play(name, 'new');
    });
    loadBtn.addEventListener('click', function() {
      var name = currentName();
      if (hasSave(name)) play(name, 'continue');
    });
  }

  function setUpApp() {
    var installBtn = document.getElementById('install-btn');
    var installHelp = document.getElementById('install-help');
    var offlineNote = document.getElementById('offline-note');
    var standalone = (window.matchMedia && (matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches)) ||
      navigator.standalone === true;
    // Safari on iPhone and iPad has no install prompt: the button explains the Share menu
    var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var deferred = null;
    if (!standalone) {
      if (ios) installBtn.hidden = false;
      window.addEventListener('beforeinstallprompt', function(e) {
        e.preventDefault();
        deferred = e;
        installBtn.hidden = false;
      });
      window.addEventListener('appinstalled', function() {
        installBtn.hidden = true;
        installHelp.hidden = true;
      });
      installBtn.addEventListener('click', function() {
        if (deferred) {
          deferred.prompt();
          // the browser offers its prompt once; it fires beforeinstallprompt again if it may ask again
          installBtn.hidden = true;
          deferred = null;
        } else if (ios) {
          installHelp.hidden = !installHelp.hidden;
        }
      });
    }
    if (!('serviceWorker' in navigator)) return;
    // a worker tells every window of the origin, and both sites share it: the
    // Halloween worker's progress is not the village's
    var own = new URL('sw.js', location.href).href;
    navigator.serviceWorker.addEventListener('message', function(e) {
      if (e.source && e.source.scriptURL && e.source.scriptURL !== own) return;
      var d = e.data || {};
      if (d.type === 'offline-progress' && d.done < d.total) {
        offlineNote.textContent = 'Saving the game for offline play… ' + Math.floor(100 * d.done / d.total) + '% / Zapisywanie gry do gry offline';
      } else if (d.type === 'offline-ready' || d.type === 'offline-progress') {
        offlineNote.textContent = 'Ready to play offline / Gotowe do gry bez internetu';
        offlineNote.setAttribute('data-ready', '1');
      }
    });
    navigator.serviceWorker.ready.then(function(reg) {
      if (reg.active) reg.active.postMessage({ type: 'offline-status' });
    });
  }

  return {
    LEVELS: LEVELS,
    playUrl: playUrl,
    otherUrl: otherUrl,
    continueLabel: continueLabel,
    noteFor: noteFor,
    init: init
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = StartPage;
