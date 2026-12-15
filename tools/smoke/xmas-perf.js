#!/usr/bin/env node
/**
 * Headless performance capture for Santa's village.
 *
 *   node tools/smoke/xmas-perf.js [--port 8102] [--seconds 8] [--phone] [--software] [--shot out.png]
 *
 * Boots the isometric page on the village with `?perf=1` (GPU through Metal,
 * `--software` for SwiftShader), times the boot step by step, walks Mr Owl a
 * long route through the village and the forest, then drives the sleigh with
 * all five huskies down a road, and prints what the overlay shows with the
 * cost of each part of a frame: the game logic, the reveal, the snow, the
 * animals, the dog team.
 *
 * Frame rate in headless Chrome on a busy Mac says little about a device (it
 * ran plain JavaScript three times slower than node there); the numbers
 * worth tracking are the costs per frame, draw calls, blend switches, bakes
 * and texture memory. It fails over 12 blend-mode switches a frame, over 100
 * MB of textures, when hidden sprites keep animating, when with the chunk
 * pool cut to 6 a chunk on screen is left black, or on a page error.
 */
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');

// an x86_64 node on Apple silicon runs Chrome under Rosetta, and every figure is 100-1000 times too slow
try {
  if (process.platform === 'darwin' && process.arch === 'x64' &&
      require('child_process').execSync('sysctl -n sysctl.proc_translated', { encoding: 'utf8' }).trim() === '1') {
    console.warn('WARNING: this node is x86_64 running under Rosetta; Chrome will be too. Use an arm64 node (nvm use 24.24.0).');
  }
} catch (e) { /* not a Mac that knows the key */ }

const ROOT = path.resolve(__dirname, '..', '..');
const args = process.argv.slice(2);
function opt(name, def) { const i = args.indexOf(name); return i === -1 ? def : args[i + 1]; }
const PORT = Number(opt('--port', 8102));
const LEG_MS = Math.round((Number(opt('--seconds', 8)) * 1000) / 6);
const PHONE = args.includes('--phone');
const SOFTWARE = args.includes('--software');
const CHROME = opt('--chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
const wait = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '-d', path.join(ROOT, 'www')], { stdio: 'ignore' });
  await wait(700);
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 120000,
    args: ['--mute-audio'].concat(SOFTWARE ? ['--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-gpu', '--use-angle=metal'])
  });
  const errors = [];
  try {
    const page = await browser.newPage();
    await page.setViewport(PHONE ? { width: 412, height: 915, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1280, height: 800 });
    page.on('pageerror', e => errors.push(String(e)));
    page.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(r.status() + ' ' + r.url()); });
    // boot steps, timed where they run
    await page.evaluateOnNewDocument(() => {
      window.__boot = {};
      function time(obj, name, label) {
        const f = obj && obj[name];
        if (typeof f !== 'function') return;
        obj[name] = function() { const t = performance.now(); try { return f.apply(this, arguments); } finally { window.__boot[label] = (window.__boot[label] || 0) + Math.round(performance.now() - t); } };
      }
      document.addEventListener('DOMContentLoaded', () => {
        const make = XmasModel.generate;
        XmasModel.generate = (s, o) => { const L = make(7, o); L.letterRead = true; return L; };
        time(XmasModel, 'generate', 'generate');
        time(XmasTextures, 'generate', 'textures');
        time(XmasFolk, 'attach', 'villagers');
        time(XmasAnimals, 'attach', 'animals');
        const P = XmasScenes.VillageScene.prototype;
        time(P, 'create', 'sceneCreate');
        time(P, 'buildProps', 'props');
        time(P, 'refreshVisibility', 'firstReveal');
      });
    });
    let bootBytes = 0, bootRequests = 0, booting = true;
    page.on('requestfinished', async req => {
      if (!booting || req.url().startsWith('blob:')) return;
      bootRequests++;
      try { const r = req.response(); const h = r && r.headers()['content-length']; bootBytes += h ? Number(h) : (r ? (await r.buffer()).length : 0); } catch (e) { /* body gone */ }
    });
    const t0 = Date.now();
    await page.goto('http://localhost:' + PORT + '/isometric.html?name=Perf&action=new&level=christmas&perf=1&music=none', { waitUntil: 'load' });
    await page.waitForFunction(() => window.ProtoXmas && ProtoXmas.getScene() && !ProtoXmas.isBusy(), { timeout: 150000 });
    const bootMs = Date.now() - t0;
    await wait(1500);
    booting = false;

    const out = await page.evaluate(async legMs => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const L = ProtoXmas.getLevel(), S = ProtoXmas.getScene();
      L.villagers.concat(L.lakeHusky).forEach(v => { v.retryAt = Infinity; });      // nobody stops him to talk
      // per-frame cost of each part, timed on the scene's own objects
      const cost = {};
      function time(obj, name, label) {
        const f = obj[name];
        obj[name] = function() { const t = performance.now(); try { return f.apply(this, arguments); } finally { const c = cost[label] || (cost[label] = { ms: 0, n: 0, max: 0 }); const d = performance.now() - t; c.ms += d; c.n++; if (d > c.max) c.max = d; } };
        return () => { obj[name] = f; };
      }
      const cb = S.callbacks();
      const undo = [time(cb, 'onFrame', 'logic'), time(S, 'updateReveal', 'reveal'), time(S, 'layTracks', 'tracks'),
        time(S.animals, 'update', 'animals'), time(S.team, 'update', 'team'), time(S.folk, 'update', 'villagers'), time(S, 'update', 'wholeUpdate')];
      const R = S.sys.game.renderer;
      let blendSwitches = 0, renders = 0;
      const setBlend = R.setBlendMode;
      R.setBlendMode = function(mode, force) {
        const before = this.currentBlendMode;
        const r = setBlend.call(this, mode, force);
        if (this.currentBlendMode !== before) blendSwitches++;
        return r;
      };
      const onRender = () => { renders++; };
      S.sys.game.events.on('postrender', onRender);
      const fps = [];
      const sample = setInterval(() => fps.push(S.game.loop.actualFps), 500);
      const bakesBefore = S.world.stats().bakes;
      const walkStart = performance.now();
      for (const d of [[0, -1], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 0]]) { ProtoXmas.setSteer(d[0], d[1]); await wait(legMs); }
      ProtoXmas.setSteer(0, 0);
      const walkMs = performance.now() - walkStart;
      const walkFps = fps.splice(0).filter(Boolean);
      const bakesWalk = S.world.stats().bakes - bakesBefore;

      // the sleigh with all five dogs, sent down a road
      ['bruno', 'renia', 'lost_husky', 'gang', 'lake_husky'].forEach(id => XmasQuest.settle(L, id, true));
      S.folk.refresh();
      // the team settles in front of the sleigh first, which moves the seat back
      // (at full speed it does so before a 2.5 s wait is over and he is out of reach)
      await wait(1500);
      const p = XmasSleigh.place(L);
      ProtoXmas.teleport(Math.round(p.x), Math.round(p.y) + 1);
      await wait(1000);
      const btn = document.querySelector('.hud-action');
      if (btn) btn.click();
      await wait(300);
      const ride = { riding: !!(L.sleigh && L.sleigh.riding) };
      const to = XmasModel.spot(L, 'stable');
      XmasSleigh.goTo(L, to.gx, to.gy);
      const rideStart = L.clockMs;
      while (L.sleigh.path.length && L.clockMs - rideStart < 9000) await wait(100);
      ride.seconds = Number(((L.clockMs - rideStart) / 1000).toFixed(1));
      const rideFps = fps.splice(0).filter(Boolean);
      clearInterval(sample);
      R.setBlendMode = setBlend;
      S.sys.game.events.off('postrender', onRender);
      undo.forEach(u => u());

      // more chunks in view than the pool holds: none on screen may be left black
      const Wd = S.world;
      const cols = Math.ceil(L.W / Wd.CHUNK), rowsN = Math.ceil(L.H / Wd.CHUNK);
      let blackFrames = 0, frames = 0;
      const countBlack = () => {
        frames++;
        const v = Wd.viewRect(0);
        for (let cy = 0; cy < rowsN; cy++) for (let cx = 0; cx < cols; cx++) {
          const gx = Math.min(L.W - 1, cx * Wd.CHUNK + 4), gy = Math.min(L.H - 1, cy * Wd.CHUNK + 4);
          const q = IsoModel.gridToIso(gx, gy);
          if (q.x < v.left || q.x > v.right || q.y < v.top || q.y > v.bottom) continue;
          if (L.seen[gy * L.W + gx] && !Wd.isLive(Wd.chunkIndexOf(gx, gy))) { blackFrames++; return; }
        }
      };
      const poolMax = Wd.poolMax;
      if (btn) btn.click();                   // off the sleigh
      await wait(300);
      Wd.poolMax = 6;
      S.events.on('postupdate', countBlack);
      for (const d of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { ProtoXmas.setSteer(d[0], d[1]); await wait(700); }
      ProtoXmas.setSteer(0, 0);
      S.events.off('postupdate', countBlack);
      Wd.poolMax = poolMax;

      let texMB = 0;
      const tl = S.sys.game.textures.list;
      for (const key in tl) { const t = tl[key]; if (!t.source) continue; for (const src of t.source) texMB += (src.width || 0) * (src.height || 0) * 4; }
      // Phaser keeps a RenderTexture's own texture out of textures.list: the ground chunks, counted apart
      let chunkMB = 0;
      (function walk(list) { for (const o of list) { if (o.type === 'Layer') { walk(o.list); continue; } if (o.type === 'RenderTexture') chunkMB += o.width * o.height * 4; } })(S.children.list);
      let animsPlaying = 0, animsHidden = 0;
      (function walk(list) { for (const o of list) { if (o.type === 'Layer') { walk(o.list); continue; } if (o.anims && o.anims.isPlaying) { animsPlaying++; if (!o.visible) animsHidden++; } } })(S.children.list);
      const overlay = S.children.list.find(o => o.type === 'Text' && o.depth === 1e7);
      const per = {};
      Object.keys(cost).forEach(k => { per[k] = { avgMs: Number((cost[k].ms / Math.max(1, cost[k].n)).toFixed(3)), maxMs: Number(cost[k].max.toFixed(2)) }; });
      const avg = a => a.length ? Number((a.reduce((s, x) => s + x, 0) / a.length).toFixed(1)) : null;
      return {
        overlay: overlay ? overlay.text : '(overlay missing: is ?perf=1 set?)',
        perFrame: per,
        fps: { walking: avg(walkFps), sleigh: avg(rideFps) },
        walkSeconds: Number((walkMs / 1000).toFixed(1)),
        sleigh: ride,
        bakesDuringWalk: bakesWalk,
        world: S.world.stats(),
        topLevelObjects: S.children.list.length,
        grid: L.W + 'x' + L.H,
        animals: S.animals.wild.list.length,
        snowMarks: S.snow.marks.length,
        textureMB: Number((texMB / 1048576).toFixed(1)),
        chunkMB: Number((chunkMB / 1048576).toFixed(1)),          // not in textureMB, nor in its 100 MB guard
        tweens: S.tweens.getTweens().length,
        animsPlaying: animsPlaying,
        animsPlayingHidden: animsHidden,
        blendSwitchesPerFrame: Number((blendSwitches / Math.max(1, renders)).toFixed(1)),
        starvedPoolBlackFrames: blackFrames + '/' + frames,
        boot: window.__boot
      };
    }, LEG_MS);

    console.log(out.overlay);
    console.log('');
    out.bootToReadyMs = bootMs;
    out.bootMB = Number((bootBytes / 1048576).toFixed(2));
    out.bootRequests = bootRequests;
    delete out.overlay;
    console.log(JSON.stringify(out, null, 2));
    const shot = opt('--shot', null);
    if (shot) { await page.screenshot({ path: shot }); console.log('\nscreenshot: ' + shot); }
    if (!out.sleigh.riding) { console.log('\nFAIL: Mr Owl did not get on the sleigh'); process.exitCode = 1; }
    if (out.animsPlayingHidden > 4) { console.log('\nFAIL: ' + out.animsPlayingHidden + ' sprites animate while hidden'); process.exitCode = 1; }
    if (out.blendSwitchesPerFrame > 12) { console.log('\nFAIL: ' + out.blendSwitchesPerFrame + ' blend-mode switches a frame'); process.exitCode = 1; }
    if (!/^0\//.test(out.starvedPoolBlackFrames)) { console.log('\nFAIL: with the chunk pool short, on-screen ground went black in ' + out.starvedPoolBlackFrames + ' frames'); process.exitCode = 1; }
    if (out.textureMB > 100) { console.log('\nFAIL: ' + out.textureMB + ' MB of textures'); process.exitCode = 1; }
    if (errors.length) { console.log('\npage errors: ' + errors.slice(0, 3).join(' | ')); process.exitCode = 1; }
  } finally {
    await browser.close();
    server.kill();
  }
}

main().catch(e => { console.error(e); process.exit(1); });
