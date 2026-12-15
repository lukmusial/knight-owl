#!/usr/bin/env node
/**
 * Check of the two fights of Santa's village and its ending (isometric view).
 *
 *   node tools/smoke/xmas-fights-check.js [--out docs/screenshots] [--phone] [--reduced] [--port 8099]
 *
 * Plays them in headless Chrome on the GPU: loses the snowball fight (and has
 * to wait), walks out of it, wins it and gets the husky; then, with everything
 * found, Trixie jumps out at Santa's door, the duel goes back to the start
 * after a wrong answer and is won, Santa thanks Mr Owl and the run ends. A
 * reload after the duel must not bring Trixie back. Writes xmas-fight-*.png.
 * Exits 1 when a check fails.
 *
 * --site dist/pages plays the GitHub Pages build of the village instead of
 * www/ (dist/pages/christmas/, served from a subpath as GitHub serves it).
 */
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');

const ROOT = path.resolve(__dirname, '..', '..');
const args = process.argv.slice(2);
function opt(name, def) { const i = args.indexOf(name); return i === -1 ? def : args[i + 1]; }
const PORT = Number(opt('--port', 8099));
const SITE = opt('--site', null);
// the built site is served from its parent, as GitHub Pages serves /knight-owl/
const DOCROOT = SITE ? path.dirname(path.resolve(ROOT, SITE)) : path.join(ROOT, 'www');
const BASE = 'http://localhost:' + PORT + (SITE ? '/' + path.basename(path.resolve(ROOT, SITE)) + '/christmas' : '');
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
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', DOCROOT], { stdio: 'ignore' });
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
      if (typeof XmasModel === 'undefined') return;                  // the start page
      const make = XmasModel.generate;
      XmasModel.generate = (s, o) => { const L = make(seed, o); L.letterRead = true; return L; };
    }); }, SEED);
    const open = async action => {
      await page.goto(`${BASE}/isometric.html?name=Ola&action=${action}&level=christmas&music=none`);
      await page.waitForFunction(() => window.ProtoXmas && ProtoXmas.getScene(), { timeout: 150000 });
      await wait(1200);
    };
    const shot = name => page.screenshot({ path: path.join(OUT, 'xmas-fight-' + name + (PHONE ? '-phone' : '') + '.png') });
    const until = (sel, ms) => page.waitForFunction(q => { const e = document.querySelector(q); return !!e && !e.classList.contains('hidden') && e.getClientRects().length > 0; }, { timeout: ms || 20000 }, sel).then(() => true);
    const click = sel => page.evaluate(q => document.querySelector(q).click(), sel);
    const goOn = async () => { await page.waitForFunction(() => !document.querySelector('#continue-btn').disabled, { timeout: 15000 }); await wait(200); await click('#continue-btn'); await page.waitForFunction(() => !ProtoXmas.isBusy(), { timeout: 8000 }); };
    // the questions the fights ask, so that they can be answered right or wrong on purpose
    const spy = () => page.evaluate(() => { if (window.__spy) return; window.__spy = true; window.__said = ''; const toast = UI.showToast; UI.showToast = function(m) { window.__said += m; return toast.apply(this, arguments); }; const was = Complexity.question; Complexity.question = function() { return (window.__q = was.apply(this, arguments)); }; });
    const ready = () => page.waitForFunction(() => { const l = document.querySelector('.arena-answers'); return !!l && l.children.length === 4 && !l.classList.contains('answered') && window.__q && document.querySelector('.arena-prompt').textContent === window.__q.prompt; }, { timeout: 25000 });
    const answer = async right => {
      await ready();
      await page.evaluate(r => { const i = window.__q.correctIndex; document.querySelectorAll('.arena-answers .answer-btn')[r ? i : (i + 1) % 4].click(); }, right);
    };
    const fits = () => page.evaluate(() => {
      const out = [], w = innerWidth, h = innerHeight;
      document.querySelectorAll('.arena-answers .answer-btn, .arena-question p, .arena-leave, .arena-score').forEach(e => {
        const r = e.getBoundingClientRect();
        if (r.left < 0 || r.right > w + 1 || r.bottom > h + 1 || e.scrollWidth > e.clientWidth + 2) out.push(e.className + ' "' + e.textContent.slice(0, 30) + '"');
      });
      return out;
    });
    const gang = () => page.evaluate(() => {
      const L = ProtoXmas.getLevel(), g = XmasQuest.byId(L, 'gang');
      g.retryAt = 0; L.spokeTo = null;
      const d = GridKit.DIRS8.map(q => ({ gx: g.gx + q.dx, gy: g.gy + q.dy })).filter(t => XmasModel.canEnter(L, t.gx, t.gy))[0];
      ProtoXmas.teleport(d.gx, d.gy);
    });

    console.log('the snowball fight, lost');
    await open('new');
    await spy();
    await gang();
    await until('.xmas-help');
    await wait(500);
    await shot('ask');
    await click('.xmas-help');
    await until('#xmas-arena.ready');
    await ready();
    await wait(700);
    await shot('snow');
    let out = await fits();
    check(!out.length, 'everything fits the screen' + (out.length ? ': ' + out.join(', ') : ''));
    for (let i = 0; i < 3; i++) {
      await answer(false);
      if (i === 0) { await wait(1150); await shot('snow-miss'); }
    }
    check(await until('#result-modal:not(.hidden)'), 'three wrong answers end it');
    check(await page.evaluate(() => !XmasArena.isOpen() && XmasQuest.byId(ProtoXmas.getLevel(), 'gang').retryAt > 0 && !ProtoXmas.getLevel().huskies.length), 'no husky, and a short wait');
    await wait(500);
    await shot('snow-lost');
    await goOn();
    await wait(500);

    console.log('walking out of it');
    await gang();
    await until('.xmas-help');
    await click('.xmas-help');
    await until('#xmas-arena.ready');
    await ready();
    await click('.arena-leave');
    await wait(500);
    check(await page.evaluate(() => !document.getElementById('xmas-arena') && !ProtoXmas.isBusy()), 'back in the village');

    console.log('the snowball fight, won');
    await page.evaluate(() => { const L = ProtoXmas.getLevel(), s = XmasModel.spot(L, 'start'); ProtoXmas.teleport(s.gx, s.gy); L.villagers.concat(L.lakeHusky).forEach(v => { if (v.id !== 'gang') v.retryAt = Infinity; }); });
    await wait(600);
    await gang();
    await until('.xmas-help');
    await click('.xmas-help');
    await until('#xmas-arena.ready');
    for (let i = 0; i < 5; i++) {
      await answer(i !== 1);              // one miss is forgiven
      if (i === 3) { await wait(900); await shot('snow-throw'); await wait(350); await shot('snow-hit'); }
    }
    await page.waitForFunction(() => document.querySelector('.arena-line'), { timeout: 15000 });
    await wait(600);
    await shot('snow-won');
    check(await until('#result-modal:not(.hidden)'), 'five snowballs, one of them a miss, win it');
    await goOn();
    await wait(700);
    check(await page.evaluate(() => ProtoXmas.getLevel().huskies.indexOf('gang') !== -1 && !ProtoXmas.isBusy()), 'and the husky joins the team');

    console.log('Trixie');
    const toDoor = near => page.evaluate(d => { const L = ProtoXmas.getLevel(), door = L.buildings.filter(b => b.role === 'santa')[0].door;
      let best = null, bd = 99; L.tiles.forEach(t => { if (!XmasModel.canEnter(L, t.gx, t.gy) || t.kind === 'door') return; const e = Math.abs(GridKit.euclid(t, door) - d) - (t.gx + t.gy - door.gx - door.gy) * 0.15; if (e < bd) { bd = e; best = t; } });
      ProtoXmas.teleport(best.gx, best.gy); const to = L.tiles.filter(t => XmasModel.canEnter(L, t.gx, t.gy) && GridKit.euclid(t, best) < 1.5 && t !== best).sort((p, q) => GridKit.euclid(p, door) - GridKit.euclid(q, door))[0]; XmasModel.setPath(L, [to]); }, near)
      .then(() => page.waitForFunction(() => !ProtoXmas.getLevel().owl.path.length || ProtoXmas.isBusy(), { timeout: 30000 }));
    // everything found the way the game finds it, so that the save has it too
    await page.evaluate(() => { const L = ProtoXmas.getLevel(); L.lakeHusky.pulled = XmasQuest.CFG.PULLS; L.villagers.concat(L.lakeHusky).forEach(v => { if (!v.helped) XmasQuest.settle(L, v.id, true); }); L.presents.forEach(p => { if (!p.found && L.presentsFound < 15) { p.found = true; L.presentsFound++; } }); ProtoXmas.getScene().folk.refresh(); });
    check(await page.evaluate(() => XmasQuest.doorOpens(ProtoXmas.getLevel())), 'everything Santa asked for is found');
    await toDoor(3.4);
    await wait(1300);
    check(await page.evaluate(() => /Trixie jumps out/.test(window.__said)), 'Trixie jumps out');
    await shot('ambush');
    await toDoor(1.9);
    check(await until('#xmas-request'), 'she stands in the door');
    await wait(700);
    await shot('trixie');
    await click('.xmas-later');
    await wait(300);
    check(await page.evaluate(() => !ProtoXmas.isBusy()), 'she can be left for later');
    await toDoor(4.5);
    await wait(1300);
    await toDoor(1.9);
    await until('#xmas-request');
    await click('.xmas-help');
    await until('#xmas-arena.ready');
    await ready();
    await wait(700);
    await shot('duel');
    out = await fits();
    check(!out.length, 'everything fits the screen' + (out.length ? ': ' + out.join(', ') : ''));
    const touches = () => page.evaluate(() => document.querySelectorAll('.arena-score .cane:not(.gone)').length);
    await answer(true);
    await wait(700);
    await shot('duel-clash');
    await wait(900);
    await shot('duel-reply');
    await ready();
    check(await touches() === 1, 'a right answer is a touch');
    await answer(false);
    await ready();
    check(await touches() === 0, 'a wrong one sends them back to the middle');
    for (let i = 0; i < 3; i++) await answer(true);
    await page.waitForFunction(() => document.querySelector('.arena-line'), { timeout: 15000 });
    await wait(500);
    await shot('duel-won');
    check(await until('#xmas-request'), 'three in a row win, and Santa opens');
    check(await page.evaluate(() => /Santa/.test(document.querySelector('#xmas-request h2').textContent) && ProtoXmas.getLevel().trixieBeaten), 'it is Santa');
    await wait(900);
    await shot('santa');

    console.log('a reload before saying goodbye');
    await open('continue');
    await toDoor(4.5);
    await wait(1300);
    await toDoor(1.9);
    await until('#xmas-request');
    check(await page.evaluate(() => /Santa/.test(document.querySelector('#xmas-request h2').textContent)), 'Trixie is not back, Santa is waiting');
    await wait(400);
    await click('.xmas-help');
    check(await until('#victory-screen:not(.hidden)'), 'and the run ends');
    await page.waitForFunction(() => { const i = document.querySelector('.victory-image'); return i.complete && i.naturalWidth > 0; }, { timeout: 8000 });
    check(await page.evaluate(() => /victory-christmas/.test(document.querySelector('.victory-image').src)), 'on its own picture');
    await wait(500);
    await shot('victory');
    check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join('; ') : ''));
  } catch (e) {
    check(false, e.message + (errors.length ? ' | ' + errors.join('; ') : ''));
    if (page) await page.screenshot({ path: path.join(OUT, 'xmas-fight-stuck.png') }).catch(() => {});
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
  console.log(failed ? failed + ' check(s) failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
