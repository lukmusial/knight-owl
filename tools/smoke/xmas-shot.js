#!/usr/bin/env node
/**
 * Pictures of Santa's village (isometric view), for looking at a change.
 *
 *   node tools/smoke/xmas-shot.js [--out docs/screenshots] [--seed 7] [--size 1280x800] [--only square,santa]
 *
 * Starts a static server on www/, opens the Christmas level in headless
 * Chrome on the GPU, puts Mr Owl at each place in turn and writes
 * xmas-<place>.png. Fails on a page error or a file the page asked for and
 * did not get.
 *
 *   node tools/smoke/xmas-shot.js --start [--only santa] [--seed 7]
 *
 * --start writes the Christmas start page picture instead,
 * www/assets/proto/iso/christmas-start.jpg (1200x440, no HUD), at the first
 * --only place (default santa); --at gx,gy shifts Mr Owl from it.
 */
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');

const ROOT = path.resolve(__dirname, '..', '..');
const args = process.argv.slice(2);
function opt(name, def) { const i = args.indexOf(name); return i === -1 ? def : args[i + 1]; }
const PORT = Number(opt('--port', 8097));
const OUT = path.resolve(ROOT, opt('--out', 'docs/screenshots'));
const SEED = Number(opt('--seed', 7));
const START = args.includes('--start');
// tiles added to each place (--at 2,2 stands Mr Owl two tiles south-east of it)
const AT = opt('--at', '0,0').split(',').map(Number);
const [W, H] = opt('--size', START ? '1200x440' : '1280x800').split('x').map(Number);
const ONLY = opt('--only', START ? 'santa' : 'start,square,santa,stable,fort,pier,lake').split(',').slice(0, START ? 1 : undefined);
const CHROME = opt('--chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', path.join(ROOT, 'www')], { stdio: 'ignore' });
  const errors = [];
  let browser;
  try {
    await wait(700);
    browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--mute-audio', `--window-size=${W},${H}`] });
    const page = await browser.newPage();
    const phone = W < 600;
    await page.setViewport({ width: W, height: H, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
    await page.evaluateOnNewDocument(seed => { document.addEventListener('DOMContentLoaded', () => {
      const make = XmasModel.generate; XmasModel.generate = (s, o) => { const L = make(seed, o); L.letterRead = true; L.villagers.concat(L.lakeHusky).forEach(v => { v.helped = true; });      // nobody stops him to talk
      return L; };
    }); }, SEED);
    await page.goto(`http://localhost:${PORT}/isometric.html?name=Shot&action=new&level=christmas&music=none${args.includes('--perf') ? '&perf=1' : ''}`);
    await page.waitForFunction(() => window.ProtoXmas && ProtoXmas.getScene(), { timeout: 30000 });
    await wait(2500);
    if (START) await page.addStyleTag({ content: '#hud-root, .hud-loading, .xmas-toast { display: none !important; }' });
    for (const place of ONLY) {
      await page.evaluate((id, at) => {
        const L = ProtoXmas.getLevel();
        const p = id === 'lake' ? L.plan.lake : XmasModel.spot(L, id);
        ProtoXmas.teleport(p.gx + at[0], p.gy + at[1]);
      }, place, AT);
      await wait(START ? 5000 : 1200);
      const file = START ? path.join(ROOT, 'www', 'assets', 'proto', 'iso', 'christmas-start.jpg') : path.join(OUT, `xmas-${place}.png`);
      await page.screenshot(START ? { path: file, type: 'jpeg', quality: 82 } : { path: file });
      console.log('wrote ' + path.relative(ROOT, file));
    }
  } catch (e) {
    errors.push(e.message);
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
  errors.forEach(e => console.log('ERROR ' + e));
  process.exit(errors.length ? 1 : 0);
})();
