// Wuzzleburg Roleplay: walk around Wuzzleburg with friends, talk, emote and roleplay.
(() => {
"use strict";
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const GROUND = 850;
const CHAR = {
  wubbzy: { name: 'Wubbzy', h: 228, facing: { stand: 1, walk: -1, run: -1 }, pitch: 1.35 },
  widget: { name: 'Widget', h: 541, facing: { stand: -1, walk: -1, run: -1 }, pitch: 1.1 },
  walden: { name: 'Walden', h: 359, facing: { stand: -1, walk: -1 }, pitch: 0.85 },
  daizy:  { name: 'Daizy',  h: 272, facing: { stand: 0, walk: 0 }, pitch: 1.3 },
};
const COLORS = ['#ff6fb5', '#ff8a3d', '#f5c518', '#5cc95c', '#2fb7a6', '#3d9bff', '#7b6cff', '#b45fe0', '#e0465b', '#2b2140'];
const EMOTES = {   // emoji, how long the body animation lasts (s)
  wave: ['👋', 2], dance: ['💃', 4], cheer: ['🎉', 2], laugh: ['😂', 2],
  love: ['❤️', 2.5], spin: ['🌀', .9], sleep: ['💤', 5], sit: ['🪑', Infinity],
};

/* ---------------- server address ----------------
   Opened from the server itself: config.js is empty and the page talks to its own address.
   On GitHub Pages: config.js names the Render server. ?server=... in the link overrides both. */
const CFG = window.WR || {}, QS = new URLSearchParams(location.search);
const normServer = s => { s = String(s || '').trim().replace(/\/+$/, ''); return !s ? '' : /^https?:\/\//i.test(s) ? s : 'https://' + s; };
const SERVER = normServer(QS.get('server') || CFG.server) || location.origin;
const api = p => SERVER + p;

function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
const prefs = Object.assign({ name: '', char: 'wubbzy', color: COLORS[0], bio: '', mute: false }, (() => { try { return JSON.parse(store('wr:prefs') || '{}'); } catch (e) { return {}; } })());
const savePrefs = () => store('wr:prefs', JSON.stringify(prefs));

let META, MAPS = {}, START = 'main_street';
let ws, myId = null, me = null, curMap = null, mapInfo = null, layerEls = [], signs = [];
let actx = null, joined = false, traveling = false, retries = 0;
const players = {};             // id -> Actor (including me)
const world = $('world'), layersEl = $('layers'), stage = $('stage');
const actorsLayer = document.createElement('div'); actorsLayer.className = 'actors';
const tagsLayer = document.createElement('div'); tagsLayer.className = 'actors';
const signLayer = document.createElement('div'); signLayer.className = 'actors';

/* ---------------- actors ---------------- */
class Actor {
  constructor(p) {
    this.id = p.id; this.char = CHAR[p.char] ? p.char : 'wubbzy'; this.name = p.name;
    this.color = p.color || COLORS[0]; this.bio = p.bio || '';
    this.c = Object.assign({}, CHAR[this.char]); this.m = META[this.char];
    const info = this.m._info || {};
    if (info.h) this.c.h = info.h;
    if (info.facing) this.c.facing = Object.assign({}, this.c.facing, info.facing);
    this.x = p.x || 0; this.tx = this.x; this.y = 0; this.ty = 0; this.vy = 0; this.dir = p.dir || 1;
    this.mode = p.mode || 'stand'; this.map = p.map || START; this.s = 1; this.walkT = 0;
    this.mouth = 0; this.blinkT = 2; this.blinking = 0; this.talking = false; this.emo = null;
    const el = this.el = document.createElement('div'); el.className = 'actor';
    el.innerHTML = '<div class="shadow"></div><div class="flip"><div class="act"></div></div>';
    this.flipEl = el.querySelector('.flip'); this.actEl = el.querySelector('.act'); this.shadow = el.querySelector('.shadow');
    this.sets = {};
    for (const [name, s] of Object.entries(this.m)) {
      if (name.startsWith('_')) continue;
      const sc = this.c.h / s.body.h, d = document.createElement('div'); d.className = 'set';
      d.style.width = s.vb[2] * sc + 'px'; d.style.height = s.vb[3] * sc + 'px';
      d.style.left = (-s.body.cx * sc) + 'px'; d.style.top = (-s.body.bottom * sc) + 'px';
      const imgs = s.files.map(f => { const im = new Image(); im.src = `static/assets/${this.char}/${f}`; im.alt = ''; im.draggable = false; d.appendChild(im); return im; });
      this.actEl.appendChild(d); this.sets[name] = { el: d, imgs, n: imgs.length, fps: s.fps || 24 };
      if (name === 'stand') this.bodyW = Math.min(s.vb[2] * sc, this.c.h * .9);
    }
    this.shadow.style.width = (this.bodyW || 100) * .85 + 'px';
    el.style.zIndex = String(2000 - Math.round(this.c.h));
    this.tag = document.createElement('div'); this.tag.className = 'ptag';
    this.tag.innerHTML = '<div class="emo"></div><div class="bub"></div><div class="nm"></div>';
    this.nm = this.tag.querySelector('.nm'); this.bub = this.tag.querySelector('.bub'); this.emoEl = this.tag.querySelector('.emo');
    this.nm.textContent = this.name;
    this.nm.onclick = e => { e.stopPropagation(); showCard(this, e.clientX, e.clientY); };
    this.setColor(this.color);
    actorsLayer.appendChild(el); tagsLayer.appendChild(this.tag);
    this.cur = null; this.show('stand', 0);
  }
  setColor(c) { this.color = c; this.nm.style.background = c; }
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
  emote(e) {
    if (!EMOTES[e]) return;
    this.emo = { e, t0: performance.now(), dur: EMOTES[e][1] };
    this.emoEl.textContent = EMOTES[e][0];
    this.emoEl.classList.remove('on'); void this.emoEl.offsetWidth; this.emoEl.classList.add('on');
  }
  emoteTransform() {        // simple body animations; the transform origin is the character's feet
    const E = this.emo; if (!E) return '';
    const t = (performance.now() - E.t0) / 1000, h = this.c.h;
    if (t > E.dur || (E.e === 'sit' && this.mode !== 'stand')) { this.emo = null; return ''; }
    switch (E.e) {
      case 'dance': return `translateY(${-Math.abs(Math.sin(t * 7)) * h * .07}px) rotate(${Math.sin(t * 7) * 9}deg)`;
      case 'wave': return `rotate(${Math.sin(t * 13) * 5}deg)`;
      case 'cheer': return `translateY(${-Math.abs(Math.sin(t * 6.3)) * h * .18}px)`;
      case 'laugh': return `translateY(${-Math.abs(Math.sin(t * 22)) * h * .025}px) rotate(${Math.sin(t * 11) * 2}deg)`;
      case 'love': return `scale(${1 + Math.abs(Math.sin(t * 5)) * .06})`;
      case 'spin': return `rotateY(${t / E.dur * 360}deg)`;
      case 'sleep': return `rotate(${-7 + Math.sin(t * 1.6) * 1.5}deg)`;
      case 'sit': return '';        // no sitting pose in the art, so just the 🪑 and stay put (no squashing)
    }
    return '';
  }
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
    this.tag.style.left = this.x + 'px'; this.tag.style.top = (GROUND - this.y - this.H - 8) + 'px';
    this.tag.style.transform = `translate(-50%,-100%) scale(${1 / cam.z})`;
    this.actEl.style.transform = this.emoteTransform();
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
    if (this.emo?.e === 'sleep') this.blinking = .2;          // eyes shut while sleeping
    if (this.talking && this.level) this.mouth = this.level();
    this.show('stand', this.blinking > 0 && this.mouth === 0 ? 6 : clamp(this.mouth, 0, 5));
  }
  bubble(text, isAct) {
    this.bub.textContent = isAct ? `${this.name} ${text}` : text;
    this.bub.classList.toggle('act', !!isAct);
    this.bub.classList.remove('on'); void this.bub.offsetWidth; this.bub.classList.add('on');
    clearTimeout(this.hideT);
  }
  hideLater(text) {          // long messages stay up longer
    clearTimeout(this.hideT);
    this.hideT = setTimeout(() => this.bub.classList.remove('on'), 2500 + text.length * 60);
  }
  act(text) { this.bubble(text, true); this.hideLater(text + '          '); }
  say(text, url) {
    this.bubble(text, false);
    if (this.audio) { this.audio.pause(); this.audio = null; }
    const done = () => { this.talking = false; this.mouth = 0; this.level = null; this.hideLater(text); };
    const fallback = () => {   // no audio: flap the mouth for a bit
      this.talking = true; const t0 = performance.now(), dur = 600 + text.length * 65;
      this.level = () => performance.now() - t0 > dur ? (done(), 0) : (Math.random() * 5 | 0);
    };
    if (!url || this.map !== curMap || !actx || prefs.mute) { fallback(); return; }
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
    a.onended = done; a.onerror = () => fallback();
    a.play().catch(() => fallback());
  }
}

/* ---------------- maps, doors + camera ---------------- */
const mapCache = {};
async function buildMap(id) {
  if (mapCache[id]) return mapCache[id];
  const M = MAPS[id];
  const svg = await fetch(M.svg).then(r => r.text());
  return mapCache[id] = { ...M, id, layers: [{ f: 1, x0: 0, svg }] };
}
function exitsOf(M) {      // doors and map edges, for signs and prompts
  const out = M.doors.map(d => ({ kind: 'door', x: d.x, h: d.h || 120, to: d.to, at: d.at, label: d.label || MAPS[d.to].name }));
  if (M.left) out.push({ kind: 'left', x: 0, to: M.left.to, at: M.left.at, label: MAPS[M.left.to].name });
  if (M.right) out.push({ kind: 'right', x: M.width, to: M.right.to, at: M.right.at, label: MAPS[M.right.to].name });
  return out;
}
async function setMap(id) {
  mapInfo = await buildMap(id); curMap = id;
  $('sky').style.background = mapInfo.sky;
  layersEl.innerHTML = ''; layerEls = [];
  for (const L of mapInfo.layers) {
    const d = document.createElement('div'); d.className = 'layer'; d.innerHTML = L.svg;
    d.firstElementChild.style.left = L.x0 + 'px'; layersEl.appendChild(d); layerEls.push({ el: d, f: L.f });
  }
  const top = layerEls[layerEls.length - 1].el;
  top.appendChild(signLayer); top.appendChild(actorsLayer); top.appendChild(tagsLayer);
  // "me" is moving to this map too (me.map is only updated after setMap returns), so size it for the new map
  for (const a of Object.values(players)) a.setScale(a === me || a.map === id ? (mapInfo.scale || 1) : a.s);
  signLayer.innerHTML = ''; signs = [];
  for (const ex of exitsOf(mapInfo)) {
    const s = document.createElement('div'); s.className = 'sign';
    s.textContent = ex.kind === 'left' ? `◀ ${ex.label}` : ex.kind === 'right' ? `${ex.label} ▶` : `🚪 ${ex.label}`;
    signLayer.appendChild(s); signs.push({ el: s, ex });
  }
  $('loc').innerHTML = `📍 <b>${esc(mapInfo.name)}</b>`;
  refreshPlayers();
}
async function travel(to, at) {
  if (traveling || !me || !MAPS[to]) return;
  traveling = true; $('fade').classList.add('on');
  await new Promise(r => setTimeout(r, 260));
  const W = MAPS[to].width, from = curMap;
  const x = at ?? (MAPS[to].left?.to === from ? 160 : MAPS[to].right?.to === from ? W - 160 : MAPS[to].spawn);
  await setMap(to);
  me.map = to; me.x = me.tx = clamp(x, 60, W - 60); me.y = me.vy = 0; me.emo = null;
  cam.x = me.x; sendState(true);
  if (ws?.readyState === 1) ws.send(JSON.stringify({ t: 'travel', map: to }));
  $('fade').classList.remove('on'); traveling = false;
}
let nearDoor = null, edgeT = 0;
function checkExits(dt, dx) {
  nearDoor = null;
  const reach = 70 + 260 * mapInfo.scale;
  for (const { el, ex } of signs) {
    const hot = ex.kind === 'door' && Math.abs(me.x - ex.x) < reach && me.y < 5;
    if (hot && (!nearDoor || Math.abs(me.x - ex.x) < Math.abs(me.x - nearDoor.x))) nearDoor = ex;
    el.classList.toggle('hot', hot || (ex.kind !== 'door' && Math.abs(me.x - ex.x) < 260));
  }
  $('door').classList.toggle('on', !!nearDoor);
  $('tEnter').classList.toggle('on', !!nearDoor);
  if (nearDoor) $('door').textContent = `Press W or ↑ to enter: ${nearDoor.label}`;
  // walking into the edge of the map takes you to the next place
  const lo = 60 * me.s, hi = mapInfo.width - 60 * me.s;
  const exit = dx < 0 && me.x <= lo + 1 ? mapInfo.left : dx > 0 && me.x >= hi - 1 ? mapInfo.right : null;
  edgeT = exit ? edgeT + dt : 0;
  if (exit && edgeT > .25) { edgeT = 0; travel(exit.to, exit.at); }
}
function useDoor() { if (nearDoor) travel(nearDoor.to, nearDoor.at); }

const cam = { x: 800, y: 450, z: 1 };
function fit() {
  const sw = stage.clientWidth, sh = stage.clientHeight, k = Math.max(sw / 1600, sh / 900);
  world.style.transform = `translate(${(sw - 1600 * k) / 2}px,${(sh - 900 * k) / 2}px) scale(${k})`;
}
addEventListener('resize', fit);
function camera(dt) {
  if (!mapInfo) return;
  const focusX = me ? me.x : mapInfo.spawn;
  const s = mapInfo.scale || 1, tz = clamp(.8 / s, 1, 4);      // a player fills about 1/5 of the screen
  const k = me ? 1 - Math.exp(-dt * 5) : 1;
  cam.z += (tz - cam.z) * k; cam.x += (focusX - cam.x) * k; cam.y += ((GROUND - 230 / cam.z) - cam.y) * k;
  const hw = 800 / cam.z, hh = 450 / cam.z;
  const cx = clamp(cam.x, hw, Math.max(hw, mapInfo.width - hw)), cy = clamp(cam.y, hh, 900 - hh);
  for (const L of layerEls) L.el.style.transform = `translate(800px,450px) scale(${cam.z}) translate(${-cx * L.f}px,${-cy}px)`;
  for (const { el, ex } of signs) {
    const x = ex.kind === 'left' ? Math.max(ex.x + 30 / cam.z, cx - hw + 12 / cam.z) : ex.kind === 'right' ? Math.min(ex.x - 30 / cam.z, cx + hw - 12 / cam.z) : ex.x;
    el.style.left = x + 'px'; el.style.top = (GROUND - (ex.kind === 'door' ? ex.h + 12 / cam.z : 210 / cam.z)) + 'px';   // exit signs sit above the chat feed
    el.style.transform = `translate(${ex.kind === 'left' ? '0' : ex.kind === 'right' ? '-100%' : '-50%'},-100%) scale(${1 / cam.z})`;
    el.style.transformOrigin = ex.kind === 'left' ? '0 100%' : ex.kind === 'right' ? '100% 100%' : '50% 100%';
  }
}

/* ---------------- chat log, feed + player list ---------------- */
const logEl = $('log'), feedEl = $('feed');
let unread = 0;
function entryHTML(e) {
  const nm = `<b style="color:${esc(e.color)}">${esc(e.name)}</b>`;
  const where = e.map && MAPS[e.map] && e.map !== curMap ? `<span class="where">${esc(MAPS[e.map].name)}</span>` : '';
  switch (e.kind) {
    case 'say': return `${where}${nm}: ${esc(e.text)}`;
    case 'act': return `${where}<span class="act">✦ ${nm} ${esc(e.text)}</span>`;
    case 'join': return `<span class="sys">${nm} joined at ${esc(MAPS[e.map]?.name || 'Wuzzleburg')}</span>`;
    case 'leave': return `<span class="sys">${nm} left</span>`;
    case 'travel': return `<span class="sys">${nm} went to ${esc(MAPS[e.map]?.name || '?')}</span>`;
    default: return `<span class="sys">${esc(e.text)}</span>`;
  }
}
function addLog(e, quiet) {
  const li = document.createElement('li'); li.innerHTML = entryHTML(e); logEl.appendChild(li);
  while (logEl.children.length > 200) logEl.firstChild.remove();
  const atEnd = logEl.scrollHeight - logEl.scrollTop - logEl.clientHeight < 80;
  if (atEnd || !quiet) logEl.scrollTop = logEl.scrollHeight;
  if (quiet) return;
  const ln = document.createElement('div'); ln.className = 'ln'; ln.innerHTML = li.innerHTML; feedEl.appendChild(ln);
  while (feedEl.children.length > 5) feedEl.firstChild.remove();
  setTimeout(() => ln.classList.add('old'), 9000); setTimeout(() => ln.remove(), 9700);
  if (!($('side').classList.contains('open') && tab === 'log') && e.kind !== 'local' && e.name !== prefs.name) { unread++; showUnread(); }
}
const sys = text => addLog({ kind: 'local', text });
function showUnread() { $('unread').textContent = unread > 99 ? '99+' : unread; $('unread').classList.toggle('on', unread > 0); }
let tab = 'log';
function openSide(which) {
  const side = $('side'), open = side.classList.contains('open') && tab === which;
  side.classList.toggle('open', !open); tab = which;
  for (const b of side.querySelectorAll('.tabs [data-tab]')) b.classList.toggle('on', b.dataset.tab === which);
  $('log').classList.toggle('on', which === 'log'); $('plist').classList.toggle('on', which === 'players');
  $('bLog').classList.toggle('on', !open && which === 'log'); $('bPlayers').classList.toggle('on', !open && which === 'players');
  if (!open && which === 'log') { unread = 0; showUnread(); logEl.scrollTop = logEl.scrollHeight; }
  if (!open && which === 'players') refreshPlayers();
}
$('bLog').onclick = () => openSide('log');
$('bPlayers').onclick = () => openSide('players');
$('sideX').onclick = () => { $('side').classList.remove('open'); $('bLog').classList.remove('on'); $('bPlayers').classList.remove('on'); };
for (const b of document.querySelectorAll('.tabs [data-tab]')) b.onclick = () => { $('side').classList.remove('open'); openSide(b.dataset.tab); };

let plT = 0;
function refreshPlayers() {
  const list = Object.values(players);
  $('count').textContent = list.length || 1;
  if (!$('plist').classList.contains('on') || !$('side').classList.contains('open')) return;
  list.sort((a, b) => (b === me) - (a === me) || (b.map === curMap) - (a.map === curMap) || a.name.localeCompare(b.name));
  $('plist').innerHTML = list.map(a => `<li data-id="${esc(a.id)}"><img src="static/assets/${a.char}/m0.svg" alt="">
    <div><div class="pn"><span class="dot" style="background:${esc(a.color)}"></span>${esc(a.name)}${a === me ? ' <small>(you)</small>' : ''}</div>
    <div class="pd">${esc(CHAR[a.char].name)} · ${esc(MAPS[a.map]?.name || '')}</div>${a.bio ? `<div class="pb">"${esc(a.bio)}"</div>` : ''}</div></li>`).join('');
  for (const li of $('plist').children) li.onclick = e => { const a = players[li.dataset.id]; if (a) showCard(a, e.clientX, e.clientY); };
}
function showCard(a, x, y) {
  const c = $('card');
  c.innerHTML = `<h3><span class="dot" style="background:${esc(a.color)}"></span>${esc(a.name)}</h3>
    <div class="pd">${esc(CHAR[a.char].name)} · ${esc(MAPS[a.map]?.name || '')}</div>${a.bio ? `<div class="pb">"${esc(a.bio)}"</div>` : ''}`;
  c.classList.add('open');
  c.style.left = clamp(x - 20, 8, innerWidth - c.offsetWidth - 8) + 'px'; c.style.top = clamp(y + 14, 8, innerHeight - c.offsetHeight - 8) + 'px';
}
addEventListener('pointerdown', e => { if (!e.target.closest('#card') && !e.target.closest('.nm') && !e.target.closest('#plist')) $('card').classList.remove('open'); });

/* ---------------- input ---------------- */
const keys = {}; let touchRun = false;
const typing = () => ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName);
const modalOpen = () => document.querySelector('.modal.open');
addEventListener('keydown', e => {
  if (modalOpen()) { if (e.key === 'Escape' && $('settings').classList.contains('open')) closeSettings(); return; }
  if (e.key === 'Enter' && !typing() && me) { $('msg').focus(); e.preventDefault(); return; }
  if (e.key === 'Escape') { $('msg').blur(); $('emotes').classList.remove('open'); $('card').classList.remove('open'); }
  if (typing()) return;
  keys[e.code] = true;
  if (e.code === 'Space') { jump(); e.preventDefault(); }
  if ((e.code === 'KeyW' || e.code === 'ArrowUp') && !e.repeat) { useDoor(); e.preventDefault(); }
  if (e.code === 'ArrowDown') e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
for (const b of document.querySelectorAll('#touch button')) {
  const k = b.dataset.k;
  b.addEventListener('pointerdown', e => {
    e.preventDefault(); actx?.resume();
    if (k === 'jump') jump(); else if (k === 'enter') useDoor();
    else if (k === 'run') { touchRun = !touchRun; b.classList.toggle('on', touchRun); } else keys['t_' + k] = true;
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => { if (k === 'left' || k === 'right') keys['t_' + k] = false; });
}
function jump() { if (me && me.y <= 0.5 && !traveling) { me.vy = 900 * Math.sqrt(me.s); me.emo = null; } }
function doEmote(e) {
  if (!me || !EMOTES[e]) return;
  me.emote(e);
  if (ws?.readyState === 1) ws.send(JSON.stringify({ t: 'emote', e }));
}
const HELP = 'Commands: /me <action> (e.g. /me waves hello) · ' + Object.keys(EMOTES).map(e => '/' + e).join(' ') + ' · /help';
$('chat').onsubmit = e => {
  e.preventDefault(); const t = $('msg').value.trim();
  $('msg').value = ''; $('msg').blur(); $('emotes').classList.remove('open');
  if (!t) return;
  const cmd = t.match(/^\/(\w+)\s*(.*)$/s);
  if (cmd) {
    const c = cmd[1].toLowerCase(), rest = cmd[2].trim();
    if (c === 'me' || c === 'do' || c === 'action') { if (rest && ws?.readyState === 1) ws.send(JSON.stringify({ t: 'act', text: rest })); return; }
    if (EMOTES[c]) { doEmote(c); return; }
    sys(c === 'help' ? HELP : `Unknown command /${c}. ${HELP}`);
    return;
  }
  if (ws?.readyState === 1) ws.send(JSON.stringify({ t: 'say', text: t }));
};
$('emotes').innerHTML = Object.entries(EMOTES).map(([k, [emoji]]) => `<button type="button" data-e="${k}"><span>${emoji}</span>${k}</button>`).join('');
for (const b of $('emotes').children) b.onclick = () => { doEmote(b.dataset.e); $('emotes').classList.remove('open'); };
$('bEmo').onclick = () => $('emotes').classList.toggle('open');

/* ---------------- settings ---------------- */
function swatches(box, get, set) {
  box.innerHTML = COLORS.map(c => `<button type="button" data-c="${c}" style="background:${c}" title="${c}"></button>`).join('');
  const mark = () => { for (const b of box.children) b.classList.toggle('on', b.dataset.c === get()); };
  for (const b of box.children) b.onclick = () => { set(b.dataset.c); mark(); };
  mark(); return mark;
}
let setColor = prefs.color;
const markSet = swatches(document.querySelector('.swatches[data-for="set"]'), () => setColor, c => { setColor = c; });
function openSettings() {
  setColor = prefs.color; markSet(); $('setBio').value = prefs.bio; $('setMute').checked = prefs.mute;
  $('settings').classList.add('open');
}
function closeSettings() {
  const changed = setColor !== prefs.color || $('setBio').value.trim() !== prefs.bio;
  prefs.color = setColor; prefs.bio = $('setBio').value.trim().slice(0, 80); setMute($('setMute').checked); savePrefs();
  if (changed && me) {
    me.setColor(prefs.color); me.bio = prefs.bio; refreshPlayers();
    if (ws?.readyState === 1) ws.send(JSON.stringify({ t: 'profile', color: prefs.color, bio: prefs.bio }));
  }
  $('settings').classList.remove('open');
}
function setMute(on) {
  prefs.mute = !!on; savePrefs(); $('bMute').textContent = prefs.mute ? '🔇' : '🔊';
  $('bMute').title = prefs.mute ? 'Unmute voices' : 'Mute voices';
  if (prefs.mute) for (const a of Object.values(players)) if (a.audio) a.audio.pause();
}
$('bSet').onclick = openSettings;
$('setOk').onclick = closeSettings;
$('setRejoin').onclick = () => { closeSettings(); location.reload(); };
$('settings').onclick = e => { if (e.target === $('settings')) closeSettings(); };
$('bMute').onclick = () => setMute(!prefs.mute);
setMute(prefs.mute);

/* ---------------- loop ---------------- */
// position-only changes go out at most every POS_MS; walk/run/stand, direction or map changes sooner
const POS_MS = 100, EVENT_MS = 50;
let last = performance.now(), sentAt = 0, lastSent = '', lastKey = '';
function sendState(force) {
  if (!me || ws?.readyState !== 1) return;
  const st = { t: 'state', map: me.map, x: Math.round(me.x), y: Math.round(me.y), dir: me.dir, mode: me.mode };
  const j = JSON.stringify(st);
  if (j === lastSent && !force) return;
  const key = me.map + '|' + me.dir + '|' + me.mode, since = performance.now() - sentAt;
  if (force || since > POS_MS || (key !== lastKey && since > EVENT_MS)) {
    ws.send(j); lastSent = j; lastKey = key; sentAt = performance.now();
  }
}
function loop(t) {
  const dt = Math.min(.05, (t - last) / 1000); last = t;
  if (me && mapInfo && !traveling) {
    const L = keys.KeyA || keys.ArrowLeft || keys.t_left, R = keys.KeyD || keys.ArrowRight || keys.t_right;
    const run = keys.ShiftLeft || keys.ShiftRight || touchRun, dx = (R ? 1 : 0) - (L ? 1 : 0);
    if (dx) { me.dir = dx; me.mode = run ? 'run' : 'walk'; me.x = clamp(me.x + dx * (run ? 700 : 300) * Math.max(.45, me.s) * dt, 60 * me.s, mapInfo.width - 60 * me.s); }
    else me.mode = 'stand';
    if (me.y > 0 || me.vy > 0) { me.vy -= 2600 * Math.sqrt(me.s) * dt; me.y = Math.max(0, me.y + me.vy * dt); if (me.y === 0) me.vy = 0; }
    me.tx = me.x; me.ty = me.y;
    checkExits(dt, dx);
    sendState(false);
  }
  for (const a of Object.values(players)) a.update(dt);
  camera(dt);
  if ((plT += dt) > 1) { plT = 0; refreshPlayers(); }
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
  if (m.mode !== 'stand' && a.emo?.e === 'sit') a.emo = null;
  Object.assign(a, { map: m.map, tx: m.x, ty: m.y, dir: m.dir, mode: m.mode });
}
function clearPlayers() { for (const id of Object.keys(players)) { players[id].remove(); delete players[id]; } }
function connect() {
  let welcomed = false;
  try { ws = new WebSocket(api('/ws').replace(/^http/, 'ws')); } catch (e) { return retry(); }
  ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name: prefs.name, char: prefs.char, color: prefs.color, bio: prefs.bio,
    map: curMap, x: me ? me.x : mapInfo.spawn + (Math.random() - .5) * 500 }));
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.t === 'welcome') {
      welcomed = true; retries = 0; $('net').classList.remove('on');
      const keepX = me ? me.x : null;
      clearPlayers(); myId = m.id;
      for (const p of m.players) addPlayer(p);
      me = addPlayer({ id: myId, name: prefs.name, char: prefs.char, color: prefs.color, bio: prefs.bio, map: curMap,
        x: keepX ?? mapInfo.spawn + (Math.random() - .5) * 500 });
      me.tag.classList.add('me'); me.setScale(mapInfo.scale);
      if (!joined) {
        joined = true; logEl.innerHTML = '';
        for (const e of m.history || []) addLog(e, true);
        sys(`Welcome to Wuzzleburg, ${prefs.name}! Walk to signs and doors to explore. Type /help for emotes and actions.`);
      }
      sendState(true); refreshPlayers();
    } else if (m.t === 'join') { addPlayer(m.p); refreshPlayers(); }
    else if (m.t === 'leave') { players[m.id]?.remove(); delete players[m.id]; refreshPlayers(); }
    else if (m.t === 'states') { for (const s of m.s) applyState(s); }
    else if (m.t === 'say') { players[m.id]?.say(m.text, m.audio); if (m.e) addLog(m.e); }
    else if (m.t === 'act') { players[m.id]?.act(m.text); if (m.e) addLog(m.e); }
    else if (m.t === 'emote') { if (m.id !== myId) players[m.id]?.emote(m.e); }
    else if (m.t === 'profile') {
      const a = players[m.id]; if (a && m.id !== myId) { a.setColor(m.color); a.bio = m.bio; refreshPlayers(); }
    } else if (m.t === 'log') addLog(m.e);
  };
  ws.onclose = () => {
    $('net').textContent = welcomed || me ? 'Connection lost, reconnecting…' : 'Waking up the server… this can take up to a minute';
    $('net').classList.add('on');
    for (const id of Object.keys(players)) if (players[id] !== me) { players[id].remove(); delete players[id]; }
    retry();
  };
}
function retry() { retries++; setTimeout(connect, Math.min(8000, 1500 * retries)); }
setInterval(() => { if (ws?.readyState === 1) ws.send('{"t":"ping"}'); }, 25000);   // keeps the server awake while you play

/* ---------------- join screen ---------------- */
async function checkServer() {
  if (joined) return;
  const st = $('status');
  try {
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 8000);
    const j = await fetch(api('/healthz'), { cache: 'no-store', signal: ctl.signal }).then(r => r.json()); clearTimeout(to);
    st.className = 'status ok';
    st.textContent = j.players ? `● Server online · ${j.players} playing now` : '● Server online · nobody here yet, be the first!';
    setTimeout(checkServer, 15000);
  } catch (e) {
    st.className = 'status wait'; st.textContent = '● Waking up the server… this can take up to a minute. You can press Play now.';
    setTimeout(checkServer, 3000);
  }
}
(async () => {
  fit();
  checkServer();                // also wakes a sleeping Render server while people pick a character
  const [map, meta] = await Promise.all([fetch('static/map.json').then(r => r.json()), fetch('static/assets/meta.json').then(r => r.json())]);
  META = meta; MAPS = map.maps; START = map.start;
  await setMap(START);
  if (!CHAR[prefs.char]) prefs.char = 'wubbzy';
  $('name').value = prefs.name; $('bio').value = prefs.bio;
  $('chars').innerHTML = Object.entries(CHAR).map(([id, c]) =>
    `<button type="button" data-c="${id}"><img src="static/assets/${id}/m0.svg" alt="">${c.name}</button>`).join('');
  const markChar = () => { for (const b of $('chars').children) b.classList.toggle('on', b.dataset.c === prefs.char); };
  for (const b of $('chars').children) b.onclick = () => { prefs.char = b.dataset.c; markChar(); };
  markChar();
  swatches(document.querySelector('.swatches[data-for="join"]'), () => prefs.color, c => { prefs.color = c; });
  $('go').onclick = () => {
    prefs.name = ($('name').value.trim() || 'Player').slice(0, 24); prefs.bio = $('bio').value.trim().slice(0, 80); savePrefs();
    actx = new (window.AudioContext || window.webkitAudioContext)();
    $('join').classList.remove('open');
    connect();
  };
  $('name').addEventListener('keydown', e => { if (e.key === 'Enter') $('go').click(); });
  requestAnimationFrame(loop);
})();
})();
