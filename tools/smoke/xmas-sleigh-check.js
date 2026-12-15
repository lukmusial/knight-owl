#!/usr/bin/env node
/**
 * Dog sleigh check of Santa's village (isometric view).
 *
 *   node tools/smoke/xmas-sleigh-check.js [--out docs/screenshots] [--phone] [--reduced] [--port 8098]
 *
 * Plays the Christmas level in headless Chrome on the GPU: no sleigh before
 * the first husky, then one by the tree; Mr Owl gets on with the button,
 * drives with five huskies, leaves a track, is stopped at the lake and told
 * why, reloads the page and is still on it, gets off, and follows the paw
 * prints to the lost husky. Writes xmas-sleigh-*.png. Exits 1 when a check
 * fails.
 */
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');

const ROOT = path.resolve(__dirname, '..', '..');
const args = process.argv.slice(2);
function opt(name, def) { const i = args.indexOf(name); return i === -1 ? def : args[i + 1]; }
const PORT = Number(opt('--port', 8098));
const OUT = path.resolve(ROOT, opt('--out', 'docs/screenshots'));
const PHONE = args.includes('--phone');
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
  let browser, page;
  const errors = [];
  try {
    await wait(700);
    browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 60000, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
    page = await browser.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(r.status() + ' ' + r.url()); });
    if (args.includes('--reduced')) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.setViewport(PHONE ? { width: 412, height: 915, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1280, height: 800 });
    await page.evaluateOnNewDocument(seed => { document.addEventListener('DOMContentLoaded', () => {
      const make = XmasModel.generate;
      XmasModel.generate = (s, o) => { const L = make(seed, o); L.letterRead = true; return L; };
    }); }, SEED);
    const open = async action => {
      await page.goto(`http://localhost:${PORT}/isometric.html?name=Sleigh&action=${action}&level=christmas&music=none`);
      await page.waitForFunction(() => window.ProtoXmas && ProtoXmas.getScene(), { timeout: 60000 });
      await wait(1200);
    };
    const shot = name => page.screenshot({ path: path.join(OUT, 'xmas-sleigh-' + name + (PHONE ? '-phone' : '') + '.png') });
    const button = () => page.evaluate(() => { const b = document.querySelector('.hud-action'); return b ? b.getAttribute('data-action') : null; });
    const toast = re => page.waitForFunction(src => new RegExp(src).test((document.querySelector('.toast') || document.body).textContent), { timeout: 20000 }, re).then(() => true, () => false);
    const state = () => page.evaluate(() => {
      const L = ProtoXmas.getLevel(), t = ProtoXmas.getScene().team;
      return { riding: XmasSleigh.riding(L), x: L.owl.x, y: L.owl.y, speed: L.sleigh.speed, dogs: t.dogs().length, shown: t.sleigh().visible && t.sleigh().alpha > 0.5, owl: ProtoXmas.getScene().player.alpha };
    });
    /** Nobody stops him to talk while something else is being looked at */
    const hush = () => page.evaluate(() => { const L = ProtoXmas.getLevel(); L.villagers.concat(L.lakeHusky).forEach(v => { v.retryAt = Infinity; }); });
    const win = ids => page.evaluate(list => { const L = ProtoXmas.getLevel(); list.forEach(id => XmasQuest.settle(L, id, true)); ProtoXmas.getScene().folk.refresh(); }, ids);
    const beside = () => page.evaluate(() => { const L = ProtoXmas.getLevel(), p = XmasSleigh.place(L); ProtoXmas.teleport(Math.round(p.x), Math.round(p.y) + 1); });

    console.log('the sleigh in the square');
    await open('new');
    await hush();
    await beside();
    await wait(400);
    check(!(await state()).shown && await button() === null, 'no sleigh before the first husky');
    await win(['bruno']);
    await beside();
    await wait(1600);
    let s = await state();
    check(s.shown && s.dogs === 1, 'it stands there with one husky');
    check(await button() === 'on', 'and a button to get on');
    await shot('first');

    console.log('driving');
    await win(['renia', 'lost_husky', 'gang', 'lake_husky']);
    await wait(2600);
    await shot('parked');
    await beside();
    await wait(400);
    await page.evaluate(() => document.querySelector('.hud-action').click());
    await wait(300);
    s = await state();
    check(s.riding && s.owl === 0 && await button() === 'off', 'he sits on it');
    const went = await page.evaluate(async () => {
      const L = ProtoXmas.getLevel(), to = XmasModel.spot(L, 'stable'); let far = 0, top = 0, x = L.owl.x, y = L.owl.y;
      XmasSleigh.goTo(L, to.gx, to.gy);
      const t0 = L.clockMs;             // the level's own clock: a slow machine drives slower, not less far
      while (L.sleigh.path.length && L.clockMs - t0 < 9000) {
        await new Promise(requestAnimationFrame);
        far += Math.hypot(L.owl.x - x, L.owl.y - y); x = L.owl.x; y = L.owl.y; top = Math.max(top, L.sleigh.speed);
        if (far > 8 && !window.__mid) { window.__mid = true; break; }
      }
      return { far, top };
    });
    await shot('driving');
    check(went.far > 7 && went.top > 4.5, `it goes where it is sent (${went.far.toFixed(1)} tiles, ${went.top.toFixed(1)} a second at best)`);
    await page.waitForFunction(() => ProtoXmas.getScene().snow.marks.filter(m => m.kind === 'sled').length > 24 || !ProtoXmas.getLevel().sleigh.path.length, { timeout: 30000 });
    const marks = await page.evaluate(() => ProtoXmas.getScene().snow.marks.filter(m => m.kind === 'sled').length);
    check(marks > 12, `and leaves a track (${marks} pieces)`);
    await shot('track');

    console.log('at the lake');
    await page.evaluate(() => {
      const L = ProtoXmas.getLevel(), p = XmasModel.spot(L, 'pier');
      XmasSleigh.goTo(L, p.gx, p.gy);
    });
    const c0 = await page.evaluate(() => ProtoXmas.getLevel().clockMs), w0 = Date.now();
    await page.waitForFunction(from => { const L = ProtoXmas.getLevel(); return !L.sleigh.path.length || L.clockMs - from > 40000; }, { timeout: 180000, polling: 200 }, c0);
    const took = await page.evaluate(() => ({ clock: ProtoXmas.getLevel().clockMs, left: ProtoXmas.getLevel().sleigh.path.length, fps: ProtoXmas.getScene().game.loop.actualFps }));
    check(took.left === 0, `the way there takes ${((took.clock - c0) / 1000).toFixed(0)} s of the game, ${((Date.now() - w0) / 1000).toFixed(0)} s here at ${took.fps.toFixed(0)} fps`);
    const told = toast('onto the ice');                  // it comes up and goes again while he is still pushing
    await page.evaluate(() => new Promise(res => {
      const L = ProtoXmas.getLevel(), lake = L.plan.lake, t0 = L.clockMs;
      (function go() {
        const f = L.sleigh.front, d = Math.hypot(lake.gx - f.x, lake.gy - f.y);
        if (L.clockMs - t0 > 2500) { ProtoXmas.setSteer(0, 0); res(); return; }
        ProtoXmas.setSteer((lake.gx - f.x) / d, (lake.gy - f.y) / d);
        requestAnimationFrame(go);
      })();
    }));
    check(await told, 'the huskies stop at the ice, and he is told why');
    await shot('ice');

    console.log('continuing a saved run');
    await page.waitForFunction(() => ProtoXmas.getLevel().sleigh.speed === 0, { timeout: 20000 });
    const before = await state();
    await page.evaluate(() => ProtoSession.autoSave());
    await open('continue');
    s = await state();
    check(s.riding && Math.hypot(s.x - before.x, s.y - before.y) < 0.2 && s.dogs === 5, `still on it, in the same place, with all five (${s.riding ? 'on' : 'off'}, ${Math.hypot(s.x - before.x, s.y - before.y).toFixed(2)} tiles away, ${s.dogs} huskies)`);
    await page.evaluate(() => document.querySelector('.hud-action').click());
    await wait(400);
    s = await state();
    check(!s.riding && s.owl === 1 && await button() === 'on', 'and off it');
    await shot('off');

    console.log('the lost husky');
    await open('new');
    await hush();
    await page.evaluate(() => { const L = ProtoXmas.getLevel(), t = XmasQuest.byId(L, 'lost_husky').trail[0]; ProtoXmas.teleport(t.gx, t.gy); });
    check(await page.evaluate(() => { const L = ProtoXmas.getLevel(); return XmasModel.setPath(L, XmasQuest.byId(L, 'lost_husky').trail.slice(0, -1)).length > 2; }), 'paw prints to follow');
    check(await toast('Paw prints'), 'and he notices them');
    await shot('paws');
    await page.waitForFunction(() => !ProtoXmas.getLevel().owl.path.length, { timeout: 20000 });
    await page.evaluate(() => { XmasQuest.byId(ProtoXmas.getLevel(), 'lost_husky').retryAt = 0; });
    await wait(700);
    check(await page.evaluate(() => ProtoXmas.isBusy() && /Lost Husky/.test(document.body.textContent)), 'they end at the husky');
    await shot('found');

    console.log('the snow fort');
    await page.evaluate(() => { document.querySelectorAll('.xmas-actions button')[0].click(); const L = ProtoXmas.getLevel(), f = XmasModel.spot(L, 'fort'); ProtoXmas.teleport(f.gx, f.gy); });
    await wait(1200);
    await shot('fort');
    check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join('; ') : ''));
  } catch (e) {
    check(false, e.message + (errors.length ? ' | ' + errors.join('; ') : ''));
    if (page) await page.screenshot({ path: path.join(OUT, 'xmas-sleigh-stuck.png') }).catch(() => {});
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
  console.log(failed ? failed + ' check(s) failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
