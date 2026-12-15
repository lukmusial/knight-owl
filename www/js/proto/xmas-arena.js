/**
 * XmasArena
 * The screen both fights of Santa's village are played on: a painted scene
 * with figures from sprite sheets on a canvas, and below it the question with
 * its answers. It knows nothing of the rules (XmasFights) or of what happens
 * when (XmasBattles): it draws, asks, and keeps the time.
 *
 * Everything in the scene is placed in the units of its picture, 1280 x 720.
 * A screen too narrow for all of it shows the middle, never less than
 * SHOWN units of it, so what matters has to happen there.
 *
 * Its clock is its own and runs only while the page is drawn, so a fight left
 * in the background goes on where it was.
 */

var XmasArena = (function() {
  var DIR = 'assets/proto/iso/fights/';
  var W = 1280, H = 720;
  var SHOWN = 820;
  var FPS = { guard: 7, stand: 7, cheer: 12, thrust: 15, throw: 15, parry: 14, hurt: 11, beaten: 10 };
  var LOOPS = { guard: 1, stand: 1, cheer: 1 };
  var PEAK = { thrust: 0.6, throw: 0.6, parry: 0.5, hurt: 0.4, beaten: 1 };      // reduced motion shows this moment of a clip
  var GRAVITY = 900;
  var current = null;

  function still() {
    return typeof FX !== 'undefined' && FX.reducedMotion ? FX.reducedMotion() : false;
  }

  function pair(en, pl) {
    return '<span class="label-en">' + en + '</span><span class="label-pl">' + pl + '</span>';
  }

  function image(url) {
    return new Promise(function(resolve, reject) {
      var img = new Image();
      img.onload = function() { resolve(img); };
      img.onerror = function() { reject(new Error('could not load ' + url)); };
      img.src = url;
    });
  }

  function sheet(name) {
    return Promise.all([image(DIR + name + '.png'), fetch(DIR + name + '.json').then(function(r) { return r.json(); })])
      .then(function(got) { return { img: got[0], frames: got[1].frames, meta: got[1].meta }; });
  }

  /**
   * @param {Object} opts - { id, backdrop: file name, sheets: { name: file name }, leave: { en, pl }, onLeave() }
   * @returns {Promise} the arena, once its pictures are there
   */
  function open(opts) {
    close();
    var el = document.createElement('div');
    el.id = 'xmas-arena';
    el.className = 'arena-' + opts.id;
    el.innerHTML =
      '<div class="arena-stage"><canvas></canvas><div class="arena-score"></div>' +
        '<button type="button" class="arena-leave">' + pair(opts.leave.en, opts.leave.pl) + '</button><div class="arena-says"></div></div>' +
      '<div class="arena-bar"><div class="arena-question"></div><div class="arena-answers"></div></div>';
    document.body.appendChild(el);
    var arena = current = make(el, opts);
    var names = Object.keys(opts.sheets);
    return Promise.all([image(DIR + opts.backdrop)].concat(names.map(function(n) { return sheet(opts.sheets[n]); }))).then(function(got) {
      if (current !== arena) return new Promise(function() {});          // left before it was there
      arena.start(got[0], names.reduce(function(all, n, i) { all[n] = got[i + 1]; return all; }, {}));
      return arena;
    });
  }

  function close() {
    if (!current) return;
    var a = current;
    current = null;
    a.stop();
  }

  function make(el, opts) {
    var canvas = el.querySelector('canvas'), ctx = canvas.getContext('2d'), stageEl = el.querySelector('.arena-stage');
    var says = el.querySelector('.arena-says'), scoreEl = el.querySelector('.arena-score'), leaveEl = el.querySelector('.arena-leave');
    var calm = still();
    var backdrop = null, sheets = {}, actors = [], bits = [], balls = [], timers = [];
    var now = 0, last = 0, raf = 0, shake = 0;
    var view = { k: 1, x: 0, y: 0, w: 0, h: 0, dpr: 1 };
    var bubbles = [];

    function layout() {
      var w = stageEl.clientWidth, h = stageEl.clientHeight;
      view.dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * view.dpr);
      canvas.height = Math.round(h * view.dpr);
      view.k = Math.max(w / W, h / H);
      view.w = w;
      view.h = h;
      view.x = (w - W * view.k) / 2;
      view.y = h - H * view.k;                       // what is cut off is sky
    }

    // --- time ---------------------------------------------------------------------------

    function wait(ms) {
      return new Promise(function(resolve) { timers.push({ at: now + ms, fn: resolve }); });
    }

    function frame(t) {
      raf = requestAnimationFrame(frame);
      var dt = last ? Math.min(60, t - last) : 16;
      last = t;
      now += dt;
      for (var i = timers.length - 1; i >= 0; i--) {
        if (timers[i].at <= now) timers.splice(i, 1)[0].fn();
      }
      draw(dt / 1000);
    }

    // --- figures ---------------------------------------------------------------------------

    /**
     * @param {string} name - of the sheet
     * @param {Object} at - { x, y: where the feet are, h: height of the figure, clip, under: hidden below this line }
     */
    function actor(name, at) {
      var s = sheets[name];
      var a = { sheet: s, x: at.x, y: at.y, h: at.h, under: at.under || null, clip: null, since: 0, then: null, move: null, sink: at.sink || 0, shade: at.shade !== false };

      /** Play a clip; one that does not loop goes over into `after` and settles the promise */
      a.play = function(clip, after) {
        a.clip = clip;
        a.since = now - (LOOPS[clip] ? (at.x * 7) % 400 : 0);
        return new Promise(function(resolve) {
          a.then = LOOPS[clip] ? null : function() {
            a.then = null;
            if (after) a.play(after);
            resolve();
          };
          if (LOOPS[clip]) resolve();
        });
      };
      a.lasts = function(clip) { return s.meta.clips[clip] * 1000 / FPS[clip]; };

      /** Slide any of x, y, sink to new values */
      a.to = function(values, ms) {
        if (calm) ms = Math.min(ms, 1);
        a.move = { from: { x: a.x, y: a.y, sink: a.sink }, to: values, since: now, ms: ms };
        return wait(ms);
      };
      a.play(at.clip);
      actors.push(a);
      return a;
    }

    function frameOf(a) {
      var n = a.sheet.meta.clips[a.clip], t = (now - a.since) / a.lasts(a.clip);
      if (t >= 1 && a.then) {
        a.then();                                                 // may have started the next clip
        return frameOf(a);
      }
      var i = LOOPS[a.clip] ? (calm ? 0 : Math.floor(t * n) % n) : calm ? Math.round(PEAK[a.clip] * (n - 1)) : Math.min(n - 1, Math.floor(t * n));
      return 'side_' + a.clip + '_' + i;
    }

    function drawActor(a) {
      var m = a.move;
      if (m) {
        var k = Math.min(1, (now - m.since) / m.ms), e = k * k * (3 - 2 * k);
        for (var key in m.to) if (m.to.hasOwnProperty(key)) a[key] = m.from[key] + (m.to[key] - m.from[key]) * e;
        if (k === 1) a.move = null;
      }
      var f = a.sheet.frames[frameOf(a)].frame, meta = a.sheet.meta, s = a.h / meta.figureHeight;
      var x = a.x - f.w * s * meta.pivot.x, y = a.y + a.sink - f.h * s * meta.pivot.y;
      if (a.shade) {
        ctx.fillStyle = 'rgba(18, 28, 78, 0.28)';
        ctx.beginPath();
        ctx.ellipse(a.x, a.y + 2, a.h * 0.26, a.h * 0.055, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.save();
      if (a.under !== null) {
        ctx.beginPath();
        ctx.rect(0, -200, W, a.under + 200);
        ctx.clip();
      }
      ctx.drawImage(a.sheet.img, f.x, f.y, f.w, f.h, x, y, f.w * s, f.h * s);
      ctx.restore();
    }

    // --- snow in the air ----------------------------------------------------------------------

    /** A snowball from a to b (points), in an arc `rise` high; settles when it lands */
    function ball(from, to, ms, rise, r) {
      return new Promise(function(resolve) { balls.push({ from: from, to: to, since: now, ms: ms, rise: rise, r: r, then: resolve }); });
    }

    /** Bits of snow (or sugar) flying from a point */
    function burst(x, y, n, opts) {
      opts = opts || {};
      if (calm) n = Math.min(n, 5);
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, v = (opts.speed || 260) * (0.3 + Math.random() * 0.7);
        bits.push({ x: x, y: y, vx: calm ? 0 : Math.cos(a) * v, vy: calm ? 0 : Math.sin(a) * v - 120, r: 2 + Math.random() * (opts.size || 8), life: 0.35 + Math.random() * 0.4, age: 0,
          fill: opts.colours ? opts.colours[i % opts.colours.length] : '#f6faff' });
      }
    }

    function drawSnow(dt) {
      for (var i = balls.length - 1; i >= 0; i--) {
        var b = balls[i], k = Math.min(1, (now - b.since) / b.ms), p = XmasFights.flight(b.from, b.to, k, b.rise);
        ctx.fillStyle = 'rgba(150, 172, 226, 0.9)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fbfdff';
        ctx.beginPath();
        ctx.arc(p.x - b.r * 0.14, p.y - b.r * 0.16, b.r * 0.82, 0, Math.PI * 2);
        ctx.fill();
        if (k === 1) { balls.splice(i, 1); b.then(p); }
      }
      for (i = bits.length - 1; i >= 0; i--) {
        var c = bits[i];
        c.age += dt;
        if (c.age >= c.life) { bits.splice(i, 1); continue; }
        c.vy += GRAVITY * dt * (calm ? 0 : 1);
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        ctx.globalAlpha = 1 - c.age / c.life;
        ctx.fillStyle = c.fill;
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function draw(dt) {
      if (stageEl.clientWidth !== view.w || stageEl.clientHeight !== view.h) layout();
      shake = Math.max(0, shake - dt * 3);
      var j = calm ? 0 : shake * 9;
      var k = view.k * view.dpr;
      ctx.setTransform(k, 0, 0, k, view.x * view.dpr + (Math.random() - 0.5) * j * view.dpr, view.y * view.dpr + (Math.random() - 0.5) * j * view.dpr);
      ctx.drawImage(backdrop, -4, -4, W + 8, H + 8);
      actors.forEach(drawActor);
      drawSnow(dt);
      bubbles.forEach(placeBubble);
    }

    // --- what is said ------------------------------------------------------------------------

    /** A speech bubble over a figure, until somebody speaks again or `ms` have gone by */
    function say(a, line, ms) {
      hush();
      var b = document.createElement('div');
      b.className = 'arena-say';
      b.innerHTML = pair(line.en, line.pl);
      says.appendChild(b);
      var rec = { el: b, a: a };
      bubbles.push(rec);
      placeBubble(rec);
      if (ms) wait(ms).then(function() { if (bubbles.indexOf(rec) !== -1) hush(); });
    }

    function hush() {
      bubbles.splice(0).forEach(function(b) { says.removeChild(b.el); });
    }

    function placeBubble(b) {
      var w = b.el.offsetWidth, h = b.el.offsetHeight, x = view.x + b.a.x * view.k, head = view.y + (b.a.y - b.a.h) * view.k;
      var left = Math.max(8, Math.min(view.w - w - 8, x - w / 2));
      b.el.style.left = left + 'px';
      // kept off the score and the button, where it would lie over them
      var under = left < scoreEl.offsetLeft + scoreEl.offsetWidth + 6 || left + w > leaveEl.offsetLeft - 6;
      b.el.style.top = Math.max(under ? scoreEl.offsetTop + scoreEl.offsetHeight + 6 : 6, head - h - 14) + 'px';
      b.el.style.setProperty('--tail', Math.max(16, Math.min(w - 16, x - left)) + 'px');
    }

    // --- the question -------------------------------------------------------------------------

    /**
     * Put a question in the bar
     * @param {Object} q - as Questions gives them
     * @returns {Promise} the index of the answer tapped
     */
    function ask(q) {
      var box = el.querySelector('.arena-question'), list = el.querySelector('.arena-answers'), word = UI.polishWordOf(q);
      var spoken = q.category !== 'vocabulary';
      box.innerHTML = '<p class="arena-prompt"></p>' + (word ? '<button type="button" class="btn-speak arena-listen" title="Listen"><span class="speak-icon">&#x1f50a;</span> <span class="speak-text">Listen</span></button>' : '') +
        (q.sentence ? '<p class="arena-sentence"></p>' : '') + '<p class="arena-hint"></p>';
      box.querySelector('.arena-prompt').textContent = q.prompt;
      if (q.sentence) box.querySelector('.arena-sentence').textContent = q.sentence;
      box.querySelector('.arena-hint').textContent = q.hint || '';
      if (word) box.querySelector('.arena-listen').addEventListener('click', function() { UI.speakPolishWord(word); });
      list.innerHTML = '';
      list.classList.toggle('with-speak', spoken);
      return new Promise(function(resolve) {
        q.options.forEach(function(text, i) {
          var row = document.createElement('div');
          row.className = 'answer-row';
          row.innerHTML = '<button type="button" class="answer-btn" data-index="' + i + '"></button>' + (spoken ? '<button type="button" class="btn-speak-answer" title="Listen">&#x1f50a;</button>' : '');
          row.firstChild.textContent = text;
          row.firstChild.addEventListener('click', function() {
            if (list.classList.contains('answered')) return;
            list.classList.add('answered');
            resolve(i);
          });
          if (spoken) row.lastChild.addEventListener('click', function() { UI.speakPolishWord(text); });
          list.appendChild(row);
        });
        list.classList.remove('answered');
      });
    }

    /** Mark the answer given, and after a wrong one the right one and why */
    function mark(q, given) {
      var right = given === q.correctIndex;
      function btn(i) { return el.querySelector('.answer-btn[data-index="' + i + '"]'); }
      if (typeof FX !== 'undefined') {
        FX.play(right ? 'correct' : 'wrong');
        FX.haptic(right ? 'onCorrectAnswer' : 'onWrongAnswer');
        FX.answerFeedback(btn(given), right, right ? undefined : btn(q.correctIndex));
      }
      if (!right && q.explanation) el.querySelector('.arena-hint').textContent = q.explanation;
      return wait(right ? 350 : 1500);
    }

    function clearBar(line) {
      el.querySelector('.arena-question').innerHTML = line ? '<p class="arena-line">' + pair(line.en, line.pl) + '</p>' : '';
      el.querySelector('.arena-answers').innerHTML = '';
    }

    leaveEl.addEventListener('click', function() {
      if (!current) return;
      close();
      opts.onLeave();
    });

    return {
      start: function(picture, got) {
        backdrop = picture;
        sheets = got;
        layout();
        raf = requestAnimationFrame(frame);
        el.classList.add('ready');
      },
      stop: function() {
        cancelAnimationFrame(raf);
        timers.length = balls.length = 0;
        if (el.parentNode) el.parentNode.removeChild(el);
      },
      wait: wait,
      actor: actor,
      ball: ball,
      burst: burst,
      shake: function() { shake = 1; },
      say: say,
      hush: hush,
      ask: ask,
      mark: mark,
      clearBar: clearBar,
      score: function(html) { scoreEl.innerHTML = html; },
      /** Nobody leaves a fight that is already won */
      noLeaving: function() { leaveEl.classList.add('hidden'); },
      calm: calm
    };
  }

  return { W: W, H: H, SHOWN: SHOWN, open: open, close: close, isOpen: function() { return !!current; }, current: function() { return current; } };
})();
