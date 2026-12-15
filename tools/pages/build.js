#!/usr/bin/env node
/**
 * Builds the two playable levels for GitHub Pages: the Halloween cemetery at
 * the site root and Santa's Christmas village under christmas/.
 *
 *   node tools/pages/build.js [--out dist/pages]
 *
 * Each site is a copy of www/ without what its level never loads (the 3D
 * view's models and textures, its three.js bundle, the classic launcher's
 * splash video and direction paintings, the other level's art), with its own
 * start page (www/halloween.html, www/christmas.html) as index.html and
 * isometric.html locked to its level (MROWL_SITE, read by ProtoSession), so
 * neither the level picker nor the dungeon can be reached. The game's links
 * back to the launch screen land on the site's start page; the two start
 * pages link to each other.
 *
 * Each is also an installable web app that plays offline: a manifest and
 * icons (tools/pages/icons/, tools/pages/icons-christmas/), and a service
 * worker (tools/pages/sw.js) that saves every file of its site on the first
 * visit, listed here with a content hash so a new deploy downloads only what
 * changed. The root's worker leaves requests under christmas/ alone, and the
 * two keep their caches under different prefixes. The start pages' Add to
 * Home Screen button and offline line work from these.
 *
 * .github/workflows/pages.yml runs it and deploys the folder;
 * `npm run pages:serve` serves the result on http://localhost:8090 and
 * `npm run test:pages` plays both through headlessly.
 */
const fs = require('fs');
const path = require('path');
const StartPage = require('../../www/js/proto/start-page.js');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..', '..');
const WWW = path.join(ROOT, 'www');
const args = process.argv.slice(2);
const outArg = args.indexOf('--out') === -1 ? 'dist/pages' : args[args.indexOf('--out') + 1];
const OUT = path.resolve(ROOT, outArg);

// Paths under www/ that neither site loads ('-', '_' or '.' at the end: a file prefix)
const COMMON_EXCLUDE = [
  'index.html',                 // the multi-view launcher; each site has its own start page
  'halloween.html',             // copied as index.html
  'christmas.html',             // copied as christmas/index.html
  'first-person.html',
  'js/proto/fp-',
  'js/lib/three.bundle.js',
  'js/lib/three-entry.js',
  'js/lib/maze-bundle.js',
  'assets/proto/fp',
  'assets/directions',
  'assets/video',
  'assets/thumbs',
  'assets/proto/iso/pick-'      // the level picker's cards: both sites are locked to a level
];

// the encounter card sheets of the village's characters (the rest belong to the dungeon and the cemetery)
const VILLAGE_CARDS = ['husky', 'penguin', 'polar_bear', 'reindeer', 'village_elf', 'trixie', 'santa'];

// what only the Christmas village loads
const VILLAGE_ONLY = [
  'js/proto/xmas-',
  'assets/music/christmas-',
  'assets/proto/iso/christmas',
  'assets/proto/iso/christmas-start.jpg',
  'assets/proto/iso/owl_xmas.png',
  'assets/proto/iso/owl_xmas.json',
  'assets/proto/iso/owl_xmas_portrait.png',
  'assets/proto/iso/owl_sleigh.',
  'assets/proto/iso/forest_animals.',
  'assets/proto/iso/villagers',
  'assets/proto/iso/fights',
  'assets/proto/iso/victory-christmas.jpg',
  'assets/proto/backdrops/village_',
  'js/data/village.js',
  'js/data/vocabulary-xmas.js'
].concat(VILLAGE_CARDS.map(id => 'assets/proto/card/' + id + '.'));

// what only the cemetery (and the dungeon, which neither site reaches) loads
const CEMETERY_ONLY = [
  'assets/music/cemetery-',
  'assets/proto/iso/cemetery',
  'assets/proto/iso/monsters',
  'assets/proto/iso/halloween-start.jpg',
  // the cutouts; the HUD reads the index to learn there are none of the villagers
  { prefix: 'assets/proto/monsters/', keep: ['index.json'] },
  'assets/proto/backdrops/cemetery_',
  'assets/proto/backdrops/dungeon_',
  'assets/proto/iso/kenney',
  'assets/proto/iso/torch.'
];

/**
 * The two sites. Halloween is the root of the Pages site, the village lives
 * under christmas/ with its own start page, manifest and service worker; the
 * worker caches carry different prefixes, because each deletes its own
 * older caches by prefix on activation.
 */
const SITES = [
  {
    dir: '',
    level: 'cemetery',
    start: 'halloween.html',
    title: 'Mr Owl\'s Halloween Cemetery',
    cachePrefix: 'mrowl-cem-',
    exclude: COMMON_EXCLUDE.concat(VILLAGE_ONLY),
    // the root's worker leaves the village to the village's worker
    skip: ['christmas/'],
    manifest: {
      name: 'Mr Owl\'s Halloween Cemetery',
      description: 'Learn Polish in a haunted cemetery: beat the monsters with Polish words and face the Grim Reaper.',
      color: '#05060a',
      icons: 'icons'
    }
  },
  {
    dir: 'christmas',
    level: 'christmas',
    start: 'christmas.html',
    title: 'Mr Owl\'s Christmas Village',
    cachePrefix: 'mrowl-xmas-',
    exclude: COMMON_EXCLUDE.concat(CEMETERY_ONLY, [
      // every card sheet but the villagers' (index.json stays: it says which sheets there are)
      { prefix: 'assets/proto/card/', keep: VILLAGE_CARDS.map(id => id + '.').concat(['index.json']) },
      // the monster paintings of the dungeon and the cemetery
      { pattern: /^assets\/[^/]+\.jpg$/ }
    ]),
    skip: [],
    manifest: {
      name: 'Mr Owl\'s Christmas Village',
      description: 'Learn Polish in Santa\'s village: find the hidden presents, win a husky team and outwit naughty Trixie.',
      color: '#0e162c',
      icons: 'icons-christmas'
    }
  }
];

function excludedBy(list, rel) {
  if (/(^|\/)\.DS_Store$/.test(rel) || /(^|\/)README\.md$/.test(rel)) return true;
  return list.some(function(e) {
    if (e.pattern) return e.pattern.test(rel);
    if (e.prefix) return rel.indexOf(e.prefix) === 0 && !e.keep.some(k => rel.slice(e.prefix.length).indexOf(k) === 0);
    if (/[-_.]$/.test(e)) return rel.indexOf(e) === 0;
    return rel === e || rel.indexOf(e + '/') === 0;
  });
}

function copyTree(src, dst, rel, exclude) {
  let files = 0, bytes = 0;
  for (const name of fs.readdirSync(src)) {
    const r = rel ? rel + '/' + name : name;
    if (excludedBy(exclude, r)) continue;
    const s = path.join(src, name), d = path.join(dst, name);
    const st = fs.statSync(s);
    if (st.isDirectory()) {
      fs.mkdirSync(d, { recursive: true });
      const sub = copyTree(s, d, r, exclude);
      files += sub.files; bytes += sub.bytes;
    } else {
      fs.copyFileSync(s, d);
      files++; bytes += st.size;
    }
  }
  return { files, bytes };
}

const REDIRECT = '<!DOCTYPE html><meta charset="UTF-8"><title>Mr Owl\'s Halloween Cemetery</title><link rel="icon" type="image/png" href="../assets/icon.png">' +
  '<script>location.replace(\'../isometric.html\' + location.search);</script>' +
  '<a href="../">Mr Owl\'s Halloween Cemetery</a>\n';

function manifestOf(site) {
  const m = site.manifest;
  return {
    name: m.name,
    short_name: 'Mr Owl',
    description: m.description,
    lang: 'en',
    start_url: './',
    scope: './',
    display: 'fullscreen',
    orientation: 'any',
    background_color: m.color,
    theme_color: m.color,
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }
    ]
  };
}

// head tags of the installable app, and the service worker for both pages
function appHead(site) {
  return '<link rel="manifest" href="manifest.webmanifest">\n' +
    '  <meta name="theme-color" content="' + site.manifest.color + '">\n' +
    '  <meta name="mobile-web-app-capable" content="yes">\n' +
    '  <meta name="apple-mobile-web-app-capable" content="yes">\n' +
    '  <meta name="apple-mobile-web-app-status-bar-style" content="black">\n' +
    '  <meta name="apple-mobile-web-app-title" content="Mr Owl">\n' +
    '  <link rel="apple-touch-icon" href="icons/apple-touch-icon.png">\n  ' +
    '<script>if (\'serviceWorker\' in navigator) navigator.serviceWorker.register(\'sw.js\').catch(function() {});</script>\n  ';
}

function addAppHead(file, site) {
  let html = fs.readFileSync(file, 'utf8');
  if (html.indexOf('<title>') === -1) throw new Error('no title in ' + file);
  html = html.replace('<title>', appHead(site) + '<title>');
  fs.writeFileSync(file, html);
}

function listFiles(dir, rel, out) {
  for (const name of fs.readdirSync(dir).sort()) {
    const r = rel ? rel + '/' + name : name;
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) listFiles(full, r, out);
    else out.push(r);
  }
  return out;
}

/** sw.js with every file of the site (none of a site nested in it) and a hash of its content */
function writeServiceWorker(site, out) {
  const nested = site.skip;
  const list = listFiles(out, '', [])
    .filter(r => r !== '.nojekyll' && r !== 'sw.js' && !nested.some(n => r.indexOf(n) === 0))
    .map(r => ({
      url: r.split('/').map(encodeURIComponent).join('/'),
      rev: crypto.createHash('sha1').update(fs.readFileSync(path.join(out, r))).digest('hex').slice(0, 12)
    }));
  const version = crypto.createHash('sha1').update(JSON.stringify(list)).digest('hex').slice(0, 12);
  let sw = fs.readFileSync(path.join(__dirname, 'sw.js'), 'utf8');
  for (const mark of ['/*PRECACHE*/[]', '/*VERSION*/', '/*PREFIX*/', '/*SKIP*/[]']) {
    if (sw.indexOf(mark) === -1) throw new Error('sw.js lost its placeholder ' + mark);
  }
  sw = sw.replace('/*PRECACHE*/[]', JSON.stringify(list)).replace('/*VERSION*/', version)
    .replace('/*PREFIX*/', site.cachePrefix).replace('/*SKIP*/[]', JSON.stringify(nested));
  fs.writeFileSync(path.join(out, 'sw.js'), sw);
  return { files: list.length, version: version };
}

/** Drop the script tags of files the site leaves out */
function dropExcludedScripts(file, exclude) {
  const html = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, html.replace(/[ \t]*<script src="([^"]+)"><\/script>\n/g, (tag, src) => excludedBy(exclude, src) ? '' : tag));
}

function lockPage(file, level, title) {
  let html = fs.readFileSync(file, 'utf8');
  if (html.indexOf('<script') === -1) throw new Error('no script tag in ' + file);
  if (title) html = html.replace(/<title>[^<]*<\/title>/, '<title>' + title + '</title>');
  // before the first script, so ProtoSession sees it when it loads
  html = html.replace('<script', '<script>var MROWL_SITE = { level: \'' + level + '\' };</script>\n  <script');
  fs.writeFileSync(file, html);
}

/**
 * The start page links to the other level's page, which in www/ sits beside
 * it (christmas.html) and on the web is the other site (christmas/, ../).
 * StartPage.init points it there too, but the page should be right before
 * any script runs.
 */
function pointOtherSite(file, level) {
  const html = fs.readFileSync(file, 'utf8');
  const re = /(<a id="other-site"[^>]*href=")[^"]*(")/;
  if (!re.test(html)) throw new Error('no #other-site link in ' + file);
  fs.writeFileSync(file, html.replace(re, '$1' + StartPage.otherUrl(level, true) + '$2'));
}

function buildSite(site) {
  const out = site.dir ? path.join(OUT, site.dir) : OUT;
  fs.mkdirSync(out, { recursive: true });
  // a site nested in this one is built into its own folder, never copied from www/
  const stats = copyTree(WWW, out, '', site.exclude.concat(site.skip.map(d => d.replace(/\/$/, ''))));
  fs.copyFileSync(path.join(WWW, site.start), path.join(out, 'index.html'));
  dropExcludedScripts(path.join(out, 'isometric.html'), site.exclude);
  lockPage(path.join(out, 'isometric.html'), site.level, site.title);
  lockPage(path.join(out, 'index.html'), site.level);
  pointOtherSite(path.join(out, 'index.html'), site.level);
  const iconDir = path.join(__dirname, site.manifest.icons);
  fs.mkdirSync(path.join(out, 'icons'));
  for (const icon of fs.readdirSync(iconDir)) fs.copyFileSync(path.join(iconDir, icon), path.join(out, 'icons', icon));
  fs.writeFileSync(path.join(out, 'manifest.webmanifest'), JSON.stringify(manifestOf(site), null, 2) + '\n');
  addAppHead(path.join(out, 'index.html'), site);
  addAppHead(path.join(out, 'isometric.html'), site);
  return { out, stats };
}

function main() {
  if (!OUT.startsWith(ROOT + path.sep) || OUT === WWW || WWW.startsWith(OUT)) throw new Error('refusing to build into ' + OUT);
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  // the nested sites first: the root's service worker lists the files it holds, minus theirs
  const built = SITES.slice().reverse().map(site => {
    const b = buildSite(site);
    if (!site.dir) {
      // the pages lived under proto/ when the site first went up: keep those links working
      fs.mkdirSync(path.join(OUT, 'proto'), { recursive: true });
      fs.writeFileSync(path.join(OUT, 'proto', 'isometric.html'), REDIRECT);
      fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
    }
    const sw = writeServiceWorker(site, b.out);
    console.log('pages: ' + (site.dir || '/') + ': service worker ' + sw.version + ' saves ' + sw.files + ' files for offline play (' +
      (b.stats.bytes / 1048576).toFixed(1) + ' MB)');
    return b;
  });
  const total = listFiles(OUT, '', []);
  const bytes = total.reduce((n, r) => n + fs.statSync(path.join(OUT, r)).size, 0);
  console.log('pages: ' + total.length + ' files, ' + (bytes / 1048576).toFixed(1) + ' MB in ' + path.relative(ROOT, OUT) + ' (' + built.length + ' sites)');
}

if (require.main === module) main();

module.exports = { SITES, excludedBy };
