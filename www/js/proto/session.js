/**
 * ProtoSession
 * Shared game-session plumbing for the view pages (classic index.html,
 * isometric.html, first-person.html):
 *  - remembers the chosen view (classic / iso / fp) in localStorage,
 *  - builds the page URL to launch a view for a player ("new" or "continue"),
 *  - parses those launch parameters on the target page,
 *  - starts a new game or restores a save the same way main.js does, and
 *  - autosaves so a run can be continued in any view.
 * Levels: the dungeon (every view), the Halloween cemetery and Christmas in
 * Santa's village (isometric view only). A save remembers its level; restoring
 * one from a view that does not support it reports `unsupportedLevel`.
 */

var ProtoSession = (function() {
  var VIEW_KEY = 'mrowl_dungeon_view';
  var LEVEL_KEY = 'mrowl_dungeon_level';
  var LEVELS = {
    dungeon: { label: 'Dungeon', labelPL: 'Loch', views: ['classic', 'iso', 'fp'] },
    cemetery: { label: 'Halloween Cemetery', labelPL: 'Cmentarz na Halloween', views: ['iso'] },
    christmas: { label: 'Santa\'s Village', labelPL: 'Wioska Świętego Mikołaja', views: ['iso'] }
  };
  // Level of the run in progress and, for an outdoor level, its state (the dungeon's lives in Dungeon)
  var currentLevel = 'dungeon';
  var levelState = null;

  /** The model behind an outdoor level, or null (a page may not load it) */
  function modelOf(level) {
    if (level === 'cemetery') return typeof CemModel !== 'undefined' ? CemModel : null;
    if (level === 'christmas') return typeof XmasModel !== 'undefined' ? XmasModel : null;
    return null;
  }
  // A build that ships a single level (the GitHub Pages cemetery, see
  // tools/pages/build.js) declares it in a global MROWL_SITE = { level };
  // every launch then plays that level whatever the query string says
  var siteLevel = (typeof MROWL_SITE !== 'undefined' && MROWL_SITE && LEVELS[MROWL_SITE.level]) ? MROWL_SITE.level : null;
  var VIEWS = {
    classic: { page: 'index.html', label: 'Classic', labelPL: 'Klasyczny' },
    iso: { page: 'isometric.html', label: 'Isometric', labelPL: 'Izometryczny' },
    fp: { page: 'first-person.html', label: '3D', labelPL: '3D' }
  };

  function getView() {
    try {
      var v = (typeof localStorage !== 'undefined') ? localStorage.getItem(VIEW_KEY) : null;
      return VIEWS[v] ? v : 'classic';
    } catch (e) {
      return 'classic';
    }
  }

  function setView(view) {
    if (!VIEWS[view]) return false;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(VIEW_KEY, view);
    } catch (e) { /* storage blocked */ }
    return true;
  }

  function pageFor(view) {
    return (VIEWS[view] || VIEWS.classic).page;
  }

  /** Remembered level choice for new runs */
  function getLevel() {
    try {
      var l = (typeof localStorage !== 'undefined') ? localStorage.getItem(LEVEL_KEY) : null;
      return LEVELS[l] ? l : 'dungeon';
    } catch (e) {
      return 'dungeon';
    }
  }

  function setLevel(level) {
    if (!LEVELS[level]) return false;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(LEVEL_KEY, level);
    } catch (e) { /* storage blocked */ }
    return true;
  }

  /** Level of the run in progress */
  function currentRunLevel() {
    return currentLevel;
  }

  /** The CemModel level object of the cemetery run in progress (or null) */
  function getCemetery() {
    return currentLevel === 'cemetery' ? levelState : null;
  }

  /** Can a level be played in a view? (an unknown or missing level can) */
  function playsIn(level, view) {
    return !LEVELS[level] || LEVELS[level].views.indexOf(view) !== -1;
  }

  /** Level a player's save belongs to, or null without a save */
  function savedLevel(name) {
    if (typeof Save === 'undefined' || !Save.hasSave(name)) return null;
    var data = Save.loadGame(name);
    return data ? Save.getLevel(data) : null;
  }

  /**
   * URL that opens a view for a player, relative to www/. The view pages
   * under www/proto/ set <base href="../">, so it holds from them too.
   */
  function launchUrl(view, name, action) {
    return pageFor(view) + '?name=' + encodeURIComponent(name || '') + '&action=' + (action === 'continue' ? 'continue' : 'new');
  }

  /**
   * URL of the launch screen when leaving a view: skips the splash video and
   * prefills the player's name. Relative to www/ like launchUrl: a '../'
   * climbed out of the site under <base href="../"> (served from a subpath,
   * as on GitHub Pages, the close button led to a 404).
   */
  function launcherUrl(name) {
    return 'index.html?launcher=1' + (name ? '&name=' + encodeURIComponent(name) : '');
  }

  /**
   * Where the isometric page sends a player whose save, asked to continue,
   * belongs to another level than the launch named: a site locked to one
   * level back to its start page (playing on would autosave a dungeon run
   * over the save), otherwise on to the save's own level.
   */
  function handOverUrl(name, level) {
    if (siteLevel) return launcherUrl(name);
    return launchUrl('iso', name, 'continue') + '&level=' + level;
  }

  /**
   * Parse ?name=&action= from a query string (defaults to location.search)
   */
  function parseParams(search) {
    if (search === undefined && typeof location !== 'undefined') search = location.search;
    var out = { name: '', action: '' };
    if (siteLevel) out.level = siteLevel;
    if (!search || search.charAt(0) !== '?') return out;
    search.substring(1).split('&').forEach(function(pair) {
      var kv = pair.split('=');
      var key = decodeURIComponent(kv[0] || '');
      var val = decodeURIComponent((kv[1] || '').replace(/\+/g, ' '));
      if (key === 'name') out.name = val.substring(0, 20);
      if (key === 'action') out.action = val === 'continue' ? 'continue' : 'new';
      if (key === 'launcher') out.launcher = val === '1';
      if (key === 'level' && LEVELS[val]) out.level = val;
    });
    if (siteLevel) out.level = siteLevel;
    return out;
  }

  /** Lock every launch to one level (null unlocks); the site build sets it through MROWL_SITE */
  function setSiteLevel(level) {
    siteLevel = LEVELS[level] ? level : null;
  }

  function getSiteLevel() {
    return siteLevel;
  }

  function loadProfile(name) {
    if (typeof UserProfile === 'undefined') return;
    UserProfile.load(name);
    if (typeof Questions !== 'undefined' && Questions.setWeightFunction) {
      Questions.setWeightFunction(function(qId) { return UserProfile.getQuestionWeight(qId); });
    }
  }

  /**
   * Start a fresh run for a player (mirrors main.js startNewGame without UI)
   */
  function resetRun(name) {
    Questions.resetUsed();
    if (typeof Matching !== 'undefined') {
      Matching.init();
      Matching.resetUsed();
    }
    if (typeof Sentences !== 'undefined') Sentences.init();
    Player.reset();
    Player.create(name);
    DungeonMap.init();
    loadProfile(name);
  }

  function startNew(name) {
    resetRun(name);
    currentLevel = 'dungeon';
    levelState = null;
    Dungeon.generate();
    DungeonMap.calculateLayout(Dungeon.getEntranceId());
    return { loaded: false, name: name, level: 'dungeon' };
  }

  /**
   * Start a fresh run of an outdoor level (isometric view). It is seeded from
   * the player's name and the clock; the seed is what the save keeps.
   * @param {string} level - 'cemetery' or 'christmas'
   * @param {string} name - Player name
   * @param {number} seed - Optional fixed seed
   */
  function startNewLevel(level, name, seed) {
    resetRun(name);
    currentLevel = level;
    if (seed === undefined) seed = (GridKit.seedFromString(name) ^ (Date.now() & 0xffffffff)) >>> 0;
    var t0 = Date.now();
    levelState = modelOf(level).generate(seed);
    if (levelState) levelState.genMs = Date.now() - t0;
    return levelSession(false, name);
  }

  function startNewCemetery(name, seed) {
    return startNewLevel('cemetery', name, seed);
  }

  /** What an outdoor level's flow is started with: `state`, also under the level's own name */
  function levelSession(loaded, name) {
    var out = { loaded: loaded, name: name, level: currentLevel, state: levelState };
    out[currentLevel] = levelState;
    return out;
  }

  /**
   * Restore a saved run (mirrors main.js loadGame without UI).
   * Returns null when there is no save, or { unsupportedLevel } when the
   * save belongs to a level the caller cannot play (opts.levels).
   */
  function restore(name, opts) {
    if (typeof Save === 'undefined' || !Save.hasSave(name)) return null;
    var data = Save.loadGame(name);
    if (!data) return null;
    var level = Save.getLevel(data);
    var allowed = (opts && opts.levels) || ['dungeon'];
    if (allowed.indexOf(level) === -1) return { loaded: false, name: name, level: level, unsupportedLevel: level };
    loadProfile(name);
    Player.loadState(data.player);
    if (data.usedQuestions) Questions.setUsedIds(data.usedQuestions);
    if (typeof Matching !== 'undefined') {
      Matching.init();
      if (data.usedMatchingQuestions) Matching.setUsedIds(data.usedMatchingQuestions);
    }
    if (typeof Sentences !== 'undefined') {
      Sentences.init();
      Sentences.setUsedIds(data.usedSentenceQuestions || []);
    }
    if (level !== 'dungeon') {
      DungeonMap.init();
      var model = modelOf(level);
      var state = model && data[level] ? model.loadState(data[level]) : null;
      if (!state) return null;
      currentLevel = level;
      levelState = state;
      return levelSession(true, name);
    }
    currentLevel = 'dungeon';
    levelState = null;
    Dungeon.loadState(data.dungeon);
    if (data.mapState) {
      DungeonMap.loadState(data.mapState);
    } else {
      DungeonMap.init();
      DungeonMap.calculateLayout(Dungeon.getEntranceId());
    }
    return { loaded: true, name: name, level: 'dungeon' };
  }

  /**
   * Begin a session from the page's launch parameters.
   * "continue" falls back to a new game when no save exists.
   * @param {string} defaultName - Used when no name was passed
   * @param {Object} opts - { level: 'dungeon'|'cemetery'|'christmas' for a new run,
   *   levels: [...] the caller can play (default ['dungeon']) }
   */
  function begin(defaultName, opts) {
    opts = opts || {};
    var p = parseParams();
    var name = p.name || defaultName || 'Explorer';
    var levels = opts.levels || ['dungeon'];
    if (p.action === 'continue') {
      var restored = restore(name, { levels: levels });
      if (restored) return restored;
    }
    var level = opts.level || p.level || 'dungeon';
    if (levels.indexOf(level) !== -1 && modelOf(level)) return startNewLevel(level, name);
    return startNew(name);
  }

  function autoSave() {
    if (typeof Save === 'undefined') return false;
    var matchingIds = (typeof Matching !== 'undefined' && Matching.getUsedIds) ? Matching.getUsedIds() : [];
    var extra = { level: currentLevel };
    if (typeof Sentences !== 'undefined') extra.usedSentences = Sentences.getUsedIds();
    if (levelState) extra[currentLevel] = modelOf(currentLevel).exportState(levelState);
    Save.saveGame(Player.exportState(), Dungeon.getState(), Questions.getUsedIds(), DungeonMap.getState(), matchingIds, extra);
    if (typeof UserProfile !== 'undefined') UserProfile.save();
    return true;
  }

  /**
   * Run finished (dragon defeated): record the run and drop the save
   */
  function finishRun() {
    if (typeof UserProfile !== 'undefined') {
      UserProfile.completeRun();
      UserProfile.save();
    }
    if (typeof Save !== 'undefined') Save.deleteSave(Player.getName());
  }

  return {
    VIEWS: VIEWS,
    VIEW_KEY: VIEW_KEY,
    LEVELS: LEVELS,
    LEVEL_KEY: LEVEL_KEY,
    getView: getView,
    setView: setView,
    getLevel: getLevel,
    setLevel: setLevel,
    currentRunLevel: currentRunLevel,
    getCemetery: getCemetery,
    savedLevel: savedLevel,
    startNewCemetery: startNewCemetery,
    startNewLevel: startNewLevel,
    playsIn: playsIn,
    pageFor: pageFor,
    launchUrl: launchUrl,
    launcherUrl: launcherUrl,
    handOverUrl: handOverUrl,
    parseParams: parseParams,
    setSiteLevel: setSiteLevel,
    getSiteLevel: getSiteLevel,
    startNew: startNew,
    restore: restore,
    begin: begin,
    autoSave: autoSave,
    finishRun: finishRun
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ProtoSession;
}
