/**
 * XmasTextures
 * Ground and light of Santa's village, painted on canvas (snow, trodden lanes
 * and pale dusted ice, each lane and ice tile in sixteen shapes so its edge
 * against the snow is rounded and not a saw of diamonds; the whole tiles, the
 * most of them, in a few variants), and the rendered
 * Kenney Holiday Kit sprites (assets/proto/iso/christmas/christmas.json, made
 * by tools/iso/render_kit.py from tools/iso/christmas_models.json).
 *
 * A shape is a mask of the sides that border something else:
 * 1 = up-right (gy - 1), 2 = down-right (gx + 1), 4 = down-left (gy + 1),
 * 8 = up-left (gx - 1).
 */

var XmasTextures = (function() {
  var TILE_W = 128, TILE_H = 64;
  var KIT_DIR = 'assets/proto/iso/christmas/';
  var KIT_JSON = 'xmas_kit';
  var GROUND = 'xmas_ground';
  var MARKS = 'xmas_marks';
  var VARIANTS = { snow: 4, path: 4, ice: 6 };
  var COLS = 8;
  var INSET = 5;                 // px the trodden snow or the ice stops short of a bordering side
  var ROUND = 30;                // px radius of a corner that sticks out into the snow
  var SNOW = '#eef3ff';
  var kit = null;

  // corners of the tile diamond, clockwise from the top, and the side after each (as a mask bit)
  var CORNERS = [[64, 0], [128, 32], [64, 64], [0, 32]];
  var SIDE_BITS = [1, 2, 4, 8];

  function rng(seed) { return IsoTextures.rng(seed); }

  /** The tile's diamond, a hair larger than the tile so neighbours leave no seam */
  function diamond(ctx) {
    ctx.beginPath();
    ctx.moveTo(64, -0.6); ctx.lineTo(129.2, 32); ctx.lineTo(64, 64.6); ctx.lineTo(-1.2, 32);
    ctx.closePath();
  }

  function blotches(ctx, r, colours, n, spread) {
    for (var i = 0; i < n; i++) {
      ctx.fillStyle = colours[Math.floor(r() * colours.length)];
      ctx.beginPath();
      ctx.ellipse(64 + (r() - 0.5) * 74 * spread, 32 + (r() - 0.5) * 34 * spread, 8 + r() * 14, 3 + r() * 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSnow(ctx, variant) {
    var r = rng(301 + variant * 13);
    ctx.fillStyle = SNOW;
    ctx.fillRect(0, 0, TILE_W, TILE_H);
    if (variant === 0) return;                // the plain one: most of the snow is quiet
    blotches(ctx, r, ['rgba(205,218,244,0.35)', 'rgba(255,255,255,0.7)'], 3 + variant, 1);
    for (var s = 0; s < variant * 2; s++) {
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.fillRect(64 + (r() - 0.5) * 80, 32 + (r() - 0.5) * 34, 1.6, 1.6);
    }
  }

  /** Where the lines of two offset sides meet: a corner of the shape */
  function corner(i, mask) {
    var prev = (i + 3) % 4;
    var a = offsetSide(prev, mask), b = offsetSide(i, mask);
    var d = a.dx * b.dy - a.dy * b.dx;
    var t = ((b.x - a.x) * b.dy - (b.y - a.y) * b.dx) / d;
    return [a.x + a.dx * t, a.y + a.dy * t];
  }

  /** Side i as a line, moved inward when it borders the snow and well outward when it does not (drawTile cuts the diamond) */
  function offsetSide(i, mask) {
    var p = CORNERS[i], q = CORNERS[(i + 1) % 4];
    var dx = q[0] - p[0], dy = q[1] - p[1], len = Math.sqrt(dx * dx + dy * dy);
    var by = (mask & SIDE_BITS[i]) ? INSET : -8;
    return { x: p[0] - dy / len * by, y: p[1] + dx / len * by, dx: dx, dy: dy };
  }

  function shape(ctx, mask) {
    var pts = [0, 1, 2, 3].map(function(i) { return corner(i, mask); });
    ctx.beginPath();
    for (var i = 0; i < 4; i++) {
      var p = pts[i], prev = pts[(i + 3) % 4], next = pts[(i + 1) % 4];
      var out = (mask & SIDE_BITS[i]) && (mask & SIDE_BITS[(i + 3) % 4]);
      if (!out) { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); continue; }
      if (i === 0) ctx.moveTo((p[0] + prev[0]) / 2, (p[1] + prev[1]) / 2);
      ctx.arcTo(p[0], p[1], next[0], next[1], ROUND);
    }
    ctx.closePath();
    return pts;
  }

  /** Stroke the bordering sides among `bits` (the shape's clip is on) */
  function strokeSides(ctx, pts, mask, bits, width, style, dy) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    for (var i = 0; i < 4; i++) {
      if (!(mask & SIDE_BITS[i] & bits)) continue;
      var p = pts[i], q = pts[(i + 1) % 4];
      ctx.beginPath();
      ctx.moveTo(p[0], p[1] + (dy || 0));
      ctx.lineTo(q[0], q[1] + (dy || 0));
      ctx.stroke();
    }
  }

  /** A lane: snow trodden flat, bluer than the fresh snow and dented by boots */
  function drawLane(ctx, mask, variant) {
    var r = rng(401 + variant * 29 + mask * 7);
    drawSnow(ctx, 0);
    ctx.save();
    var pts = shape(ctx, mask);
    ctx.fillStyle = '#d3dcf0';
    ctx.fill();
    ctx.clip();
    blotches(ctx, r, ['rgba(186,199,228,0.35)', 'rgba(222,231,248,0.5)'], 5, 1);
    for (var d = 0; d < 3 + variant; d++) {
      var x = 64 + (r() - 0.5) * 84, y = 32 + (r() - 0.5) * 36;
      ctx.fillStyle = 'rgba(146,162,202,0.4)';
      ctx.beginPath(); ctx.ellipse(x, y, 4.5, 2, (r() - 0.5) * 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(240,245,255,0.65)';
      ctx.beginPath(); ctx.ellipse(x, y + 1.8, 4, 1, 0, 0, Math.PI * 2); ctx.fill();
    }
    // the far bank throws a little shade onto the lane
    strokeSides(ctx, pts, mask, 9, 10, 'rgba(128,146,194,0.28)');
    strokeSides(ctx, pts, mask, 9, 4, 'rgba(118,136,186,0.35)');
    ctx.restore();
  }

  /** The lake: pale ice under a dusting of snow, with a clear shadow under its bank */
  function drawIce(ctx, mask, variant) {
    var r = rng(503 + variant * 37 + mask * 5);
    drawSnow(ctx, 0);
    ctx.save();
    var pts = shape(ctx, mask);
    ctx.fillStyle = '#a9cde6';
    ctx.fill();
    ctx.clip();
    blotches(ctx, r, ['rgba(214,232,246,0.28)', 'rgba(146,190,220,0.2)'], 3, 1);
    if (variant === 1 || variant === 4) blotches(ctx, r, ['rgba(238,246,253,0.5)'], 4, 1.1);    // a drift of dusted snow
    if (variant === 2) {
      // light lying along the ice
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      [[50, 34, 16], [66, 34, 24], [78, 38, 10]].forEach(function(l) {
        ctx.beginPath(); ctx.moveTo(l[0] - l[2], l[1] + l[2] / 2); ctx.lineTo(l[0] + l[2], l[1] - l[2] / 2); ctx.stroke();
      });
    }
    if (variant === 3) {
      ctx.strokeStyle = 'rgba(84,134,178,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(38, 27);
      ctx.lineTo(58, 31); ctx.lineTo(66, 29); ctx.lineTo(90, 38); ctx.moveTo(66, 29); ctx.lineTo(74, 19);
      ctx.stroke();
    }
    strokeSides(ctx, pts, mask, 9, 24, 'rgba(52,96,148,0.2)');
    strokeSides(ctx, pts, mask, 9, 13, 'rgba(46,86,138,0.3)');
    strokeSides(ctx, pts, mask, 15, 6, 'rgba(58,100,152,0.45)');
    strokeSides(ctx, pts, mask, 15, 2, 'rgba(255,255,255,0.9)');
    ctx.restore();
  }

  /** One tile, painted over its whole frame and then cut to the diamond in one go, so no edge shows what is under it */
  function drawTile(job) {
    var c = document.createElement('canvas');
    c.width = TILE_W; c.height = TILE_H;
    var ctx = c.getContext('2d');
    job[1](ctx, job[2], job[3]);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = '#000';
    diamond(ctx);
    ctx.fill();
    return c;
  }

  /**
   * The ground frames there are, as [name, kind, mask, variant]:
   * snow_<variant>, path_<mask>_<variant>, ice_<mask>_<variant>; only whole
   * tiles (mask 0) come in variants
   */
  function groundFrameList() {
    var out = [];
    for (var i = 0; i < VARIANTS.snow; i++) out.push(['snow_' + i, 'snow', i]);
    ['path', 'ice'].forEach(function(kind) {
      for (var mask = 0; mask < 16; mask++) {
        for (var v = 0; v < (mask ? 1 : VARIANTS[kind]); v++) out.push([kind + '_' + mask + '_' + v, kind, mask, v]);
      }
    });
    return out;
  }

  /** Every tile's ground frame, worked out once: a lane or ice tile is shaped by its neighbours */
  function groundFrames(level) {
    function family(t) {
      if (!t) return null;
      if (t.kind === 'ice') return 'ice';
      return t.kind === 'path' || t.kind === 'door' || t.kind === 'xmas_tree' ? 'path' : 'snow';
    }
    return level.tiles.map(function(t) {
      var f = family(t);
      if (f === 'snow') return 'snow_' + (t.variant < 7 ? 0 : 1 + t.variant % (VARIANTS.snow - 1));
      var mask = 0;
      if (family(GridKit.tileAt(level, t.gx, t.gy - 1)) !== f) mask |= 1;
      if (family(GridKit.tileAt(level, t.gx + 1, t.gy)) !== f) mask |= 2;
      if (family(GridKit.tileAt(level, t.gx, t.gy + 1)) !== f) mask |= 4;
      if (family(GridKit.tileAt(level, t.gx - 1, t.gy)) !== f) mask |= 8;
      return f + '_' + mask + '_' + (mask ? 0 : t.variant % VARIANTS[f]);
    });
  }

  var ROCK_SCALE = [0.55, 0.7, 0.8];

  /** The kit sprite that stands on a tile, or null: { name, scale?, flip? } */
  function propFor(t) {
    switch (t.kind) {
      case 'tree': return { name: 'tree_' + (t.variant % 6), flip: t.variant >= 6 };
      case 'rock': return { name: 'rock_' + (t.variant % 3), scale: ROCK_SCALE[t.variant % 3], flip: t.variant >= 6 };
      case 'snowman': return { name: 'snowman_' + (t.variant % 2) };
      case 'fort': return { name: t.piece === 'tower' ? 'fort_tower' : t.piece === 'y' ? 'fort_wall_y' : 'fort_wall_x' };
      case 'lantern': return { name: 'lantern' };
      case 'xmas_tree': return { name: 'xmas_tree' };
      default: return null;
    }
  }

  function paintGround(scene) {
    if (scene.textures.exists(GROUND)) return;
    var draw = { snow: drawSnow, path: drawLane, ice: drawIce };
    var jobs = groundFrameList().map(function(f) {
      return f[1] === 'snow' ? [f[0], drawSnow, f[2]] : [f[0], draw[f[1]], f[2], f[3]];
    });
    var c = document.createElement('canvas');
    c.width = COLS * TILE_W;
    c.height = Math.ceil(jobs.length / COLS) * TILE_H;
    var ctx = c.getContext('2d');
    var tex = scene.textures.addCanvas(GROUND, c);
    jobs.forEach(function(job, n) {
      var x = (n % COLS) * TILE_W, y = Math.floor(n / COLS) * TILE_H;
      ctx.drawImage(drawTile(job), x, y);
      tex.add(job[0], 0, x, y, TILE_W, TILE_H);
    });
    tex.refresh();
  }

  // Marks are painted in the ground's own plane, once for each direction a trail can run in
  var MARK_W = 72, MARK_H = 44, MARK_COLS = 14;

  function drawFoot(ctx) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';          // the rim the light catches
    ctx.beginPath(); ctx.ellipse(0, 0, 0.125, 0.088, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(104,122,180,0.9)';
    ctx.beginPath(); ctx.ellipse(0, 0, 0.108, 0.068, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(76,94,156,0.55)';            // deeper at the heel
    ctx.beginPath(); ctx.ellipse(-0.045, 0, 0.05, 0.045, 0, 0, Math.PI * 2); ctx.fill();
  }

  function drawGroove(ctx) {
    var half = XmasSnow.CFG.GROOVE / 2 + 0.02;         // a little over, so the pieces of a curve join
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(-half, -0.026, half * 2, 0.052);
    ctx.fillStyle = 'rgba(52,100,158,0.85)';
    ctx.fillRect(-half, -0.014, half * 2, 0.028);
  }

  /** The sleigh's track: two runners, and the snow between them trodden by paws */
  function drawSled(ctx) {
    var half = XmasSnow.CFG.SLED / 2 + 0.025;
    ctx.fillStyle = 'rgba(128,146,196,0.22)';
    ctx.fillRect(-half + 0.025, -0.2, half * 2 - 0.05, 0.4);
    [[-0.1, -0.1], [0.08, 0.09], [0.02, -0.02]].forEach(function(at) {
      ctx.fillStyle = 'rgba(104,122,180,0.6)';
      ctx.beginPath(); ctx.ellipse(at[0], at[1], 0.05, 0.04, 0, 0, Math.PI * 2); ctx.fill();
    });
    [-0.26, 0.26].forEach(function(y) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(-half, y - 0.045, half * 2, 0.09);
      ctx.fillStyle = 'rgba(96,114,174,0.85)';
      ctx.fillRect(-half, y - 0.028, half * 2, 0.056);
    });
  }

  /** A husky's paw: a pad and four toes */
  function drawPaw(ctx) {
    function pads(grow, colour) {
      ctx.fillStyle = colour;
      ctx.beginPath(); ctx.ellipse(-0.035, 0, 0.065 + grow, 0.07 + grow, 0, 0, Math.PI * 2); ctx.fill();
      [[0.035, -0.085], [0.085, -0.032], [0.085, 0.032], [0.035, 0.085]].forEach(function(t) {
        ctx.beginPath(); ctx.ellipse(t[0], t[1], 0.034 + grow, 0.025 + grow, 0, 0, Math.PI * 2); ctx.fill();
      });
    }
    pads(0.014, 'rgba(255,255,255,0.85)');
    pads(0, 'rgba(84,102,164,0.95)');
  }

  /** A fox's paw: the husky's, small and narrow */
  function drawFox(ctx) {
    ctx.scale(0.72, 0.6);
    drawPaw(ctx);
  }

  function prints(ctx, list) {
    [[0.016, 'rgba(255,255,255,0.85)'], [0, 'rgba(84,102,164,0.95)']].forEach(function(pass) {
      ctx.fillStyle = pass[1];
      list.forEach(function(p) {
        ctx.beginPath(); ctx.ellipse(p[0], p[1], p[2] + pass[0], p[3] + pass[0], 0, 0, Math.PI * 2); ctx.fill();
      });
    });
  }

  /** One bound of a squirrel: the big hind feet land ahead of the small front ones */
  function drawBound(ctx) {
    prints(ctx, [[0.08, -0.075, 0.06, 0.026], [0.08, 0.075, 0.06, 0.026], [-0.07, -0.035, 0.028, 0.024], [-0.07, 0.035, 0.028, 0.024]]);
  }

  /** A bird's foot: three toes forward and one back */
  function drawClaw(ctx) {
    [['rgba(255,255,255,0.8)', 0.034], ['rgba(84,102,164,0.95)', 0.018]].forEach(function(pass) {
      ctx.strokeStyle = pass[0];
      ctx.lineWidth = pass[1];
      ctx.lineCap = 'round';
      ctx.beginPath();
      [[0.07, 0], [0.05, -0.045], [0.05, 0.045], [-0.05, 0]].forEach(function(t) { ctx.moveTo(0, 0); ctx.lineTo(t[0], t[1]); });
      ctx.stroke();
    });
  }

  /** Frames <kind>_<heading> */
  function paintMarks(scene) {
    if (scene.textures.exists(MARKS)) return;
    var n = XmasSnow.CFG.HEADINGS, kinds = [['foot', drawFoot], ['groove', drawGroove], ['sled', drawSled], ['paw', drawPaw],
      ['fox', drawFox], ['bound', drawBound], ['claw', drawClaw]];
    var c = document.createElement('canvas');
    c.width = MARK_COLS * MARK_W;
    c.height = Math.ceil(n * kinds.length / MARK_COLS) * MARK_H;
    var ctx = c.getContext('2d');
    var tex = scene.textures.addCanvas(MARKS, c);
    kinds.forEach(function(kind, k) {
      for (var h = 0; h < n; h++) {
        var at = k * n + h, x = (at % MARK_COLS) * MARK_W, y = Math.floor(at / MARK_COLS) * MARK_H;
        ctx.save();
        ctx.translate(x + MARK_W / 2, y + MARK_H / 2);
        ctx.transform(TILE_W / 2, TILE_H / 2, -TILE_W / 2, TILE_H / 2, 0, 0);     // tiles on the ground -> px on screen
        ctx.rotate(h / n * Math.PI * 2);
        kind[1](ctx);
        ctx.restore();
        tex.add(kind[0] + '_' + h, 0, x, y, MARK_W, MARK_H);
      }
    });
    tex.refresh();
  }

  /** Everything painted here (idempotent) */
  function generate(scene) {
    paintGround(scene);
    paintMarks(scene);
    var paint = IsoTextures.canvasTexture;
    // the blue shade whatever stands on the snow rests in
    paint(scene, 'xmas_shade', 128, 64, function(ctx) {
      ctx.scale(1, 0.5);
      var g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
      g.addColorStop(0, 'rgba(48,64,120,0.62)');
      g.addColorStop(0.55, 'rgba(56,74,132,0.32)');
      g.addColorStop(1, 'rgba(60,80,140,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    });
    // warm light lying on the snow. Painted over it, not added to it: the snow is nearly white
    // already, and added light burns out on it while the lanes beside it turn orange
    paint(scene, 'xmas_pool', 256, 128, function(ctx) {
      ctx.scale(1, 0.5);
      var g = ctx.createRadialGradient(128, 128, 4, 128, 128, 126);
      g.addColorStop(0, 'rgba(255,226,178,0.85)');
      g.addColorStop(0.35, 'rgba(255,214,166,0.5)');
      g.addColorStop(0.7, 'rgba(255,206,160,0.16)');
      g.addColorStop(1, 'rgba(255,200,160,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    });
    // the same pool in white, for coloured light: the tree's bulbs tint it
    paint(scene, 'xmas_pool_white', 256, 128, function(ctx) {
      ctx.scale(1, 0.5);
      var g = ctx.createRadialGradient(128, 128, 4, 128, 128, 126);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.4, 'rgba(255,255,255,0.5)');
      g.addColorStop(0.75, 'rgba(255,255,255,0.14)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    });
    paint(scene, 'xmas_bulb', 16, 16, function(ctx) {
      var g = ctx.createRadialGradient(8, 8, 0.5, 8, 8, 8);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.85)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 16, 16);
    });
    paint(scene, 'xmas_flake', 16, 16, function(ctx) {
      var g = ctx.createRadialGradient(8, 8, 0.5, 8, 8, 7.5);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.9)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 16, 16);
    });
    // what a character has over the head: something to ask, or still thinking it over
    [['xmas_ask', '?', '#fff6da', '#c62828'], ['xmas_wait', '…', '#e3e9f8', '#5a6a94']].forEach(function(b) {
      paint(scene, b[0], 44, 52, function(ctx) {
        ctx.fillStyle = b[2];
        ctx.strokeStyle = b[3];
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.arc(22, 20, 17, Math.PI * 0.62, Math.PI * 2.38);
        ctx.lineTo(22, 48);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = b[3];
        ctx.font = 'bold 27px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b[1], 22, b[1] === '?' ? 21 : 15);
      });
    });
    // the sparkle that gives a hidden present away
    paint(scene, 'xmas_glint', 32, 32, function(ctx) {
      ctx.fillStyle = '#fffbe6';
      ctx.beginPath();
      for (var k = 0; k < 8; k++) {
        var r = k % 2 ? 3 : 15, a = k * Math.PI / 4;
        ctx[k ? 'lineTo' : 'moveTo'](16 + Math.cos(a) * r, 16 + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    });
    // dark water in a broken rim of ice
    paint(scene, 'xmas_hole', 112, 60, function(ctx) {
      function ring(rx, ry, wild) {
        ctx.beginPath();
        for (var k = 0; k < 14; k++) {
          var a = k / 14 * Math.PI * 2, out = 1 + (k % 2 ? wild : -wild) * (0.6 + 0.4 * Math.sin(k * 5.1));
          ctx[k ? 'lineTo' : 'moveTo'](56 + Math.cos(a) * rx * out, 30 + Math.sin(a) * ry * out);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.95)'; ring(50, 25, 0.06);
      ctx.fillStyle = '#7fb6d9'; ring(42, 20, 0.06);
      ctx.fillStyle = '#1d4468'; ring(36, 16, 0.05);
    });
    paint(scene, 'xmas_strap', 32, 6, function(ctx) {
      ctx.fillStyle = '#8f1d22'; ctx.fillRect(0, 0, 32, 6);
      ctx.fillStyle = '#e0474c'; ctx.fillRect(0, 1, 32, 3);
    });
    // snow haze closing in toward the edges of the screen
    paint(scene, 'xmas_haze', 512, 512, function(ctx) {
      var g = ctx.createRadialGradient(256, 256, 130, 256, 256, 362);
      g.addColorStop(0, 'rgba(176,192,234,0)');
      g.addColorStop(0.6, 'rgba(176,192,234,0.22)');
      g.addColorStop(1, 'rgba(176,192,234,0.72)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
    });
  }

  // ---------------------------------------------------------------------------
  // Kit sprites
  // ---------------------------------------------------------------------------

  function loadKit(scene) {
    scene.load.json(KIT_JSON, KIT_DIR + 'christmas.json');
  }

  /** @returns {number} images queued */
  function queueKitImages(scene) {
    kit = scene.cache.json.exists(KIT_JSON) ? scene.cache.json.get(KIT_JSON) : null;
    var names = kit && kit.sprites ? Object.keys(kit.sprites) : [];
    names.forEach(function(n) { scene.load.image('xk_' + n, KIT_DIR + kit.sprites[n].file); });
    return names.length;
  }

  /** @returns {Object|null} { key, w, h, anchor, footprint, light } */
  function sprite(scene, name) {
    if (!kit || !kit.sprites[name] || !scene.textures.exists('xk_' + name)) return null;
    var s = kit.sprites[name];
    return { key: 'xk_' + name, w: s.w, h: s.h, anchor: s.anchor, footprint: s.footprint || { w: 1, h: 1 }, light: s.light || null };
  }

  return {
    GROUND: GROUND,
    MARKS: MARKS,
    VARIANTS: VARIANTS,
    groundFrameList: groundFrameList,
    groundFrames: groundFrames,
    propFor: propFor,
    generate: generate,
    loadKit: loadKit,
    queueKitImages: queueKitImages,
    sprite: sprite
  };
})();
