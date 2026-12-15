/**
 * XmasMinimap
 * Isometric map of Santa's village, drawn on the HUD's canvas and, larger, on
 * the big map (OutdoorMap): what Mr Owl has seen, the houses, the lanterns,
 * every present and husky still to be had (faint while still in the haze),
 * the characters he has helped and himself.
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
    var strolls = '';
    for (var i = 0; i < level.villagers.length; i++) if (level.villagers[i].stroll) strolls += level.villagers[i].gx + ',' + level.villagers[i].gy + ';';
    return level.seenVersion + '|' + level.owl.gx + ',' + level.owl.gy + '|' + level.presentsFound + '|' + XmasQuest.helpedCount(level) + '|' + XmasSleigh.riding(level) + '|' + strolls;
  }

  /** Grid tile under a canvas pixel, given the fit draw() returned */
  function gridAt(fit, x, y) {
    var a = ((x - fit.ox) / fit.scale + fit.left) / S, b = 2 * ((y - fit.oy) / fit.scale + fit.top) / S;   // gx - gy, gx + gy
    return { gx: Math.round((a + b) / 2), gy: Math.round((b - a) / 2) };
  }

  /**
   * What is marked, as [{ x, y, kind, faint }]: every hidden present not yet
   * taken ('gift'), whoever gives a present for help ('asks'), every husky
   * still to be won and whoever gives one ('husky') - `faint` while Mr Owl has
   * not seen the place - a character he has helped once seen ('thanked'),
   * Santa's house, the sleigh where he left it.
   */
  function marks(level) {
    var out = [];
    function seen(p) { return !!level.seen[GridKit.index(level, p.gx, p.gy)]; }
    level.presents.forEach(function(p) { if (!p.found) out.push({ x: p.gx, y: p.gy, kind: 'gift', faint: !seen(p) }); });
    level.buildings.forEach(function(b) { if (b.role === 'santa' && seen(b.door)) out.push({ x: b.door.gx, y: b.door.gy, kind: 'santa' }); });
    level.villagers.concat(level.lakeHusky).forEach(function(v) {
      if (v.helped) {
        if (seen(v) && v !== level.lakeHusky) out.push({ x: v.gx, y: v.gy, kind: 'thanked' });
        return;
      }
      var husky = v === level.lakeHusky || (v.def && v.def.reward === 'husky');
      out.push({ x: v.gx, y: v.gy, kind: husky ? 'husky' : 'asks', faint: !seen(v) });
    });
    if (XmasSleigh.ready(level) && !XmasSleigh.riding(level)) {
      var s = XmasSleigh.place(level);
      out.push({ x: s.x, y: s.y, kind: 'sleigh' });
    }
    return out;
  }

  var MARK = {
    asks: ['#ffd25a', '#c62828'], husky: ['#5a6478', '#ffffff'], thanked: ['#7fa8d8', '#ffffff'], gift: ['#d8343f', '#ffd97a'], santa: ['#a3262b', '#ffffff'], sleigh: ['#8a5a2b', '#ffe08a']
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
    // faint ones first, so that what he has seen is drawn over them
    marks(level).sort(function(a, b) { return (b.faint ? 1 : 0) - (a.faint ? 1 : 0); }).forEach(function(m) {
      var at = px(m.x, m.y), r = 9 * mk + 3;
      ctx.globalAlpha = m.faint ? 0.6 : 1;
      ctx.fillStyle = MARK[m.kind][0];
      ctx.strokeStyle = MARK[m.kind][1];
      ctx.lineWidth = 3;
      if (m.kind === 'husky') { drawHusky(ctx, at, r); return; }
      ctx.beginPath();
      if (m.kind === 'gift' || m.kind === 'santa' || m.kind === 'sleigh') ctx.rect(at.x - r * 0.85, at.y - r * 0.85, r * 1.7, r * 1.7);
      else ctx.arc(at.x, at.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (m.kind === 'gift') {
        // the ribbon, so a present reads as one
        ctx.fillStyle = MARK.gift[1];
        ctx.fillRect(at.x - r * 0.18, at.y - r * 0.85, r * 0.36, r * 1.7);
        ctx.fillRect(at.x - r * 0.85, at.y - r * 0.18, r * 1.7, r * 0.36);
      }
    });
    ctx.globalAlpha = 1;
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

  /** A husky's head: grey, with two pointed ears and a white face */
  function drawHusky(ctx, at, r) {
    ctx.beginPath();
    ctx.moveTo(at.x - r * 0.95, at.y - r * 0.2);
    ctx.lineTo(at.x - r * 0.75, at.y - r * 1.35);
    ctx.lineTo(at.x - r * 0.2, at.y - r * 0.85);
    ctx.lineTo(at.x + r * 0.2, at.y - r * 0.85);
    ctx.lineTo(at.x + r * 0.75, at.y - r * 1.35);
    ctx.lineTo(at.x + r * 0.95, at.y - r * 0.2);
    ctx.arc(at.x, at.y, r * 0.95, -0.2, Math.PI + 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(at.x, at.y + r * 0.3, r * 0.55, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c2430';
    ctx.beginPath();
    ctx.arc(at.x, at.y + r * 0.12, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  return { HAZE: HAZE, draw: draw, stateKey: stateKey, gridAt: gridAt, project: px, marks: marks };
})();

// Export for testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = XmasMinimap;
}
