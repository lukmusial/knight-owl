#!/usr/bin/env node
/**
 * Pinch zoom check of the outdoor levels: Santa's village and its big map.
 *
 *   node tools/smoke/xmas-zoom-check.js [--out docs/screenshots] [--port 8100]
 *
 * Headless Chrome with a phone's screen, two fingers sent through the
 * DevTools protocol. The village view zooms with them, does not jump when a
 * second pinch starts, stands still meanwhile, and one finger steers again
 * straight after, also when the pinch was cancelled or a finger was lifted and
 * put back in the middle of it; the snowfall does not race across the screen
 * while the view zooms. On the big map what lies between the fingers stays there,
 * one finger pans, and a tap after a pinch still walks. Writes
 * xmas-zoom-*.png. Exits 1 when a check fails.
 */
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');

const ROOT = path.resolve(__dirname, '..', '..');
const args = process.argv.slice(2);
function opt(name, def) { const i = args.indexOf(name); return i === -1 ? def : args[i + 1]; }
const PORT = Number(opt('--port', 8100));
const OUT = path.resolve(ROOT, opt('--out', 'docs/screenshots'));
const PHONE = true;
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
      await page.goto(`http://localhost:${PORT}/isometric.html?name=Zoom&action=${action}&level=christmas&music=none`);
      await page.waitForFunction(() => window.ProtoXmas && ProtoXmas.getScene(), { timeout: 60000 });
      await wait(1200);
    };
    const shot = name => page.screenshot({ path: path.join(OUT, 'xmas-zoom-' + name + (PHONE ? '-phone' : '') + '.png') });
    const cdp = await page.target().createCDPSession();
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, id) => ({ x: p[0], y: p[1], id })) });
    /** Two fingers about (x, y), from `a` to `b` pixels apart; `after` is called before they lift */
    const pinch = async (x, y, a, b, after) => {
      const at = d => [[x - d / 2, y], [x + d / 2, y]];
      await touch('touchStart', [at(a)[0]]);
      await wait(60);
      await touch('touchStart', at(a));
      await wait(120);
      for (let i = 1; i <= 10; i++) { await touch('touchMove', at(a + (b - a) * i / 10)); await wait(40); }
      await wait(150);
      const got = after ? await after() : null;
      await touch('touchEnd', [at(b)[0]]);
      await wait(60);
      await touch('touchEnd', []);
      await wait(200);
      return got;
    };
    const zoom = () => page.evaluate(() => ProtoXmas.getScene().cameras.main.zoom);
    const owl = () => page.evaluate(() => { const o = ProtoXmas.getLevel().owl; return { x: o.x, y: o.y }; });
    const gone = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

    await open('new');
    await page.evaluate(() => { ProtoXmas.getLevel().villagers.forEach(v => { v.retryAt = Infinity; }); });
    // Santa's letter is up first, if nobody has read it
    await page.evaluate(() => { const b = document.querySelector('#xmas-letter .btn'); if (b) b.click(); });
    await page.waitForFunction(() => !ProtoXmas.isBusy(), { timeout: 8000 });
    const mid = { x: 195, y: 360 };

    console.log('the village');
    const z0 = await zoom(), p0 = await owl();
    await pinch(mid.x, mid.y, 220, 110);
    const z1 = await zoom();
    check(Math.abs(z1 / z0 - 0.5) < 0.08, 'fingers closing to half zoom out to half: ' + z0.toFixed(2) + ' to ' + z1.toFixed(2));
    check(gone(p0, await owl()) < 0.4, 'Mr Owl stays where he is');
    await shot('out');
    let first = 0;
    await touch('touchStart', [[mid.x - 40, mid.y]]);
    await wait(50);
    await touch('touchStart', [[mid.x - 40, mid.y], [mid.x + 40, mid.y]]);
    await wait(250);
    first = await zoom();
    await touch('touchEnd', []);
    await wait(200);
    check(Math.abs(first - z1) < 0.02, 'a second pinch starts from there: ' + first.toFixed(2));
    await pinch(mid.x, mid.y, 80, 240);
    check(await zoom() > z1 * 2, 'and opens it up again: ' + (await zoom()).toFixed(2));
    await shot('in');
    const p1 = await owl();
    await touch('touchStart', [[mid.x, mid.y]]);
    for (let i = 1; i <= 5; i++) { await touch('touchMove', [[mid.x + i * 12, mid.y + i * 8]]); await wait(40); }
    await wait(1200);
    await touch('touchEnd', []);
    check(gone(p1, await owl()) > 0.5, 'one finger steers right after: ' + gone(p1, await owl()).toFixed(1) + ' tiles');

    const steer = async () => {
      const from = await owl();
      await touch('touchStart', [[mid.x, mid.y]]);
      for (let i = 1; i <= 5; i++) { await touch('touchMove', [[mid.x - i * 12, mid.y + i * 8]]); await wait(40); }
      await wait(1000);
      await touch('touchEnd', []);
      await wait(200);
      return gone(from, await owl());
    };
    // the system takes the touches over (a notification shade, the back gesture): a cancel, not an end
    await touch('touchStart', [[mid.x - 60, mid.y]]);
    await wait(50);
    await touch('touchStart', [[mid.x - 60, mid.y], [mid.x + 60, mid.y]]);
    for (let i = 1; i <= 5; i++) { await touch('touchMove', [[mid.x - 60 - i * 6, mid.y], [mid.x + 60 + i * 6, mid.y]]); await wait(40); }
    await touch('touchCancel', []);
    await wait(300);
    const afterCancel = await steer();
    check(afterCancel > 0.5, 'a cancelled pinch leaves one finger steering: ' + afterCancel.toFixed(1) + ' tiles');

    // a finger lifted and put back nearer the other in the middle of a pinch
    const zr = await zoom();
    await touch('touchStart', [[mid.x - 100, mid.y]]);
    await wait(50);
    await touch('touchStart', [[mid.x - 100, mid.y], [mid.x + 100, mid.y]]);
    await wait(150);
    await touch('touchEnd', [[mid.x - 100, mid.y]]);
    await wait(150);
    await touch('touchStart', [[mid.x - 100, mid.y], [mid.x - 70, mid.y]]);
    await wait(250);
    const zBack = await zoom();
    await touch('touchEnd', []);
    await wait(300);
    check(Math.abs(zBack / zr - 1) < 0.05, 'a finger put back does not jump the zoom: ' + zr.toFixed(2) + ' to ' + zBack.toFixed(2));
    const afterLift = await steer();
    check(afterLift > 0.5, 'and one finger steers after it: ' + afterLift.toFixed(1) + ' tiles');

    // the snow: while it falls, a pinch moves the flakes no more than their own drift does
    const snowing = await page.evaluate(() => {
      const L = ProtoXmas.getLevel(), S = ProtoXmas.getScene();
      for (let t = 0; t < 600000; t += 1000) if (CemRain.strengthAt(S.snow.sched, t) > 0.9) { L.clockMs = t; return true; }
      return false;
    });
    const flakes = () => page.evaluate(() => ProtoXmas.getScene().flakes.filter(f => f.visible).slice(0, 60).map(f => [f.x, f.y]));
    const drift = (a, b) => { const d = a.slice(0, Math.min(a.length, b.length)).map((p, i) => Math.abs(p[0] - b[i][0])).sort((x, y) => x - y); return d.length ? d[d.length >> 1] : 0; };
    await wait(600);
    const s0 = await flakes();
    await wait(700);
    const s1 = await flakes();
    await pinch(mid.x, mid.y, 200, 110);
    const s2 = await flakes();
    const still = drift(s0, s1), zoomed = drift(s1, s2);
    check(snowing && s1.length > 20, 'it snows (' + s1.length + ' flakes)');
    check(zoomed < still * 3 + 30, 'a pinch does not send the snow flying: ' + zoomed.toFixed(0) + ' px sideways against ' + still.toFixed(0) + ' px without one');

    console.log('the big map');
    await page.evaluate(() => { const L = ProtoXmas.getLevel(); for (let i = 0; i < L.seen.length; i++) L.seen[i] = 1; L.seenVersion++; ProtoXmas.openMap(); });
    await wait(500);
    const view = () => page.evaluate(() => { const v = document.querySelector('.cem-map-view'), c = document.querySelector('.cem-map-canvas'), r = v.getBoundingClientRect(), q = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, cx: q.left, cy: q.top, cw: q.width }; });
    const v0 = await view();
    await shot('map');
    check(v0.cw > v0.w * 1.5, 'it opens as high as a tall screen');
    const at = { x: v0.x + v0.w / 2, y: v0.y + v0.h / 2 };
    const spot = v => ({ x: (at.x - v.cx) / v.cw, y: (at.y - v.cy) / v.cw });
    const v1 = await pinch(at.x, at.y, 110, 210, view);
    check(v1.cw / v0.cw > 1.7, 'the fingers open it up ' + (v1.cw / v0.cw).toFixed(1) + ' times');
    check(Math.abs(spot(v1).x - spot(v0).x) < 0.02, 'what is between them stays there');
    await shot('map-in');
    await touch('touchStart', [[at.x, at.y]]);
    for (let i = 1; i <= 6; i++) { await touch('touchMove', [[at.x - i * 10, at.y]]); await wait(30); }
    await touch('touchEnd', []);
    const v2 = await view();
    check(Math.abs(v1.cx - v2.cx - 60) < 15, 'one finger pans it: ' + (v1.cx - v2.cx).toFixed(0) + ' px');
    check(await page.evaluate(() => !!document.getElementById('cem-map-modal')), 'and it is still open');
    await pinch(at.x, at.y, 250, 40);
    const v3 = await view();
    check(Math.abs(v3.cw / v3.w - 1) < 0.05, 'closed again all of it fits');
    await shot('map-all');
    const tap = await page.evaluate(() => { const L = ProtoXmas.getLevel(), c = document.querySelector('.cem-map-canvas'), r = c.getBoundingClientRect(), s = XmasModel.spot(L, 'square');
      const w = XmasMinimap.project(L.W, 0).x - XmasMinimap.project(0, L.H).x, k = r.width / w, p = XmasMinimap.project(s.gx, s.gy); return { x: r.left + r.width / 2 + (p.x - (XmasMinimap.project(L.W, 0).x + XmasMinimap.project(0, L.H).x) / 2) * Math.min(k, r.height / (XmasMinimap.project(L.W, L.H).y + 7)), y: r.top + r.height / 2 + (p.y - (XmasMinimap.project(L.W, L.H).y - 7) / 2) * k }; });
    await touch('touchStart', [[tap.x, tap.y]]);
    await wait(60);
    await touch('touchEnd', []);
    await wait(400);
    check(await page.evaluate(() => !document.getElementById('cem-map-modal') && ProtoXmas.getLevel().owl.path.length > 0), 'a tap still sends him there');
    check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join('; ') : ''));
  } catch (e) {
    check(false, e.message + (errors.length ? ' | ' + errors.join('; ') : ''));
    if (page) await page.screenshot({ path: path.join(OUT, 'xmas-zoom-stuck.png') }).catch(() => {});
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
  console.log(failed ? failed + ' check(s) failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
