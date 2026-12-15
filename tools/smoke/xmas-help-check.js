#!/usr/bin/env node
/**
 * Helping check of Santa's village (isometric view).
 *
 *   node tools/smoke/xmas-help-check.js [--out docs/screenshots] [--phone] [--reduced] [--port 8097]
 *
 * Plays the Christmas level in headless Chrome on the GPU: reads Santa's
 * letter, turns a character down, helps one with each kind of challenge,
 * gets one wrong and has to wait, picks up a hidden present by walking over
 * it, helps the husky pull the present out of the ice, opens the big map,
 * finds Santa's door locked (xmas-fights-check.js plays the ending). Then it
 * reloads the page and checks the run goes on where it was. Writes
 * xmas-letter.png, xmas-request.png, xmas-quiz.png and so on; `--phone` uses
 * a phone's screen and touch. Exits 1 when a check fails.
 *
 * --site dist/pages plays the GitHub Pages build of the village instead of
 * www/ (dist/pages/christmas/, served from a subpath as GitHub serves it),
 * starting from its start page and its link to the Halloween site.
 */
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');

const ROOT = path.resolve(__dirname, '..', '..');
const args = process.argv.slice(2);
function opt(name, def) { const i = args.indexOf(name); return i === -1 ? def : args[i + 1]; }
const PORT = Number(opt('--port', 8097));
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
    browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
    page = await browser.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(r.status() + ' ' + r.url()); });
    if (args.includes('--reduced')) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.setViewport(PHONE ? { width: 412, height: 915, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1280, height: 800 });
    await page.evaluateOnNewDocument(seed => { document.addEventListener('DOMContentLoaded', () => {
      if (typeof XmasModel === 'undefined') return;                  // the start page
      const make = XmasModel.generate; XmasModel.generate = (s, o) => make(seed, o);
    }); }, SEED);
    const open = async action => {
      await page.goto(`${BASE}/isometric.html?name=Help&action=${action}&level=christmas&music=none`);
      await page.waitForFunction(() => window.ProtoXmas && ProtoXmas.getScene(), { timeout: 150000 });
    };
    const shot = name => page.screenshot({ path: path.join(OUT, 'xmas-' + name + (PHONE ? '-phone' : '') + '.png') });
    const visible = sel => page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.classList.contains('hidden') && e.getClientRects().length > 0; }, sel);
    const until = sel => page.waitForFunction(s => { const e = document.querySelector(s); return !!e && !e.classList.contains('hidden') && e.getClientRects().length > 0; }, { timeout: 30000 }, sel);
    const click = sel => page.evaluate(s => document.querySelector(s).click(), sel);
    const state = () => page.evaluate(() => {
      const L = ProtoXmas.getLevel();
      return { presents: L.presentsFound, huskies: L.huskies.length, busy: ProtoXmas.isBusy(), paused: L.paused, quota: XmasQuest.CFG.QUOTA, needed: XmasQuest.CFG.HUSKIES_NEEDED,
        hud: Array.from(document.querySelectorAll('.hud-goal b')).map(b => b.textContent).join(' ') };
    });
    /** What the top bar should read now */
    const hudWant = st => done.presents + '/' + st.quota + ' ' + done.huskies + '/' + st.needed;
    /** Put Mr Owl beside somebody, on the side nearest the viewer */
    const beside = id => page.evaluate(who => {
      const L = ProtoXmas.getLevel(), v = XmasQuest.byId(L, who);
      const spot = [[1, 1], [0, 1], [1, 0], [-1, 1], [1, -1], [0, -1], [-1, 0], [-1, -1]].map(d => ({ gx: v.gx + d[0], gy: v.gy + d[1] })).find(p => XmasModel.canEnter(L, p.gx, p.gy));
      ProtoXmas.teleport(spot.gx, spot.gy);
    }, id);
    /** Away from everybody, until whoever was turned down has noticed */
    const startTile = async () => {
      await page.evaluate(() => { const L = ProtoXmas.getLevel(); ProtoXmas.teleport(L.start.gx, L.start.gy); });
      await page.waitForFunction(() => !ProtoXmas.getLevel().spokeTo, { timeout: 8000 });
    };
    const fits = sel => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1; }, sel);
    /** The result card's button opens after a few seconds */
    const goOn = async name => {
      await until('#result-modal');
      if (name) { await wait(1800); await shot(name); }
      await page.waitForFunction(() => !document.getElementById('continue-btn').disabled, { timeout: 15000 });
      await click('#continue-btn');
    };
    /** Right or wrong button of the quiz card */
    const answer = right => page.evaluate(ok => {
      const prompt = document.getElementById('question-text').textContent;
      const all = VOCABULARY_QUESTIONS.concat(VOCABULARY_REVERSE_QUESTIONS, GRAMMAR_QUESTIONS, VOCABULARY_XMAS_QUESTIONS);
      const sentence = document.getElementById('sentence-text').textContent;
      const btns = Array.from(document.querySelectorAll('#answers-container .answer-btn')), texts = btns.map(b => b.textContent);
      const q = all.find(x => x.prompt === prompt && (!x.sentence || x.sentence === sentence) && x.options.every(o => texts.indexOf(o) !== -1));
      const at = texts.indexOf(q.options[q.correctIndex]);
      btns[ok ? at : (at + 1) % 4].click();
    }, right);

    if (SITE) {
      console.log('the start page of the site');
      await page.goto(BASE + '/', { waitUntil: 'load' });
      check(/Christmas Village/.test(await page.title()), 'it is the village\'s start page');
      check(await page.$eval('#other-site', a => new URL(a.href).pathname) === '/' + path.basename(path.resolve(ROOT, SITE)) + '/',
        'it links to the Halloween site above it');
      await page.click('#hw-veil');
      await page.$eval('#player-name', el => { el.value = ''; });
      await page.type('#player-name', 'Help');
      await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.click('#new-game-btn')]);
      await page.waitForFunction(() => window.ProtoXmas && ProtoXmas.getScene(), { timeout: 150000 });
      check(await page.evaluate(() => ProtoSession.currentRunLevel() === 'christmas' && !/level=/.test(location.search)),
        'New Adventure starts the village without naming the level');
      check(await page.evaluate(() => !document.getElementById('iso-level-picker')), 'no level picker');
    }
    console.log('Santa\'s letter');
    await open('new');
    await until('#xmas-letter');
    await wait(1200);
    check((await state()).paused, 'the village waits while it is read');
    check(await fits('#xmas-letter .modal-content'), 'it fits the screen');
    await shot('letter');
    await click('.xmas-go');
    await wait(300);
    check(!(await state()).busy, 'and Mr Owl can set off');
    { const st = await state(); check(st.hud === '0/12 0/4' && st.quota === 12 && st.needed === 4, 'the top bar counts presents and huskies: ' + st.hud); }

    console.log('a request turned down');
    await beside('pola');
    await until('#xmas-request');
    await wait(1600);
    check(await fits('#xmas-request .modal-content'), 'the card fits the screen');
    await shot('request');
    await click('.xmas-later');
    await wait(1200);
    check(!(await visible('#xmas-request')), 'nobody insists while he stays there');
    await shot('people');

    const done = { presents: 0, huskies: 0 };
    for (const [kind, id] of [['quiz', 'pola'], ['matching', 'bartek'], ['sentence', 'renia']]) {
      console.log('helping: ' + kind);
      await startTile();
      await page.evaluate((k, who) => { XmasQuest.byId(ProtoXmas.getLevel(), who).type = k; }, kind, id);
      await beside(id);
      await until('#xmas-request');
      await click('.xmas-help');
      await until('#' + kind + '-modal');
      await wait(1600);
      check(await fits('#' + kind + '-modal .modal-content'), 'the card fits the screen');
      await shot(kind);
      if (kind === 'quiz') await answer(true);
      if (kind === 'matching') {
        const pairs = await page.evaluate(() => document.querySelectorAll('#matching-left .matching-item').length);
        for (let i = 0; i < pairs; i++) {
          for (const side of ['left', 'right']) {
            await page.evaluate((s, n) => document.querySelector(`.matching-item[data-side="${s}"][data-pair-index="${n}"]`).click(), side, i);
            await wait(60);
          }
        }
      }
      if (kind === 'sentence') {
        await page.evaluate(() => {
          const q = Sentences.getState(), item = SENTENCE_QUESTIONS.find(x => x.prompt === document.getElementById('sentence-prompt').textContent);
          const used = {};
          (Array.isArray(item.answers[0]) ? item.answers[0] : item.answers[0].replace(/[.!?]/g, '').split(' ')).forEach(w => {
            const t = q.tiles.find(x => !used[x.id] && x.word.toLowerCase() === w.toLowerCase());
            used[t.id] = 1;
            document.querySelector(`#sentence-pool [data-tile="${t.id}"]`).click();
          });
        });
        await wait(200);
        await click('#sentence-confirm-btn');
      }
      await wait(900);
      await shot(kind + '-cheer');
      await goOn(kind === 'quiz' ? 'thanks' : null);
      if (id === 'renia') done.huskies++; else done.presents++;
      await wait(kind === 'sentence' ? 700 : 1600);
      if (kind === 'sentence') { await shot('husky-off'); await wait(900); }
      // the reward lands once the thanks have played, later on a slow machine
      await page.waitForFunction(d => { const L = ProtoXmas.getLevel(); return L.presentsFound === d.presents && L.huskies.length === d.huskies; }, { timeout: 10000 }, done).catch(() => {});
      const s = await state();
      check(s.presents === done.presents && s.huskies === done.huskies && s.hud === hudWant(s), 'the reward is counted: ' + s.hud);
    }

    console.log('a wrong answer');
    await startTile();
    await page.evaluate(() => { XmasQuest.byId(ProtoXmas.getLevel(), 'pepe').type = 'quiz'; });
    await beside('pepe');
    await until('#xmas-request');
    await click('.xmas-help');
    await until('#quiz-modal');
    await answer(false);
    await goOn('sorry');
    await wait(400);
    check((await state()).presents === done.presents, 'costs nothing');
    await startTile();
    await beside('pepe');
    await wait(900);
    check(!(await visible('#xmas-request')), 'they are still thinking it over');
    await page.evaluate(() => { ProtoXmas.getLevel().clockMs += XmasQuest.CFG.RETRY_MS; });
    await until('#xmas-request');
    check(true, 'and then ask again');
    await click('.xmas-later');

    console.log('a hidden present');
    const p = await page.evaluate(() => {
      const L = ProtoXmas.getLevel(), q = L.presents.find(x => x.trail), at = q.trail[q.trail.length - 4];
      L.villagers.forEach(v => { v.hushed = v.retryAt; v.retryAt = Infinity; });      // whoever stands by the way lets him pass
      ProtoXmas.teleport(at.gx, at.gy);
      return { id: q.id, gx: q.gx, gy: q.gy };
    });
    await wait(1500);
    await shot('hidden');
    await page.evaluate(q => {
      const L = ProtoXmas.getLevel();
      XmasModel.setPath(L, XmasModel.pathTo(L, L.owl, q));
    }, p);
    await page.waitForFunction(id => ProtoXmas.getLevel().presents[id].found, { timeout: 10000 }, p.id);
    await wait(250);
    await shot('found');
    await wait(1200);
    done.presents++;
    { const st = await state(); check(st.hud === hudWant(st), 'walked over and counted: ' + st.hud); }

    await page.evaluate(() => ProtoXmas.getLevel().villagers.forEach(v => { v.retryAt = v.hushed; }));

    console.log('the husky on the ice');
    await page.evaluate(() => { const d = ProtoXmas.getLevel().lakeHusky; ProtoXmas.teleport(d.gx + 1, d.gy + 2); });      // the husky just above him, in the middle of a phone's screen
    await until('#xmas-request');
    await click('.xmas-later');
    await wait(1200);
    await shot('tug');
    await page.evaluate(() => { const L = ProtoXmas.getLevel(); ProtoXmas.onTileTap(L.lakeHusky.gx, L.lakeHusky.gy); });
    await until('#xmas-request');
    await click('.xmas-help');
    const dots = () => page.evaluate(() => document.querySelectorAll('#dragon-progress .streak-dot.filled').length);
    let at = 0;
    for (const right of [true, false, true, true, true]) {
      await until('#quiz-modal');
      await wait(700);
      const before = await page.evaluate(() => document.getElementById('question-text').textContent);
      await answer(right);
      at = Math.max(0, at + (right ? 1 : -1));
      if (at === 3) break;
      await page.waitForFunction(q => document.getElementById('question-text').textContent !== q, { timeout: 30000 }, before);
      check(await dots() === at, (right ? 'pulled to ' : 'slipped to ') + at);
      if (at === 2) await shot('tug-card');
    }
    await goOn('tug-free');
    await wait(500);
    await shot('tug-out');
    await wait(1500);
    done.presents++;
    done.huskies++;
    { const st = await state(); check(st.hud === hudWant(st), 'a present and a husky: ' + st.hud); }

    console.log('the big map');
    await page.evaluate(() => ProtoXmas.openMap());
    await wait(500);
    check(await fits('#cem-map-modal .modal-content'), 'it fits the screen');
    await shot('map');
    await click('.cem-map-close');
    check(!(await state()).busy, 'closed again');
    await page.evaluate(() => { const k = ProtoXmas.getLevel().kennel; ProtoXmas.teleport(k.gx + 1, k.gy + 3); });
    await wait(1500);
    if (await visible('#xmas-request')) await click('.xmas-later');
    await wait(600);
    await shot('square');

    console.log('Santa\'s door');
    const atDoor = () => page.evaluate(() => {
      const L = ProtoXmas.getLevel(), d = L.buildings.find(b => b.role === 'santa').door;
      ProtoXmas.teleport(d.gx, d.gy + 3);
      XmasModel.setPath(L, [{ gx: d.gx, gy: d.gy + 2 }, { gx: d.gx, gy: d.gy + 1 }]);
    });
    await atDoor();
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.toast')).some(t => /locked/.test(t.textContent)), { timeout: 8000 });
    const said = await page.evaluate(() => Array.from(document.querySelectorAll('.toast')).map(t => t.textContent).join(' '));
    const quota = await state();
    check(said.indexOf('presents ' + (quota.quota - done.presents)) !== -1 && said.indexOf('huskies ' + (quota.needed - done.huskies)) !== -1, said);
    await shot('door');

    console.log('continuing a saved run');
    await page.evaluate(() => ProtoSession.autoSave());
    await open('continue');
    await wait(1500);
    const back = await state();
    check(back.hud === hudWant(back), 'all is as it was: ' + back.hud);
    check(!back.busy, 'and the letter is not read twice');
    check(errors.length === 0, 'no errors on the page');
  } catch (e) {
    console.log('  FAIL ' + e.message.split('\n')[0]);
    failed++;
    if (page) await page.screenshot({ path: path.join(OUT, 'xmas-stuck.png') });
  } finally {
    errors.forEach(e => console.log('  page: ' + e));
    if (browser) await browser.close();
    server.kill();
  }
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
