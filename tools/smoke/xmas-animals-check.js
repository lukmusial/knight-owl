#!/usr/bin/env node
/**
 * Forest animals check of Santa's village (isometric view).
 *
 *   node tools/smoke/xmas-animals-check.js [--out docs/screenshots] [--reduced] [--port 8101]
 *
 * Plays the Christmas level in headless Chrome on the GPU, puts Mr Owl a few
 * tiles from one animal of each kind, and looks whether it is drawn, then
 * steps up to it and looks whether it goes: the fox runs and leaves its
 * prints, the squirrel is gone under a tree, the birds are up in the air and
 * then on a treetop. Writes xmas-animal-<kind>.png. Exits 1 when a check fails.
 */
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');

const ROOT = path.resolve(__dirname, '..', '..');
const args = process.argv.slice(2);
function opt(name, def) { const i = args.indexOf(name); return i === -1 ? def : args[i + 1]; }
const PORT = Number(opt('--port', 8101));
const OUT = path.resolve(ROOT, opt('--out', 'docs/screenshots'));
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
    if (args.includes('--reduced')) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.setViewport({ width: 1280, height: 800 });
    await page.evaluateOnNewDocument(seed => { document.addEventListener('DOMContentLoaded', () => {
      const make = XmasModel.generate; XmasModel.generate = (s, o) => { const L = make(seed, o); L.letterRead = true; L.villagers.concat(L.lakeHusky).forEach(v => { v.helped = true; }); return L; };      // nobody stops him to talk
    }); }, SEED);
    await page.goto(`http://localhost:${PORT}/isometric.html?name=Wild&action=new&level=christmas&music=none`);
    await page.waitForFunction(() => window.ProtoXmas && ProtoXmas.getScene(), { timeout: 120000 });
    await wait(1500);

    const look = id => page.evaluate(i => {
      const s = ProtoXmas.getScene(), a = s.animals.wild.list[i], img = s.animals.sprites()[i], o = GridKit.owlPos(ProtoXmas.getLevel());
      return { state: a.state, up: a.up, perch: !!a.perch, seen: img.visible && img.alpha > 0.4, alpha: img.alpha, from: Math.hypot(a.x - o.x, a.y - o.y), x: a.x, y: a.y, made: s.animals.wild.prints.made };
    }, id);
    const until = async (id, ok, ms) => { const t0 = Date.now(); let r; do { r = await look(id); if (ok(r)) return r; await wait(60); } while (Date.now() - t0 < ms); return r; };
    /** Put him on free ground about `d` tiles from an animal, away from any tree that would hide it */
    const beside = (id, d) => page.evaluate((i, far) => {
      const L = ProtoXmas.getLevel(), a = ProtoXmas.getScene().animals.wild.list[i];
      let best = null;
      L.tiles.forEach(t => { if (!t.walk || t.kind === 'ice') return; const off = Math.abs(Math.hypot(t.gx - a.x, t.gy - a.y) - far); if (!best || off < best.off) best = { off, t }; });
      ProtoXmas.teleport(best.t.gx, best.t.gy);
    }, id, d);

    for (const kind of await page.evaluate(() => XmasWildlife.ORDER)) {
      const id = await page.evaluate(k => ProtoXmas.getScene().animals.wild.list.find(a => a.kind === k).id, kind);
      const flee = await page.evaluate(k => XmasWildlife.KINDS[k].flee, kind);
      await beside(id, flee + 1.2);
      const near = await until(id, r => r.seen, 8000);
      check(near.seen, `${kind}: to be seen ${near.from.toFixed(1)} tiles away (${near.state}, alpha ${near.alpha.toFixed(2)})`);
      await wait(700);
      await page.screenshot({ path: path.join(OUT, `xmas-animal-${kind}.png`) });
      await beside(id, 1.2);
      const off = await until(id, r => ['run', 'fly', 'hide'].includes(r.state), 5000);
      check(['run', 'fly', 'hide'].includes(off.state), `${kind}: off when he comes close (${off.state})`);
      if (kind === 'fox') {
        const ran = await until(id, r => r.state !== 'run' && r.from > flee, 15000);
        check(ran.from > flee && ran.made > 3, `${kind}: ran ${ran.from.toFixed(1)} tiles away and left prints (${ran.made})`);
      } else if (kind === 'squirrel') {
        const gone = await until(id, r => r.state === 'hide' && !r.seen, 15000);
        check(gone.state === 'hide' && !gone.seen, `${kind}: gone under a tree`);
      } else {
        const down = await until(id, r => r.state !== 'fly', 15000);
        check(down.from > 4, `${kind}: down again ${down.from.toFixed(1)} tiles away${down.perch ? ', on a treetop' : ''}`);
        if (down.perch) {
          await page.evaluate(i => { const a = ProtoXmas.getScene().animals.wild.list[i]; a.left = 60; }, id);
          await beside(id, 2.4);
          await until(id, r => r.seen, 8000);
          await wait(500);
          await page.screenshot({ path: path.join(OUT, `xmas-animal-${kind}-perched.png`) });
        }
      }
    }
    check(errors.length === 0, 'no errors on the page' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  } catch (e) {
    check(false, e.message);
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
  console.log(failed ? failed + ' check(s) failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
