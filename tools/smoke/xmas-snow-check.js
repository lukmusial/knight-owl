#!/usr/bin/env node
/**
 * Snow and ice check of Santa's village (isometric view).
 *
 *   node tools/smoke/xmas-snow-check.js [--out docs/screenshots] [--reduced] [--port 8096]
 *
 * Plays the Christmas level in headless Chrome on the GPU: walks Mr Owl in a
 * circle over the snow and looks for his footprints, lets it snow until they
 * are covered, then puts him on the lake, pushes him off, lets him glide and
 * looks for the grooves of his skates. Writes xmas-tracks.png,
 * xmas-snowfall.png and xmas-skating.png. `--reduced` runs it under
 * prefers-reduced-motion, where no flake may be on screen. Exits 1 when a
 * check fails.
 */
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');

const ROOT = path.resolve(__dirname, '..', '..');
const args = process.argv.slice(2);
function opt(name, def) { const i = args.indexOf(name); return i === -1 ? def : args[i + 1]; }
const PORT = Number(opt('--port', 8096));
const OUT = path.resolve(ROOT, opt('--out', 'docs/screenshots'));
const REDUCED = args.includes('--reduced');
const CHROME = opt('--chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
const SEED = 7;
const wait = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
function check(ok, what) {
  console.log('  ' + (ok ? 'ok   ' : 'FAIL ') + what);
  if (!ok) failed++;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', path.join(ROOT, 'www')], { stdio: 'ignore' });
  let browser;
  try {
    await wait(700);
    browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(r.status() + ' ' + r.url()); });
    if (REDUCED) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.setViewport({ width: 1280, height: 800 });
    await page.evaluateOnNewDocument(seed => { document.addEventListener('DOMContentLoaded', () => {
      const make = XmasModel.generate; XmasModel.generate = (s, o) => { const L = make(seed, o); L.letterRead = true; L.villagers.concat(L.lakeHusky).forEach(v => { v.helped = true; });      // nobody stops him to talk
      return L; };
    }); }, SEED);
    await page.goto(`http://localhost:${PORT}/isometric.html?name=Snow&action=new&level=christmas&music=none`);
    await page.waitForFunction(() => window.ProtoXmas && ProtoXmas.getScene(), { timeout: 60000 });
    await wait(1500);

    /** Hold a push for `ms` of the level's own clock, turning by `turn` radians a second */
    const push = (angle, turn, ms) => page.evaluate((a, w, dur) => new Promise(res => {
      const L = ProtoXmas.getLevel(), t0 = L.clockMs;
      (function go() {
        const t = L.clockMs - t0;
        if (t >= dur) { ProtoXmas.setSteer(0, 0); res(); return; }
        ProtoXmas.setSteer(Math.cos(a + w * t / 1000), Math.sin(a + w * t / 1000));
        requestAnimationFrame(go);
      })();
    }), angle, turn, ms);
    const marks = kind => page.evaluate(k => {
      const s = ProtoXmas.getScene();
      const of = s.snow.marks.filter(m => m.kind === k);
      return { made: of.length, shown: of.filter(m => s.markImgs[m.slot].cemShown !== false && s.markImgs[m.slot].alpha > 0.05).length };
    }, kind);

    // --- footprints ---
    await page.evaluate(() => { const p = XmasModel.spot(ProtoXmas.getLevel(), 'bears'); ProtoXmas.teleport(p.gx, p.gy); });
    await push(0, 1.6, 4200);
    await wait(700);
    let feet = await marks('foot');
    check(feet.made > 15 && feet.shown === feet.made, `he leaves footprints (${feet.made}, ${feet.shown} to be seen)`);
    await page.screenshot({ path: path.join(OUT, 'xmas-tracks.png') });

    // --- snowfall: the clock is wound to the middle of the first spell ---
    await page.evaluate(() => {
      const L = ProtoXmas.getLevel(), e = ProtoXmas.getScene().snow.sched.episodes[0];
      L.clockMs = e.start + 8000;
    });
    await wait(1500);
    const sky = () => page.evaluate(() => { const s = ProtoXmas.getScene(); return { strength: s.snow.strength, flakes: s.flakes.filter(f => f.visible).length }; });
    const snowing = await sky();
    check(snowing.strength > 0.9, `it snows when the schedule says so (${snowing.strength.toFixed(2)})`);
    check(REDUCED ? snowing.flakes === 0 : snowing.flakes > 100, `${snowing.flakes} flakes on screen`);
    await page.evaluate(() => { const s = ProtoXmas.getScene().snow; s.fallen += XmasSnow.CFG.FILL_S / 2; });
    await wait(600);
    await page.screenshot({ path: path.join(OUT, 'xmas-snowfall.png') });
    await page.evaluate(() => { const s = ProtoXmas.getScene().snow; s.fallen += XmasSnow.CFG.FILL_S; });
    await wait(900);
    feet = await marks('foot');
    check(feet.shown === 0, `fallen snow covers them (${feet.shown} left)`);

    // --- skating, under a clear sky again ---
    await page.evaluate(() => {
      const L = ProtoXmas.getLevel(), e = ProtoXmas.getScene().snow.sched.episodes[0];
      L.clockMs = e.end + 1000;
      ProtoXmas.teleport(L.plan.lake.gx, L.plan.lake.gy);
    });
    await wait(500);
    await push(2.6, 1.9, 4600);
    const state = () => page.evaluate(() => { const s = ProtoXmas.getScene(), o = ProtoXmas.getLevel().owl; return { x: o.x, y: o.y, v: Math.hypot(o.vx || 0, o.vy || 0), clip: s.player.anims.currentAnim ? s.player.anims.currentAnim.key : '' }; });
    const let_go = await state();
    await page.screenshot({ path: path.join(OUT, 'xmas-skating.png') });
    await wait(500);
    const later = await state();
    check(let_go.v > 1.5, `he gathers speed (${let_go.v.toFixed(1)} tiles a second)`);
    check(Math.hypot(later.x - let_go.x, later.y - let_go.y) > 0.3 && later.v < let_go.v, 'and glides on when let go, slowing');
    check(REDUCED || /_glide_/.test(later.clip), 'standing on his skates (' + later.clip + ')');
    const grooves = await marks('groove');
    check(grooves.made > 30 && grooves.shown === grooves.made, `his skates mark the ice (${grooves.made} pieces)`);

    const perf = await page.evaluate(() => new Promise(res => {
      const s = ProtoXmas.getScene(); let n = 0, sum = 0; const run = s.updateSnowfall;
      s.updateSnowfall = function(d) { const t = performance.now(); run.call(s, d); sum += performance.now() - t; n++; };
      s.level.clockMs = s.snow.sched.episodes[0].start + 10000;
      setTimeout(() => { s.updateSnowfall = run; res((sum / n).toFixed(2)); }, 2000);
    }));
    console.log('  snowfall costs ' + perf + ' ms a frame');
    check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join('; ') : ''));
  } catch (e) {
    check(false, e.message);
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
  console.log(failed ? failed + ' check(s) failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
