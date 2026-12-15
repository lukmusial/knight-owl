/**
 * OutdoorMap
 * The big map of an outdoor level: tap the little one to open it. Zoom with
 * two fingers, the wheel or the buttons, drag to pan, tap a place already seen to walk there. The level
 * says what is drawn (CemMinimap, XmasMinimap) and what its colours mean.
 */

var OutdoorMap = (function() {
  var modal = null;
  var onShut = null;
  var MAX_ZOOM = 5;

  function pair(en, pl) {
    return '<span class="label-en">' + en + '</span><span class="label-pl">' + pl + '</span>';
  }

  /**
   * @param {Object} opts - {
   *   title, hint: { en, pl },
   *   legend: [{ dot: css class of the mark, en, pl }],
   *   drawer: { draw(level, ctx, opts) -> fit, gridAt(fit, x, y), project(gx, gy) },
   *   level, background: colour round the map,
   *   canWalk(gx, gy), onWalk(gx, gy), onClose() }
   */
  function open(opts) {
    if (modal) return false;
    var m = document.createElement('div');
    m.id = 'cem-map-modal';
    m.className = 'modal cem-map';
    m.innerHTML =
      '<div class="modal-content cem-map-panel">' +
        '<div class="cem-map-head">' +
          '<span class="cem-map-title">' + pair(opts.title.en, opts.title.pl) + '</span>' +
          '<span class="cem-map-tools">' +
            '<button type="button" class="hud-btn cem-map-zoom" data-zoom="-1" aria-label="Zoom out">&minus;</button>' +
            '<button type="button" class="hud-btn cem-map-zoom" data-zoom="1" aria-label="Zoom in">+</button>' +
            '<button type="button" class="hud-btn cem-map-close" aria-label="Close">&#x2715;</button>' +
          '</span>' +
        '</div>' +
        '<div class="cem-map-view"><canvas class="cem-map-canvas" width="2800" height="1600"></canvas></div>' +
        '<div class="cem-map-legend">' +
          opts.legend.map(function(l) { return '<span><i class="cem-map-dot ' + l.dot + '"></i>' + pair(l.en, l.pl) + '</span>'; }).join('') +
          '<span class="cem-map-hint">' + pair(opts.hint.en, opts.hint.pl) + '</span>' +
        '</div>' +
      '</div>';
    document.body.appendChild(m);
    modal = m;
    onShut = opts.onClose;
    var canvas = m.querySelector('.cem-map-canvas');
    var view = m.querySelector('.cem-map-view');
    if (opts.background) view.style.background = opts.background;
    var level = opts.level;
    var fit = opts.drawer.draw(level, canvas.getContext('2d'), { markerScale: 2.4 });
    var zoom = 1;

    /** How large the canvas is on screen at zoom 1: all of it fits */
    function base() {
      return Math.min(view.clientWidth || 800, (view.clientHeight || 460) * canvas.width / canvas.height);
    }

    /**
     * Zoom about a point of the view, so that what lies under it stays there
     * @param {number} to - the new zoom
     * @param {number} x, y - that point, from the view's top left corner
     * @param {number} [fromX, fromY] - where what belongs there lies now, when it has moved too (two fingers)
     */
    function zoomTo(to, x, y, fromX, fromY) {
      to = Math.max(1, Math.min(MAX_ZOOM, to));
      var k = to / zoom;
      var left = (view.scrollLeft + (fromX === undefined ? x : fromX) - spare.x) * k - x, top = (view.scrollTop + (fromY === undefined ? y : fromY) - spare.y) * k - y;
      zoom = to;
      resize();
      view.scrollLeft = left + spare.x;
      view.scrollTop = top + spare.y;
    }

    var spare = { x: 0, y: 0 };                // round a map smaller than the view, which lies in its middle
    function resize() {
      var w = base() * zoom, h = w * canvas.height / canvas.width;
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      spare = { x: Math.max(0, (view.clientWidth - w) / 2), y: Math.max(0, (view.clientHeight - h) / 2) };
      canvas.style.margin = spare.y + 'px 0 0 ' + spare.x + 'px';
    }

    function centreOwl() {
      var op = opts.drawer.project(level.owl.gx, level.owl.gy), w = base() * zoom;
      view.scrollLeft = ((op.x - fit.left) * fit.scale + fit.ox) / canvas.width * w - view.clientWidth / 2;
      view.scrollTop = ((op.y - fit.top) * fit.scale + fit.oy) / canvas.width * w - view.clientHeight / 2;
    }

    // on a tall screen all of it would be a strip: open it as high as the view
    zoom = Math.max(1, Math.min(2.5, view.clientHeight / (base() * canvas.height / canvas.width)));
    resize();
    centreOwl();
    m.querySelector('.cem-map-close').addEventListener('click', close);
    m.addEventListener('click', function(e) { if (e.target === m) close(); });
    Array.prototype.forEach.call(m.querySelectorAll('.cem-map-zoom'), function(b) {
      b.addEventListener('click', function() {
        // Mr Owl comes to the middle as it grows
        zoomTo(zoom + Number(b.getAttribute('data-zoom')) * 0.5, view.clientWidth / 2, view.clientHeight / 2);
        centreOwl();
        fx('tap');
      });
    });

    // one finger or the mouse pans, two fingers zoom, the wheel zooms, a short tap walks
    var fingers = {}, drag = null, pinch = null;
    function down() { return Object.keys(fingers).map(function(id) { return fingers[id]; }); }
    function inView(e) {
      var r = view.getBoundingClientRect();
      return { x: e.clientX - r.left - view.clientLeft, y: e.clientY - r.top - view.clientTop };
    }
    function pinchOf(two) {
      var dx = two[0].x - two[1].x, dy = two[0].y - two[1].y;
      return { x: (two[0].x + two[1].x) / 2, y: (two[0].y + two[1].y) / 2, d: Math.max(10, Math.sqrt(dx * dx + dy * dy)) };
    }
    function startDrag(p, moved) { drag = { x: p.x, y: p.y, sl: view.scrollLeft, st: view.scrollTop, moved: moved }; }
    view.addEventListener('pointerdown', function(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      // a finger or button that goes up outside the view is still heard
      if (view.setPointerCapture) { try { view.setPointerCapture(e.pointerId); } catch (err) { /* already gone */ } }
      fingers[e.pointerId] = inView(e);
      var all = down();
      if (all.length === 1) startDrag(all[0], false);
      else if (all.length === 2) { pinch = pinchOf(all); drag = null; }
    });
    view.addEventListener('pointermove', function(e) {
      if (!fingers[e.pointerId]) return;
      fingers[e.pointerId] = inView(e);
      var all = down();
      if (pinch && all.length >= 2) {
        var now = pinchOf(all);
        zoomTo(zoom * now.d / pinch.d, now.x, now.y, pinch.x, pinch.y);
        pinch = now;
      } else if (drag) {
        var dx = all[0].x - drag.x, dy = all[0].y - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
        view.scrollLeft = drag.sl - dx;
        view.scrollTop = drag.st - dy;
      }
    });
    function lift(e) {
      if (!fingers[e.pointerId]) return false;
      delete fingers[e.pointerId];
      var all = down(), wasTap = !!drag && !drag.moved && !all.length;
      pinch = all.length >= 2 ? pinchOf(all) : null;
      if (all.length === 1) startDrag(all[0], true);            // the finger left over goes on panning
      else if (!all.length) drag = null;
      return wasTap;
    }
    view.addEventListener('pointerup', function(e) {
      if (!lift(e)) return;
      var r = canvas.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width * canvas.width, y = (e.clientY - r.top) / r.height * canvas.height;
      if (x < 0 || y < 0 || x > canvas.width || y > canvas.height) return;
      var g = opts.drawer.gridAt(fit, x, y);
      if (!opts.canWalk(g.gx, g.gy)) { fx('creak', { volume: 0.3 }); return; }
      close();
      opts.onWalk(g.gx, g.gy);
    });
    view.addEventListener('pointercancel', lift);
    view.addEventListener('wheel', function(e) {
      e.preventDefault();
      var p = inView(e);
      zoomTo(zoom * Math.pow(1.0015, -e.deltaY), p.x, p.y);
    }, { passive: false });
    fx('reveal');
    return true;
  }

  function fx(name, opts) {
    if (typeof FX !== 'undefined' && FX.play) FX.play(name, opts);
  }

  function close() {
    if (!modal) return;
    if (modal.parentNode) modal.parentNode.removeChild(modal);
    modal = null;
    if (onShut) onShut();
  }

  return { open: open, close: close, isOpen: function() { return !!modal; } };
})();
