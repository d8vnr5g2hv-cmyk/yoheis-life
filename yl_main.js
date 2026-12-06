// yl_main.js — Yohei's Life 本体（部屋・移動・ボード・TV・メモロビ・設定・BGM）
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { preparePuppet, playOn, stepPuppet, disposePuppet, mxSharedUniforms, updateMxLightDirection, outlineUniforms } from './ba-puppet.js';
import { grad, toon, at, rb, cy, sp, blob, canvasTex, windowF, desk, chair, sofa, coffeeTable, rug, bookshelf, whiteboard, tvSet, plant, lamp, beanbag, counter, clock, whale, rollCake, telescope } from './yl_furn.js?v=1.0.4';
import { S, SM, face, BGM, BOARD, ASK, EVENTS, SUP, RULES, presence, OUTFITS, APPS, appLabel } from './yl_data.js?v=1.0.4';

const $ = s => document.querySelector(s);
const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove('on'), 1800); };
const dot = (id, px) => `<span class="dot" style="background-image:url(${face(id)});background-color:${SM[id].th}${px ? `;width:${px}px;height:${px}px` : ''}"></span>`;
const tint = (hex, k) => '#' + new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), k).getHexString();
const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
const store = { get: (k, d) => { try { const v = localStorage.getItem('yl1_' + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } }, set: (k, v) => { try { localStorage.setItem('yl1_' + k, JSON.stringify(v)); } catch (_) {} } };

// ================= BGM =================
const Audio = (() => {
  let ctx = null, gain = null, cur = null, want = null, on = store.get('bgm', true);
  const bufs = {};
  const load = src => bufs[src] ||= fetch(src).then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a));
  function unlock() { if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); gain = ctx.createGain(); gain.gain.value = 0.55; gain.connect(ctx.destination); } ctx.resume(); }
  function stop(n, fade = 0.6) { if (!n) return; const t = ctx.currentTime; n.g.gain.cancelScheduledValues(t); n.g.gain.setValueAtTime(n.g.gain.value, t); n.g.gain.linearRampToValueAtTime(0, t + fade); setTimeout(() => { try { n.s.stop(); } catch (_) {} }, fade * 1000 + 50); }
  async function play(track) {
    want = track; if (!ctx || !on || !track) { stop(cur); cur = null; return; }
    if (cur && cur.src === track.src) return;
    const buf = await load(track.src).catch(() => null); if (!buf || want !== track) return;
    stop(cur);
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; s.loop = true;
    if (track.len) { s.loopStart = 0.2; s.loopEnd = Math.min(buf.duration, 0.2 + track.len); } else { s.loopStart = 0; s.loopEnd = buf.duration; }
    s.connect(g); g.connect(gain); g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.8);
    s.start(0, track.len ? 0.2 : 0); cur = { src: track.src, s, g };
    // 次に行きそうな曲を先読み
  }
  function toggle() { on = !on; store.set('bgm', on); if (on) play(want); else { stop(cur); cur = null; } drawBtn(); }
  function drawBtn() { $('#snd').innerHTML = on ? '<svg viewBox="0 0 24 24" fill="none" stroke="#2b3550" stroke-width="1.8"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="#7a84a0" stroke-width="1.8"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>'; }
  return { unlock, play, toggle, drawBtn, get on() { return on; }, prefetch: src => ctx && load(src) };
})();

// ================= 状態 =================
const flags = store.get('flags', { weatherDone: false, overdue: true, violation: true, lowSupply: true });
const sim = { live: true, h: new Date().getHours(), m: new Date().getMinutes() };
let place = 'lobby', present = [], tab = 'room', memoIdx = 0;

// ================= three.js =================
const cv = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#cfe3f7');
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
const OFFDIR = new THREE.Vector3(10, 11.5, 14).normalize();
const controls = new OrbitControls(camera, cv);
controls.enableRotate = false; controls.screenSpacePanning = false; controls.enableDamping = true;
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
let bounds = { x: 6, z: 5 };
controls.addEventListener('change', () => {
  const t = controls.target, x = THREE.MathUtils.clamp(t.x, -bounds.x, bounds.x), z = THREE.MathUtils.clamp(t.z, -bounds.z, bounds.z);
  if (x !== t.x || z !== t.z) { camera.position.x += x - t.x; camera.position.z += z - t.z; t.x = x; t.z = z; }
});
const hemi = new THREE.HemisphereLight('#ffffff', '#b8c4e8', 1.6); scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffffff', 1.5); sun.position.set(6, 12, 9); scene.add(sun);

function shell(W, D, cTop, cLow, accent, floorBase = '#ebe9f2') {
  const g = new THREE.Group();
  const ft = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = floorBase; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(120,130,170,.28)'; c.lineWidth = 4; c.strokeRect(0, 0, w, h);
    c.fillStyle = accent; const s = 22;[[0, 0], [w, 0], [0, h], [w, h]].forEach(([x, y]) => { c.save(); c.translate(x, y); c.rotate(Math.PI / 4); c.fillRect(-s / 2, -s / 2, s, s); c.restore(); });
  });
  ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(W / 1.2, D / 1.2);
  const f = new THREE.Mesh(new THREE.PlaneGeometry(W, D), toon('#ffffff', { map: ft })); f.rotation.x = -Math.PI / 2; g.add(f);
  const s1 = rb(W + 0.3, 0.3, D + 0.3, 0.06, '#f6f7fb', { line: 0.01 }); s1.position.y = -0.155; g.add(s1);
  const s2 = rb(W + 0.5, 0.18, D + 0.5, 0.06, accent, { line: 0.01 }); s2.position.y = -0.36; g.add(s2);
  const wt = rep => { const t = canvasTex(1024, 512, (c, w, h) => { c.fillStyle = cTop; c.fillRect(0, 0, w, h); c.fillStyle = cLow; c.beginPath(); c.moveTo(0, h); const b = h * 0.45; c.lineTo(0, b); for (let i = 0; i <= 8; i++) { const x = i * w / 8; c.quadraticCurveTo(x - w / 16, b - 70, x, b); } c.lineTo(w, h); c.fill(); }); t.wrapS = THREE.RepeatWrapping; t.repeat.set(rep, 1); return t; };
  const bw = new THREE.Mesh(new THREE.BoxGeometry(W, 4, 0.2), [toon(cTop), toon(cTop), toon('#f6f7fb'), toon(cTop), toon('#fff', { map: wt(W / 8) }), toon(cTop)]);
  bw.position.set(0, 2, -D / 2 - 0.1); g.add(bw);
  const lw = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4, D + 0.2), [toon('#fff', { map: wt(D / 8) }), toon(cTop), toon('#f6f7fb'), toon(cTop), toon(cTop), toon(cTop)]);
  lw.position.set(-W / 2 - 0.1, 2, -0.1); g.add(lw);
  g.add(at(rb(W, 0.16, 0.06, 0.02, '#ffffff', { line: false }), 0, 0.08, -D / 2 + 0.03));
  g.add(at(rb(0.06, 0.16, D, 0.02, '#ffffff', { line: false }), -W / 2 + 0.03, 0.08, 0));
  return g;
}
function door() { const g = new THREE.Group(); g.add(at(rb(1.1, 2.2, 0.1, 0.04, '#ffffff'), 0, 1.1, 0)); g.add(at(rb(0.95, 2.05, 0.06, 0.03, '#8fc1f0'), 0, 1.04, 0.04)); g.add(at(sp(0.05, '#ffd86b'), 0.35, 1.0, 0.1)); return g; }
function bed(c) {
  const g = new THREE.Group();
  g.add(at(rb(1.3, 0.35, 2.1, 0.08, '#ffffff'), 0, 0.2, 0)); g.add(at(rb(1.25, 0.18, 2.0, 0.08, '#f6f8fd'), 0, 0.45, 0.02));
  g.add(at(rb(1.3, 0.9, 0.12, 0.05, '#ffffff'), 0, 0.5, -1.04)); g.add(at(rb(0.7, 0.14, 0.4, 0.07, '#ffffff'), 0, 0.6, -0.72));
  g.add(at(rb(1.3, 0.08, 1.2, 0.04, c), 0, 0.57, 0.38)); blob(g, 1.8, 2.6); return g;
}
// キサキの香炉：ゆらゆら上る煙つき
const smokeTex = canvasTex(64, 64, (c, w, h) => { const g = c.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
const SMOKES = [];
function incense() {
  const g = new THREE.Group();
  g.add(at(rb(0.5, 0.5, 0.5, 0.05, '#3b2a4a'), 0, 0.25, 0));
  g.add(at(cy(0.2, 0.14, 0.18, '#c9a25a'), 0, 0.6, 0));
  g.add(at(cy(0.22, 0.22, 0.03, '#b48a45', { line: false }), 0, 0.69, 0));
  const lid = sp(0.17, '#c9a25a'); lid.scale.set(1, 0.6, 1); g.add(at(lid, 0, 0.72, 0));
  g.add(at(sp(0.035, '#b48a45', { line: false }), 0, 0.84, 0));
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2, l = cy(0.02, 0.02, 0.08, '#b48a45', { line: false }); g.add(at(l, Math.cos(a) * 0.12, 0.5, Math.sin(a) * 0.12)); }
  const puffs = [];
  for (let i = 0; i < 9; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: '#e6e0f0', transparent: true, depthWrite: false, opacity: 0 })); s.userData.t = i / 9; g.add(s); puffs.push(s); }
  g.userData.puffs = puffs; SMOKES.push(g); blob(g, 0.8, 0.8);
  return g;
}
function tickSmoke(now) {
  for (let i = SMOKES.length - 1; i >= 0; i--) { const g = SMOKES[i]; if (!g.parent) { SMOKES.splice(i, 1); continue; } if (!g.visible || !g.parent.visible) continue;
    for (const s of g.userData.puffs) { const t = (s.userData.t + now / 6000) % 1; s.position.set(Math.sin(t * 9 + s.id) * 0.08 * t, 0.86 + t * 1.3, Math.cos(t * 7 + s.id) * 0.06 * t); const k = 0.12 + t * 0.45; s.scale.set(k, k, k); s.material.opacity = Math.sin(t * Math.PI) * 0.45; } }
}
function pedestal(c) { const g = new THREE.Group(); g.add(at(rb(0.6, 0.7, 0.6, 0.06, '#ffffff'), 0, 0.35, 0)); g.add(at(rb(0.36, 0.36, 0.36, 0.1, c), 0, 0.9, 0)); blob(g, 0.9, 0.9); return g; }

// ----- ロビー -----
const LOBBY = new THREE.Group(); scene.add(LOBBY);
LOBBY.add(shell(12, 10, '#4f86c6', '#9fe3ee', '#2a6fd4'));
const winL = windowF(); LOBBY.add(at(winL, -3.4, 2.15, -5));
LOBBY.add(at(desk(), -3.4, 0, -3.1)); LOBBY.add(at(chair(), -3.5, 0, -4.05, Math.PI));
LOBBY.add(at(whiteboard(), 0.6, 1.75, -4.94));
LOBBY.add(at(tvSet(), 3.6, 0, -4.7)); LOBBY.add(at(rug(), 3.6, 0, -1.6)); LOBBY.add(at(sofa(), 3.6, 0, -0.35));
LOBBY.add(at(coffeeTable(), 3.6, 0, -2.25));
const cakeL = rollCake(); LOBBY.add(at(cakeL, 3.7, 0.49, -2.45, 0.3));
const lampL = lamp(); LOBBY.add(at(lampL, 5.4, 0, -0.4));
LOBBY.add(at(bookshelf(), -5.75, 0, -1.4, Math.PI / 2)); LOBBY.add(at(counter(), -5.55, 0, 2.4, Math.PI / 2));
LOBBY.add(at(beanbag(), 0.6, 0, 1.2)); LOBBY.add(at(plant(1.1), -5.35, 0, -4.4)); LOBBY.add(at(plant(0.9, '#7fd1b0'), 5.4, 0, -4.45));
const scopeL = telescope(); LOBBY.add(at(scopeL, -1.7, 0, -4.2));
const ckL = clock(); LOBBY.add(at(ckL, -0.95, 3.25, -4.96));
LOBBY.add(at(door(), -5.95, 0, 4.0, Math.PI / 2));
const whaleL = whale(); LOBBY.add(at(whaleL, 3.0, 0.5, -0.4, 0.2));
const seat = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.4, 32), new THREE.MeshBasicMaterial({ color: '#2a6fd4', transparent: true, opacity: .45 })); seat.rotation.x = -Math.PI / 2; seat.position.set(-3.5, 0.02, -4.05); LOBBY.add(seat);
// 推しアイテム：持ち主がロビーにいる時だけ出る
const incL = incense(); LOBBY.add(at(incL, 2.0, 0, -4.4));
const OSHI_L = { hoshino: whaleL, nagisa: cakeL, mika: scopeL, kisaki: incL };
const SPOT = {
  sofa: [3.1, -0.1], sofa2: [4.1, -0.1], counterR: [-4.7, 1.9], counter: [-4.7, 2.6], counter2: [-4.6, 3.3], counterL: [-4.8, 1.2],
  shelf: [-4.9, -0.9], shelf2: [-4.9, -1.9], shelf3: [-4.4, -1.4], wb: [0.2, -4.0], wb2: [1.1, -4.0], deskSide: [-2.2, -3.3],
  deskFront: [-3.8, -2.2], deskFront2: [-3.0, -2.2], beanbag: [0.6, 1.9], beanbag2: [1.4, 1.4], window: [-2.6, -4.3],
  table: [2.6, -2.3], table2: [4.6, -2.3], tv: [2.4, -3.2], door: [-5.0, 4.1], door2: [-4.9, 3.5],
};
const DESK_FRONT = [-3.4, -2.35];

// ----- 自室（入るたびに作り直す）-----
const ROOM = new THREE.Group(); scene.add(ROOM); ROOM.visible = false;
function buildRoom(s) {
  ROOM.clear(); ROOM.userData = {};
  ROOM.add(shell(7, 6, shade(tint(s.th, 0.15), 0.9), tint(s.th, 0.62), shade(s.th, 0.8), tint(s.th, 0.88)));
  ROOM.add(at(bed(tint(s.th, 0.25)), -2.5, 0, -1.7));
  const w = windowF(); w.scale.setScalar(0.7); ROOM.add(at(w, 0.6, 2.2, -3)); ROOM.userData.win = w;
  const d = desk(); d.scale.setScalar(0.75); ROOM.add(at(d, 2.2, 0, -2.4));
  const ch = chair(); ch.scale.setScalar(0.85); ROOM.add(at(ch, 2.1, 0, -1.6));
  const r = rug(); r.scale.setScalar(0.7); ROOM.add(at(r, 0.4, 0, 0.6));
  ROOM.add(at(plant(0.9), 3.0, 0, 2.3));
  let item;
  if (s.id === 'hoshino') item = at(whale(), -0.6, 0, 1.0);
  else if (s.id === 'nagisa') { item = new THREE.Group(); item.add(at(coffeeTable(), 0, 0, 0)); item.add(at(rollCake(), 0.05, 0.49, -0.1)); at(item, -0.5, 0, 1.0); }
  else if (s.id === 'mika') item = at(telescope(), -0.9, 0, -2.3);
  else if (s.id === 'kisaki') item = at(incense(), -0.9, 0, 1.6);
  else item = at(pedestal(tint(s.th, 0.1)), -0.9, 0, 1.6);
  item.userData.label = '推し：' + s.item; ROOM.add(item); ROOM.userData.item = item;
}

// ----- 作戦室 -----
const OPS = new THREE.Group(); scene.add(OPS); OPS.visible = false;
(function buildOps() {
  OPS.add(shell(9, 7, '#1f2a4a', '#2f3f6e', '#2a6fd4', '#c9d0e4'));
  const tbl = new THREE.Group();
  tbl.add(at(cy(1.6, 1.6, 0.1, '#e9eef8'), 0, 0.78, 0)); tbl.add(at(cy(1.62, 1.62, 0.04, '#2a6fd4', { line: false }), 0, 0.72, 0));
  tbl.add(at(cy(0.25, 0.4, 0.72, '#c7d2ea'), 0, 0.36, 0));
  const holo = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.02, 48), new THREE.MeshBasicMaterial({ color: '#7fd1f0', transparent: true, opacity: .35 })); holo.position.y = 0.85; tbl.add(holo);
  blob(tbl, 4, 4); OPS.add(at(tbl, 0.3, 0, 0.2));
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4, c = chair(); OPS.add(at(c, 0.3 + Math.cos(a) * 2.2, 0, 0.2 + Math.sin(a) * 2.2, -a - Math.PI / 2)); }
  const mon = new THREE.Group();
  mon.add(at(rb(4.2, 2.2, 0.12, 0.05, '#2b3550'), 0, 0, 0));
  const t = canvasTex(840, 440, (c, w, h) => {
    c.fillStyle = '#0f1a33'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2a6fd4'; c.lineWidth = 6; c.strokeRect(10, 10, w - 20, h - 20);
    c.fillStyle = '#7fd1f0'; c.font = 'bold 44px sans-serif'; c.fillText('OPERATION ROOM', 40, 80);
    c.fillStyle = 'rgba(127,209,240,.5)'; for (let i = 0; i < 5; i++) c.fillRect(40, 130 + i * 52, 380 + (i * 97) % 300, 16);
    c.strokeStyle = '#ffd86b'; c.lineWidth = 4; c.beginPath(); c.arc(680, 270, 90, 0, 7); c.stroke(); c.beginPath(); c.moveTo(680, 160); c.lineTo(680, 380); c.moveTo(570, 270); c.lineTo(790, 270); c.stroke();
  });
  const sc = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 2.0), new THREE.MeshBasicMaterial({ map: t })); sc.position.z = 0.065; mon.add(sc);
  OPS.add(at(mon, 0.3, 2.3, -3.42));
  OPS.add(at(plant(0.9, '#7fd1b0'), -3.9, 0, -2.9)); OPS.add(at(bookshelf(), -4.25, 0, 1.2, Math.PI / 2));
})();

// ----- 生徒（3Dモデル。読み込むまでは仮の人形）-----
updateMxLightDirection(32, 48);
const MODEL_CACHE = 'yl-models-v1', GLB = {};
async function fetchModel(key) {
  const url = `bm_${key}.glb`;
  try { const c = await caches.open(MODEL_CACHE), hit = await c.match(url); if (hit) return hit.arrayBuffer(); } catch (_) {}
  const res = await fetch(url); if (!res.ok) throw new Error(url + ' ' + res.status);
  try { const c = await caches.open(MODEL_CACHE); await c.put(url, res.clone()); } catch (_) {}
  return res.arrayBuffer();
}
const clipName = (p, base) => (p.clips.find(c => c.name === base) || p.clips.find(c => c.name.endsWith('_' + base)) || {}).name;
function makeInPlace(p, name) {   // 歩きの前進分を消してその場歩きに（移動はこちらで動かす）
  const clip = p.clips.find(c => c.name === name); if (!clip) return;
  for (const t of clip.tracks) { if (!/^(Bip001|root)\.position$/i.test(t.name)) continue; const v = t.values, n = v.length / 3; for (let i = 0; i < n; i++) { v[i * 3] = v[0]; v[i * 3 + 2] = v[2]; } }
}
function walkLift(p) {            // 歩くと足が床に沈む分を測る
  const clip = p.clips.find(c => c.name === p.walk); if (!clip) return 0;
  const feet = ['Bip001_L_Foot', 'Bip001_R_Foot'].map(n => p.bones.get(n)).filter(Boolean); if (!feet.length) return 0;
  const rest = Math.min(...feet.map(f => p.rest.get(f).wp.y)); const a = p.mixer.clipAction(clip); a.play(); let low = Infinity; const v = new THREE.Vector3();
  for (let i = 0; i <= 16; i++) { p.mixer.setTime(clip.duration * i / 16); p.root.updateMatrixWorld(true); for (const f of feet) low = Math.min(low, f.getWorldPosition(v).y); }
  a.stop(); p.mixer.stopAllAction(); p.mixer.setTime(0); return Math.max(0, rest - low);
}
async function loadPuppet(key) {
  if (!GLB[key]) GLB[key] = fetchModel(key).then(buf => new GLTFLoader().parseAsync(buf, '')).catch(e => { delete GLB[key]; throw e; });
  const g = await GLB[key];
  const p = preparePuppet({ ...g, scene: SkeletonUtils.clone(g.scene), animations: g.animations }, { name: key });
  p.idle = clipName(p, 'Cafe_Idle'); p.walk = clipName(p, 'Cafe_Walk'); p.react = clipName(p, 'Cafe_Reaction');
  makeInPlace(p, p.walk); p.lift = walkLift(p); p.walkSpeed = p.height * 0.75;
  mxSharedUniforms.uModelScale.value = Math.max(0.01, p.height / 1.25);
  return p;
}
// 衣装：ランダムON なら日替わり（手で選んだ日はその衣装）
const today = () => new Date().toISOString().slice(0, 10);
function outfitOf(id) {
  const list = OUTFITS[id] || [[id, '制服']], pick = store.get('outfit_' + id, null);
  if (pick && (!store.get('outfitRandom', true) || pick.d === today())) return list.find(o => o[0] === pick.k) ? pick.k : list[0][0];
  if (!store.get('outfitRandom', true)) return list[0][0];
  let h = 0; for (const ch of today() + id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return list[h % list.length][0];
}
const CH = {}, HITS = [];
for (const s of S) {
  const g = new THREE.Group(), ph = new THREE.Group();
  const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.72, 6, 14), new THREE.MeshToonMaterial({ color: shade(s.th, 0.75), gradientMap: grad })); b.position.y = 0.6; ph.add(b);
  const hd = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), new THREE.MeshToonMaterial({ color: '#ffe6d5', gradientMap: grad })); hd.position.y = 1.36; ph.add(hd);
  const hr = new THREE.Mesh(new THREE.SphereGeometry(0.19, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), new THREE.MeshToonMaterial({ color: s.th, gradientMap: grad })); hr.position.y = 1.38; hr.rotation.x = 0.35; ph.add(hr);
  ph.traverse(o => { if (o.material) { o.material.transparent = true; o.material.opacity = 0.45; } });
  g.add(ph); blob(g, 0.7, 0.7);
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.7, 10), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); hit.position.y = 0.85; hit.userData.id = s.id; g.add(hit); HITS.push(hit);
  g.userData = { s, ph, p: null, key: null, loading: null, base: new THREE.Vector3(), target: null, queue: [], yaw: 0, want: 0, lift: 0, mode: 'idle', wander: 4 + Math.random() * 8, sleep: false, used: 0 };
  g.visible = false; CH[s.id] = g; scene.add(g);
}
async function ensurePuppet(id) {
  const c = CH[id], u = c.userData, key = outfitOf(id);
  u.used = performance.now();
  if (u.key === key && (u.p || u.loading)) return;
  u.key = key;
  const job = u.loading = loadPuppet(key).catch(() => null);
  const p = await job; if (u.loading !== job) { p && disposePuppet(p); return; }
  u.loading = null; if (!p) return;
  if (u.p) { c.remove(u.p.root); disposePuppet(u.p); }
  u.p = p; c.add(p.root); u.ph.visible = false;
  playOn(p, u.mode === 'walk' ? p.walk : p.idle, { fade: 0 });
  if (u.sleep) stepPuppet(p, 0.5);
  trimPuppets();
}
function trimPuppets() {   // 見えていない子のモデルは、多くなったら古い順に片付ける
  const loaded = Object.values(CH).filter(c => c.userData.p && !c.visible).sort((a, b) => a.userData.used - b.userData.used);
  const total = Object.values(CH).filter(c => c.userData.p).length;
  for (let i = 0; i < loaded.length && total - i > 8; i++) { const u = loaded[i].userData; loaded[i].remove(u.p.root); disposePuppet(u.p); u.p = null; u.key = null; u.ph.visible = true; }
}
function anim(c, name, opt) { const p = c.userData.p; if (p && p[name]) playOn(p, p[name], opt || { fade: 0.25 }); }
function react(id) {
  const c = CH[id], u = c.userData; if (!c.visible || u.sleep || u.target) return;
  u.want = Math.atan2(camera.position.x - c.position.x, camera.position.z - c.position.z); u.mode = 'react';
  const p = u.p; if (p && p.react) playOn(p, p.react, { once: true, fade: 0.2, onEnd: () => { if (u.mode === 'react') { u.mode = 'idle'; anim(c, 'idle'); } } }); else u.mode = 'idle';
}

// ================= 在室 =================
const ov = $('#ov'), tags = {}, zz = {};
for (const s of S) { const t = document.createElement('div'); t.className = 'tag'; t.textContent = s.n; t.style.display = 'none'; ov.appendChild(t); tags[s.id] = t; }
const pres = () => presence(sim.h, flags);
const appsOf = id => store.get('apps_' + id, null) || APPS[id] || [];
const runApp = name => { location.href = 'shortcuts://run-shortcut?name=' + encodeURIComponent(name); };
const appBtns = id => appsOf(id).map(n => `<button class="appbtn" data-app="${n.replace(/"/g, '&quot;')}">${appLabel(n)}</button>`).join('');
const bindApps = el => el.querySelectorAll('[data-app]').forEach(b => b.onclick = () => runApp(b.dataset.app));

function camHome(animate = true) {
  const k = place === 'lobby' ? 'L' : place === 'ops' ? 'O' : 'R';
  const tgt = { L: [0.6, 0.6, -1.0], O: [0.3, 0.6, -0.3], R: [0, 0.6, -0.4] }[k];
  const portrait = innerWidth < innerHeight, dist = { L: portrait ? 26 : 20, O: portrait ? 21 : 16, R: portrait ? 17 : 13 }[k];
  bounds = { L: { x: 6, z: 5 }, O: { x: 4.5, z: 3.5 }, R: { x: 3.5, z: 3 } }[k];
  controls.minDistance = 6; controls.maxDistance = k === 'L' ? 32 : 24;
  flyTo(new THREE.Vector3(...tgt), dist, animate ? 500 : 0);
}
let fly = null;
function flyTo(t, dist, ms = 600) {
  const c = t.clone().add(OFFDIR.clone().multiplyScalar(dist));
  if (!ms) { controls.target.copy(t); camera.position.copy(c); return; }
  fly = { t0: performance.now(), ms, fT: controls.target.clone(), fC: camera.position.clone(), tT: t, tC: c };
}
function addZz(id) { const e = document.createElement('div'); e.className = 'zz'; e.textContent = 'z z z'; ov.appendChild(e); zz[id] = e; }
function applyPresence() {
  const p = pres(); present = p.lobby;
  for (const id in CH) { const c = CH[id], u = c.userData; c.visible = false; u.target = null; u.queue = []; u.sleep = false; u.mode = 'idle'; c.rotation.set(0, 0, 0); u.yaw = u.want = 0; }
  Object.values(zz).forEach(e => e.remove()); for (const k in zz) delete zz[k];
  if (place === 'lobby') {
    present.forEach(({ id }) => { const c = CH[id], sp = SPOT[SM[id].spot] || [0, 0]; c.visible = true; c.position.set(sp[0], 0, sp[1]); c.userData.base.set(sp[0], 0, sp[1]); anim(c, 'idle', { fade: 0 }); ensurePuppet(id); });
    for (const id in OSHI_L) OSHI_L[id].visible = !!present.find(o => o.id === id);
  } else if (place !== 'ops') {
    const id = place, c = CH[id];
    if (!present.find(o => o.id === id)) {
      c.visible = true;
      if (p.sleep) { c.position.set(-2.5, 0.66, -1.05); c.rotation.set(-Math.PI / 2, 0, 0); c.userData.sleep = true; addZz(id); }
      else { c.position.set(1.6, 0, -0.9); c.userData.base.copy(c.position); }
      ensurePuppet(id);
    }
  }
  renderWho();
  $('#placeName').textContent = place === 'lobby' ? 'ロビー' : place === 'ops' ? '作戦室' : SM[place].n + 'の部屋';
  $('#placeSub').textContent = place === 'lobby' ? `▾ ${present.length}/6人` : '▾ 移動';
}
function renderWho() {
  const w = $('#who'); w.innerHTML = '';
  if (place === 'ops') { w.innerHTML = `<button style="padding:6px 12px" id="opsStart">作戦を立てる</button>`; $('#opsStart').onclick = openOps; return; }
  if (place !== 'lobby') {
    const away = present.find(o => o.id === place);
    w.innerHTML = (away ? `<button style="padding:6px 12px">${SM[place].n}は今ロビーにいます</button>` : `<button id="whoMe">${dot(place)}${SM[place].n}</button>`) + appBtns(place);
    $('#whoMe') && ($('#whoMe').onclick = () => openChar(place)); bindApps(w); return;
  }
  const list = place === 'lobby' ? present.map(o => o.id) : [place];
  if (place === 'lobby' && !list.length) { w.innerHTML = `<button style="padding:6px 12px">全員自室で寝ています（2:00〜7:00）</button>`; return; }
  list.forEach(id => { const b = document.createElement('button'); b.innerHTML = `${dot(id)}${SM[id].n}`; b.onclick = () => openChar(id); w.appendChild(b); });
}
function bgmForPlace() {
  if (tab === 'memo') return BGM.of(S[memoIdx].id);
  if (place === 'ops') return BGM.ops;
  if (place === 'lobby') return isDay() ? BGM.lobbyDay : BGM.lobbyNight;
  return BGM.of(place);
}
const isDay = () => { const m = sim.h * 60 + sim.m; return m >= 420 && m <= 1020; };   // 7:00〜17:00
function goPlace(p) {
  place = p; LOBBY.visible = p === 'lobby'; ROOM.visible = p !== 'lobby' && p !== 'ops'; OPS.visible = p === 'ops';
  if (ROOM.visible) buildRoom(SM[p]);
  clearBubbles(); setTime(); applyPresence(); camHome(false); closeSheet();
  Audio.play(bgmForPlace());
}

// ================= シート =================
function openSheet(t, html, after) { $('#shT').innerHTML = t; $('#shB').innerHTML = html; $('#shB').scrollTop = 0; $('#sheet').classList.add('on'); $('#scrim').classList.add('on'); after && after($('#shB')); }
function closeSheet() { $('#sheet').classList.remove('on'); $('#scrim').classList.remove('on'); }
$('#shX').onclick = closeSheet; $('#scrim').onclick = closeSheet;

function openDress(id) {
  const s = SM[id], list = OUTFITS[id] || [[id, '制服']], cur = outfitOf(id);
  openSheet(`<span class="prof">${dot(id, 28)}${s.n}の着替え</span>`, `
    <div class="note" style="margin:0 0 8px">${store.get('outfitRandom', true) ? '着替えランダムがONなので、選んだ衣装は今日だけ。明日はまたランダムになります。' : '選んだ衣装がずっと続きます。'}</div>
    ${list.map(([k, l]) => `<button class="q" data-k="${k}" style="${k === cur ? 'border-color:var(--ac);color:var(--ac)' : ''}">${l}${k === cur ? '（今の衣装）' : ''}</button>`).join('')}`, b => {
    b.querySelectorAll('[data-k]').forEach(x => x.onclick = () => { store.set('outfit_' + id, { k: x.dataset.k, d: today() }); closeSheet(); if (CH[id].visible) { CH[id].userData.ph.visible = !CH[id].userData.p; ensurePuppet(id); } toast(`${s.n}が着替えました`); });
  });
}
function openChar(id) {
  const s = SM[id], here = present.find(o => o.id === id), sleep = pres().sleep;
  const st = sleep ? '自室で睡眠中' : here ? 'ロビーで作業中' : '自室にいる';
  const card = BOARD.find(b => b.w.includes(id)), qs = ASK[s.role] || [];
  openSheet(`<span class="prof">${dot(id, 28)}${s.n}</span>`, `
    <div class="rl" style="font-size:12px;color:var(--sub);font-weight:600">${s.role} ・ ${st}${s.voice ? ' ・ ボイスあり' : ''}</div>
    ${here ? `<div class="rl" style="font-size:12px;color:var(--sub);margin-top:2px">ロビーにいる理由：${here.why}</div>` : ''}
    ${card ? `<div class="lbl">担当の報告</div><div class="card ${card.hot ? 'hot' : ''}" style="--th:${s.th}"><div class="t">${card.t}</div><div class="m">${card.m}</div><div class="s">${card.s}</div></div>` : ''}
    ${appsOf(id).length ? `<div class="lbl">アプリ</div><div class="apps">${appBtns(id)}</div>` : ''}
    <div class="lbl">聞けること</div>
    ${qs.map((q, i) => `<button class="q" data-i="${i}">${q[0]}</button><div class="ans" data-a="${i}" style="display:none">${q[1]}</div>`).join('')}
    <div class="lbl">話しかける</div>
    <div class="chat" id="chat"></div>
    <div class="inp"><input id="chatIn" placeholder="${s.n}にメッセージ"><button class="btn p" id="chatGo">送信</button></div>
    <div class="btns">
      <button class="btn" id="cDress">着替え</button>
      ${place === 'lobby' && here ? `<button class="btn" id="cRoom">自室へ帰す</button>` : ''}
      ${place !== id ? `<button class="btn" id="cVisit">${s.n}の部屋へ行く</button>` : ''}
      ${!here && !sleep ? `<button class="btn" id="cCall">ロビーに呼ぶ</button>` : ''}
    </div>`, b => {
    bindApps(b);
    b.querySelectorAll('.q').forEach(q => q.onclick = () => { const a = b.querySelector(`[data-a="${q.dataset.i}"]`); a.style.display = a.style.display === 'none' ? 'block' : 'none'; });
    const send = () => { const i = $('#chatIn'), v = i.value.trim(); if (!v) return; const c = $('#chat'); c.insertAdjacentHTML('beforeend', `<div class="msg me">${v.replace(/</g, '&lt;')}</div>`); i.value = ''; setTimeout(() => c.insertAdjacentHTML('beforeend', `<div class="msg her">（会話AIは段階3でつながります）</div>`), 400); };
    $('#chatGo').onclick = send; $('#chatIn').onkeydown = e => { if (e.key === 'Enter') send(); };
    $('#cDress').onclick = () => openDress(id);
    $('#cRoom') && ($('#cRoom').onclick = () => toast('交代のしくみは段階2で入ります'));
    $('#cVisit') && ($('#cVisit').onclick = () => goPlace(id));
    $('#cCall') && ($('#cCall').onclick = () => toast('交代のしくみは段階2で入ります'));
  });
  if (CH[id].visible) flyTo(CH[id].position.clone().setY(0.8), place === 'lobby' ? 13 : 10);
}

$('#placeBtn').onclick = () => {
  const p = pres(), here = id => p.lobby.find(o => o.id === id);
  openSheet('移動', `
    <button class="lobbybtn" id="toLobby"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2a6fd4" stroke-width="1.8"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/></svg><span style="flex:1">ロビー<span class="dots">${p.sleep ? '<span class="nowplay">全員自室で就寝中</span>' : p.lobby.map(o => dot(o.id)).join('')}</span></span></button>
    <button class="lobbybtn ops" id="toOps"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2b3550" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><path d="M12 4v4M12 16v4M4 12h4M16 12h4"/></svg><span style="flex:1">作戦室<span class="nowplay" style="display:block">4人を選んで議題を話し合う</span></span></button>
    <div class="lbl">自室（タップで訪問）</div>
    <div class="grid">${S.map(s => `<button class="rm ${place === s.id ? 'cur' : ''} ${p.sleep ? 'sleep' : here(s.id) ? 'away' : ''}" data-id="${s.id}">${dot(s.id)}${s.n}<span class="st">${p.sleep ? '就寝中' : here(s.id) ? 'ロビー' : '在室'}</span></button>`).join('')}</div>`, b => {
    $('#toLobby').onclick = () => goPlace('lobby'); $('#toOps').onclick = () => goPlace('ops');
    b.querySelectorAll('.rm').forEach(r => r.onclick = () => goPlace(r.dataset.id));
  });
};

$('#bBoard').onclick = () => {
  openSheet('今日のボード', BOARD.map((b, i) => `
    <div class="card ${b.hot ? 'hot' : ''}" data-i="${i}" style="--th:${SM[b.w[0]].th}"><div class="t">${b.w.map(id => dot(id, 16)).join('')}${b.t}<span style="margin-left:auto">${b.w.map(id => SM[id].n).join('・')}</span></div><div class="m">${b.m}</div><div class="s">${b.s}</div></div>`).join(''), bd => {
    bd.querySelectorAll('.card').forEach(c => c.onclick = () => openChar(BOARD[+c.dataset.i].w[0]));
  });
};

// ----- 作戦室（段階4で会議AIとつなぐ）-----
function openOps() {
  const pick = new Set();
  openSheet('作戦を立てる', `
    <div class="lbl">議題</div>
    <div class="inp" style="margin-top:0"><input id="opsQ" placeholder="話し合いたいこと（マイク入力も可）"></div>
    <div class="lbl">メンバー（4人選ぶ）<span id="opsN" style="margin-left:6px">0/4</span></div>
    <div class="grid">${S.map(s => `<button class="rm" data-id="${s.id}">${dot(s.id)}${s.n}</button>`).join('')}</div>
    <div class="btns"><button class="btn p" id="opsGo">会議を始める</button></div>`, b => {
    b.querySelectorAll('.rm').forEach(r => r.onclick = () => {
      const id = r.dataset.id; if (pick.has(id)) pick.delete(id); else if (pick.size < 4) pick.add(id);
      b.querySelectorAll('.rm').forEach(x => x.classList.toggle('cur', pick.has(x.dataset.id))); $('#opsN').textContent = pick.size + '/4';
    });
    $('#opsGo').onclick = () => toast(pick.size < 4 ? 'メンバーを4人選んでください' : '会議AIは段階4でつながります');
  });
}

// ----- 時間シミュレーション（設定から開く・開発用）-----
function openSim() {
  openSheet('時間シミュレーション', `
    <div class="sim"><div class="row"><div class="grow"><b id="simH">${sim.h}:00</b><div class="r">時間を動かすと、ロビーの顔ぶれ・明るさ・BGMが変わります</div></div></div>
    <input type="range" min="0" max="23" value="${sim.h}" id="simR"></div>
    <div class="lbl">状況</div>
    ${[['weatherDone', 'セイアが天気を言い終えた'], ['overdue', '期限切れタスクがある'], ['violation', 'ルール違反がある'], ['lowSupply', '備品が切れそう']].map(([k, l]) => `<div class="row"><div class="grow">${l}</div><button class="tog ${flags[k] ? 'on' : ''}" data-k="${k}"></button></div>`).join('')}
    <div class="lbl">ロビーにいる理由</div><div id="why"></div>
    <div class="btns"><button class="btn" id="simNow">現在時刻に戻す</button><button class="btn p" id="simEv">自律イベントを起こす</button></div>`, b => {
    const upd = () => { $('#simH').textContent = sim.h + ':00'; setTime(); applyPresence(); Audio.play(bgmForPlace()); $('#why').innerHTML = pres().sleep ? '<div class="note">2:00〜7:00 は全員自室で就寝</div>' : present.map(o => `<div class="row">${dot(o.id)}<div class="grow"><b>${SM[o.id].n}</b><div class="r">${o.why}</div></div></div>`).join(''); };
    $('#simR').oninput = e => { sim.live = false; sim.h = +e.target.value; sim.m = 0; upd(); };
    b.querySelectorAll('.tog').forEach(t => t.onclick = () => { flags[t.dataset.k] = !flags[t.dataset.k]; store.set('flags', flags); t.classList.toggle('on'); upd(); });
    $('#simNow').onclick = () => { sim.live = true; const d = new Date(); sim.h = d.getHours(); sim.m = d.getMinutes(); $('#simR').value = sim.h; upd(); };
    $('#simEv').onclick = () => { closeSheet(); if (place !== 'lobby') goPlace('lobby'); fireEvent(); };
    upd();
  });
}

// ================= 自律イベント =================
const bubbles = [];
function clearBubbles() { bubbles.forEach(b => b.el.remove()); bubbles.length = 0; }
function bubble(id, html, ms = 5200) { const el = document.createElement('div'); el.className = 'bub'; el.innerHTML = html; el.onclick = () => openChar(id); ov.appendChild(el); bubbles.push({ id, el, until: performance.now() + ms }); }
let nextEv = performance.now() + 6000;
function fireEvent() {
  if (place !== 'lobby' || !present.length) return;
  const cands = present.filter(o => EVENTS[o.id] && !CH[o.id].userData.target); if (!cands.length) return;
  const pick = cands[Math.floor(Math.random() * cands.length)], c = CH[pick.id];
  c.userData.queue = [[DESK_FRONT[0] + (Math.random() - .5) * .4, DESK_FRONT[1]], 'talk', [c.userData.base.x, c.userData.base.z]];
  c.userData.msg = EVENTS[pick.id]; nextStep(c);
  if (document.body.classList.contains('tvmode')) $('#tvNote').innerHTML = `${SM[pick.id].n}：${EVENTS[pick.id]}`;
}
function nextStep(c) {
  const q = c.userData.queue.shift(); if (q === undefined) { c.userData.target = null; c.userData.want = 0; return; }
  if (q === 'talk') { c.userData.target = null; c.userData.want = Math.PI; c.userData.mode = 'talk'; anim(c, 'idle'); const p = c.userData.p; if (p && p.react) playOn(p, p.react, { once: true, fade: 0.2, onEnd: () => anim(c, 'idle') }); bubble(c.userData.s.id, `<span style="font-size:10px;color:#7a84a0">${c.userData.s.n}</span><br>${c.userData.msg}`); setTimeout(() => nextStep(c), 4200); return; }
  c.userData.target = new THREE.Vector3(q[0], 0, q[1]); c.userData.mode = 'walk'; anim(c, 'walk');
}

// ================= 時間・ライト =================
function paintSky(mat, k) {
  const c = mat.map.image.getContext('2d'), gr = c.createLinearGradient(0, 0, 0, 256);
  const sky = { day: ['#7ec3ff', '#dff3ff'], eve: ['#ff9f7a', '#ffe0a8'], night: ['#1b2550', '#46407a'] }[k];
  gr.addColorStop(0, sky[0]); gr.addColorStop(1, sky[1]); c.fillStyle = gr; c.fillRect(0, 0, 256, 256);
  if (k === 'night') { c.fillStyle = '#fff'; for (let i = 0; i < 30; i++) c.fillRect((i * 97) % 256, (i * 53) % 180, 2, 2); c.fillStyle = '#fff6c8'; c.beginPath(); c.arc(190, 60, 24, 0, 7); c.fill(); }
  else { c.fillStyle = 'rgba(255,255,255,.85)';[[60, 90, 34], [95, 80, 26], [190, 150, 30], [215, 160, 22]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }); }
  mat.map.needsUpdate = true;
}
let lastSlot = '';
function setTime() {
  const h = sim.h, k = h < 7 || h >= 20 ? 'night' : h >= 16 ? 'eve' : 'day';
  const T = { day: ['#cfe3f7', '#ffffff', '#b8c4e8', 1.6, '#ffffff', 1.5, 0], eve: ['#f6d3c4', '#ffe2c8', '#c9a9c8', 1.35, '#ffb27a', 1.2, 1.2], night: ['#2a3354', '#8e9fd6', '#3b3f66', 0.9, '#a9b8ff', 0.45, 3.2] }[k];
  scene.background.set(place === 'ops' ? '#141c33' : T[0]); hemi.color.set(T[1]); hemi.groundColor.set(T[2]); hemi.intensity = place === 'ops' ? 1.3 : T[3]; sun.color.set(T[4]); sun.intensity = place === 'ops' ? 1.0 : T[5];
  lampL.userData.light.intensity = T[6]; lampL.userData.shade.material.emissive.set(T[6] > 2 ? '#a07a30' : T[6] ? '#6a5220' : '#3a2f10');
  [winL, ROOM.userData.win].forEach(w => w && paintSky(w.userData.skyMat, k));
  $('#wx').textContent = $('#tvWx').textContent = (k === 'night' ? '☾' : '☀') + ' 12℃';
  const t = `${String(sim.h).padStart(2, '0')}:${String(sim.m).padStart(2, '0')}`; $('#clk').textContent = t; $('#tvClk').textContent = t;
  const slot = isDay() ? 'd' : 'n'; if (slot !== lastSlot) { lastSlot = slot; if (place === 'lobby' && tab === 'room') Audio.play(bgmForPlace()); }
}

// ================= TVモード =================
let tour = 0;
$('#bTv').onclick = () => {
  openSheet('TVで表示', `
    <div class="card"><div class="t">つなぎ方</div><div class="s" style="margin-top:6px;line-height:1.7">テレビのTV Broで、このアプリのURLの最後に <b>?tv</b> をつけて開くと、テレビが部屋の表示専用になります。<br>（スマホから操作する「TVリモコン」は段階4でつながります）</div></div>
    <div class="lbl">このスマホで確認</div>
    <div class="btns" style="margin-top:0"><button class="btn p" id="tvGo">TVの見た目をプレビュー</button></div>`, () => {
    $('#tvGo').onclick = () => startTv();
  });
};
function startTv() { if (place !== 'lobby') goPlace('lobby'); closeSheet(); document.body.classList.add('tvmode'); onResize(); tour = 0; $('#tvNote').textContent = '生徒たちが作業中…'; }
$('#tvExit').onclick = () => { document.body.classList.remove('tvmode'); onResize(); camHome(); };

// ================= メモロビ =================
const ml = $('#ml'), md = $('#mldots');
S.forEach((s, i) => {
  const d = document.createElement('div'); d.className = 'mlc';
  d.style.background = `linear-gradient(160deg, ${tint(s.th, 0.55)}, ${shade(s.th, 0.7)})`;
  d.innerHTML = `<div class="fimg" style="background-image:url(${face(s.id)})"></div><div class="info"><h2>${s.n}</h2><p>${s.role}${s.voice ? ' ・ ボイスあり' : ''}</p><span class="song">♪ ${BGM.of(s.id).title}</span></div>`;
  ml.appendChild(d); md.insertAdjacentHTML('beforeend', `<i class="${i ? '' : 'on'}"></i>`);
});
ml.addEventListener('scroll', () => {
  const i = Math.round(ml.scrollLeft / ml.clientWidth); [...md.children].forEach((e, k) => e.classList.toggle('on', k === i));
  if (i !== memoIdx) { memoIdx = i; clearTimeout(ml._t); ml._t = setTimeout(() => tab === 'memo' && Audio.play(bgmForPlace()), 250); }
});


// ================= 起動画面の壁紙（横長の画像3枚を斜めに重ねる）=================
const Wall = (() => {
  const BUILTIN = [{ id: 'b_hoshino', who: 'hoshino', urls: ['splash_hoshino_1.jpg', 'splash_hoshino_2.jpg', 'splash_hoshino_3.jpg'], builtin: 1 }];
  let dbp = null;
  const db = () => dbp ||= new Promise((ok, ng) => { const r = indexedDB.open('yl_wall', 1); r.onupgradeneeded = () => r.result.createObjectStore('sets', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error); });
  const run = async (mode, fn) => { const d = await db(); return new Promise((ok, ng) => { const t = d.transaction('sets', mode), q = fn(t.objectStore('sets')); t.oncomplete = () => ok(q && q.result); t.onerror = () => ng(t.error); }); };
  const offs = () => store.get('wallOff', []);
  const urlCache = {};
  async function list() {
    let mine = []; try { mine = (await run('readonly', s => s.getAll())) || []; } catch (_) {}
    mine.sort((a, b) => a.t - b.t);
    return [...BUILTIN, ...mine.map(m => ({ ...m, urls: urlCache[m.id] ||= m.imgs.map(b => URL.createObjectURL(b)) }))].map(w => ({ ...w, on: !offs().includes(w.id) }));
  }
  const bands = urls => urls.map(u => `<div class="band"><img src="${u}" alt=""></div>`).join('');
  function setOn(id, on) { const o = offs().filter(x => x !== id); if (!on) o.push(id); store.set('wallOff', o); }
  async function shrink(file) {
    const bmp = await createImageBitmap(file), k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.86));
  }
  const add = async (who, files) => { const imgs = []; for (const f of files) imgs.push(await shrink(f)); await run('readwrite', s => s.put({ id: 'u' + Date.now(), who, imgs, t: Date.now() })); };
  const del = async id => { await run('readwrite', s => s.delete(id)); delete urlCache[id]; setOn(id, true); };
  async function show(el) { const on = (await list()).filter(w => w.on); if (!on.length) return; el.innerHTML = bands(on[Math.floor(Math.random() * on.length)].urls); }
  return { list, bands, setOn, add, del, show };
})();

// ================= 設定 =================
let tvq = store.get('tvq', 'auto');
function renderSet() {
  $('#setw').innerHTML = `<h1>設定</h1>
  <div class="lbl">BGM</div><div class="grp">
    <div class="row"><div class="grow">BGMを流す</div><button class="tog ${Audio.on ? 'on' : ''}" id="tBgm"></button></div>
    <div class="row"><div class="grow">ロビー（7:00〜17:00）</div><span class="r">Lemonade Diary</span></div>
    <div class="row"><div class="grow">ロビー（17:01〜6:59）</div><span class="r">Tea Party</span></div>
  </div>
  <div class="lbl">起動画面の壁紙（チェックした中からランダム）</div><div class="grp"><div id="wallList"><div class="note">読み込み中…</div></div>
    <div class="row"><button class="btn" id="wallNew">＋ 壁紙を作る</button></div>
  </div>
  <div class="lbl">生徒</div><div class="grp">
    <div class="row"><div class="grow">着替えをランダムにする<div class="r">毎日、衣装が自動で入れ替わります</div></div><button class="tog ${store.get('outfitRandom', true) ? 'on' : ''}" id="tOut"></button></div>
    <div class="row"><div class="grow">ロビーの最大人数</div><span class="r">6人</span></div>
    <div class="row"><div class="grow">登録している生徒</div><span class="r">${S.length}人</span></div>
    <div class="row" style="flex-wrap:wrap;gap:6px">${S.map(s => dot(s.id, 30)).join('')}</div>
  </div>
  <div class="lbl">自室のアプリ棚（ショートカット名・完全一致）</div><div class="grp">
    ${Object.keys(APPS).map(id => `<div class="row" style="align-items:flex-start">${dot(id, 26)}<div class="grow"><b>${SM[id].n}</b><div class="apps" style="margin-top:4px">${appsOf(id).map(n => `<span class="pill">${n}</span>`).join(' ')}</div></div><button class="btn" data-eapp="${id}" style="height:30px;padding:0 10px;font-size:11px">編集</button></div>`).join('')}
  </div>
  <div class="lbl">ルール（キサキ・アコが監視）</div><div class="grp">
    ${RULES.map(r => `<div class="row"><div class="grow"><b>${r[0]}</b><div class="r">担当：${r[1]}</div></div><span class="pill ${r[3]}">${r[2]}</span></div>`).join('')}
  </div>
  <div class="lbl">備品（リオ・イブキ）　残り＝今の量÷1日の消費量</div><div class="grp">
    ${SUP.map(([n, q, p, u]) => { const d = Math.floor(q / p); return `<div class="row"><div class="grow"><b>${n}</b><div class="r">今 ${q}${u} ・ 1日 ${p}${u}</div><div class="bar"><i class="${d <= 3 ? 'w' : ''}" style="width:${Math.min(100, d / 30 * 100)}%"></i></div></div><span class="pill ${d <= 3 ? 'w' : ''}">あと${d}日</span></div>`; }).join('')}
  </div>
  <div class="lbl">TVモード</div><div class="grp">
    <div class="seg" style="margin:10px 0">${[['auto', '自動（推奨）'], ['1080', '1080p固定'], ['4k', '4K固定']].map(([k, l]) => `<button class="${tvq === k ? 'on' : ''}" data-q="${k}">${l}</button>`).join('')}</div>
    <div class="note" style="margin:0 0 10px">${tvq === '4k' ? '4Kは描画が重く、カクつく可能性が高いです。' : tvq === '1080' ? '1080pで描画し、テレビ側で4Kに拡大します。' : '1080p・60fpsを目標に描画し、重いときだけ自動で下げます。'}</div>
  </div>
  <div class="lbl">開発用</div><div class="grp">
    <div class="row"><div class="grow">時間シミュレーション<div class="r">時間と状況を変えて、在室ルールを確認</div></div><button class="btn" id="openSim">開く</button></div>
  </div>
  <div class="note">表示中の報告・ルール・備品は仮データです（段階3で実データに切り替え）。</div>`;
  $('#tBgm').onclick = () => { Audio.toggle(); renderSet(); };
  $('#openSim').onclick = openSim;
  document.querySelectorAll('[data-eapp]').forEach(b => b.onclick = () => {
    const id = b.dataset.eapp, v = prompt(`${SM[id].n}のアプリ（ショートカット名を「,」区切り）`, appsOf(id).join(', '));
    if (v == null) return; store.set('apps_' + id, v.split(',').map(x => x.trim()).filter(Boolean)); renderSet(); if (place === id) renderWho();
  });
  $('#tOut').onclick = e => { const v = !store.get('outfitRandom', true); store.set('outfitRandom', v); e.target.classList.toggle('on', v); Object.keys(CH).forEach(id => CH[id].visible && ensurePuppet(id)); };
  $('#wallNew').onclick = openWallMaker;
  drawWallList();
  document.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { tvq = b.dataset.q; store.set('tvq', tvq); renderSet(); });
}
renderSet();

async function drawWallList() {
  const el = $('#wallList'); if (!el) return;
  const ws = await Wall.list();
  el.innerHTML = ws.map(w => `<div class="wrow"><div class="wthumb">${Wall.bands(w.urls)}</div><div class="grow" style="flex:1">${dot(w.who, 20)}<b style="display:block;margin-top:3px">${SM[w.who].n}</b><span class="r" style="font-size:11px;color:var(--sub)">${w.builtin ? '最初から入っている壁紙' : '自分で作った壁紙'}</span></div>${w.builtin ? '' : `<button class="btn" data-del="${w.id}" style="height:30px;padding:0 10px;font-size:11px">削除</button>`}<button class="tog ${w.on ? 'on' : ''}" data-w="${w.id}"></button></div>`).join('');
  el.querySelectorAll('[data-w]').forEach(t => t.onclick = () => { const on = !t.classList.contains('on'); Wall.setOn(t.dataset.w, on); t.classList.toggle('on', on); });
  el.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { if (!confirm('この壁紙を削除しますか？')) return; await Wall.del(b.dataset.del); drawWallList(); });
}
function openWallMaker() {
  let who = 'hoshino'; const files = [null, null, null];
  openSheet('壁紙を作る', `
    <div class="lbl">誰の壁紙？</div>
    <div class="wsel">${S.map(s => `<button data-who="${s.id}" class="${s.id === who ? 'on' : ''}">${dot(s.id, 20)}${s.n}</button>`).join('')}</div>
    <div class="lbl">横長の画像を3枚（上・真ん中・下）</div>
    <div class="wpick">${[0, 1, 2].map(i => `<label id="wp${i}">${['上', '真ん中', '下'][i]}<input type="file" accept="image/*" data-i="${i}"></label>`).join('')}</div>
    <div class="wprev" id="wprev"></div>
    <div class="btns" style="justify-content:center"><button class="btn p" id="wSave">保存する</button></div>`, b => {
    const prev = () => { const u = files.map(f => f ? URL.createObjectURL(f) : ''); $('#wprev').innerHTML = files.every(Boolean) ? Wall.bands(u) : '<div class="note" style="text-align:center;margin-top:110px">3枚選ぶとここに<br>出来上がりが出ます</div>'; };
    b.querySelectorAll('[data-who]').forEach(x => x.onclick = () => { who = x.dataset.who; b.querySelectorAll('[data-who]').forEach(y => y.classList.toggle('on', y === x)); });
    b.querySelectorAll('input[type=file]').forEach(inp => inp.onchange = () => { const f = inp.files[0]; if (!f) return; const i = +inp.dataset.i; files[i] = f; const l = $('#wp' + i); l.style.backgroundImage = `url(${URL.createObjectURL(f)})`; l.firstChild.textContent = ''; prev(); });
    $('#wSave').onclick = async () => {
      if (!files.every(Boolean)) return toast('画像を3枚選んでください');
      $('#wSave').textContent = '保存中…'; await Wall.add(who, files); closeSheet(); toast('壁紙を保存しました'); renderSet();
    };
    prev();
  });
}

// ================= タブ =================
function setTab(v) {
  tab = v;
  document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x.dataset.v === v));
  document.querySelectorAll('.view').forEach(e => e.classList.toggle('on', e.id === 'v-' + v));
  const room = v === 'room'; cv.style.visibility = room ? 'visible' : 'hidden'; ov.style.display = room ? '' : 'none'; closeSheet();
  if (v !== 'set') Audio.play(bgmForPlace());
}
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => setTab(b.dataset.v));
$('#snd').onclick = () => { Audio.toggle(); renderSet(); };

// ================= タップ =================
const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(); let down = null;
cv.addEventListener('pointerdown', e => down = { x: e.clientX, y: e.clientY });
cv.addEventListener('pointerup', e => {
  if (document.body.classList.contains('tvmode') || !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
  const r = cv.getBoundingClientRect(); v2.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(v2, camera);
  const hit = ray.intersectObjects(HITS.filter(h => h.parent.visible), false)[0];
  if (hit) { const id = hit.object.userData.id; react(id); setTimeout(() => openChar(id), 250); return; }
  if (ROOM.visible && ROOM.userData.item && ray.intersectObject(ROOM.userData.item, true)[0]) toast(ROOM.userData.item.userData.label);
});
function onResize() { const r = cv.getBoundingClientRect(), pr = renderer.getPixelRatio(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix(); outlineUniforms.uRes.value.set(r.width * pr, r.height * pr); outlineUniforms.uWidth.value = 1.3 * pr; }
addEventListener('resize', () => { onResize(); camHome(false); });

// ================= 起動 =================
Wall.show($('#spWall'));
$('#start').onclick = () => { Audio.unlock(); const st = $('#start'); st.classList.add('out'); setTimeout(() => st.remove(), 500); Audio.play(bgmForPlace()); if (location.search.includes('tv')) startTv(); };
Audio.drawBtn();
const tmp = new THREE.Vector3(), ease = t => 1 - Math.pow(1 - t, 3);
let lastMin = -1, lastNow = 0;
setTime(); goPlace('lobby'); onResize(); camHome(false);
renderer.setAnimationLoop(now => {
  if (sim.live) { const d = new Date(); sim.m = d.getMinutes(); if (d.getHours() !== sim.h) { sim.h = d.getHours(); applyPresence(); } if (sim.m !== lastMin) { lastMin = sim.m; setTime(); } }
  if (fly) { const k = Math.min(1, (now - fly.t0) / fly.ms), e = ease(k); controls.target.lerpVectors(fly.fT, fly.tT, e); camera.position.lerpVectors(fly.fC, fly.tC, e); if (k >= 1) fly = null; }
  const tv = document.body.classList.contains('tvmode');
  if (tv && !fly) { tour += 0.0016; controls.target.set(Math.sin(tour) * 2.2 + 0.4, 0.6, Math.cos(tour * 0.7) * 1.2 - 1.2); camera.position.copy(controls.target).add(OFFDIR.clone().multiplyScalar(17 + Math.sin(tour * 0.5) * 2)); }
  if (now > nextEv && tab === 'room') { fireEvent(); nextEv = now + (tv ? 9000 : 11000 + Math.random() * 6000); }
  const dt = Math.min(0.05, (now - (lastNow || now)) / 1000); lastNow = now;
  for (const id in CH) {
    const c = CH[id], u = c.userData; if (!c.visible) continue; const t = u.target;
    if (t) {
      tmp.subVectors(t, c.position); tmp.y = 0; const d = tmp.length(), step = (u.p ? u.p.walkSpeed : 1.2) * dt;
      if (d <= step) { c.position.x = t.x; c.position.z = t.z; u.target = null; if (u.mode === 'walk') { u.mode = 'idle'; anim(c, 'idle'); } nextStep(c); }
      else { u.want = Math.atan2(tmp.x, tmp.z); c.position.addScaledVector(tmp.normalize(), step); }
    } else if (!u.sleep && place === 'lobby' && u.mode === 'idle' && !u.queue.length) {
      u.wander -= dt;
      if (u.wander <= 0) {   // ときどき近くを少し歩いて戻る
        u.wander = 8 + Math.random() * 10; const a = Math.random() * 6.28, r = 0.4 + Math.random() * 0.5;
        const x = THREE.MathUtils.clamp(u.base.x + Math.cos(a) * r, -5.4, 5.4), z = THREE.MathUtils.clamp(u.base.z + Math.sin(a) * r, -4.4, 4.4);
        u.queue = [[u.base.x, u.base.z]]; u.target = new THREE.Vector3(x, 0, z); u.mode = 'walk'; anim(c, 'walk');
      }
    }
    if (!u.sleep) { let dy = u.want - u.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); u.yaw += THREE.MathUtils.clamp(dy, -6 * dt, 6 * dt); c.rotation.y = u.yaw; }
    if (u.p) {
      u.lift += ((u.mode === 'walk' ? u.p.lift : 0) - u.lift) * Math.min(1, dt * 8); u.p.root.position.y = u.lift;
      if (!u.sleep) stepPuppet(u.p, dt);
    } else if (u.mode === 'walk') c.position.y = Math.abs(Math.sin(now / 90)) * 0.05; else c.position.y = u.sleep ? c.position.y : 0;
  }
  if (ckL.children[3]) ckL.children[3].rotation.z = -now / 20000;
  tickSmoke(now);
  if (tab !== 'room') return;
  controls.update(); renderer.render(scene, camera);
  const r = cv.getBoundingClientRect();
  const proj = (obj, y) => { obj.getWorldPosition(tmp); tmp.y += y; tmp.project(camera); return [r.left + (tmp.x + 1) / 2 * r.width, r.top + (1 - tmp.y) / 2 * r.height]; };
  for (const id in CH) {
    const c = CH[id], tg = tags[id];
    if (!c.visible || tv) { tg.style.display = 'none'; continue; }
    const [x, y] = proj(c, 1.75); tg.style.display = ''; tg.style.left = x + 'px'; tg.style.top = y + 'px';
    if (zz[id]) { const [a, b] = proj(c, 1.0); zz[id].style.left = a + 30 + 'px'; zz[id].style.top = b + 'px'; }
  }
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i]; if (now > b.until) { b.el.remove(); bubbles.splice(i, 1); continue; }
    const [x, y] = proj(CH[b.id], 2.0); b.el.style.left = Math.min(innerWidth - 108, Math.max(108, x)) + 'px'; b.el.style.top = y + 'px'; b.el.style.display = tv ? 'none' : '';
  }
});
