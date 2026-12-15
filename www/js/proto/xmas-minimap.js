/**
 * XmasMinimap
 * Isometric map of Santa's village, drawn on the HUD's canvas and, larger, on
 * the big map (OutdoorMap): what Mr Owl has seen, the houses, the lanterns,
 * the characters he has come across and himself.
 */

var XmasMinimap = (function() {
  var HAZE = '#5d70a6';   // what he has not seen
  var S = 7;          // half tile width in map pixels
  var FILL = {
    snow: '#dfe8fb', path: '#aebbdc', door: '#ffd27a', ice: '#7db9dc', tree: '#3f7a5c', rock: '#8b93ab',
    lantern: '#ffc35a', xmas_tree: '#d8343f', snowman: '#ffffff', fort: '#93aee0', house: '#a8623c'
  };

  function px(gx, gy) {
    return { x: (gx - gy) * S, y: (gx + gy) * S / 2 };
  }

  /** Changes whenever the map would look different */
  function stateKey(level) {
    return level.seenVersion + '|' + level.owl.gx + ',' + level.owl.gy + '|' + level.presentsFound + '|' + XmasQuest.helpedCount(level) + '|' + XmasSleigh.riding(level);
  }

  /** Grid tile under a canvas pixel, given the fit draw() returned */
  function gridAt(fit, x, y) {
    var a = ((x - fit.ox) / fit.scale + fit.left) / S, b = 2 * ((y - fit.oy) / fit.scale + fit.top) / S;   // gx - gy, gx + gy
    return { gx: Math.round((a + b) / 2), gy: Math.round((b - a) / 2) };
  }

  /**
   * What is marked, as [{ x, y, kind }]: a character or the lake husky once
   * seen, a hidden present once come across and not yet taken, Santa's house,
   * the sleigh where he left it.
   */
  function marks(level) {
    var out = [];
    function seen(p) { return !!level.seen[GridKit.index(level, p.gx, p.gy)]; }
    level.presents.forEach(function(p) { if (!p.found && seen(p)) out.push({ x: p.gx, y: p.gy, kind: 'gift' }); });
    level.buildings.forEach(function(b) { if (b.role === 'santa' && seen(b.door)) out.push({ x: b.door.gx, y: b.door.gy, kind: 'santa' }); });
    level.villagers.concat(level.lakeHusky).forEach(function(v) {
      if (seen(v) && !(v.helped && v === level.lakeHusky)) out.push({ x: v.gx, y: v.gy, kind: v.helped ? 'thanked' : 'asks' });
    });
    if (XmasSleigh.ready(level) && !XmasSleigh.riding(level)) {
      var s = XmasSleigh.place(level);
      out.push({ x: s.x, y: s.y, kind: 'sleigh' });
    }
    return out;
  }

  var MARK = {
    asks: ['#ffd25a', '#c62828'], thanked: ['#7fa8d8', '#ffffff'], gift: ['#d8343f', '#ffd97a'], santa: ['#a3262b', '#ffffff'], sleigh: ['#8a5a2b', '#ffe08a']
  };

  /**
   * @param {Object} opts - { markerScale: 1 is the little map's }
   * @returns {Object} the fit used, for gridAt
   */
  function draw(level, ctx, opts) {
    var mk = opts && opts.markerScale ? 1 / opts.markerScale : 1;       // the big map is drawn larger; its marks grow less
    var w = ctx.canvas.width, h = ctx.canvas.height;
    var left = px(0, level.H).x, top = px(0, 0).y - S;
    var width = px(level.W, 0).x - left, height = px(level.W, level.H).y - top;
    var k = Math.min(w / width, h / height);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = HAZE;
    ctx.fillRect(0, 0, w, h);
    ctx.setTransform(k, 0, 0, k, (w - width * k) / 2 - left * k, (h - height * k) / 2 - top * k);
    for (var i = 0; i < level.tiles.length; i++) {
      if (!level.seen[i] && !level.vis[i]) continue;
      var t = level.tiles[i], c = px(t.gx, t.gy);
      ctx.globalAlpha = level.vis[i] === 2 ? 1 : 0.7;
      ctx.fillStyle = FILL[t.kind];
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - S / 2); ctx.lineTo(c.x + S, c.y); ctx.lineTo(c.x, c.y + S / 2); ctx.lineTo(c.x - S, c.y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    marks(level).forEach(function(m) {
      var at = px(m.x, m.y), r = 9 * mk + 3, square = m.kind === 'gift' || m.kind === 'santa';
      ctx.fillStyle = MARK[m.kind][0];
      ctx.strokeStyle = MARK[m.kind][1];
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (square) ctx.rect(at.x - r * 0.85, at.y - r * 0.85, r * 1.7, r * 1.7);
      else ctx.arc(at.x, at.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    var o = GridKit.owlPos(level), p = px(o.x, o.y);
    ctx.fillStyle = '#c62828';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 9 * mk + 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return { scale: k, left: left, top: top, ox: (w - width * k) / 2, oy: (h - height * k) / 2 };
  }

  return { HAZE: HAZE, draw: draw, stateKey: stateKey, gridAt: gridAt, project: px, marks: marks };
})();

// Export for testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = XmasMinimap;
}
