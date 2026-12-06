// AI Wubbzy Online: multiplayer walk-around + talk. Uses the character sprites exported from the user's rigs.
(() => {
"use strict";
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const GROUND = 850;
const CHAR = {
  wubbzy: { name: 'Wubbzy', h: 228, facing: { stand: 1, walk: -1, run: -1 }, pitch: 1.35 },
  widget: { name: 'Widget', h: 541, facing: { stand: -1, walk: -1, run: -1 }, pitch: 1.1 },
  walden: { name: 'Walden', h: 359, facing: { stand: -1, walk: -1 }, pitch: 0.85 },
  daizy:  { name: 'Daizy',  h: 272, facing: { stand: 0, walk: 0 }, pitch: 1.3 },
};
let META, WORLD, SCENES = {}, PLACES = {};
// Where the multiplayer server is. Served by mp_server.py itself: same origin. On GitHub Pages:
// ?server=... in the link, else server.json (start.bat updates it with every new tunnel link),
// else the last one typed on the join screen.
const CFG = window.AIW || {}, QS = new URLSearchParams(location.search);
const normServer = s => { s = String(s || '').trim().replace(/\/+$/, ''); return !s ? '' : /^https?:\/\//i.test(s) ? s : 'https://' + s; };
let SERVER = CFG.static ? normServer(QS.get('server')) : location.origin;
async function findServer() {
  if (!CFG.static || QS.get('server')) return SERVER;
  try {
    const j = await fetch('server.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.json());
    if (j.server) return normServer(j.server);
  } catch (e) { }
  return SERVER || normServer(store('aiwOnline:server'));
}
const api = p => SERVER + p;                               // API/websocket/voice URLs
const rel = p => String(p).replace(/^\/+/, '');           // static files: relative to the page
function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
let ws, myId = null, me = null, curMap = null, mapInfo = null, layerEls = [];
const players = {};             // id -> Actor (including me)
const world = $('world'), layersEl = $('layers'), stage = $('stage');
const actorsLayer = document.createElement('div'); actorsLayer.className = 'actors';
const tagsLayer = document.createElement('div'); tagsLayer.className = 'actors';
let actx = null;

/* ---------------- actors (sprites from static/assets, same as the studio) ---------------- */
class Actor {
  constructor(p) {
    this.id = p.id; this.char = p.char; this.name = p.name;
    this.c = Object.assign({}, CHAR[p.char]); this.m = META[p.char];
    const info = this.m._info || {};
    if (info.h) this.c.h = info.h;
    if (info.facing) this.c.facing = Object.assign({}, this.c.facing, info.facing);
    this.x = p.x || 0; this.tx = this.x; this.y = 0; this.ty = 0; this.vy = 0; this.dir = p.dir || 1;
    this.mode = p.mode || 'stand'; this.map = p.map || 'outdoor'; this.s = 1; this.walkT = 0;
    this.mouth = 0; this.blinkT = 2; this.blinking = 0; this.talking = false;
    const el = this.el = document.createElement('div'); el.className = 'actor';
    el.innerHTML = '<div class="shadow"></div><div class="flip"><div class="act"></div></div>';
    this.flipEl = el.querySelector('.flip'); this.actEl = el.querySelector('.act'); this.shadow = el.querySelector('.shadow');
    this.sets = {};
    for (const [name, s] of Object.entries(this.m)) {
      if (name.startsWith('_')) continue;
      const sc = this.c.h / s.body.h, d = document.createElement('div'); d.className = 'set';
      d.style.width = s.vb[2] * sc + 'px'; d.style.height = s.vb[3] * sc + 'px';
      d.style.left = (-s.body.cx * sc) + 'px'; d.style.top = (-s.body.bottom * sc) + 'px';
      const imgs = s.files.map(f => { const im = new Image(); im.src = `static/assets/${p.char}/${f}`; im.alt = ''; im.draggable = false; d.appendChild(im); return im; });
      this.actEl.appendChild(d); this.sets[name] = { el: d, imgs, n: imgs.length, fps: s.fps || 24 };
      if (name === 'stand') this.bodyW = Math.min(s.vb[2] * sc, this.c.h * .9);
    }
    this.shadow.style.width = (this.bodyW || 100) * .85 + 'px';
    el.style.zIndex = String(2000 - Math.round(this.c.h));
    this.tag = document.createElement('div'); this.tag.className = 'ptag';
    this.tag.innerHTML = '<div class="bub"></div><div class="nm"></div>';
    this.tag.querySelector('.nm').textContent = this.name;
    this.bub = this.tag.querySelector('.bub');
    actorsLayer.appendChild(el); tagsLayer.appendChild(this.tag);
    this.cur = null; this.show('stand', 0);
  }
  show(set, i) {
    if (!this.sets[set]) set = 'walk';
    const s = this.sets[set];
    if (this.cur) { this.cur.s.el.classList.remove('on'); this.cur.img.classList.remove('on'); }
    s.el.classList.add('on'); s.imgs[i].classList.add('on'); this.cur = { s, img: s.imgs[i] };
    const native = this.c.facing[set] ?? 0;
    this.flipEl.style.transform = `scaleX(${native === 0 ? 1 : (native === this.dir ? 1 : -1)})`;
  }
  setScale(s) { this.s = s; this.el.style.transform = `scale(${s})`; }
  get H() { return this.c.h * this.s; }
  remove() { this.el.remove(); this.tag.remove(); if (this.audio) this.audio.pause(); }
  update(dt) {
    if (this !== me) {      // smooth remote players
      this.x += (this.tx - this.x) * Math.min(1, dt * 12);
      this.y += (this.ty - this.y) * Math.min(1, dt * 14);
    }
    const vis = this.map === curMap;
    this.el.style.display = this.tag.style.display = vis ? '' : 'none';
    if (!vis) return;
    this.el.style.left = this.x + 'px'; this.el.style.top = (GROUND - this.y) + 'px';
    this.shadow.style.top = (this.y / this.s) + 'px';
    const z = cam.z;
    this.tag.style.left = this.x + 'px'; this.tag.style.top = (GROUND - this.y - this.H - 8) + 'px';
    this.tag.style.transform = `translate(-50%,-100%) scale(${1 / z})`;
    if (this.mode !== 'stand') {
      const set = this.sets[this.mode] ? this.mode : 'walk', s = this.sets[set];
      this.walkT += dt;
      const mult = (this.mode === 'run' && !this.sets.run) ? 1.9 : 1;
      this.show(set, Math.floor(this.walkT * s.fps * mult) % s.n);
      return;
    }
    this.blinkT -= dt;
    if (this.blinking > 0) this.blinking -= dt;
    else if (this.blinkT <= 0 && !this.talking) { this.blinking = .13; this.blinkT = 1.8 + Math.random() * 4; }
    if (this.talking && this.level) this.mouth = this.level();
    this.show('stand', this.blinking > 0 && this.mouth === 0 ? 6 : clamp(this.mouth, 0, 5));
  }
  say(text, url) {
    this.bub.textContent = text; this.bub.classList.add('on');
    clearTimeout(this.hideT); if (this.audio) { this.audio.pause(); this.audio = null; }
    const done = () => { this.talking = false; this.mouth = 0; this.level = null; clearTimeout(this.hideT); this.hideT = setTimeout(() => this.bub.classList.remove('on'), 2000); };
    const fallback = () => {   // no audio: flap for a bit
      this.talking = true; const t0 = performance.now(), dur = 600 + text.length * 65;
      this.level = () => performance.now() - t0 > dur ? (done(), 0) : (Math.random() * 5 | 0);
    };
    if (!url || this.map !== curMap || !actx) { fallback(); return; }
    const a = this.audio = new Audio(/^https?:/.test(url) ? url : api(url)); a.crossOrigin = 'anonymous';
    a.preservesPitch = false; a.mozPreservesPitch = false; a.webkitPreservesPitch = false;
    a.playbackRate = this.c.pitch;
    try {
      const src = actx.createMediaElementSource(a), an = actx.createAnalyser(); an.fftSize = 512;
      src.connect(an); an.connect(actx.destination);
      const buf = new Uint8Array(an.fftSize);
      this.level = () => { an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); return m < 6 ? 0 : clamp(Math.round(m / 18), 1, 5); };
    } catch (e) { this.level = () => Math.random() * 5 | 0; }
    this.talking = true;
    a.onended = done; a.onerror = () => { fallback(); };
    a.play().catch(() => fallback());
  }
}

/* ---------------- maps + camera ---------------- */
const mapCache = {};
const MAIN = 'main_street';
function mapName(id) { return (PLACES[id]?.name || id) + (id === MAIN ? ' (main)' : ''); }
async function buildMap(id) {
  if (mapCache[id]) return mapCache[id];
  const sc = SCENES[id];
  if (sc) {
    const svg = await fetch(rel(sc.svg)).then(r => r.text());
    return mapCache[id] = { width: sc.width, sky: sc.sky, scale: sc.char_scale, spawn: sc.spot_x, layers: [{ f: 1, x0: 0, svg }] };
  }
  const m = id === 'outdoor' ? outdoorLayers(WORLD) : indoorLayers(id);
  m.spawn = id === 'outdoor' ? (PLACES.town_square?.x || 3900) : 1000;
  return mapCache[id] = m;
}
async function setMap(id) {
  mapInfo = await buildMap(id); curMap = id;
  $('sky').style.background = id === 'outdoor' ? '' : mapInfo.sky;
  layersEl.innerHTML = ''; layerEls = [];
  for (const L of mapInfo.layers) {
    const d = document.createElement('div'); d.className = 'layer'; d.innerHTML = L.svg;
    d.firstElementChild.style.left = L.x0 + 'px'; layersEl.appendChild(d); layerEls.push({ el: d, f: L.f });
  }
  const top = layerEls[layerEls.length - 1].el; top.appendChild(actorsLayer); top.appendChild(tagsLayer);
  // "me" is moving to this map too (me.map is only updated after setMap returns), so size it for the new map
  for (const a of Object.values(players)) a.setScale(a === me || a.map === id ? (mapInfo.scale || 1) : a.s);
  $('mapSel').value = id;
}
const cam = { x: 800, y: 450, z: 1 };
function fit() {
  const sw = stage.clientWidth, sh = stage.clientHeight, k = Math.max(sw / 1600, sh / 900);
  world.style.transform = `translate(${(sw - 1600 * k) / 2}px,${(sh - 900 * k) / 2}px) scale(${k})`;
}
addEventListener('resize', fit);
function camera(dt) {
  if (!me || !mapInfo) return;
  const s = mapInfo.scale || 1, tz = clamp(.8 / s, 1, 4);      // Wubbzy-sized player fills ~1/5 of the screen
  const k = 1 - Math.exp(-dt * 5);
  cam.z += (tz - cam.z) * k; cam.x += (me.x - cam.x) * k; cam.y += ((GROUND - 230 / cam.z) - cam.y) * k;   // feet low on screen, above the chat bar
  const hw = 800 / cam.z, hh = 450 / cam.z;
  const cx = clamp(cam.x, hw, Math.max(hw, mapInfo.width - hw)), cy = clamp(cam.y, hh, 900 - hh);
  for (const L of layerEls) L.el.style.transform = `translate(800px,450px) scale(${cam.z}) translate(${-cx * L.f}px,${-cy}px)`;
}

/* ---------------- input ---------------- */
const keys = {}; let touchRun = false;
const typing = () => document.activeElement === $('msg') || document.activeElement === $('name');
addEventListener('keydown', e => {
  if (e.key === 'Enter' && !typing() && me) { $('msg').focus(); e.preventDefault(); return; }
  if (e.key === 'Escape') $('msg').blur();
  if (typing()) return;
  keys[e.code] = true;
  if (e.code === 'Space') { jump(); e.preventDefault(); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
for (const b of document.querySelectorAll('#touch button')) {
  const k = b.dataset.k;
  b.addEventListener('pointerdown', e => {
    e.preventDefault(); actx?.resume();
    if (k === 'jump') jump(); else if (k === 'run') { touchRun = !touchRun; b.classList.toggle('on', touchRun); } else keys['t_' + k] = true;
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => { if (k === 'left' || k === 'right') keys['t_' + k] = false; });
}
function jump() { if (me && me.y <= 0.5) me.vy = 900 * Math.sqrt(me.s); }
$('chat').onsubmit = e => {
  e.preventDefault(); const t = $('msg').value.trim();
  if (t && ws?.readyState === 1) { ws.send(JSON.stringify({ t: 'say', text: t })); }
  $('msg').value = ''; $('msg').blur();
};
$('mapSel').onchange = async e => {
  const id = e.target.value; await setMap(id);
  me.map = id; me.x = me.tx = mapInfo.spawn ?? 800; me.y = 0; sendState(true);
};

/* ---------------- loop ---------------- */
// Network rate: position-only changes go out at most every POS_MS; a change of map, direction or
// walk/run/stand goes out sooner (EVENT_MS) so starting and stopping still feel instant to others.
const POS_MS = 100, EVENT_MS = 50;
let last = performance.now(), sentAt = 0, lastSent = '', lastKey = '';
function sendState(force) {
  if (!me || ws?.readyState !== 1) return;
  const st = { t: 'state', map: me.map, x: Math.round(me.x), y: Math.round(me.y), dir: me.dir, mode: me.mode };
  const j = JSON.stringify(st);
  if (j === lastSent && !force) return;                       // nothing changed: send nothing
  const key = me.map + '|' + me.dir + '|' + me.mode, since = performance.now() - sentAt;
  if (force || since > POS_MS || (key !== lastKey && since > EVENT_MS)) {
    ws.send(j); lastSent = j; lastKey = key; sentAt = performance.now();
  }
}
function loop(t) {
  const dt = Math.min(.05, (t - last) / 1000); last = t;
  if (me && mapInfo) {
    const L = keys.KeyA || keys.ArrowLeft || keys.t_left, R = keys.KeyD || keys.ArrowRight || keys.t_right;
    const run = keys.ShiftLeft || keys.ShiftRight || touchRun, dx = (R ? 1 : 0) - (L ? 1 : 0);
    if (dx) { me.dir = dx; me.mode = run ? 'run' : 'walk'; me.x = clamp(me.x + dx * (run ? 700 : 300) * Math.max(.45, me.s) * dt, 60 * me.s, mapInfo.width - 60 * me.s); }
    else me.mode = 'stand';
    if (me.y > 0 || me.vy > 0) { me.vy -= 2600 * Math.sqrt(me.s) * dt; me.y = Math.max(0, me.y + me.vy * dt); if (me.y === 0) me.vy = 0; }
    me.tx = me.x; me.ty = me.y;
    sendState(false);
  }
  for (const a of Object.values(players)) a.update(dt);
  camera(dt);
  requestAnimationFrame(loop);
}

/* ---------------- network ---------------- */
function addPlayer(p) {
  if (players[p.id]) return players[p.id];
  const a = players[p.id] = new Actor(p);
  a.setScale(a.map === curMap ? (mapInfo?.scale || 1) : 1);
  return a;
}
function applyState(m) {
  if (m.id === myId) return;
  const a = players[m.id]; if (!a) return;
  if (a.map !== m.map) { a.x = m.x; a.setScale(m.map === curMap ? (mapInfo.scale || 1) : 1); }
  Object.assign(a, { map: m.map, tx: m.x, ty: m.y, dir: m.dir, mode: m.mode });
}
let retries = 0;
function connect(name, char) {
  ws = new WebSocket(api('/ws').replace(/^http/, 'ws'));
  ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name, char, map: curMap, x: mapInfo.spawn + (Math.random() - .5) * 600 }));
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.t === 'welcome') {
      retries = 0; myId = m.id; for (const p of m.players) addPlayer(p);
      me = addPlayer({ id: myId, name, char, map: curMap, x: mapInfo.spawn + (Math.random() - .5) * 600 });
      me.tag.querySelector('.nm').style.background = '#ff6fb5';
      $('who').textContent = `${name} · ${CHAR[char].name}`; sendState(true);
    } else if (m.t === 'join') addPlayer(m.p);
    else if (m.t === 'leave') { players[m.id]?.remove(); delete players[m.id]; }
    else if (m.t === 'states') { for (const s of m.s) applyState(s); }   // batched updates from the server
    else if (m.t === 'state') applyState(m);
    else if (m.t === 'say') players[m.id]?.say(m.text, m.audio);
  };
  ws.onclose = () => {
    $('who').textContent = me ? 'Disconnected - reconnecting…' : 'Waiting for the server to come online…';
    for (const id of Object.keys(players)) { players[id].remove(); delete players[id]; }
    me = null; retries++;
    // the server may have restarted with a new tunnel link: look it up again before retrying
    setTimeout(async () => { SERVER = await findServer(); connect(name, char); }, Math.min(10000, 2000 * retries));
  };
}

/* ---------------- join screen ---------------- */
(async () => {
  fit();
  // GitHub Pages copy ships the world data as a static file, so the menu loads even while the server is off
  const [cfg, meta] = await Promise.all([fetch(CFG.static ? 'mp-world.json' : 'mp/world').then(r => r.json()), fetch('static/assets/meta.json').then(r => r.json())]);
  META = meta; WORLD = cfg.world; SCENES = cfg.scenes || {};
  for (const p of WORLD.places) PLACES[p.id] = p;
  // only the official show backgrounds; main map first
  const maps = [MAIN, ...Object.keys(SCENES).filter(id => id !== MAIN)].filter(id => SCENES[id]);
  if (!maps.length) maps.push('outdoor');
  $('mapSel').innerHTML = maps.map(id => `<option value="${id}">${mapName(id)}</option>`).join('');
  await setMap(maps[0]);
  let pick = store('aiwOnline:char') || 'wubbzy';
  $('name').value = store('aiwOnline:name') || '';
  if (CFG.static) {      // only ask for a link when the site doesn't know one yet
    SERVER = await findServer();
    if (!SERVER) $('serverRow').style.display = '';
  }
  $('chars').innerHTML = Object.entries(CHAR).map(([id, c]) =>
    `<button data-c="${id}" class="${id === pick ? 'on' : ''}"><img src="static/assets/${id}/m0.svg" alt="">${c.name}</button>`).join('');
  for (const b of $('chars').querySelectorAll('button')) b.onclick = () => {
    pick = b.dataset.c; for (const o of $('chars').children) o.classList.toggle('on', o === b);
  };
  $('go').onclick = () => {
    const name = ($('name').value.trim() || 'Player').slice(0, 32);
    if (CFG.static && $('serverRow').style.display === '') {
      SERVER = normServer($('server').value);
      if (!SERVER) { $('server').focus(); $('server').placeholder = 'The game server is offline. Paste a server link, or try later'; return; }
      store('aiwOnline:server', SERVER);
    }
    store('aiwOnline:name', name); store('aiwOnline:char', pick);
    actx = new (window.AudioContext || window.webkitAudioContext)();
    $('join').style.display = 'none';
    connect(name, pick);
  };
  requestAnimationFrame(loop);
})();
})();
