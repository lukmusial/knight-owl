/**
 * XmasCards
 * The two cards only Santa's village has: what a character asks Mr Owl for,
 * with "Help" and "Not now", and Santa's letter at the start of a game. The
 * challenge itself is played on the cards every level shares (ui.js).
 */

var XmasCards = (function() {
  var card = null;

  function pair(en, pl) {
    return '<span class="label-en">' + en + '</span><span class="label-pl">' + pl + '</span>';
  }

  function button(cls, en, pl) {
    return '<button type="button" class="btn ' + cls + '"><span class="btn-en">' + en + '</span><span class="btn-pl">' + pl + '</span></button>';
  }

  function open(id, html) {
    close();
    card = document.createElement('div');
    card.id = id;
    card.className = 'modal';
    card.innerHTML = html;
    document.body.appendChild(card);
    if (typeof SFX !== 'undefined') SFX.play('reveal');
    return card;
  }

  function close() {
    if (!card) return;
    var img = card.querySelector('.monster-display img');
    if (img && typeof MonsterStage !== 'undefined') MonsterStage.release(img);
    if (card.parentNode) card.parentNode.removeChild(card);
    card = null;
  }

  /** @param {Function} fn - called once, after the card has gone */
  function onTap(sel, fn) {
    card.querySelector(sel).addEventListener('click', function() {
      if (!card) return;
      if (typeof SFX !== 'undefined') SFX.play('tap');
      close();
      fn();
    });
  }

  /**
   * Somebody asks for help, or for a fight
   * @param {Object} person - as the shared cards take a monster: { id, name, namePL, stage },
   *   with the request as its description; `yes` and `no` ({ en, pl }) put other words on the
   *   buttons, and no: false leaves only the first
   * @param {Object} on - { help(), later() }
   */
  function request(person, on) {
    // what was said a moment ago would lie over the card
    Array.prototype.forEach.call(document.querySelectorAll('.toast'), function(t) { t.parentNode.removeChild(t); });
    var yes = person.yes || { en: 'Help', pl: 'Pomóż' }, no = person.no === undefined ? { en: 'Not now', pl: 'Nie teraz' } : person.no;
    open('xmas-request',
      '<div class="modal-content xmas-card">' +
        '<div class="monster-display"><img src="assets/placeholder.svg" alt="">' +
          '<h2>' + pair(person.name, person.namePL) + '</h2></div>' +
        '<div class="xmas-speech">' +
          '<p class="xmas-ask-en">' + person.description + '</p>' +
          '<p class="xmas-ask-pl">' + person.descriptionPL + '</p>' +
          '<button type="button" class="btn-speak xmas-listen" title="Listen"><span class="speak-icon">&#x1f50a;</span> <span class="speak-text">Listen</span></button>' +
        '</div>' +
        '<div class="xmas-actions">' + (no ? button('xmas-later', no.en, no.pl) : '') + button('btn-primary xmas-help', yes.en, yes.pl) + '</div>' +
      '</div>');
    MonsterStage.show(card.querySelector('.monster-display img'), person.id, person.stage);
    card.querySelector('.xmas-listen').addEventListener('click', function() { UI.speakPolishWord(person.descriptionPL); });
    onTap('.xmas-help', on.help);
    if (no) onTap('.xmas-later', on.later);
  }

  /**
   * Santa's letter
   * @param {Object} text - SANTA_LETTER
   * @param {Object} counts - { presents, huskies, team } to fill in
   */
  function letter(text, counts, then) {
    function fill(s) {
      return s.replace('{presents}', counts.presents).replace('{huskies}', counts.huskies).replace('{team}', counts.team);
    }
    open('xmas-letter',
      '<div class="modal-content xmas-card xmas-paper">' +
        '<h2>' + pair(text.title, text.titlePL) + '</h2>' +
        text.lines.map(function(l) { return '<p>' + pair(fill(l.en), fill(l.pl)) + '</p>'; }).join('') +
        '<p class="xmas-sign">' + pair(text.sign, text.signPL) + '</p>' +
        '<div class="xmas-actions">' + button('btn-primary xmas-go', 'On my way!', 'Już idę!') + '</div>' +
      '</div>');
    onTap('.xmas-go', then);
  }

  return { request: request, letter: letter, close: close, isOpen: function() { return !!card; } };
})();
