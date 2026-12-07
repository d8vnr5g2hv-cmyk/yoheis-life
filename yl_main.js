// yl_main.js — Yohei's Life 本体（部屋・移動・ボード・TV・メモロビ・設定・BGM）
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { preparePuppet, playOn, stepPuppet, disposePuppet, mxSharedUniforms, updateMxLightDirection, outlineUniforms } from './ba-puppet.js';
import { grad, toon, mk, at, rb, cy, sp, blob, canvasTex, windowF, desk, chair, sofa, coffeeTable, rug, bookshelf, whiteboard, tvSet, plant, lamp, beanbag, counter, clock, whale, rollCake, telescope } from './yl_furn.js?v=1.5.1';
import { S, SM, face, BGM, BOARD, ASK, EVENTS, SUP, RULES, presence, OUTFITS, APPS, appLabel, PERSONA_APP, MEDIA, VOICES, MEMO } from './yl_data.js?v=1.5.1';

const $ = s => document.querySelector(s);
const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove('on'), 1800); };
const av = (id, px) => `<i class="av" style="background-image:url(${face(id)});background-color:${SM[id].th}${px ? `;width:${px}px;height:${px}px` : ''}"></i>`;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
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
  function drawBtn() { $('#snd').innerHTML = on ? '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6"/></svg>' : '<svg viewBox="0 0 24 24" style="opacity:.5"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>'; }
  function duck(v) { if (!gain) return; const t = ctx.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(v ? 0.16 : 0.55, t + (v ? 0.15 : 0.6)); }
  return { unlock, play, toggle, drawBtn, duck, get on() { return on; }, prefetch: src => ctx && load(src) };
})();
// ボイス（Yohei Support の素材を直接再生。BGMは話している間だけ小さく）
const Voice = (() => {
  const el = document.createElement('audio'); el.preload = 'auto'; let last = {}, onEnd = null;
  el.addEventListener('ended', () => { Audio.duck(false); onEnd && onEnd(); onEnd = null; });
  el.addEventListener('error', () => { Audio.duck(false); onEnd && onEnd(); onEnd = null; });
  function play(id, cb) {
    const list = VOICES[id]; if (!list || !store.get('voice', true)) return false;
    let i; do { i = Math.floor(Math.random() * list.length); } while (list.length > 1 && i === last[id]); last[id] = i;
    try { el.pause(); } catch (_) {}
    onEnd = cb || null; el.src = MEDIA + list[i]; el.volume = 1; Audio.duck(true);
    el.play().catch(() => { Audio.duck(false); onEnd = null; });
    return true;
  }
  function stop() { try { el.pause(); } catch (_) {} Audio.duck(false); onEnd = null; }
  return { play, stop, has: id => !!VOICES[id] };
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
// 推しアイテム（ロビー用の小物。持ち主がロビーにいるときだけ出る）
const G = (...ms) => { const g = new THREE.Group(); ms.forEach(m => g.add(m)); return g; };
const mini = {
  bike: th => { const b = new THREE.Group(); [-0.45, 0.45].forEach(x => { const w = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.03, 8, 32), toon('#2b3550')); w.position.set(x, 0.36, 0); b.add(w); }); const fr = rb(0.9, 0.04, 0.04, 0.02, th); fr.position.set(0, 0.6, 0); fr.rotation.z = 0.1; b.add(fr); b.add(at(rb(0.04, 0.4, 0.04, 0.02, th), -0.1, 0.42, 0)); b.add(at(rb(0.22, 0.04, 0.08, 0.02, '#2b3550'), -0.15, 0.7, 0)); b.add(at(rb(0.04, 0.04, 0.4, 0.02, '#2b3550'), 0.42, 0.78, 0)); blob(b, 1.3, 0.5); return b; },
  robot: () => { const r = new THREE.Group(); r.add(at(rb(0.3, 0.3, 0.26, 0.06, '#e9eef8'), 0, 0.2, 0)); r.add(at(sp(0.13, '#ffffff'), 0, 0.46, 0)); r.add(at(sp(0.03, '#7fd1f0', { line: false }), 0.05, 0.48, 0.12)); r.add(at(sp(0.03, '#7fd1f0', { line: false }), -0.05, 0.48, 0.12)); r.add(at(cy(0.01, 0.01, 0.14, '#9aa6c4', { line: false }), 0, 0.64, 0)); r.add(at(sp(0.025, '#ff6b8a', { line: false }), 0, 0.72, 0)); blob(r, 0.5, 0.5); return r; },
  bird: () => { const b = new THREE.Group(); const body = sp(0.1, '#ffffff'); body.scale.set(1, 0.9, 1.1); b.add(at(body, 0, 0.1, 0)); b.add(at(sp(0.015, '#2b3550', { line: false }), 0.04, 0.13, 0.08)); b.add(at(sp(0.015, '#2b3550', { line: false }), -0.04, 0.13, 0.08)); const tl = rb(0.04, 0.02, 0.2, 0.01, '#2b3550'); tl.position.set(0, 0.07, -0.15); b.add(tl); return b; },
  console: () => G(at(rb(0.34, 0.06, 0.22, 0.02, '#2b3550'), 0, 0.03, 0), at(rb(0.16, 0.04, 0.09, 0.03, '#7a8fa8'), 0.32, 0.02, 0.1, 0.4)),
  manga: () => { const g = new THREE.Group(); for (let i = 0; i < 2; i++) for (let j = 0; j < 5 - i; j++) g.add(at(rb(0.2, 0.04, 0.28, 0.01, ['#c8413e', '#ffffff', '#2b3550', '#ffd86b'][(i + j) % 4], { line: 0.004 }), i * 0.3, 0.02 + j * 0.04, 0, j * 0.2)); return g; },
  train: th => { const g = new THREE.Group(); const tr = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.03, 6, 48), toon('#8a6a4f')); tr.rotation.x = Math.PI / 2; tr.position.y = 0.03; g.add(tr); g.add(at(rb(0.22, 0.14, 0.12, 0.03, th), 0.7, 0.1, 0)); g.add(at(rb(0.2, 0.12, 0.1, 0.03, '#ffffff'), 0.62, 0.1, 0.28, 0.5)); return g; },
  books: cols => { const g = new THREE.Group(); for (let j = 0; j < 4; j++) g.add(at(rb(0.16, 0.04, 0.22, 0.01, cols[j % cols.length], { line: 0.004 }), 0, 0.02 + j * 0.04, 0, j * 0.18)); return g; },
  doll: () => G(at(sp(0.1, '#ffe6d5'), 0, 0.27, 0), at(rb(0.17, 0.18, 0.1, 0.05, '#2b3550'), 0, 0.1, 0), at(rb(0.05, 0.08, 0.02, 0.01, '#ffffff', { line: false }), 0, 0.13, 0.055)),
  plush: c => { const p = new THREE.Group(); const b = sp(0.16, c); b.scale.set(1, 1.1, 0.9); p.add(at(b, 0, 0.16, 0)); p.add(at(sp(0.12, c), 0, 0.38, 0)); p.add(at(sp(0.04, c), 0.08, 0.5, 0)); p.add(at(sp(0.04, c), -0.08, 0.5, 0)); return p; },
  bunny: () => G(at(sp(0.12, '#ffffff'), 0, 0.12, 0), at(rb(0.05, 0.18, 0.03, 0.02, '#ffffff'), 0.05, 0.3, 0), at(rb(0.05, 0.18, 0.03, 0.02, '#ffffff'), -0.05, 0.3, 0)),
  calc: () => G(at(rb(0.16, 0.03, 0.22, 0.02, '#2b3550'), 0, 0.015, 0), at(rb(0.12, 0.005, 0.06, 0.002, '#bfe6ff', { line: false }), 0, 0.033, -0.06)),
  candles: () => { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { g.add(at(cy(0.03, 0.03, 0.1 + i * 0.04, '#fff6e8'), i * 0.09, 0.05 + i * 0.02, 0)); g.add(at(sp(0.018, '#ffd86b', { line: false }), i * 0.09, 0.12 + i * 0.04, 0)); } return g; },
  pan: () => G(at(cy(0.17, 0.14, 0.05, '#2b3550'), 0, 0.025, 0), at(rb(0.26, 0.03, 0.05, 0.015, '#8a5a3a'), 0.28, 0.04, 0)),
  drawings: () => { const g = new THREE.Group(); ['#ffd0dc', '#fff1c9', '#cfe6ff'].forEach((c, i) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.32), toon(c)); p.position.set(i * 0.5, (i % 2) * 0.12, 0); p.rotation.z = (i - 1) * 0.08; g.add(p); const s = new THREE.Mesh(new THREE.CircleGeometry(0.07, 12), toon(['#ff6b8a', '#ffd86b', '#5b8fd9'][i])); s.position.set(i * 0.5 - 0.05, (i % 2) * 0.12 + 0.03, 0.002); g.add(s); }); return g; },
  binders: th => { const g = new THREE.Group(); for (let i = 0; i < 4; i++) g.add(at(rb(0.08, 0.3, 0.24, 0.01, [th, '#2b3550', '#ffffff', '#c9a25a'][i], { line: 0.004 }), i * 0.09, 0.15, 0)); return g; },
};
const T_ = id => S.find(s => s.id === id).th;
const OSHI_L = { hoshino: whaleL, nagisa: cakeL, mika: scopeL, kisaki: incL };
[['shiroko', mini.bike(T_('shiroko')), [4.8, 0, 3.4, -0.5]], ['rio', mini.robot(), [-4.2, 0, 0.5, 0.8]], ['seia', mini.bird(), [-3.0, 1.26, -4.8, 0]], ['kei', mini.console(), [2.9, 0.54, -4.55, 0.2]],
 ['iroha', mini.manga(), [1.6, 0, -3.6, 0.3]], ['hikari', mini.train(T_('hikari')), [0.9, 0, 3.4, 0]], ['nozomi', mini.train(T_('nozomi')), [0.9, 0, 3.4, 0]], ['kikyou', mini.books(['#2b2b38', '#ffffff', '#5a5a7e']), [-4.4, 0, -2.6, 0.4]],
 ['miyako', mini.bunny(), [-1.6, 0, -3.9, 0.4]], ['hifumi', mini.plush(T_('hifumi')), [4.45, 0.5, -0.3, -0.3]], ['hina', mini.doll(), [-2.65, 0.81, -3.05, 0.3]], ['yuuka', mini.calc(), [-5.4, 1.02, 1.6, 0.3]],
 ['noa', mini.books(['#ffffff', '#aab6dc']), [3.25, 0.49, -2.05, 0.6]], ['mari', mini.candles(), [3.85, 0.49, -2.0, 0]], ['nico', mini.pan(), [-5.45, 1.02, 3.0, 0.4]], ['miyo', mini.books(['#98a4b4', '#ffffff']), [1.35, 0, 1.9, 0.5]],
 ['ibuki', mini.drawings(), [4.3, 1.1, -4.97, 0]], ['ako', mini.binders(T_('ako')), [-2.25, 0, -4.1, 0.2]], ['kei2', null, null]].forEach(([id, o, p]) => { if (!o) return; const k = OSHI_L[id] ? id + '2' : id; LOBBY.add(at(o, p[0], p[1], p[2], p[3])); o.visible = false; OSHI_L[k] = o; o.userData.owner = id; });
const SPOT = {
  sofa: [3.1, -0.1], sofa2: [4.1, -0.1], counterR: [-4.7, 1.9], counter: [-4.7, 2.6], counter2: [-4.6, 3.3], counterL: [-4.8, 1.2],
  shelf: [-4.9, -0.9], shelf2: [-4.9, -1.9], shelf3: [-4.4, -1.4], wb: [0.2, -4.0], wb2: [1.1, -4.0], deskSide: [-2.2, -3.3],
  deskFront: [-3.8, -2.2], deskFront2: [-3.0, -2.2], beanbag: [0.6, 1.9], beanbag2: [1.4, 1.4], window: [-2.6, -4.3],
  table: [2.6, -2.3], table2: [4.6, -2.3], tv: [2.4, -3.2], door: [-5.0, 4.1], door2: [-4.9, 3.5],
};
const DESK_FRONT = [-3.4, -2.35];

// ----- 自室（入るたびに作り直す）-----
const ROOM = new THREE.Group(); scene.add(ROOM); ROOM.visible = false;
// 自室の床（木目）と壁（腰板つき）
function roomShell(W, D, th) {
  const g = new THREE.Group();
  const ft = canvasTex(512, 512, (c, w, h) => {
    const base = ['#ead9c0', '#e4d1b5', '#efdfc8', '#e7d5bb']; const n = 8;
    for (let i = 0; i < n; i++) { c.fillStyle = base[(i * 3) % 4]; c.fillRect(0, i * h / n, w, h / n); c.fillStyle = 'rgba(150,110,70,.25)'; c.fillRect(0, i * h / n, w, 2); const x = ((i * 173) % w); c.fillRect(x, i * h / n, 2, h / n); }
  });
  ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(W / 3, D / 3);
  const f = new THREE.Mesh(new THREE.PlaneGeometry(W, D), toon('#ffffff', { map: ft })); f.rotation.x = -Math.PI / 2; g.add(f);
  g.add(at(rb(W + 0.3, 0.3, D + 0.3, 0.06, '#f6f7fb', { line: 0.01 }), 0, -0.155, 0));
  g.add(at(rb(W + 0.5, 0.18, D + 0.5, 0.06, shade(th, 0.75), { line: 0.01 }), 0, -0.36, 0));
  const top = tint(th, 0.6), rail = shade(th, 0.8);
  const wt = rep => { const t = canvasTex(1024, 512, (c, w, h) => {
    c.fillStyle = top; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,.18)'; for (let x = 0; x < w; x += 64) c.fillRect(x, 0, 22, h * 0.7);   // うすいストライプ
    const wy = h * 0.72; c.fillStyle = '#fbfbfd'; c.fillRect(0, wy, w, h - wy);
    c.strokeStyle = 'rgba(120,130,170,.25)'; c.lineWidth = 3; for (let x = 16; x < w; x += 128) c.strokeRect(x, wy + 18, 96, h - wy - 40);
    c.fillStyle = rail; c.fillRect(0, wy - 8, w, 10);
  }); t.wrapS = THREE.RepeatWrapping; t.repeat.set(rep, 1); return t; };
  const bw = new THREE.Mesh(new THREE.BoxGeometry(W, 4, 0.2), [toon(top), toon(top), toon('#f6f7fb'), toon(top), toon('#fff', { map: wt(W / 4) }), toon(top)]); bw.position.set(0, 2, -D / 2 - 0.1); g.add(bw);
  const lw = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4, D + 0.2), [toon('#fff', { map: wt(D / 4) }), toon(top), toon('#f6f7fb'), toon(top), toon(top), toon(top)]); lw.position.set(-W / 2 - 0.1, 2, -0.1); g.add(lw);
  g.add(at(rb(W, 0.16, 0.06, 0.02, '#ffffff', { line: false }), 0, 0.08, -D / 2 + 0.03));
  g.add(at(rb(0.06, 0.16, D, 0.02, '#ffffff', { line: false }), -W / 2 + 0.03, 0.08, 0));
  return g;
}
function themedRug(th) {
  const g = new THREE.Group();
  const t = canvasTex(512, 384, (c, w, h) => {
    c.fillStyle = tint(th, 0.82); c.fillRect(0, 0, w, h); c.strokeStyle = shade(th, 0.9); c.lineWidth = 14; c.strokeRect(20, 20, w - 40, h - 40);
    c.strokeStyle = '#ffffff'; c.lineWidth = 4; c.strokeRect(44, 44, w - 88, h - 88);
    c.fillStyle = tint(th, 0.45); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { c.beginPath(); c.arc(90 + i * 66, 90 + j * 68, 7, 0, 7); c.fill(); }
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.1), toon('#ffffff', { map: t })); m.rotation.x = -Math.PI / 2; m.position.y = 0.012; g.add(m); return g;
}
function nightstand(th) { const g = new THREE.Group(); g.add(at(rb(0.55, 0.55, 0.45, 0.05, '#ffffff'), 0, 0.275, 0)); g.add(at(rb(0.45, 0.04, 0.02, 0.01, tint(th, 0.3), { line: false }), 0, 0.33, 0.225));
  g.add(at(cy(0.07, 0.1, 0.22, shade(th, 0.85)), 0.08, 0.66, 0)); const sh = mk(new THREE.CylinderGeometry(0.1, 0.17, 0.18, 24, 1, true), '#fff6dc', { mat: { side: THREE.DoubleSide, emissive: '#3a2f10' } }); g.add(at(sh, 0.08, 0.86, 0)); blob(g, 0.8, 0.7); return g; }
function wallShelf(th, kind) {
  const g = new THREE.Group(); g.add(at(rb(1.3, 0.05, 0.28, 0.02, '#ffffff'), 0, 0, 0)); g.add(at(rb(1.3, 0.05, 0.28, 0.02, '#ffffff'), 0, 0.45, 0));
  const pal = kind === 'binder' ? [shade(th, 0.8), '#2b3550', tint(th, 0.3), '#c9a25a'] : [tint(th, 0.2), '#ff9fb6', '#ffd86b', '#7fd1b0', shade(th, 0.85)];
  for (let r = 0; r < 2; r++) { let x = -0.55; let k = r * 3; while (x < 0.5) { const w = kind === 'binder' ? 0.09 : 0.05 + (k % 3) * 0.012, h = kind === 'binder' ? 0.34 : 0.24 + (k % 4) * 0.03; g.add(at(rb(w, h, 0.22, 0.01, pal[k % pal.length], { line: 0.004 }), x + w / 2, 0.025 + r * 0.45 + h / 2, 0)); x += w + 0.012; k++; } }
  return g;
}
function poster(c1, c2, kind) { const g = new THREE.Group(); g.add(rb(0.7, 0.9, 0.04, 0.02, '#ffffff'));
  const t = canvasTex(140, 180, (c, w, h) => { const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, c1); gr.addColorStop(1, c2); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.85)';
    if (kind === 'cert') { c.fillRect(18, 30, w - 36, 6); c.fillRect(28, 50, w - 56, 4); c.fillRect(28, 64, w - 56, 4); c.beginPath(); c.arc(w / 2, 130, 20, 0, 7); c.fillStyle = '#c9a25a'; c.fill(); }
    else { c.beginPath(); c.arc(w * 0.62, h * 0.35, 26, 0, 7); c.fill(); c.fillRect(16, h - 40, w - 32, 5); c.fillRect(16, h - 28, w * 0.5, 5); } });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8), new THREE.MeshBasicMaterial({ map: t })); p.position.z = 0.022; g.add(p); return g; }
function sideTable(th) { const g = new THREE.Group(); g.add(at(cy(0.28, 0.28, 0.04, '#ffffff'), 0, 0.5, 0)); g.add(at(cy(0.04, 0.05, 0.48, tint(th, 0.3)), 0, 0.25, 0)); g.add(at(cy(0.18, 0.2, 0.03, tint(th, 0.3)), 0, 0.015, 0)); g.add(at(cy(0.05, 0.045, 0.1, '#ffffff'), 0.08, 0.57, 0)); blob(g, 0.7, 0.7); return g; }
function cushion(th) { const g = new THREE.Group(); const b = sp(0.42, tint(th, 0.35)); b.scale.set(1, 0.5, 1); g.add(at(b, 0, 0.21, 0)); blob(g, 1.0, 1.0); return g; }
// ----- 生徒ごとの小物 -----
const PROPS = {
  ako(g, s) { const fc = () => { const c = new THREE.Group(); c.add(at(rb(0.5, 1.1, 0.55, 0.04, '#e9eef8'), 0, 0.55, 0)); for (let i = 0; i < 3; i++) { c.add(at(rb(0.42, 0.3, 0.02, 0.02, '#ffffff', { line: 0.004 }), 0, 0.22 + i * 0.34, 0.28)); c.add(at(rb(0.14, 0.03, 0.03, 0.01, shade(s.th, 0.8), { line: false }), 0, 0.3 + i * 0.34, 0.3)); } blob(c, 0.8, 0.8); return c; };
    g.add(at(fc(), 3.1, 0, -2.6, -Math.PI / 2)); g.add(at(fc(), 3.1, 0, -2.0, -Math.PI / 2));
    for (let i = 0; i < 4; i++) g.add(at(rb(0.32, 0.02, 0.24, 0.005, i % 2 ? '#ffffff' : '#f2f2f2', { line: 0.004 }), 2.5, 0.79 + i * 0.022, -2.35, i * 0.1));
    g.add(at(rb(0.22, 0.3, 0.06, 0.02, shade(s.th, 0.8)), 1.8, 0.94, -2.55, 0.1)); },
  yuuka(g) { g.add(at(rb(0.2, 0.04, 0.26, 0.02, '#2b3550'), 2.6, 0.8, -2.3)); for (let i = 0; i < 3; i++) g.add(at(rb(0.3, 0.03, 0.22, 0.01, ['#5b6fd6', '#ffffff', '#a8b4ec'][i]), 1.8, 0.8 + i * 0.03, -2.3)); },
  noa(g) { g.add(at(rb(0.3, 0.03, 0.22, 0.01, '#ffffff'), 2.0, 0.8, -2.2, 0.3)); g.add(at(cy(0.012, 0.012, 0.18, '#2b3550', { line: false }), 2.1, 0.83, -2.1)); },
  hina(g, s) { const d = new THREE.Group(); d.add(at(sp(0.12, '#ffe6d5'), 0, 0.33, 0)); d.add(at(rb(0.2, 0.22, 0.12, 0.06, '#2b3550'), 0, 0.12, 0)); d.add(at(rb(0.06, 0.1, 0.02, 0.01, '#ffffff', { line: false }), 0, 0.16, 0.065)); g.add(at(d, -2.3, 0.56, -2.3)); },
  shiroko(g, s) { const b = new THREE.Group(); [-0.45, 0.45].forEach(x => { const w = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.03, 8, 32), toon('#2b3550')); w.position.set(x, 0.36, 0); b.add(w); });
    const fr = rb(0.9, 0.04, 0.04, 0.02, s.th); fr.position.set(0, 0.6, 0); fr.rotation.z = 0.1; b.add(fr); b.add(at(rb(0.04, 0.4, 0.04, 0.02, s.th), -0.1, 0.42, 0)); b.add(at(rb(0.22, 0.04, 0.08, 0.02, '#2b3550'), -0.15, 0.7, 0)); b.add(at(rb(0.04, 0.04, 0.4, 0.02, '#2b3550'), 0.42, 0.78, 0)); g.add(at(b, -3.0, 0, 1.6, Math.PI / 2)); },
  rio(g) { const r = new THREE.Group(); r.add(at(rb(0.3, 0.3, 0.26, 0.06, '#e9eef8'), 0, 0.2, 0)); r.add(at(sp(0.13, '#ffffff'), 0, 0.46, 0)); r.add(at(sp(0.03, '#7fd1f0', { line: false }), 0.05, 0.48, 0.12)); r.add(at(sp(0.03, '#7fd1f0', { line: false }), -0.05, 0.48, 0.12)); r.add(at(cy(0.01, 0.01, 0.14, '#9aa6c4', { line: false }), 0, 0.64, 0)); r.add(at(sp(0.025, '#ff6b8a', { line: false }), 0, 0.72, 0)); blob(r, 0.5, 0.5); g.add(at(r, 0.9, 0, 1.4, -0.4)); },
  ibuki(g) { ['#ff6b8a', '#ffd86b', '#7fd1b0', '#5b8fd9'].forEach((c, i) => g.add(at(poster(tint(c, 0.6), '#ffffff'), -3.44, 1.2 + (i % 2) * 0.55, 1.2 + i * 0.4, Math.PI / 2))); for (let i = 0; i < 5; i++) { const cr = cy(0.015, 0.015, 0.14, ['#ff6b8a', '#ffd86b', '#7fd1b0', '#5b8fd9', '#b59cf2'][i], { line: false }); cr.rotation.z = Math.PI / 2; g.add(at(cr, 0.6, 0.02, 1.3 + i * 0.05)); } },
  seia(g) { const b = new THREE.Group(); const body = sp(0.1, '#ffffff'); body.scale.set(1, 0.9, 1.1); b.add(at(body, 0, 0.1, 0)); b.add(at(sp(0.015, '#2b3550', { line: false }), 0.04, 0.13, 0.08)); b.add(at(sp(0.015, '#2b3550', { line: false }), -0.04, 0.13, 0.08)); const tl = rb(0.04, 0.02, 0.2, 0.01, '#2b3550'); tl.position.set(0, 0.07, -0.15); b.add(tl); g.add(at(b, 0.6, 1.53, -2.85)); },
  mari(g) { g.add(at(rb(0.3, 0.05, 0.22, 0.01, '#8a5a3a'), -1.55, 0.6, -2.55)); for (let i = 0; i < 3; i++) { g.add(at(cy(0.03, 0.03, 0.14 + i * 0.04, '#fff6e8'), -1.8 + i * 0.1, 0.62 + i * 0.02, -2.4)); g.add(at(sp(0.02, '#ffd86b', { line: false }), -1.8 + i * 0.1, 0.7 + i * 0.04, -2.4)); } },
  hifumi(g, s) { const p = new THREE.Group(); const b = sp(0.2, tint(s.th, 0.3)); b.scale.set(1, 1.1, 0.9); p.add(at(b, 0, 0.2, 0)); p.add(at(sp(0.15, tint(s.th, 0.3)), 0, 0.48, 0)); p.add(at(sp(0.05, tint(s.th, 0.3)), 0.1, 0.62, 0)); p.add(at(sp(0.05, tint(s.th, 0.3)), -0.1, 0.62, 0)); g.add(at(p, -2.2, 0.56, -2.3)); },
  kei(g) { const t = new THREE.Group(); t.add(at(rb(0.9, 0.35, 0.4, 0.04, '#ffffff'), 0, 0.175, 0)); t.add(at(rb(0.8, 0.48, 0.04, 0.02, '#2b3550'), 0, 0.62, -0.05)); t.add(at(rb(0.26, 0.05, 0.14, 0.03, '#7a8fa8'), 0.1, 0.38, 0.1)); g.add(at(t, -3.1, 0, 0.6, Math.PI / 2)); },
  iroha(g, s) { const hm = new THREE.Group(); [-0.9, 0.9].forEach(x => hm.add(at(cy(0.04, 0.05, 1.2, '#8a6a4f'), x, 0.6, 0))); const net = mk(new THREE.CylinderGeometry(0.35, 0.35, 1.7, 16, 1, true, Math.PI * 0.15, Math.PI * 0.7), tint(s.th, 0.4), { mat: { side: THREE.DoubleSide } }); net.rotation.z = Math.PI / 2; net.rotation.x = Math.PI; net.position.y = 0.85; hm.add(net); g.add(at(hm, -2.7, 0, 1.5, Math.PI / 2)); PROPS.ir(g); },
  ir(g) { for (let i = 0; i < 3; i++) for (let j = 0; j < 4 + i; j++) g.add(at(rb(0.2, 0.04, 0.28, 0.01, ['#c8413e', '#ffffff', '#2b3550', '#ffd86b'][(i + j) % 4], { line: 0.004 }), 0.8 + i * 0.3, 0.02 + j * 0.04, 1.5, j * 0.2)); },
  kikyou(g, s) { const ch = new THREE.Group(); ch.add(at(rb(0.8, 0.4, 0.75, 0.12, tint(s.th, 0.25)), 0, 0.2, 0)); ch.add(at(rb(0.8, 0.6, 0.18, 0.09, tint(s.th, 0.25)), 0, 0.55, -0.3)); g.add(at(ch, -2.9, 0, 1.0, Math.PI / 2)); const bk = mini.books(['#2b2b38', '#ffffff', '#5a5a7e']); g.add(at(bk, -2.3, 0, 1.6, 0.3)); },
  miyo(g) { for (let j = 0; j < 5; j++) g.add(at(rb(0.22, 0.05, 0.3, 0.01, ['#98a4b4', '#ffffff', '#5a5a7e'][j % 3], { line: 0.004 }), 2.0, 0.8 + j * 0.05, -2.3, j * 0.15)); },
  nico(g) { const pan = new THREE.Group(); pan.add(at(cy(0.2, 0.17, 0.06, '#2b3550'), 0, 0.03, 0)); pan.add(at(rb(0.3, 0.03, 0.05, 0.015, '#8a5a3a'), 0.33, 0.05, 0)); g.add(at(pan, 2.2, 0.79, -2.3)); for (let i = 0; i < 3; i++) g.add(at(rb(0.1, 0.06, 0.06, 0.02, '#d9a45a'), 1.7 + i * 0.12, 0.81, -2.2)); },
  hikari(g, s) { const tr = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.03, 6, 48), toon('#8a6a4f')); tr.rotation.x = Math.PI / 2; tr.position.set(0.6, 0.03, 1.3); g.add(tr); const c = rb(0.22, 0.14, 0.12, 0.03, s.th); g.add(at(c, 1.3, 0.1, 1.3)); g.add(at(rb(0.2, 0.12, 0.1, 0.03, '#ffffff'), 1.28, 0.1, 1.05, 0.5)); },
  nozomi(g, s) { PROPS.hikari(g, s); },
  miyako(g, s) { const tent = mk(new THREE.ConeGeometry(0.7, 0.9, 4), tint(s.th, 0.3)); tent.rotation.y = Math.PI / 4; g.add(at(tent, -2.6, 0.45, 1.6)); const bun = new THREE.Group(); bun.add(at(sp(0.12, '#ffffff'), 0, 0.12, 0)); bun.add(at(rb(0.05, 0.18, 0.03, 0.02, '#ffffff'), 0.05, 0.3, 0)); bun.add(at(rb(0.05, 0.18, 0.03, 0.02, '#ffffff'), -0.05, 0.3, 0)); g.add(at(bun, -1.7, 0, 1.9)); },
};
function buildRoom(s) {
  ROOM.clear(); ROOM.userData = {};
  ROOM.add(roomShell(7, 6, s.th));
  ROOM.add(at(bed(tint(s.th, 0.25)), -2.5, 0, -1.7));
  ROOM.add(at(nightstand(s.th), -1.55, 0, -2.55));
  const w = windowF(); w.scale.setScalar(0.7); ROOM.add(at(w, 0.6, 2.2, -3)); ROOM.userData.win = w;
  const d = desk(); d.scale.setScalar(0.75); ROOM.add(at(d, 2.2, 0, -2.4));
  const ch = chair(); ch.scale.setScalar(0.85); ROOM.add(at(ch, 2.1, 0, -1.6));
  ROOM.add(at(wallShelf(s.th, s.id === 'ako' ? 'binder' : 'book'), 2.2, 2.0, -2.82));
  ROOM.add(at(poster(tint(s.th, 0.2), tint(s.th, 0.7), s.id === 'ako' ? 'cert' : 'art'), -3.44, 2.2, -0.3, Math.PI / 2));
  ROOM.add(at(poster(shade(s.th, 0.85), tint(s.th, 0.5)), -3.44, 2.0, 0.6, Math.PI / 2));
  ROOM.add(at(themedRug(s.th), 0.3, 0, 0.5));
  const lt = new THREE.Group(); lt.add(at(cy(0.55, 0.55, 0.05, '#ffffff'), 0, 0.34, 0)); lt.add(at(cy(0.06, 0.08, 0.32, tint(s.th, 0.3)), 0, 0.16, 0)); lt.add(at(cy(0.05, 0.045, 0.1, '#ffffff'), 0.15, 0.41, 0.05)); lt.add(at(cy(0.12, 0.12, 0.015, '#f3f3f3', { line: 0.004 }), -0.12, 0.37, -0.05)); blob(lt, 1.3, 1.3); ROOM.add(at(lt, 0.3, 0, 0.5));
  ROOM.add(at(cushion(s.th), -0.6, 0, 0.9)); ROOM.add(at(cushion(s.th), 1.1, 0, 1.2)); ROOM.add(at(sideTable(s.th), 1.9, 0, -0.4));
  const lb = new THREE.Group(); lb.add(at(rb(1.4, 0.7, 0.4, 0.05, '#ffffff'), 0, 0.35, 0)); for (let i = 0; i < 2; i++) lb.add(at(rb(0.62, 0.55, 0.02, 0.02, tint(s.th, 0.55), { line: 0.004 }), -0.33 + i * 0.66, 0.35, 0.2)); lb.add(at(plant(0.5, '#7fd1b0'), 0.4, 0.7, 0)); for (let i = 0; i < 5; i++) lb.add(at(rb(0.06, 0.24, 0.2, 0.01, [s.th, '#ffffff', tint(s.th, 0.4)][i % 3], { line: 0.004 }), -0.55 + i * 0.07, 0.82, 0)); blob(lb, 1.8, 0.8); ROOM.add(at(lb, -3.2, 0, 1.9, Math.PI / 2));
  const lp = lamp(); ROOM.add(at(lp, 3.0, 0, 0.4)); ROOM.userData.lamp = lp;
  ROOM.add(at(plant(0.9), 3.0, 0, 2.3)); ROOM.add(at(plant(0.6, '#7fd1b0'), -3.0, 0, -0.9));
  const ck = clock(); ck.scale.setScalar(0.7); ROOM.add(at(ck, -1.2, 3.0, -2.96));
  const g = new THREE.Group(); (PROPS[s.id] || (() => {}))(g, s); ROOM.add(g);
  let item;
  if (s.id === 'hoshino') item = at(whale(), -0.6, 0, 1.0);
  else if (s.id === 'nagisa') { item = new THREE.Group(); item.add(at(coffeeTable(), 0, 0, 0)); item.add(at(rollCake(), 0.05, 0.49, -0.1)); at(item, -0.5, 0, 1.0); }
  else if (s.id === 'mika') item = at(telescope(), -0.9, 0, -2.3);
  else if (s.id === 'kisaki') item = at(incense(), -0.9, 0, 1.6);
  else item = g;
  item.userData.label = '推し：' + s.item; if (item !== g) ROOM.add(item); ROOM.userData.item = item;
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
  OPS.userData.chairs = [];
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4, c = chair(); OPS.add(at(c, 0.3 + Math.cos(a) * 2.2, 0, 0.2 + Math.sin(a) * 2.2, -a - Math.PI / 2)); OPS.userData.chairs.push(c); }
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
const CH = {}, HITS = [], CS = 1.22;   // CS：生徒の大きさ
for (const s of S) {
  const g = new THREE.Group(), ph = new THREE.Group();
  const rg = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 8, 40, Math.PI * 1.5), new THREE.MeshBasicMaterial({ color: s.th, transparent: true, opacity: 0.7 })); rg.rotation.x = -Math.PI / 2; rg.position.y = 0.03; ph.add(rg); ph.userData.spin = rg;   // 読み込み中の輪
  g.add(ph); blob(g, 0.7, 0.7);
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.7, 10), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); hit.position.y = 0.85; hit.userData.id = s.id; g.add(hit); HITS.push(hit);
  g.userData = { s, ph, p: null, key: null, loading: null, base: new THREE.Vector3(), target: null, queue: [], yaw: 0, want: 0, lift: 0, mode: 'idle', wander: 4 + Math.random() * 8, sleep: false, used: 0 };
  g.scale.setScalar(CS); g.visible = false; CH[s.id] = g; scene.add(g);
}
async function ensurePuppet(id) {
  const c = CH[id], u = c.userData, key = outfitOf(id);
  u.used = performance.now();
  if (u.key === key && (u.p || u.loading)) return;
  u.key = key;
  const job = u.loading = loadPuppet(key).catch(() => null);
  const p = await job; if (u.loading !== job) { p && disposePuppet(p); return; }
  u.loading = null; if (!p) { u.key = null; setTimeout(() => c.visible && ensurePuppet(id), 6000); return; }   // 失敗したら少し待って読み直す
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

// ================= 在室・表示 =================
const ov = $('#ov'), tags = {}, zz = {}, bangs = {};
for (const s of S) { const t = document.createElement('div'); t.className = 'tag'; t.textContent = s.id.toUpperCase(); t.style.display = 'none'; ov.appendChild(t); tags[s.id] = t; }
// 交代：先生が「帰す」「呼ぶ」した分は、その日（2:00区切り）のあいだ有効
const dayKey = () => { const d = new Date(Date.now() - 2 * 3600e3); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function roster() { let r = store.get('roster', null); if (!r || r.d !== dayKey()) r = { d: dayKey(), out: [], in: [] }; return r; }
const pres = () => presence(sim.h, flags, roster());
function showOshi() { for (const k in OSHI_L) { const o = OSHI_L[k], own = (o.userData && o.userData.owner) || k; o.visible = !!present.find(x => x.id === own); } }
const DOOR = [-5.2, 3.7];
// ロビーの顔ぶれを、歩いて出入りさせながら合わせる
function reconcile() {
  if (place !== 'lobby' || meeting) return applyPresence();
  const p = pres(); if (p.sleep) return applyPresence();
  const next = p.lobby, ids = next.map(o => o.id);
  for (const id in CH) {
    const c = CH[id], u = c.userData;
    if (c.visible && !ids.includes(id)) { setBang(id, false); u.pending = null; u.queue = [DOOR, 'leave']; nextStep(c); }
  }
  next.forEach(({ id }) => {
    const c = CH[id], u = c.userData, sp = SPOT[SM[id].spot] || [0, 0];
    u.base.set(sp[0], 0, sp[1]);
    if (!c.visible || u.queue.includes('leave')) { c.visible = true; u.sleep = false; c.rotation.set(0, 0, 0); if (!u.queue.includes('leave')) c.position.set(DOOR[0], 0, DOOR[1]); u.queue = [[sp[0], sp[1]]]; ensurePuppet(id); nextStep(c); }
  });
  present = next; showOshi(); renderHud();
}
function sendHome(id) {
  const r = roster(); r.out = [...new Set([...r.out, id])]; r.in = r.in.filter(x => x !== id); store.set('roster', r);
  toast(`${SM[id].n}：自室に戻りますね`); reconcile();
}
function callLobby(id) {
  const r = roster(); r.in = [id, ...r.in.filter(x => x !== id)].slice(0, 5); r.out = r.out.filter(x => x !== id); store.set('roster', r);
  if (place === id) { const c = CH[id]; c.visible = false; toast(`${SM[id].n}がロビーに向かいました`); renderHud(); }
  else { toast(`${SM[id].n}を呼びました`); reconcile(); }
}
const appsOf = id => store.get('apps_' + id, null) || APPS[id] || [];
const runApp = name => { location.href = 'shortcuts://run-shortcut?name=' + encodeURIComponent(name); };
const ROLE_EN = { '相談役': 'COUNSELOR', '会計': 'ACCOUNTING', '予定': 'SCHEDULE', 'タスク管理': 'TASK', 'アカウント管理': 'ACCOUNT', '備品管理': 'SUPPLY', '天気': 'WEATHER', '睡眠・健康': 'HEALTH', '買い物': 'SHOPPING', 'プレゼント': 'GIFT', 'ルール監視': 'RULES', '勉強': 'STUDY', '趣味ニュース': 'NEWS', '料理': 'COOKING', 'お出かけ': 'TRANSIT' };
const ROLE_INFO = {
  '相談役': '話を聞いて、元気づけてくれる。疲れていそうな日は自分から声をかけてくる。', '会計': 'Gmailの利用通知から自動で記帳。今日使っていい額、月の締め、貯金の進み具合を出す。',
  '予定': '予定の登録と、朝の予定確認。重なりや準備が必要な予定を前もって知らせる。', 'タスク管理': '期限の管理と催促（ヒナ）、大きいタスクの分解と「一緒にやる」（シロコ）。',
  'アカウント管理': 'サブスクの更新日や請求、不審なログイン通知をGmailから拾って知らせる。', '備品管理': '「今の量÷1日の消費量」で残り日数を計算。7日で買い物リストへ、3日でLINEで知らせる。',
  '天気': '朝と夜の天気予報。出発時刻に合わせた傘の判断、警報の通知。', '睡眠・健康': '睡眠データの振り返りと、2時就寝に向けたカウントダウン。',
  '買い物': '買い物リスト。備品が残り7日になると自動で入る。', 'プレゼント': '記念日や誕生日の前に贈り物の候補を出す。', 'ルール監視': 'お金の上限・就寝時刻・毎日チェックの3種類。違反はキサキが通達、毎週月曜にアコが週報。',
  '勉強': '単語帳を間隔反復で復習（キキョウはカード、ケイは4択）。文章を貼るとAIがカードを作る。', '趣味ニュース': 'サッカー・ゲーム・アニメの新着を毎朝7時に5件。ジャンルは自由に変えられる。', '料理': '冷蔵庫の期限を見張り、食材から楽天レシピで献立を探す。作った記録とお気に入り。', 'お出かけ': 'いつもの路線の遅延を見張り、予定の前の晩に天気と一緒に案内。行きたい場所リスト。',
};
const APP_COL = ['linear-gradient(135deg,#3b4fb8,#6b7fe0)', 'linear-gradient(135deg,#1b4a35,#2f7a55)', 'linear-gradient(135deg,#e8383d,#ff6b6b)', 'linear-gradient(135deg,#2b3550,#55607e)', 'linear-gradient(135deg,#c13584,#f58529)', 'linear-gradient(135deg,#5865f2,#8891f2)', 'linear-gradient(135deg,#06c755,#4ade80)', 'linear-gradient(135deg,#ff0033,#ff5c7a)'];
const appIcon = n => { const l = appLabel(n), u = (store.get('appicons', {}) || {})[l]; let h = 0; for (const c of l) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `<button class="ico" data-app="${esc(n)}">${u ? `<i class="img" style="background-image:url('${esc(u)}')"></i>` : `<i style="--c:${APP_COL[h % APP_COL.length]}">${esc(l.replace(/^YouTube /, 'YT ').charAt(0).toUpperCase())}</i>`}${esc(l)}</button>`; };
async function fetchAppIcons() {   // App Store のアイコンを GAS 経由で取ってきて端末に保存（3日に1回）
  if (!Sync.st || !(Sync.st.ver >= 1.5) || Date.now() - store.get('appiconsAt', 0) < 3 * 864e5) return;
  store.set('appiconsAt', Date.now());
  const labels = [...new Set(Object.keys(APPS).flatMap(id => appsOf(id)).map(appLabel))];
  const j = await Sync.act({ a: 'appicons', labels }); if (j && j.icons) { store.set('appicons', Object.assign(store.get('appicons', {}), Object.fromEntries(Object.entries(j.icons).filter(([, v]) => v)))); if (tab === 'room') renderHud(); }
}
const bindApps = el => el.querySelectorAll('[data-app]').forEach(b => b.onclick = () => runApp(b.dataset.app));
let focusId = null, bubble = null;

// ================= GASとつなぐ（URLと合言葉は端末の中だけ）=================
const Sync = (() => {
  const K = 'yl-conf', ST = 'yl1_state';
  let conf = null, st = null, wx = null, last = 0, busy = null;
  try { conf = JSON.parse(localStorage.getItem(K) || 'null'); } catch (_) {}
  try { st = JSON.parse(localStorage.getItem(ST) || 'null'); } catch (_) {}
  async function getWx() {
    try { const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=34.6937&longitude=135.5023&current=temperature_2m,weather_code&hourly=precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FTokyo&forecast_days=2');
      const j = await r.json(); const h = new Date().getHours();
      wx = { t: Math.round(j.current.temperature_2m), code: j.current.weather_code, max: Math.round(j.daily.temperature_2m_max[0]), min: Math.round(j.daily.temperature_2m_min[0]), rain: j.daily.precipitation_probability_max[0] || 0,
        later: Math.max(0, ...j.hourly.precipitation_probability.slice(h, h + 8)), tmr: { code: j.daily.weather_code[1], max: Math.round(j.daily.temperature_2m_max[1]), rain: j.daily.precipitation_probability_max[1] || 0 } };
    } catch (_) {}
  }
  async function pull(force) {
    if (!force && Date.now() - last < 120e3) return st;
    if (busy) return busy;
    busy = Promise.all([conf ? fetch(`${conf.url}?key=${encodeURIComponent(conf.key)}&a=state&t=${Date.now()}`).then(r => r.json()).catch(() => null) : null, getWx()])
      .then(([j]) => { if (j && !j.error) { st = j; try { localStorage.setItem(ST, JSON.stringify(j)); } catch (_) {} } else if (j && j.error === 'key') toast('合言葉が違うみたいです（設定 → CONNECT）'); last = Date.now(); onData(); return st; })
      .finally(() => { busy = null; });
    return busy;
  }
  async function act(params) {
    if (!conf) { toast('設定の CONNECT でGASにつないでください'); return null; }
    try { const r = await fetch(conf.url, { method: 'POST', body: JSON.stringify(Object.assign({ key: conf.key }, params)) }); const j = await r.json(); if (j.error) throw new Error(j.error); return j; }
    catch (e) { toast('送れませんでした。電波を確認してもう一度'); return null; }
  }
  function setConf(c) { conf = c; try { localStorage.setItem(K, JSON.stringify(c)); } catch (_) {} }
  return { pull, act, setConf, get conf() { return conf; }, get st() { return st; }, get wx() { return wx; } };
})();
const yen = n => '¥' + Math.round(Number(n) || 0).toLocaleString('ja-JP');
const WMO = c => c === 0 ? '快晴' : c <= 2 ? '晴れ' : c === 3 ? 'くもり' : c <= 48 ? '霧' : c <= 67 ? '雨' : c <= 77 ? '雪' : c <= 82 ? 'にわか雨' : c <= 86 ? '雪' : '雷雨';
const WICON = c => c <= 2 ? '☀' : c === 3 ? '☁' : c <= 48 ? '☁' : c <= 86 ? '☂' : '⚡';
const ymdNow = () => { const d = new Date(); return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`; };
// 実データから「担当の報告」を作る（つながっていない項目は見本のまま）
function live() {
  const st = Sync.st, w = Sync.wx, L = {};
  if (st) {
    const arr = (st.arrears || []).reduce((s, a) => s + (Number(a.a) || 0), 0), days = Math.max(1, st.paydayIn || 1);
    L.allow = st.balance == null ? null : Math.max(0, Math.floor((st.balance - arr - (st.mode === 'saving' ? (st.preSave || 0) : 0)) / days / 10) * 10);
    L.month = st.monthSpent || 0; L.balance = st.balance; L.paydayIn = st.paydayIn; L.arrears = (st.arrears || []).length;
    const t = ymdNow(), tasks = st.tasks || [];
    L.tasks = tasks; L.overdue = tasks.filter(x => x.due && x.due.slice(0, 10) < t); L.dueToday = tasks.filter(x => x.due && x.due.slice(0, 10) === t);
    L.plans = st.plans || []; L.next = L.plans.find(p => p.t >= `${t} ${String(sim.h).padStart(2, '0')}:${String(sim.m).padStart(2, '0')}`) || L.plans[0] || null;
    const b = st.body && st.body.last; L.sleep = b && b.min ? b.min : null; L.avgSleep = st.body && st.body.avgMin;
    const subs = st.subs || [], dd = new Date().getDate();
    L.subs = subs; L.subNext = subs.map(s => ({ s, in: (s.day - dd + 31) % 31 })).sort((a, b) => a.in - b.in)[0] || null;
    L.bday = (st.people || []).find(p => p.days != null) || null;
  }
  if (w) L.wx = w;
  return L;
}
const hm = m => `${Math.floor(m / 60)}時間${String(m % 60).padStart(2, '0')}分`;
function board() {
  const L = live(), B = BOARD.map(b => ({ ...b, sample: true }));
  const set = (who, o) => { const i = B.findIndex(b => b.w[0] === who); if (i >= 0) B[i] = { ...B[i], ...o, sample: false }; };
  if (Sync.st) {
    set('yuuka', L.allow != null ? { m: `今日使っていい額 ${yen(L.allow)}`, s: `残高 ${yen(L.balance)} ・ 給料日まで${L.paydayIn}日 ・ 今月 ${yen(L.month)}`, hot: L.allow < 1000 } : { m: `今月 ${yen(L.month)}`, s: '残高を教えると、今日使っていい額を出せます' });
    set('hina', { m: L.overdue.length ? `期限切れ ${L.overdue.length}件` : `やること ${L.tasks.length}件`, s: L.overdue.length ? L.overdue.slice(0, 2).map(x => x.n).join('・') : L.dueToday.length ? `今日まで ${L.dueToday.length}件` : '期限切れはありません', hot: !!L.overdue.length });
    set('noa', L.next ? { m: `${L.next.t.slice(11, 16)} ${L.next.n}`, s: `${+L.next.t.slice(5, 7)}/${+L.next.t.slice(8, 10)}${L.plans.length > 1 ? ` ・ ほかに ${L.plans.length - 1}件` : ''}` } : { m: '予定なし', s: '予定は会話かLINEで入れられます' });
    set('mari', L.sleep ? { m: `昨夜 ${hm(L.sleep)}`, s: `2時まで あと${untilBed()}${L.avgSleep ? ` ・ 1週間の平均 ${hm(L.avgSleep)}` : ''}` } : { m: `あと${untilBed()} で2時`, s: '睡眠はショートカットで記録できます' });
    set('miyako', L.subNext ? { m: `${L.subNext.s.name} ${L.subNext.in === 0 ? '今日' : L.subNext.in + '日後'}`, s: `サブスク ${L.subs.length}件 ・ 月 ${yen(L.subs.reduce((s, x) => s + (x.price || 0), 0))}` } : { m: 'サブスク 0件', s: 'アカウント管理は準備中' });
    lifeBoard(set);
    if (L.bday) { const h = B.find(x => x.w[0] === 'hifumi'); set('hifumi', h && !h.sample ? { s: `${h.m} ・ ${L.bday.name}の誕生日まで ${L.bday.days}日` } : { m: `${L.bday.name}の誕生日まで ${L.bday.days}日`, s: '贈り物の候補はナギサに聞けます' }); }
  }
  if (L.wx) set('seia', { m: `${WMO(L.wx.code)} ${L.wx.max}° / ${L.wx.min}° ・ 降水${L.wx.rain}%`, s: L.wx.later >= 50 ? 'このあと雨が降りそう。傘を持っていって' : 'このあとも傘はいらない' });
  return B;
}
function evtMsg(id) {
  const L = live();
  if (Sync.st) {
    if (id === 'yuuka' && L.allow != null) return `先生！今日あと<b>${yen(L.allow)}</b>までですからね。`;
    if (id === 'hina') return L.overdue.length ? `期限切れのタスクが<b>${L.overdue.length}件</b>あるわ。今日中に片付けて。` : L.tasks.length ? `やることが<b>${L.tasks.length}件</b>残ってる。` : null;
    if (id === 'noa' && L.next) return `<b>${L.next.t.slice(11, 16)}</b>から「${esc(L.next.n)}」がありますよ。`;
    const le = lifeEvt(id); if (le) return le;
    if (id === 'miyako' && L.subNext && L.subNext.in <= 3) return `${esc(L.subNext.s.name)}の更新が<b>${L.subNext.in === 0 ? '今日' : L.subNext.in + '日後'}</b>です。`;
  }
  if (id === 'seia' && L.wx) return `今日は<b>${WMO(L.wx.code)}</b>、最高${L.wx.max}°。${L.wx.later >= 50 ? '<b>傘</b>を持っていくといい。' : '傘はいらないよ。'}`;
  if (id === 'mari') return `先生、<b>2時</b>までにお休みくださいね。あと${untilBed()}です。`;
  return Sync.conf ? null : EVENTS[id];
}
function onData() {
  const L = live(); fetchAppIcons();
  if (Sync.st) flags.overdue = !!(L.overdue && L.overdue.length);
  if (L.wx) $('#wx').textContent = $('#tvWx').textContent = `${WICON(L.wx.code)} ${L.wx.t}° OSAKA`;
  if (!meeting && tab === 'room') renderHud();
}

function camHome(animate = true) {
  const k = place === 'lobby' ? 'L' : place === 'ops' ? 'O' : 'R';
  const tgt = { L: [0.6, 0.6, -1.0], O: [0.3, 0.6, -0.3], R: [0.15, 0.4, 0.3] }[k];
  const portrait = innerWidth < innerHeight, dist = { L: portrait ? 26 : 20, O: portrait ? 21 : 16, R: portrait ? 25 : 16 }[k];
  bounds = { L: { x: 6, z: 5 }, O: { x: 4.5, z: 3.5 }, R: { x: 3.5, z: 3 } }[k];
  controls.minDistance = 4; controls.maxDistance = k === 'L' ? 32 : 28;
  flyTo(new THREE.Vector3(...tgt), dist, animate ? 500 : 0);
}
let fly = null;
function flyTo(t, dist, ms = 600) {
  const c = t.clone().add(OFFDIR.clone().multiplyScalar(dist));
  if (!ms) { controls.target.copy(t); camera.position.copy(c); return; }
  fly = { t0: performance.now(), ms, fT: controls.target.clone(), fC: camera.position.clone(), tT: t, tC: c };
}
function addZz(id) { const e = document.createElement('div'); e.className = 'zz'; e.textContent = 'z z z'; ov.appendChild(e); zz[id] = e; }
function setBang(id, on) {
  if (on && !bangs[id]) { const b = document.createElement('button'); b.className = 'bang'; b.textContent = '!'; b.onclick = () => tapChar(id); ov.appendChild(b); bangs[id] = b; }
  if (!on && bangs[id]) { bangs[id].remove(); delete bangs[id]; }
}
function applyPresence() {
  const p = pres(); present = p.lobby;
  for (const id in CH) { const c = CH[id], u = c.userData; c.visible = false; u.target = null; u.queue = []; u.sleep = false; u.mode = 'idle'; u.pending = null; c.rotation.set(0, 0, 0); u.yaw = u.want = 0; setBang(id, false); }
  Object.values(zz).forEach(e => e.remove()); for (const k in zz) delete zz[k];
  closeBubble();
  if (place === 'lobby') {
    present.forEach(({ id }) => { const c = CH[id], sp = SPOT[SM[id].spot] || [0, 0]; c.visible = true; c.position.set(sp[0], 0, sp[1]); c.userData.base.set(sp[0], 0, sp[1]); anim(c, 'idle', { fade: 0 }); ensurePuppet(id); });
    showOshi();
  } else if (place !== 'ops') {
    const id = place, c = CH[id];
    if (!present.find(o => o.id === id)) {
      c.visible = true;
      if (p.sleep) { c.position.set(-2.5, 0.66, -1.05); c.rotation.set(-Math.PI / 2, 0, 0); c.userData.sleep = true; addZz(id); }
      else { c.position.set(1.6, 0, -0.9); c.userData.base.copy(c.position); }
      ensurePuppet(id);
    }
  }
  renderHud();
}
const isDay = () => { const m = sim.h * 60 + sim.m; return m >= 420 && m <= 1020; };   // 7:00〜17:00
function renderHud() {
  const b = document.body, p = pres();
  b.classList.toggle('m-lobby', place === 'lobby'); b.classList.toggle('m-ops', place === 'ops'); b.classList.toggle('m-room', place !== 'lobby' && place !== 'ops');
  b.classList.toggle('night', !isDay() && place !== 'ops');
  // 場所の帯
  $('#placeName').textContent = place === 'ops' ? 'OPERATION' : 'LOBBY';
  $('#placeSub').textContent = place === 'ops' ? '作戦室' : p.sleep ? 'SLEEP' : `${present.length}/6`;
  $('#placeStack').innerHTML = place === 'lobby' ? present.map(o => av(o.id)).join('') : '';
  // TODAY / TONIGHT
  const night = !isDay();
  const L = live(), money = L.allow != null ? yen(L.allow) : Sync.st ? yen(L.month) : '¥2,480', moneyK = L.allow != null || !Sync.st ? '使っていい額' : '今月の支出';
  const od = Sync.st ? L.overdue.length : 2, nx = Sync.st ? (L.next ? L.next.t.slice(11, 16) : '—') : '19:00';
  if (!Sync.conf) { $('#tbar').innerHTML = `<span class="lbl" style="color:var(--hot)">OFFLINE</span><span class="v">未接続・サンプル表示中<i></i><b>つなぐ ›</b></span>`; $('#tbar').dataset.off = 1; } else { delete $('#tbar').dataset.off; }
  if (Sync.conf) $('#tbar').innerHTML = night
    ? `<span class="lbl">TONIGHT</span><span class="v">就寝まで ${untilBed()}<i></i><span class="${od ? 'hot' : ''}">${Sync.st ? `やること ${L.tasks.length}` : '復習 12枚'}</span><i></i>${money}</span><svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>`
    : `<span class="lbl">TODAY</span><span class="v">${money}<i></i><span class="${od ? 'hot' : ''}">期限切れ ${od}</span><i></i>${nx}</span><svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>`;
  $('#todayp').innerHTML = `<div class="h"><span class="lbl">${night ? 'TONIGHT' : 'TODAY'}</span><button id="tpBoard">ボードを見る ›</button></div>
    <div class="kpi"><div class="n">${money}</div><div class="k">${av('yuuka')}${moneyK}</div></div>
    <div class="kpi ${od ? 'hot' : ''}"><div class="n">${night && Sync.st ? L.tasks.length : od}<small>件</small></div><div class="k">${av('hina')}${night && Sync.st ? 'やること' : '期限切れ'}</div></div>
    <div class="kpi"><div class="n">${night ? untilBed() : nx}</div><div class="k">${night ? av('mari') + '就寝まで' : av('noa') + '次の予定'}</div></div>`;
  $('#tpBoard').onclick = e => { e.stopPropagation(); closeToday(); openBoard(); };
  // 自室
  if (place !== 'lobby' && place !== 'ops') {
    const s = SM[place], away = present.find(o => o.id === place), apps = appsOf(place);
    const rt = $('#rtitle'); rt.style.setProperty('--thc', shade(s.th, 0.85));
    rt.innerHTML = `<div class="k">${av(place)}${ROLE_EN[s.role] || ''} · ${s.n}</div>
      <div class="nm"><div class="en"><em>${s.id.toUpperCase()}</em>'s ROOM</div><button class="info" id="rInfo">i</button></div>
      <div class="ja">${s.n}の部屋 ・ ${s.role}</div><div class="ln"></div>
      <button class="back gl" id="rBack"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>MOVE</button>
      <div class="chips"><span class="gl"><b>STATUS</b>${p.sleep ? '就寝中' : away ? 'ロビーにいる' : '在室'}</span><span class="gl"><b>ITEM</b>${s.item}</span>${p.sleep ? '' : `<button class="gl chipbtn" id="rCall">${away ? '自室に戻す' : 'ロビーへ呼ぶ'}</button>`}</div>`;
    $('#rInfo').onclick = () => openInfo(place); $('#rBack').onclick = openMove;
    $('#rCall') && ($('#rCall').onclick = () => { if (away) { sendHome(place); applyPresence(); } else callLobby(place); });
    const d = $('#dock'); d.style.setProperty('--thc', shade(s.th, 0.85));
    d.innerHTML = `<div class="r3"><span class="lbl">${apps.length ? 'APPS' : 'TALK'}</span><span class="lbl" style="letter-spacing:.12em">${s.n}</span></div>
      <div class="r4">${apps.length ? apps.map(appIcon).join('') : `<div class="say0">${away ? `${s.n}は今ロビーにいます` : p.sleep ? 'すやすや眠っています' : (evtMsg(place) || '').replace(/<[^>]+>/g, '')}</div>`}
      ${ACTIONS[place] ? `<button class="talk3 wk" id="dWork"><i><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h10"/></svg></i>${ACTIONS[place][0]}</button>` : ''}<button class="talk3" id="dTalk"><i style="background-image:url(${face(place)})"></i>話す</button></div>`;
    bindApps(d); $('#dTalk').onclick = () => openTalk(place); $('#dWork') && ($('#dWork').onclick = () => ACTIONS[place][1]());
  }
}
function untilBed() { if (sim.h >= 2 && sim.h < 7) return '0:00'; const now = sim.h * 60 + sim.m, bed = 26 * 60, m = ((bed - now) % 1440 + 1440) % 1440; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; }
function bgmForPlace() {
  if (tab === 'memo') return BGM.of(MEMO[memoIdx].bgm);
  if (place === 'ops') return meeting ? BGM.opsMeet : BGM.ops;
  if (place === 'lobby') return isDay() ? BGM.lobbyDay : BGM.lobbyNight;
  return BGM.of(place);
}
let meeting = null;
function goPlace(p) {
  endMeeting(true);
  place = p; LOBBY.visible = p === 'lobby'; ROOM.visible = p !== 'lobby' && p !== 'ops'; OPS.visible = p === 'ops';
  if (ROOM.visible) buildRoom(SM[p]);
  focusId = null; setTime(); applyPresence(); camHome(false); closeSheet(); closeToday();
  Audio.play(bgmForPlace());
}

// ================= TODAY =================
let todayT = 0;
function closeToday() { document.body.classList.remove('todayOpen'); clearTimeout(todayT); }
$('#tbar').onclick = () => { if ($('#tbar').dataset.off) return setTab('set'); document.body.classList.add('todayOpen'); clearTimeout(todayT); todayT = setTimeout(closeToday, 7000); };
$('#todayp').onclick = closeToday;

// ================= シート =================
function openSheet(en, ja, html, after, opt = {}) {
  const sh = $('#sheet'); sh.classList.toggle('dark', !!opt.dark); sh.classList.toggle('tall', !!opt.tall);
  $('#shEn').textContent = en; $('#shJa').textContent = ja || ''; $('#shB').innerHTML = html; $('#shB').scrollTop = 0;
  sh.classList.add('on'); $('#scrim').classList.add('on'); after && after($('#shB'));
}
function closeSheet() { $('#sheet').classList.remove('on'); $('#scrim').classList.remove('on'); }
$('#shX').onclick = closeSheet; $('#scrim').onclick = closeSheet;

// ================= 吹き出し（タップしたときだけ）=================
function closeBubble() { if (bubble) { bubble.el.remove(); bubble = null; } document.body.classList.remove('bubbling'); focusId = null; }
function showBubble(id, html, acts) {
  closeBubble(); focusId = id;
  const el = document.createElement('div'); el.className = 'say gl';
  el.innerHTML = `<div class="who">${av(id, 16)}${id.toUpperCase()} · ${SM[id].role}</div><p>${html}</p><div class="acts">${acts.map((a, i) => `<button data-i="${i}">${a[0]}</button>`).join('')}</div>`;
  el.querySelectorAll('[data-i]').forEach(b => b.onclick = e => { e.stopPropagation(); const a = acts[+b.dataset.i]; closeBubble(); a[1](); });
  ov.appendChild(el); bubble = { id, el }; document.body.classList.add('bubbling');
}
const GREET = { hoshino: 'うへ〜、先生。どうしたの〜？', mika: '先生！ 構ってくれるの？☆', yuuka: '先生、何かご用ですか？', noa: 'ふふ、先生。記録の時間ですか？', hina: '……先生。何か用？', shiroko: 'ん、先生。', miyako: '先生、ご命令を。', rio: '……何かしら、先生。', ibuki: '先生だー！ あそぼ！', seia: 'やあ、先生。', mari: '先生、ごきげんよう。', hifumi: 'あはは……先生、こんにちは！', nagisa: '先生、紅茶はいかがですか？', kisaki: 'ふむ、先生か。', ako: '先生、また仕事を溜めていませんか？', kikyou: '……なに、先生。', kei: '先生、用件をどうぞ。', iroha: 'ふぁ……先生〜？', miyo: '……先生。', nico: '先生、お腹すいてない？', hikari: '先生、出発の時間？', nozomi: '先生！ どこ行く？' };
function tapChar(id) {
  const c = CH[id], u = c.userData; if (u.sleep) return toast(`${SM[id].n}は眠っています`);
  react(id); Voice.play(id);
  if (u.pending) {
    const msg = u.pending; u.pending = null; setBang(id, false);
    if (id === 'seia') { flags.weatherDone = true; store.set('flags', flags); }
    showBubble(id, msg, [['一覧を見る', openBoard], ['話しかける', () => openTalk(id)]]);
    setTimeout(() => { if (!u.queue.length) { u.queue = [[u.base.x, u.base.z]]; nextStep(c); } }, 400);
  } else showBubble(id, GREET[id] || '先生。', [['話しかける', () => openTalk(id)], ['着替え', () => openDress(id)], ...(place === 'lobby' ? [['自室へ帰す', () => sendHome(id)], ['部屋を見る', () => goPlace(id)]] : [['ロビーへ呼ぶ', () => callLobby(id)]])]);
}

// ================= 担当の操作（GASに送る）=================
function openLedger() {
  const st = Sync.st, recent = (st && st.recent || []).slice(0, 12);
  openSheet('LEDGER', 'ユウカの帳簿', `
    <div class="sec"><span class="lbl">ADD ・ 記帳</span></div>
    <div class="inp" style="margin-top:0"><input id="lgN" placeholder="名前（例：コンビニ）"><input id="lgA" inputmode="numeric" placeholder="金額" style="max-width:90px"><button class="go" id="lgGo"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></div>
    <div class="sec"><span class="lbl">RECENT ・ 最近の記録</span>${st ? `<span class="lbl" style="letter-spacing:.1em">今月 ${yen(st.monthSpent)}</span>` : ''}</div>
    <div class="grp">${recent.length ? recent.map(r => `<div class="row"><div class="grow"><b>${esc(r.n || '（不明）')}</b><div class="r">${esc(r.t || '')} ・ ${esc(r.c || '')}</div></div><span class="en" style="font-size:16px;font-weight:200">${yen(r.a)}</span></div>`).join('') : '<div class="row r">まだ記録がありません</div>'}</div>`, () => {
    $('#lgGo').onclick = async () => { const n = $('#lgN').value.trim(), a = Number($('#lgA').value.replace(/[^\d]/g, '')); if (!n || !a) return toast('名前と金額を入れてください');
      const j = await Sync.act({ a: 'exp', name: n, amount: a }); if (j) { toast(`ユウカ：${n} ${yen(a)}、記帳しました`); await Sync.pull(true); openLedger(); } };
  }, { tall: true });
}
function openTasks() {
  const st = Sync.st, ts = (st && st.tasks || []), t = ymdNow();
  openSheet('TASK', 'ヒナ・シロコのタスク', `
    <div class="sec"><span class="lbl">ADD ・ 追加</span></div>
    <div class="inp" style="margin-top:0"><input id="tkN" placeholder="やること"><input id="tkD" type="date" style="max-width:130px"><button class="go" id="tkGo"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></div>
    <div class="sec"><span class="lbl">LIST ・ ${ts.length}件</span></div>
    <div class="grp">${ts.length ? ts.map(x => `<div class="row"><div class="grow"><b>${esc(x.n)}</b><div class="r" style="${x.due && x.due.slice(0, 10) < t ? 'color:var(--hot)' : ''}">${x.due ? '期限 ' + esc(x.due.slice(0, 10)) : '期限なし'}</div></div><button class="btn" data-done="${esc(x.id)}">完了</button></div>`).join('') : '<div class="row r">やることはありません</div>'}</div>`, b => {
    $('#tkGo').onclick = async () => { const n = $('#tkN').value.trim(); if (!n) return; const d = $('#tkD').value ? $('#tkD').value.replace(/-/g, '/') : ''; const j = await Sync.act({ a: 'task', text: n, due: d }); if (j) { toast('ヒナ：追加したわ'); await Sync.pull(true); openTasks(); } };
    b.querySelectorAll('[data-done]').forEach(x => x.onclick = async () => { const j = await Sync.act({ a: 'done', id: x.dataset.done }); if (j) { toast('シロコ：ん、おつかれ'); await Sync.pull(true); openTasks(); } });
  }, { tall: true });
}
function openPlans() {
  const st = Sync.st, ps = (st && st.plans || []);
  openSheet('SCHEDULE', 'ノアの予定帳', `
    <div class="sec"><span class="lbl">ADD ・ 予定を入れる</span></div>
    <div class="inp" style="margin-top:0"><input id="plN" placeholder="なにをする？"><input id="plT" type="datetime-local" style="max-width:170px"><button class="go" id="plGo"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></div>
    <div class="sec"><span class="lbl">UPCOMING ・ ${ps.length}件</span></div>
    <div class="grp">${ps.length ? ps.slice(0, 20).map(p => `<div class="row"><span class="en" style="font-size:15px;font-weight:200;width:92px">${esc(p.t.slice(5, 16))}</span><div class="grow"><b>${esc(p.n)}</b></div></div>`).join('') : '<div class="row r">予定はありません</div>'}</div>`, () => {
    $('#plGo').onclick = async () => { const n = $('#plN').value.trim(), v = $('#plT').value; if (!n || !v) return toast('内容と日時を入れてください');
      const at = v.replace('T', ' ').replace(/-/g, '/'); const j = await Sync.act({ a: 'plan', text: n, at }); if (j) { toast('ノア：記録しておきますね'); await Sync.pull(true); openPlans(); } };
  }, { tall: true });
}
const ACTIONS = { yuuka: ['帳簿', openLedger], hina: ['タスク', openTasks], shiroko: ['タスク', openTasks], noa: ['予定帳', openPlans],
  rio: ['備品', openSupply], ibuki: ['備品', openSupply], hifumi: ['買い物', openBuy], kisaki: ['規則', openRules], ako: ['規則', openRules],
  kikyou: ['復習', () => openStudy('flip')], kei: ['4択', () => openStudy('quiz')], miyo: ['台所', () => openKitchen('book')], nico: ['献立', () => openKitchen('fridge')],
  iroha: ['ニュース', openNews], hikari: ['お出かけ', openOut], nozomi: ['お出かけ', openOut] };

// ================= 会話 =================
function openTalk(id) {
  const s = SM[id], qs = ASK[s.role] || [], here = present.find(o => o.id === id), sleep = pres().sleep;
  const hist = store.get('talk_' + id, []);
  const t = `${String(sim.h).padStart(2, '0')}:${String(sim.m).padStart(2, '0')}`;
  const msg = (who, text, tm) => who === 'me' ? `<div class="m me"><div class="b">${esc(text)}</div><span class="tm">${tm}</span></div>` : `<div class="m her">${av(id)}<div class="b">${text}</div><span class="tm">${tm}</span></div>`;
  openSheet(id.toUpperCase(), `${s.n} ・ ${s.role}`, `
    <div class="talkh">${av(id)}<div><div class="nm">${s.n}</div><div class="st"><i></i>${ROLE_EN[s.role] || ''} · ${sleep ? 'SLEEP' : here ? 'LOBBY' : 'ROOM'}</div></div>
      <div class="mini">${ACTIONS[id] ? `<button id="tAct">${ACTIONS[id][0]}</button>` : ''}<button id="tDress">着替え</button>${place !== id ? `<button id="tVisit">部屋へ</button>` : `<button id="tInfo">できること</button>`}</div></div>
    <div class="log" id="log"><div class="day">TODAY ${t}</div>${hist.map(h => msg(h[0], h[1], h[2])).join('')}${hist.length ? '' : msg('her', GREET[id] || '先生。', t)}</div>
    <div class="talkfoot"><div class="qr">${qs.map((q, i) => `<button data-q="${i}">${q[0]}</button>`).join('')}</div>
    <div class="inp"><input id="tIn" placeholder="${s.n}にメッセージ"><button id="tMic"><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button><button class="go" id="tGo"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></div></div>`, b => {
    const log = $('#log'), push = (who, text) => { const tm = `${String(sim.h).padStart(2, '0')}:${String(sim.m).padStart(2, '0')}`; log.insertAdjacentHTML('beforeend', msg(who, text, tm)); const h = store.get('talk_' + id, []); h.push([who, text, tm]); store.set('talk_' + id, h.slice(-40)); b.scrollTop = b.scrollHeight; };
    const reply = q => { log.insertAdjacentHTML('beforeend', `<div class="m her" id="typing">${av(id)}<div class="b">…</div></div>`); b.scrollTop = b.scrollHeight; setTimeout(() => { $('#typing') && $('#typing').remove(); push('her', q); }, 650); };
    const ai = async v => { if (!Sync.conf) return reply('（設定の CONNECT でGASにつなぐと、ここでAIと話せます）');
      log.insertAdjacentHTML('beforeend', `<div class="m her" id="typing">${av(id)}<div class="b">…</div></div>`); b.scrollTop = b.scrollHeight;
      const j = await Sync.act({ a: 'chat2', who: id, persona: PERSONA_APP[id] || '', text: v }); $('#typing') && $('#typing').remove(); push('her', esc(j && j.text || '…ごめん、うまく届かなかったみたい。')); };
    const send = () => { const i = $('#tIn'), v = i.value.trim(); if (!v) return; i.value = ''; push('me', v); ai(v); };
    b.querySelectorAll('[data-q]').forEach(x => x.onclick = () => { const q = qs[+x.dataset.q]; push('me', q[0]); Sync.conf ? ai(q[0]) : reply(`（サンプル）${q[1]}<br><span style="font-size:11px;color:var(--sub)">設定の CONNECT でGASにつなぐと、本当の記録で答えます。</span>`); });
    $('#tGo').onclick = send; $('#tIn').onkeydown = e => { if (e.key === 'Enter') send(); };
    $('#tMic').onclick = () => listen(v => { $('#tIn').value = v; });
    $('#tDress').onclick = () => openDress(id); $('#tAct') && ($('#tAct').onclick = () => ACTIONS[id][1]());
    $('#tVisit') && ($('#tVisit').onclick = () => goPlace(id)); $('#tInfo') && ($('#tInfo').onclick = () => openInfo(id));
    b.scrollTop = b.scrollHeight;
  }, { tall: true });
}
function listen(cb) {   // 音声入力（使える端末だけ）
  const R = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!R) return toast('この端末では、キーボードのマイクを使ってください');
  const r = new R(); r.lang = 'ja-JP'; r.interimResults = false; r.onresult = e => cb(e.results[0][0].transcript); r.onerror = () => toast('うまく聞き取れませんでした'); r.start(); toast('聞いています…');
}
function openInfo(id) {
  const s = SM[id], qs = ASK[s.role] || [], card = board().find(b => b.w.includes(id)), apps = appsOf(id);
  openSheet('INFORMATION', `${s.n}の部屋でできること`, `
    <div class="infob"><b>${s.role}</b>　${ROLE_INFO[s.role] || ''}</div>
    ${card ? `<div class="sec"><span class="lbl">REPORT</span></div><div class="c" style="--th:${s.th}">${av(id)}<div class="g"><div class="t">${card.t}</div><div class="m">${card.m}</div><div class="s">${card.s}</div></div></div>` : ''}
    ${apps.length ? `<div class="sec"><span class="lbl">APPS</span><span class="lbl" style="letter-spacing:.1em">ボタンで開く</span></div><div class="apps">${apps.map(appIcon).join('')}</div>` : ''}
    <div class="sec"><span class="lbl">ASK</span><span class="lbl" style="letter-spacing:.1em">聞けること</span></div>
    ${qs.map((q, i) => `<button class="q" data-i="${i}">${q[0]}</button><div class="ans" data-a="${i}" style="display:none">${q[1]}</div>`).join('')}
    <div class="sec"><span class="lbl">ITEM</span></div><div class="infob">${s.item}</div>
    <div class="btns"><button class="btn p" id="iTalk">${s.n}と話す</button>${ACTIONS[id] ? `<button class="btn" id="iAct">${ACTIONS[id][0]}</button>` : ''}<button class="btn" id="iDress">着替え</button></div>`, b => {
    $('#iAct') && ($('#iAct').onclick = () => ACTIONS[id][1]());
    bindApps(b);
    b.querySelectorAll('.q').forEach(q => q.onclick = () => { const a = b.querySelector(`[data-a="${q.dataset.i}"]`); a.style.display = a.style.display === 'none' ? 'block' : 'none'; });
    $('#iTalk').onclick = () => openTalk(id); $('#iDress').onclick = () => openDress(id);
  });
}
function openDress(id) {
  const s = SM[id], list = OUTFITS[id] || [[id, '制服']], cur = outfitOf(id);
  openSheet('DRESS', `${s.n}の着替え`, `
    <div class="note" style="margin:0 2px 10px">${store.get('outfitRandom', true) ? '着替えランダムがONなので、選んだ衣装は今日だけ。明日はまたランダムになります。' : '選んだ衣装がずっと続きます。'}</div>
    ${list.map(([k, l]) => `<button class="q" data-k="${k}" style="${k === cur ? 'box-shadow:0 0 0 1.5px var(--ac)' : ''}">${l}${k === cur ? '　<span class="pill a">いま</span>' : ''}</button>`).join('')}`, b => {
    b.querySelectorAll('[data-k]').forEach(x => x.onclick = () => { store.set('outfit_' + id, { k: x.dataset.k, d: today() }); closeSheet(); if (CH[id].visible) ensurePuppet(id); toast(`${s.n}が着替えました`); });
  });
}

// ================= 移動 =================
function openMove() {
  const p = pres(), here = id => p.lobby.find(o => o.id === id);
  openSheet('MOVE', '移動先を選ぶ', `
    <button class="big ${place === 'lobby' ? 'cur' : ''}" id="toLobby"><span class="ic"><svg viewBox="0 0 24 24"><path d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/></svg></span><span><div class="t2">LOBBY</div><div class="s2">ロビー${place === 'lobby' ? ' ・ いま居る場所' : ''}${p.sleep ? ' ・ 全員就寝中' : ''}</div></span><span class="stack">${p.lobby.map(o => av(o.id)).join('')}</span></button>
    <button class="big dark ${place === 'ops' ? 'cur' : ''}" id="toOps"><span class="ic"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 4v4M12 16v4M4 12h4M16 12h4"/></svg></span><span><div class="t2">OPERATION ROOM</div><div class="s2">作戦室 ・ 4人で話し合う</div></span></button>
    <div class="sec"><span class="lbl">ROOMS ・ 自室</span><span class="lbl" style="letter-spacing:.12em">${S.length}</span></div>
    <div class="grid4">${S.map(s => `<button class="gr ${p.sleep ? 'slp' : here(s.id) ? 'lob' : ''} ${place === s.id ? 'cur' : ''}" data-id="${s.id}">${av(s.id)}${s.n}<small>${p.sleep ? 'SLEEP' : here(s.id) ? 'LOBBY' : 'ROOM'}</small></button>`).join('')}</div>`, b => {
    $('#toLobby').onclick = () => goPlace('lobby'); $('#toOps').onclick = () => { goPlace('ops'); setTimeout(openOps, 350); };
    b.querySelectorAll('.gr').forEach(r => r.onclick = () => goPlace(r.dataset.id));
  });
}
$('#placeBtn').onclick = () => place === 'ops' ? openOps() : openMove();

// ================= ボード =================
function openBoard() {
  const d = new Date(), wk = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getDay()];
  const BD = board();
  openSheet('BOARD', `今日のボード ・ ${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')} ${wk}${Sync.st ? '' : ' ・ 見本データ'}`, BD.map((b, i) => {
    const m = b.m.replace(/^([^\s]*?)([¥\d][\d,:.°]*)(.*)$/, (_, a, n, r) => `${a}<span class="num">${n}</span>${r}`);
    return `<button class="c" data-i="${i}" style="--th:${SM[b.w[0]].th}${b.sample && Sync.st ? ';opacity:.55' : ''}">${av(b.w[0])}<span class="g"><div class="t">${(ROLE_EN[SM[b.w[0]].role] || b.t)} · ${b.w.map(id => SM[id].n).join('・')}${b.sample && Sync.st ? ' · SOON' : ''}</div><div class="m">${m}</div><div class="s">${b.s}</div></span>${b.hot ? '<i class="dot2"></i>' : ''}</button>`;
  }).join(''), bd => bd.querySelectorAll('.c').forEach(c => c.onclick = () => openTalk(BD[+c.dataset.i].w[0])));
}
$('#bBoard').onclick = openBoard;

// ================= 作戦室 =================
function openOps() {
  const pick = [];
  openSheet('OPERATION', '議題を決めて、4人で話し合う', `
    <span class="oplbl">AGENDA ・ 議題</span>
    <div class="agin" style="margin-top:8px"><input id="opsQ" placeholder="話し合いたいこと" value="${esc(store.get('lastAgenda', ''))}"><button id="opsMic"><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button></div>
    <div style="margin-top:16px"><span class="oplbl">MEMBERS ・ 4人</span></div>
    <div class="slots" id="slots"></div>
    <div class="pick">${S.map(s => `<button data-id="${s.id}">${av(s.id)}${s.n}</button>`).join('')}</div>
    <button class="go2" id="opsGo" disabled>会議を始める</button>`, b => {
    const draw = () => { $('#slots').innerHTML = [0, 1, 2, 3].map(i => pick[i] ? `<div class="slot">${av(pick[i])}<b>${SM[pick[i]].n}</b></div>` : `<div class="slot">${i + 1}</div>`).join(''); b.querySelectorAll('.pick button').forEach(x => x.classList.toggle('on', pick.includes(x.dataset.id))); $('#opsGo').disabled = pick.length < 4 || !$('#opsQ').value.trim(); };
    b.querySelectorAll('.pick button').forEach(x => x.onclick = () => { const id = x.dataset.id, k = pick.indexOf(id); if (k >= 0) pick.splice(k, 1); else if (pick.length < 4) pick.push(id); draw(); });
    $('#opsQ').oninput = draw; $('#opsMic').onclick = () => listen(v => { $('#opsQ').value = v; draw(); });
    $('#opsGo').onclick = () => { const q = $('#opsQ').value.trim(); store.set('lastAgenda', q); closeSheet(); startMeeting(q, pick.slice()); };
    draw();
  }, { dark: true });
}
// 会議（AIは段階4。今は性格ごとの仮セリフで流れを確認）
const OPINION = {
  '会計': ['まず数字で見ましょう。今の支出の内訳から削れるところを探します。', '固定費の見直しが一番効きます！'], '予定': ['予定に組み込んでしまえば、忘れずに続けられますよ。', 'いつやるかを先に決めましょう。'],
  'タスク管理': ['やることを小さく分けて、期限をつける。それだけよ。', '今日中にできる一歩から始めて。'], '相談役': ['無理しすぎないのが一番だよ〜。', 'がんばりすぎると続かないからね☆'],
  'ルール監視': ['ルールにしてしまえば迷わぬ。', '決めたことは記録しておきます。'], '天気': ['焦らずとも、良い兆しは見えているよ。'], '睡眠・健康': ['まずはしっかり眠ることからです。'],
  '勉強': ['毎日少しずつ続けるのが一番。'], '料理': ['自炊を増やせば、自然とお金も浮きますよ。'], 'お出かけ': ['気分転換も大事だよ！'], '趣味ニュース': ['ほどほどにサボるのも作戦のうちですよ〜。'],
  '買い物': ['まとめ買いの日を決めると無駄が減ります。'], 'プレゼント': ['大切な人のための予算は、先に分けておきましょう。'], 'アカウント管理': ['使っていないサービスを洗い出します。'], '備品管理': ['合理的に考えて、在庫は切らさないのが最適よ。'],
};
const meet = { q: '', ids: [], els: [], votes: [], step: 0, timer: 0, mine: null, log: [], busy: false, task: '' };
function startMeeting(q, ids) {
  if (place !== 'ops') goPlace('ops');
  opsStage(ids); meeting = ids; meet.q = q; meet.ids = ids; meet.step = 0; meet.log = []; meet.busy = false; meet.task = '';
  document.body.classList.add('meeting'); Audio.play(bgmForPlace());
  $('#opsui').innerHTML = `<div class="agbar dg"><span class="oplbl">AGENDA</span><div class="aq">${esc(q)}</div><div class="st" id="mSt"></div><button class="x" id="mX"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="minp"><div class="acts"><button class="s" id="mMore">もう少し話す</button><button class="p" id="mVote">提案して決をとる</button></div>
    <div class="in dg"><input id="mIn" placeholder="4人に話しかける"><button id="mMic"><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button><button class="go" id="mGo"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></div></div>`;
  const stage = n => { $('#mSt').innerHTML = ['OPINION', 'PROPOSAL', 'VOTE'].map((s, i) => `<i class="${i <= n ? 'on' : ''}"></i><b class="${i === n ? 'on' : ''}">${s}</b>`).join(''); };
  stage(0);
  $('#mX').onclick = () => { endMeeting(); camHome(); };
  $('#mMore').onclick = () => { stage(0); round(); };
  $('#mVote').onclick = () => { stage(1); propose(votes => { stage(2); vote(votes); }); };
  const send = () => { const v = $('#mIn').value.trim(); if (!v || meet.busy) return; $('#mIn').value = ''; mineSay(v); meet.log.push({ w: 'me', x: v }); setTimeout(() => round(v), 600); };
  $('#mGo').onclick = send; $('#mIn').onkeydown = e => { if (e.key === 'Enter') send(); };
  $('#mMic').onclick = () => listen(v => { $('#mIn').value = v; });
  setTimeout(() => round(), 900);
}
function mineSay(v) { meet.mine && meet.mine.remove(); const el = document.createElement('div'); el.className = 'mine'; el.innerHTML = `<span class="n">SENSEI</span>${esc(v)}`; $('#opsui').appendChild(el); meet.mine = el; }
function pop(id, text) {
  meet.els.forEach(e => e.el.classList.add('old')); while (meet.els.length > 2) meet.els.shift().el.remove();
  const el = document.createElement('div'); el.className = 'pb'; el.innerHTML = `<span class="n">${id.toUpperCase()}</span>${text}`; ov.appendChild(el); meet.els.push({ id, el });
  const p = CH[id].userData.p; if (p && p.react) playOn(p, p.react, { once: true, fade: 0.2, onEnd: () => anim(CH[id], 'idle') });
}
function cannedLine(id) { const L = OPINION[SM[id].role] || ['なるほど。']; return L[Math.floor(Math.random() * L.length)]; }
function playLines(lines, done) {
  clearTimeout(meet.timer); let i = 0;
  const next = () => { if (!meeting) return; if (i >= lines.length) return done && done(); const l = lines[i++]; pop(l.w, esc(l.x)); meet.log.push({ w: l.w, x: l.x }); meet.timer = setTimeout(next, Math.min(4200, 1800 + l.x.length * 40)); };
  next();
}
function thinking(on) { const el = $('#mSt'); if (el) el.classList.toggle('busy', on); $('#mMore') && ($('#mMore').disabled = on); $('#mVote') && ($('#mVote').disabled = on); }
async function round(mine) {
  clearTimeout(meet.timer); if (meet.busy) return;
  const canned = () => meet.ids.slice().sort(() => Math.random() - 0.5).map(id => ({ w: id, x: cannedLine(id) }));
  if (!Sync.conf) return playLines(canned());
  meet.busy = true; thinking(true); pop(meet.ids[0], '<span class="dots">…</span>'); meet.els[meet.els.length - 1].el.classList.add('think');
  const j = await Sync.act({ a: 'meet', step: 'opinion', q: meet.q, ids: meet.ids, who: meetWho(), mine: mine || '', log: meet.log.slice(-12) });
  meet.busy = false; thinking(false); if (!meeting) return;
  playLines(j && j.lines && j.lines.length ? j.lines : canned());
}
function meetWho() { const o = {}; meet.ids.forEach(id => { o[id] = { n: SM[id].n, role: SM[id].role, p: (PERSONA_APP[id] || '').slice(0, 300) }; }); return o; }
async function propose(cb) {
  clearTimeout(meet.timer); if (meet.busy) return; const id = meet.ids[0];
  let j = null;
  if (Sync.conf) { meet.busy = true; thinking(true); pop(id, '<span class="dots">提案をまとめています…</span>'); j = await Sync.act({ a: 'meet', step: 'propose', q: meet.q, ids: meet.ids, who: meetWho(), log: meet.log.slice(-12) }); meet.busy = false; thinking(false); if (!meeting) return; }
  const pr = j && j.proposal && j.proposal.x ? j.proposal : { w: id, x: `${meet.q} → まずは1週間、具体的な一歩を決めて試してみましょう。` };
  meet.task = j && j.task || ''; meet.log.push({ w: pr.w, x: '【提案】' + pr.x });
  pop(meet.ids.includes(pr.w) ? pr.w : id, `<b style="color:var(--ac)">提案</b>：${esc(pr.x)}`);
  meet.els[meet.els.length - 1].el.classList.add('prop');
  meet.timer = setTimeout(() => cb(j && j.votes), Math.min(5000, 2200 + pr.x.length * 35));
}
function vote(votes) {
  meet.votes.forEach(v => v.el.remove()); meet.votes = []; while (meet.els.length > 1) meet.els.shift().el.remove();
  let yes = 0; const V = meet.ids.map(id => (votes || []).find(v => v.w === id) || { w: id, ok: Math.random() > 0.2, x: '' });
  V.forEach((v, i) => setTimeout(() => { if (!meeting) return; yes += v.ok ? 1 : 0; const el = document.createElement('div'); el.className = 'vote ' + (v.ok ? 'y' : 'n') + (v.x ? ' r' : ''); el.innerHTML = (v.ok ? 'AGREE' : 'DISAGREE') + (v.x ? `<small>${esc(v.x)}</small>` : ''); ov.appendChild(el); meet.votes.push({ id: v.w, el });
    if (i === V.length - 1) setTimeout(() => { const pass = yes >= Math.ceil(V.length * 0.75); toast(pass ? `可決（${yes}/${V.length}）` : `否決（${yes}/${V.length}）— もう少し話しましょう`); if (pass) offerTask(); }, 700); }, 500 + i * 650));
}
function offerTask() {
  const acts = document.querySelector('#opsui .acts'); if (!acts || $('#mTask')) return;
  const t = meet.task || meet.q;
  acts.insertAdjacentHTML('afterbegin', `<button class="p" id="mTask">やることに入れる</button>`);
  $('#mTask').onclick = async () => { const j = await Sync.act({ a: 'task', text: t.slice(0, 40), due: '' }); if (j) { toast(`ヒナ：「${t.slice(0, 20)}」、やることに入れたわ`); $('#mTask').remove(); Sync.pull(true); } };
}
function endMeeting(silent) {
  if (!meeting && !document.body.classList.contains('meeting')) return;
  clearTimeout(meet.timer); meet.els.forEach(e => e.el.remove()); meet.els = []; meet.votes.forEach(v => v.el.remove()); meet.votes = []; meet.mine && meet.mine.remove(); meet.mine = null;
  meeting = null; meet.busy = false; document.body.classList.remove('meeting'); $('#opsui').innerHTML = '';
  if (OPS.userData.chairs) OPS.userData.chairs.forEach(c => c.visible = true);
  if (!silent) { for (const id in CH) CH[id].visible = false; Audio.play(bgmForPlace()); }
}
function opsStage(ids) {
  for (const id in CH) { if (!ids.includes(id)) CH[id].visible = false; }
  OPS.userData.chairs.forEach(c => c.visible = false);
  ids.forEach((id, i) => { const c = CH[id], u = c.userData, a = i / 4 * Math.PI * 2, r = 2.05;
    const x = 0.3 + Math.cos(a) * r, z = 0.2 + Math.sin(a) * r; c.visible = true; c.position.set(x, 0, z); u.base.set(x, 0, z); u.sleep = false; u.mode = 'meet'; u.queue = []; u.target = null;
    u.want = u.yaw = Math.atan2(0.3 - x, 0.2 - z); c.rotation.set(0, u.yaw, 0); ensurePuppet(id); anim(c, 'idle', { fade: 0 }); });
  flyTo(new THREE.Vector3(0.3, 0.9, 0.2), innerWidth < innerHeight ? 15 : 11, 700);
}

// ----- 時間シミュレーション（設定から開く・開発用）-----
function openSim() {
  openSheet('SIMULATION', '時間と状況を変えて確認', `
    <div class="sim"><div class="row"><div class="grow"><b id="simH" class="en" style="font-size:22px;font-weight:200">${sim.h}:00</b><div class="r">ロビーの顔ぶれ・明るさ・BGMが変わります</div></div></div>
    <input type="range" min="0" max="23" value="${sim.h}" id="simR"></div>
    <div class="grp" style="margin-top:10px">${[['weatherDone', 'セイアが天気を言い終えた'], ['overdue', '期限切れタスクがある'], ['violation', 'ルール違反がある'], ['lowSupply', '備品が切れそう']].map(([k, l]) => `<div class="row"><div class="grow">${l}</div><button class="tog ${flags[k] ? 'on' : ''}" data-k="${k}"></button></div>`).join('')}</div>
    <div class="sec"><span class="lbl">WHY ・ ロビーにいる理由</span></div><div class="grp" id="why"></div>
    <div class="btns"><button class="btn" id="simNow">現在時刻に戻す</button><button class="btn" id="simRst">交代をリセット</button><button class="btn p" id="simEv">報告イベントを起こす</button></div>`, b => {
    const upd = () => { $('#simH').textContent = sim.h + ':00'; setTime(); applyPresence(); Audio.play(bgmForPlace()); $('#why').innerHTML = pres().sleep ? '<div class="row">2:00〜7:00 は全員自室で就寝</div>' : present.map(o => `<div class="row">${av(o.id)}<div class="grow"><b>${SM[o.id].n}</b><div class="r">${o.why}</div></div></div>`).join(''); };
    $('#simR').oninput = e => { sim.live = false; sim.h = +e.target.value; sim.m = 0; upd(); };
    b.querySelectorAll('.tog').forEach(t => t.onclick = () => { flags[t.dataset.k] = !flags[t.dataset.k]; store.set('flags', flags); t.classList.toggle('on'); upd(); });
    $('#simNow').onclick = () => { sim.live = true; const d = new Date(); sim.h = d.getHours(); sim.m = d.getMinutes(); $('#simR').value = sim.h; upd(); };
    $('#simRst').onclick = () => { store.set('roster', null); upd(); toast('交代をリセットしました'); };
    $('#simEv').onclick = () => { closeSheet(); setTab('room'); if (place !== 'lobby') goPlace('lobby'); fireEvent(); };
    upd();
  });
}

// ================= 報告イベント（机まで来て「！」）=================
let nextEv = performance.now() + 8000;
function fireEvent() {
  if (place !== 'lobby' || !present.length) return;
  const cands = present.filter(o => evtMsg(o.id) && !CH[o.id].userData.target && !CH[o.id].userData.pending && !bangs[o.id]); if (!cands.length) return;
  const pick = cands[Math.floor(Math.random() * cands.length)], c = CH[pick.id];
  c.userData.queue = [[DESK_FRONT[0] + (Math.random() - .5) * .6, DESK_FRONT[1] + (Math.random() - .5) * .3], 'wait'];
  c.userData.msg = evtMsg(pick.id); nextStep(c);
  if (document.body.classList.contains('tvmode')) $('#tvNote').innerHTML = `${SM[pick.id].n}：${c.userData.msg}`;
}
function nextStep(c) {
  const u = c.userData, q = u.queue.shift(); if (q === undefined) { u.target = null; u.want = 0; return; }
  if (q === 'leave') { c.visible = false; u.target = null; u.mode = 'idle'; return; }
  if (q === 'wait') { u.target = null; u.want = Math.PI * 0.85; u.mode = 'idle'; anim(c, 'idle'); u.pending = u.msg; setBang(u.s.id, true); return; }   // 先生の机の前で待つ
  u.target = new THREE.Vector3(q[0], 0, q[1]); u.mode = 'walk'; anim(c, 'walk');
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
const WK = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
function setTime() {
  const h = sim.h, k = h < 7 || h >= 20 ? 'night' : h >= 16 ? 'eve' : 'day';
  const T = { day: ['#cfe3f7', '#ffffff', '#b8c4e8', 1.6, '#ffffff', 1.5, 0], eve: ['#f6d3c4', '#ffe2c8', '#c9a9c8', 1.35, '#ffb27a', 1.2, 1.2], night: ['#2a3354', '#8e9fd6', '#3b3f66', 0.9, '#a9b8ff', 0.45, 3.2] }[k];
  scene.background.set(place === 'ops' ? '#141c33' : T[0]); hemi.color.set(T[1]); hemi.groundColor.set(T[2]); hemi.intensity = place === 'ops' ? 1.3 : T[3]; sun.color.set(T[4]); sun.intensity = place === 'ops' ? 1.0 : T[5];
  lampL.userData.light.intensity = T[6]; lampL.userData.shade.material.emissive.set(T[6] > 2 ? '#a07a30' : T[6] ? '#6a5220' : '#3a2f10');
  if (ROOM.userData.lamp) { ROOM.userData.lamp.userData.light.intensity = T[6]; ROOM.userData.lamp.userData.shade.material.emissive.set(T[6] > 2 ? '#a07a30' : '#3a2f10'); }
  [winL, ROOM.userData.win].forEach(w => w && paintSky(w.userData.skyMat, k));
  const d = new Date();
  $('#dateEn').textContent = `${WK[d.getDay()]} ${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  $('#wx').textContent = $('#tvWx').textContent = `${k === 'night' ? '☾' : '☀'} 12° OSAKA`;
  const t = `${String(sim.h).padStart(2, '0')}:${String(sim.m).padStart(2, '0')}`; $('#clk').textContent = t; $('#tvClk').textContent = t;
  const slot = isDay() ? 'd' : 'n'; if (slot !== lastSlot) { lastSlot = slot; renderHud(); if (place === 'lobby' && tab === 'room') Audio.play(bgmForPlace()); }
}

// ================= TVモード =================
let tour = 0;
$('#bTv').onclick = () => {
  openSheet('TV', 'テレビに部屋を映す', `
    <div class="infob">テレビのTV Broで、このアプリのURLの最後に <b>?tv</b> をつけて開くと、テレビが部屋の表示専用になります。スマホから操作する「TVリモコン」は段階4でつながります。</div>
    <div class="btns"><button class="btn p" id="tvGo">TVの見た目をプレビュー</button></div>`, () => { $('#tvGo').onclick = () => startTv(); });
};
function startTv() { if (place !== 'lobby') goPlace('lobby'); closeSheet(); document.body.classList.add('tvmode'); onResize(); tour = 0; $('#tvNote').textContent = '生徒たちが作業中…'; }
$('#tvExit').onclick = () => { document.body.classList.remove('tvmode'); onResize(); camHome(); };

// ================= メモロビ（Favorite の動画を丸ごと。スライドで曲も変わる）=================
const ml = $('#ml'), md = $('#mldots'), land = () => innerWidth > innerHeight * 1.1;
MEMO.forEach((m, i) => {
  const d = document.createElement('div'); d.className = 'mlc vid'; const s = SM[m.who];
  d.innerHTML = `<video muted loop playsinline preload="none" poster="${MEDIA}${m.v}${land() ? '' : '_tall'}_poster.jpg"></video><div class="talkfx"></div>
    <div class="info"><h2>${m.who.toUpperCase()}</h2><p>${s.n} ・ ${s.role}</p><span class="song">♪ ${BGM.of(m.bgm).title || ''}</span></div>`;
  d.onclick = () => { if (Voice.play(m.who, () => d.classList.remove('talk'))) d.classList.add('talk'); };
  ml.appendChild(d); md.insertAdjacentHTML('beforeend', `<i class="${i ? '' : 'on'}"></i>`);
});
function memoPlay() {
  [...ml.children].forEach((d, k) => { const v = d.querySelector('video');
    if (k === memoIdx && tab === 'memo') { const src = `${MEDIA}${MEMO[k].v}${land() ? '' : '_tall'}_h264.mp4`; if (v.dataset.src !== src) { v.dataset.src = src; v.src = src; v.preload = 'auto'; } v.play().catch(() => {}); }
    else { v.pause(); d.classList.remove('talk'); } });
}
ml.addEventListener('scroll', () => {
  const i = Math.round(ml.scrollLeft / ml.clientWidth); [...md.children].forEach((e, k) => e.classList.toggle('on', k === i));
  if (i !== memoIdx) { memoIdx = i; Voice.stop(); clearTimeout(ml._t); ml._t = setTimeout(() => { if (tab === 'memo') { Audio.play(bgmForPlace()); memoPlay(); } }, 250); }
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
  $('#setw').innerHTML = `<h1>SETTING</h1><div class="ja0">設定</div>
  <div class="sec"><span class="lbl">CONNECT ・ GAS</span><span class="lbl" style="letter-spacing:.1em">${Sync.conf ? (Sync.st ? 'つながっています' : '確認中') : '未設定'}</span></div><div class="grp" style="padding:10px 14px">
    <div class="inp" style="margin-top:0"><input id="cfUrl" placeholder="GASのURL（…/exec）" value="${esc(Sync.conf && Sync.conf.url)}"></div>
    <div class="inp"><input id="cfKey" placeholder="合言葉（APP_KEY）" value="${esc(Sync.conf && Sync.conf.key)}"><button class="go" id="cfGo"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></div>
    <div class="note" style="margin:8px 2px 0">URLと合言葉は、この端末の中にだけ保存します。</div></div>
  <div class="sec"><span class="lbl">BGM</span></div><div class="grp">
    <div class="row"><div class="grow">BGMを流す</div><button class="tog ${Audio.on ? 'on' : ''}" id="tBgm"></button></div>
    <div class="row"><div class="grow">ボイス<div class="r">生徒をタップしたとき・メモロビ（11人分）</div></div><button class="tog ${store.get('voice', true) ? 'on' : ''}" id="tVoice"></button></div>
    <div class="row"><div class="grow">ロビー（7:00〜17:00）</div><span class="r">Lemonade Diary</span></div>
    <div class="row"><div class="grow">ロビー（17:01〜6:59）</div><span class="r">Tea Party</span></div>
  </div>
  <div class="sec"><span class="lbl">SPLASH ・ 起動画面の壁紙</span><span class="lbl" style="letter-spacing:.1em">ONからランダム</span></div><div class="grp"><div id="wallList"><div class="note">読み込み中…</div></div>
    <div class="row"><button class="btn" id="wallNew">＋ 壁紙を作る</button></div></div>
  <div class="sec"><span class="lbl">STUDENTS ・ 生徒</span></div><div class="grp">
    <div class="row"><div class="grow">着替えをランダムにする<div class="r">毎日、衣装が自動で入れ替わります</div></div><button class="tog ${store.get('outfitRandom', true) ? 'on' : ''}" id="tOut"></button></div>
    <div class="row"><div class="grow">ロビーの最大人数</div><span class="r">6人</span></div>
    <div class="faces">${S.map(s => av(s.id, 30)).join('')}</div>
  </div>
  <div class="sec"><span class="lbl">APPS ・ 自室のアプリ</span><span class="lbl" style="letter-spacing:.1em">ショートカット名</span></div><div class="grp">
    ${Object.keys(APPS).map(id => `<div class="row" style="align-items:flex-start">${av(id, 26)}<div class="grow"><b>${SM[id].n}</b><div style="margin-top:5px;display:flex;flex-wrap:wrap;gap:4px">${appsOf(id).map(n => `<span class="pill">${esc(n)}</span>`).join('')}</div></div><button class="btn" data-eapp="${id}">編集</button></div>`).join('')}
  </div>
  <div class="sec"><span class="lbl">RULES ・ ルール</span><span class="lbl" style="letter-spacing:.1em">キサキ・アコ</span></div><div class="grp">
    ${LF() ? (LF().rules.length ? LF().rules.map(r => `<div class="row"><div class="grow"><b>${esc(r.n)}</b><div class="r">${esc(r.now)}</div></div><span class="pill ${r.ok === false ? 'w' : r.ok ? 'a' : ''}">${r.ok === false ? '違反' : r.ok ? '守れている' : '未判定'}</span></div>`).join('') : '<div class="row r">規則はまだありません</div>') : RULES.map(r => `<div class="row"><div class="grow"><b>${r[0]}</b><div class="r">担当：${r[1]}</div></div><span class="pill ${r[3]}">${r[2]}</span></div>`).join('')}
    <div class="row"><button class="btn" id="setRules">キサキの規則を開く</button></div>
  </div>
  <div class="sec"><span class="lbl">SUPPLY ・ 備品</span><span class="lbl" style="letter-spacing:.1em">今の量÷1日の消費量</span></div><div class="grp">
    ${LF() ? (LF().stock.length ? LF().stock.map(r => `<div class="row"><div class="grow"><b>${esc(r.n)}</b><div class="r">今 ${r.now}${esc(r.u)} ・ 1日 ${r.use}${esc(r.u)}</div><div class="bar"><i class="${r.left != null && r.left <= 7 ? 'w' : ''}" style="width:${r.left == null ? 100 : Math.min(100, r.left / 30 * 100)}%"></i></div></div><span class="pill ${r.left != null && r.left <= 7 ? 'w' : ''}">${r.left == null ? '—' : 'あと' + r.left + '日'}</span></div>`).join('') : '<div class="row r">備品はまだありません</div>') + '<div class="row"><button class="btn" id="setSup">リオの備品を開く</button></div>' : SUP.map(([n, q, p, u]) => { const d = Math.floor(q / p); return `<div class="row"><div class="grow"><b>${n}</b><div class="r">今 ${q}${u} ・ 1日 ${p}${u}</div><div class="bar"><i class="${d <= 3 ? 'w' : ''}" style="width:${Math.min(100, d / 30 * 100)}%"></i></div></div><span class="pill ${d <= 3 ? 'w' : ''}">あと${d}日</span></div>`; }).join('')}
  </div>
  <div class="sec"><span class="lbl">TV</span></div><div class="grp" style="padding:12px 14px">
    <div class="seg">${[['auto', '自動（推奨）'], ['1080', '1080p固定'], ['4k', '4K固定']].map(([k, l]) => `<button class="${tvq === k ? 'on' : ''}" data-q="${k}">${l}</button>`).join('')}</div>
    <div class="note" style="margin:8px 2px 0">${tvq === '4k' ? '4Kは描画が重く、カクつく可能性が高いです。' : tvq === '1080' ? '1080pで描画し、テレビ側で4Kに拡大します。' : '1080p・60fpsを目標に描画し、重いときだけ自動で下げます。'}</div>
  </div>
  <div class="sec"><span class="lbl">DEVELOPER ・ 開発用</span></div><div class="grp">
    <div class="row"><div class="grow">時間シミュレーション<div class="r">時間と状況を変えて、在室ルールを確認</div></div><button class="btn" id="openSim">開く</button></div>
  </div>
  <div class="note">報告・ルール・備品はまだ仮データです（段階3で実データに切り替え）。</div>`;
  $('#tBgm').onclick = () => { Audio.toggle(); renderSet(); };
  $('#cfGo').onclick = async () => { const url = $('#cfUrl').value.trim(), key = $('#cfKey').value.trim(); if (!/^https:\/\/script\.google\.com\//.test(url) || !key) return toast('URLと合言葉を入れてください');
    Sync.setConf({ url, key }); toast('確認しています…'); const s = await Sync.pull(true); toast(s ? 'つながりました' : 'つながりませんでした'); renderSet(); };
  $('#openSim').onclick = openSim;
  document.querySelectorAll('[data-eapp]').forEach(b => b.onclick = () => {
    const id = b.dataset.eapp, v = prompt(`${SM[id].n}のアプリ（ショートカット名を「,」区切り）`, appsOf(id).join(', '));
    if (v == null) return; store.set('apps_' + id, v.split(',').map(x => x.trim()).filter(Boolean)); renderSet(); if (place === id) renderHud();
  });
  $('#tVoice').onclick = e => { const v = !store.get('voice', true); store.set('voice', v); e.target.classList.toggle('on', v); if (!v) Voice.stop(); };
  $('#setRules') && ($('#setRules').onclick = openRules); $('#setSup') && ($('#setSup').onclick = openSupply);
  $('#tOut').onclick = e => { const v = !store.get('outfitRandom', true); store.set('outfitRandom', v); e.target.classList.toggle('on', v); Object.keys(CH).forEach(id => CH[id].visible && ensurePuppet(id)); };
  $('#wallNew').onclick = openWallMaker;
  drawWallList();
  document.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { tvq = b.dataset.q; store.set('tvq', tvq); renderSet(); });
}
async function drawWallList() {
  const el = $('#wallList'); if (!el) return;
  const ws = await Wall.list();
  el.innerHTML = ws.map(w => `<div class="wrow"><div class="wthumb">${Wall.bands(w.urls)}</div><div class="grow" style="flex:1">${av(w.who, 20)}<b style="display:block;margin-top:3px">${SM[w.who].n}</b><span class="r" style="font-size:11px;color:var(--sub)">${w.builtin ? '最初から入っている壁紙' : '自分で作った壁紙'}</span></div>${w.builtin ? '' : `<button class="btn" data-del="${w.id}">削除</button>`}<button class="tog ${w.on ? 'on' : ''}" data-w="${w.id}"></button></div>`).join('');
  el.querySelectorAll('[data-w]').forEach(t => t.onclick = () => { const on = !t.classList.contains('on'); Wall.setOn(t.dataset.w, on); t.classList.toggle('on', on); });
  el.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { if (!confirm('この壁紙を削除しますか？')) return; await Wall.del(b.dataset.del); drawWallList(); });
}
function openWallMaker() {
  let who = 'hoshino'; const files = [null, null, null];
  openSheet('SPLASH', '起動画面の壁紙を作る', `
    <div class="sec"><span class="lbl">WHO ・ 誰の壁紙？</span></div>
    <div class="wsel">${S.map(s => `<button data-who="${s.id}" class="${s.id === who ? 'on' : ''}">${av(s.id, 20)}${s.n}</button>`).join('')}</div>
    <div class="sec"><span class="lbl">IMAGES ・ 横長の画像を3枚</span></div>
    <div class="wpick">${[0, 1, 2].map(i => `<label id="wp${i}">${['上', '真ん中', '下'][i]}<input type="file" accept="image/*" data-i="${i}"></label>`).join('')}</div>
    <div class="wprev" id="wprev"></div>
    <div class="btns" style="justify-content:center"><button class="btn p" id="wSave">保存する</button></div>`, b => {
    const prev = () => { const u = files.map(f => f ? URL.createObjectURL(f) : ''); $('#wprev').innerHTML = files.every(Boolean) ? Wall.bands(u) : '<div class="note" style="text-align:center;margin-top:110px">3枚選ぶとここに<br>出来上がりが出ます</div>'; };
    b.querySelectorAll('[data-who]').forEach(x => x.onclick = () => { who = x.dataset.who; b.querySelectorAll('[data-who]').forEach(y => y.classList.toggle('on', y === x)); });
    b.querySelectorAll('input[type=file]').forEach(inp => inp.onchange = () => { const f = inp.files[0]; if (!f) return; const i = +inp.dataset.i; files[i] = f; const l = $('#wp' + i); l.style.backgroundImage = `url(${URL.createObjectURL(f)})`; l.firstChild.textContent = ''; prev(); });
    $('#wSave').onclick = async () => { if (!files.every(Boolean)) return toast('画像を3枚選んでください'); $('#wSave').textContent = '保存中…'; await Wall.add(who, files); closeSheet(); toast('壁紙を保存しました'); renderSet(); };
    prev();
  }, { tall: true });
}

// ================= タブ =================
function setTab(v) {
  tab = v; document.body.classList.toggle('tab-memo', v === 'memo');
  document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x.dataset.v === v));
  document.querySelectorAll('.view').forEach(e => e.classList.toggle('on', e.id === 'v-' + v));
  const room = v === 'room'; cv.style.visibility = room ? 'visible' : 'hidden'; ov.style.display = room ? '' : 'none'; closeSheet(); closeToday();
  if (v === 'set') renderSet();
  if (v !== 'set') Audio.play(bgmForPlace());
  memoPlay(); if (v !== 'memo') Voice.stop();
}
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => setTab(b.dataset.v));
$('#snd').onclick = () => { Audio.toggle(); };

// ================= タップ =================
const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(); let down = null;
cv.addEventListener('pointerdown', e => down = { x: e.clientX, y: e.clientY });
cv.addEventListener('pointerup', e => {
  if (document.body.classList.contains('tvmode') || !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
  const r = cv.getBoundingClientRect(); v2.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(v2, camera);
  const hit = ray.intersectObjects(HITS.filter(h => h.parent.visible), false)[0];
  if (hit) {
    const id = hit.object.userData.id;
    if (meeting) { const c = CH[id]; flyTo(c.position.clone().setY(1.0), 6.5, 600); return; }   // 会議中はタップでアップ
    tapChar(id); return;
  }
  closeBubble(); closeToday();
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
Sync.pull(true); setInterval(() => Sync.pull(), 5 * 60e3); document.addEventListener('visibilitychange', () => { if (!document.hidden) Sync.pull(); });
renderer.setAnimationLoop(now => {
  if (sim.live) { const d = new Date(); sim.m = d.getMinutes(); $('#sec').textContent = String(d.getSeconds()).padStart(2, '0'); if (d.getHours() !== sim.h) { sim.h = d.getHours(); if (!meeting) reconcile(); } if (sim.m !== lastMin) { lastMin = sim.m; setTime(); } }
  if (fly) { const k = Math.min(1, (now - fly.t0) / fly.ms), e = ease(k); controls.target.lerpVectors(fly.fT, fly.tT, e); camera.position.lerpVectors(fly.fC, fly.tC, e); if (k >= 1) fly = null; }
  const tv = document.body.classList.contains('tvmode');
  if (tv && !fly) { tour += 0.0016; controls.target.set(Math.sin(tour) * 2.2 + 0.4, 0.6, Math.cos(tour * 0.7) * 1.2 - 1.2); camera.position.copy(controls.target).add(OFFDIR.clone().multiplyScalar(17 + Math.sin(tour * 0.5) * 2)); }
  if (now > nextEv && tab === 'room') { fireEvent(); nextEv = now + (tv ? 9000 : 20000 + Math.random() * 15000); }
  const dt = Math.min(0.05, (now - (lastNow || now)) / 1000); lastNow = now;
  for (const id in CH) {
    const c = CH[id], u = c.userData; if (!c.visible) continue; const t = u.target;
    if (!u.p) u.ph.userData.spin.rotation.z += dt * 4;
    if (t) {
      tmp.subVectors(t, c.position); tmp.y = 0; const d = tmp.length(), step = (u.p ? u.p.walkSpeed : 1.2) * CS * dt;
      if (d <= step) { c.position.x = t.x; c.position.z = t.z; u.target = null; if (u.mode === 'walk') { u.mode = 'idle'; anim(c, 'idle'); } nextStep(c); }
      else { u.want = Math.atan2(tmp.x, tmp.z); c.position.addScaledVector(tmp.normalize(), step); }
    } else if (!u.sleep && place === 'lobby' && u.mode === 'idle' && !u.queue.length && !u.pending) {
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
  const H = id => (CH[id].userData.p ? CH[id].userData.p.height : 1.45) * CS;
  for (const id in CH) {
    const c = CH[id], tg = tags[id];
    const showTag = c.visible && !tv && (focusId === id || meeting);
    if (!showTag) tg.style.display = 'none'; else { const [x, y] = proj(c, H(id) + 0.35); tg.style.display = ''; tg.style.left = x + 'px'; tg.style.top = y + 'px'; }
    if (zz[id]) { const [a, b] = proj(c, 1.0); zz[id].style.left = a + 30 + 'px'; zz[id].style.top = b + 'px'; }
    if (bangs[id]) { const [a, b] = proj(c, H(id) + 0.35); bangs[id].style.left = a + 'px'; bangs[id].style.top = b + 'px'; bangs[id].style.display = c.visible && !tv ? '' : 'none'; }
  }
  if (bubble) { const [x, y] = proj(CH[bubble.id], H(bubble.id) + 0.3); bubble.el.style.left = Math.min(innerWidth - 104, Math.max(104, x)) + 'px'; bubble.el.style.top = Math.max(150, y) + 'px'; }
  for (const e of meet.els) { const [x, y] = proj(CH[e.id], H(e.id) + 0.55); e.el.style.left = Math.min(innerWidth - 90, Math.max(90, x)) + 'px'; e.el.style.top = y + 'px'; }
  for (const v of meet.votes) { const [x, y] = proj(CH[v.id], 0.05); v.el.style.left = x + 'px'; v.el.style.top = (y + 46) + 'px'; }
});

// ================= 生徒の仕事（v1.4：備品・買い物・ルール・勉強・料理・ニュース・お出かけ）=================
var GO_SVG = '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
var EXP_CATS = ['すべて', 'コンビニ', '食費', '飲み', '交通', '日用品', 'サブスク', 'ゲーム', '服・美容', 'その他'];
function LF() { return Sync.st && Sync.st.life || null; }
function needLife() {
  if (!Sync.conf) return '<div class="infob">設定の CONNECT でGASにつなぐと使えます。</div>';
  if (!LF()) return '<div class="infob">GASを v1.4 に更新すると使えます（読み込み直しても出ないときは、GASの「新しいデプロイ」を確認してください）。</div>';
  return '';
}
async function lifeDo(params, msg, reopen) {
  const j = await Sync.act(params); if (!j) return null;
  if (msg) toast(msg); await Sync.pull(true); reopen && reopen(); return j;
}
function lifeEmpty(t) { return `<div class="row r">${t}</div>`; }
function delBtn(attr, id) { return `<button class="xbtn" ${attr}="${esc(id)}" aria-label="削除">×</button>`; }

// ---------- 備品（リオ・イブキ） ----------
var supEdit = null;
function openSupply() {
  const n = needLife(); if (n) return openSheet('SUPPLY', 'リオ・イブキの備品', n);
  const L = LF(), e = supEdit && L.stock.find(x => x.id === supEdit) || null;
  openSheet('SUPPLY', 'リオ・イブキの備品', `
    <div class="sec"><span class="lbl">${e ? 'EDIT ・ 編集' : 'ADD ・ 登録'}</span><span class="lbl" style="letter-spacing:.1em">今の量 ÷ 1日の消費量</span></div>
    <div class="grp" style="padding:10px 14px">
      <div class="inp" style="margin-top:0"><input id="spN" placeholder="品名（例：洗剤）" value="${esc(e ? e.n : '')}"></div>
      <div class="inp"><input id="spQ" inputmode="decimal" placeholder="今の量" value="${e ? e.now : ''}"><input id="spU" placeholder="単位（個・ml）" value="${esc(e ? e.u : '')}"></div>
      <div class="inp"><input id="spUse" inputmode="decimal" placeholder="1日に使う量" value="${e ? e.use : ''}"><button class="go" id="spGo">${GO_SVG}</button></div>
      <div class="note" style="margin:8px 2px 0">例：ティッシュ 5箱・1日0.2箱（5日で1箱）。残り7日で買い物リストへ、3日でLINEでお知らせします。${e ? ' <a id="spCancel">編集をやめる</a>' : ''}</div>
    </div>
    <div class="sec"><span class="lbl">STOCK ・ ${L.stock.length}品</span></div>
    <div class="grp">${L.stock.length ? L.stock.map(r => { const d = r.left == null ? null : r.left, w = d != null && d <= (r.warn || 7);
      return `<div class="row" style="flex-wrap:wrap"><div class="grow"><b>${esc(r.n)}</b><div class="r">今 ${r.now}${esc(r.u)} ・ 1日 ${r.use}${esc(r.u)}</div><div class="bar"><i class="${w ? 'w' : ''}" style="width:${d == null ? 100 : Math.min(100, d / 30 * 100)}%"></i></div></div>
        <span class="pill ${w ? 'w' : ''}">${d == null ? '—' : 'あと' + d + '日'}</span>
        <div class="minirow"><button class="btn" data-rf="${esc(r.id)}">補充</button><button class="btn" data-ed="${esc(r.id)}">編集</button>${delBtn('data-del', r.id)}</div>
        <div class="inp rf" data-rfb="${esc(r.id)}" style="display:none;width:100%"><input inputmode="decimal" placeholder="足す量（${esc(r.u)}）"><button class="go">${GO_SVG}</button></div></div>`; }).join('') : lifeEmpty('まだ登録がありません')}</div>`, b => {
    $('#spGo').onclick = () => { const q = { a: 'stock', id: e ? e.id : '', n: $('#spN').value.trim(), q: $('#spQ').value, u: $('#spU').value.trim() || '個', use: $('#spUse').value };
      if (!q.n || q.q === '') return toast('品名と今の量を入れてください'); supEdit = null; lifeDo(q, 'リオ：登録したわ', openSupply); };
    $('#spCancel') && ($('#spCancel').onclick = () => { supEdit = null; openSupply(); });
    b.querySelectorAll('[data-rf]').forEach(x => x.onclick = () => { const f = b.querySelector(`[data-rfb="${x.dataset.rf}"]`); f.style.display = f.style.display === 'none' ? 'flex' : 'none'; f.querySelector('input').focus(); });
    b.querySelectorAll('[data-rfb]').forEach(f => f.querySelector('.go').onclick = () => { const v = f.querySelector('input').value; if (!v) return; lifeDo({ a: 'refill', id: f.dataset.rfb, add: v }, 'イブキ：ほじゅうしたよ！', openSupply); });
    b.querySelectorAll('[data-ed]').forEach(x => x.onclick = () => { supEdit = x.dataset.ed; openSupply(); });
    b.querySelectorAll('[data-del]').forEach(x => x.onclick = () => lifeDo({ a: 'delstock', id: x.dataset.del }, '削除しました', openSupply));
  }, { tall: true });
}

// ---------- 買い物（ヒフミ） ----------
function openBuy() {
  const n = needLife(); if (n) return openSheet('SHOPPING', 'ヒフミの買い物リスト', n);
  const L = LF();
  openSheet('SHOPPING', 'ヒフミの買い物リスト', `
    <div class="inp" style="margin-top:0"><input id="byN" placeholder="買うもの"><button class="go" id="byGo">${GO_SVG}</button></div>
    <div class="sec"><span class="lbl">LIST ・ ${L.buy.length}件</span><span class="lbl" style="letter-spacing:.1em">備品・料理から自動で入ります</span></div>
    <div class="grp">${L.buy.length ? L.buy.map(x => `<div class="row"><div class="grow"><b>${esc(x.n)}</b><div class="r">${esc(x.src)} ・ ${esc(x.t.slice(5))}</div></div><button class="btn" data-bt="${esc(x.id)}">買った</button></div>`).join('') : lifeEmpty('買うものはありません')}</div>`, b => {
    $('#byGo').onclick = () => { const v = $('#byN').value.trim(); if (v) lifeDo({ a: 'buy', n: v }, 'ヒフミ：メモしました！', openBuy); };
    b.querySelectorAll('[data-bt]').forEach(x => x.onclick = () => lifeDo({ a: 'bought', id: x.dataset.bt }, 'ヒフミ：おつかれさまです！', openBuy));
  }, { tall: true });
}

// ---------- ルール監視（キサキ・アコ） ----------
var ruleK = 'money';
function ruleRow(r) {
  const pill = r.ok === true ? '<span class="pill a">守れている</span>' : r.ok === false ? '<span class="pill w">違反</span>' : '<span class="pill">未判定</span>';
  const kind = r.k === 'money' ? `${esc(r.c)} ・ ${esc(r.note)}` : r.k === 'time' ? esc(r.note) : '毎日チェック';
  return `<div class="row" style="flex-wrap:wrap"><div class="grow"><b>${esc(r.n)}</b><div class="r">${kind} ・ ${esc(r.now)}${r.rate != null ? ` ・ 1週間 ${r.rate}%` : ''}</div></div>${pill}${delBtn('data-dr', r.id)}
    ${r.k === 'check' ? `<div class="minirow" style="width:100%"><button class="btn ${r.ok === true ? 'p' : ''}" data-ck="${esc(r.id)}" data-v="1">できた</button><button class="btn ${r.ok === false ? 'p' : ''}" data-ck="${esc(r.id)}" data-v="0">できなかった</button></div>` : ''}</div>`;
}
function openRules() {
  const n = needLife(); if (n) return openSheet('RULES', 'キサキ・アコの規則', n);
  const L = LF(), bad = L.rules.filter(r => r.ok === false).length;
  openSheet('RULES', 'キサキ・アコの規則', `
    <div class="infob">${av('kisaki', 18)} ${L.rules.length ? (bad ? `違反が<b>${bad}件</b>ある。改めるように。` : '今のところ、規則は守られておる。') : '先生、まずは守る規則を定めよ。'}</div>
    <div class="sec"><span class="lbl">ADD ・ 規則を定める</span></div>
    <div class="grp" style="padding:10px 14px">
      <div class="seg" id="rkSeg">${[['money', 'お金の上限'], ['time', '就寝時刻'], ['check', '毎日チェック']].map(([k, t]) => `<button data-k="${k}" class="${ruleK === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="inp"><input id="rlN" placeholder="${ruleK === 'money' ? '例：コンビニは週3,000円まで' : ruleK === 'time' ? '例：24時までに寝る' : '例：筋トレ10分'}"></div>
      ${ruleK === 'money' ? `<div class="inp"><select id="rlC">${EXP_CATS.map(c => `<option>${c}</option>`).join('')}</select><select id="rlP" style="max-width:70px"><option value="d">1日</option><option value="w" selected>1週</option><option value="m">1か月</option></select><input id="rlL" inputmode="numeric" placeholder="上限円" style="max-width:90px"></div>` : ''}
      ${ruleK === 'time' ? `<div class="inp"><span class="r" style="white-space:nowrap">この時刻までに寝る</span><input id="rlT" type="time" value="00:00"></div><div class="note" style="margin:8px 2px 0">夜の充電・おやすみ電話のショートカットで判定します。</div>` : ''}
      <div class="btns" style="margin-top:10px"><button class="btn p" id="rlGo">定める</button></div>
    </div>
    <div class="sec"><span class="lbl">RULES ・ ${L.rules.length}件</span><span class="lbl" style="letter-spacing:.1em">月曜にアコが週報</span></div>
    <div class="grp">${L.rules.length ? L.rules.map(ruleRow).join('') : lifeEmpty('規則はまだありません')}</div>`, b => {
    b.querySelectorAll('#rkSeg button').forEach(x => x.onclick = () => { ruleK = x.dataset.k; openRules(); });
    $('#rlGo').onclick = () => { const q = { a: 'rule', k: ruleK, n: $('#rlN').value.trim() };
      if (ruleK === 'money') Object.assign(q, { c: $('#rlC').value, per: $('#rlP').value, lim: $('#rlL').value });
      if (ruleK === 'time') q.at = $('#rlT').value || '00:00';
      if (!q.n) return toast('規則の名前を入れてください'); if (ruleK === 'money' && !q.lim) return toast('上限の金額を入れてください');
      lifeDo(q, 'アコ：記録しました', openRules); };
    b.querySelectorAll('[data-ck]').forEach(x => x.onclick = () => lifeDo({ a: 'rulechk', id: x.dataset.ck, ok: x.dataset.v === '1' }, x.dataset.v === '1' ? 'キサキ：うむ、よくやった' : 'アコ：記録しました。明日は守りましょう', openRules));
    b.querySelectorAll('[data-dr]').forEach(x => x.onclick = () => lifeDo({ a: 'delrule', id: x.dataset.dr }, '削除しました', openRules));
  }, { tall: true });
}

// ---------- 勉強（キキョウ・ケイ） ----------
var study = { deck: null, cards: [], i: 0, show: false, mode: 'flip', done: 0, ok: 0 };
function openStudy(mode) {
  if (mode) study.mode = mode;
  const n = needLife(); if (n) return openSheet('STUDY', 'キキョウ・ケイの勉強', n);
  const S0 = LF().study;
  openSheet('STUDY', 'キキョウ・ケイの勉強', `
    <div class="infob">${av(study.mode === 'quiz' ? 'kei' : 'kikyou', 18)} ${S0.due ? (study.mode === 'quiz' ? `今日の出題は<b>${S0.due}問</b>です。始めますか、先生。` : `今日の復習、<b>${S0.due}枚</b>。……やるなら付き合う。`) : '今日の復習は終わってる。新しいカードを足す？'}</div>
    <div class="seg" style="margin-top:12px" id="stSeg"><button data-m="flip" class="${study.mode === 'flip' ? 'on' : ''}">カード（キキョウ）</button><button data-m="quiz" class="${study.mode === 'quiz' ? 'on' : ''}">4択（ケイ）</button></div>
    <div class="sec"><span class="lbl">DECKS ・ 単語帳</span></div>
    <div class="grp">${S0.decks.length ? S0.decks.map(d => `<div class="row"><div class="grow"><b>${esc(d.n)}</b><div class="r">全${d.total}枚 ・ 今日 ${d.due}枚</div></div><button class="btn ${d.due ? 'p' : ''}" data-go="${esc(d.id)}">${d.due ? '始める' : '全部やる'}</button><button class="btn" data-dk="${esc(d.id)}">カード</button></div>`).join('') : lifeEmpty('単語帳がありません')}</div>
    <div class="inp"><input id="dkN" placeholder="新しい単語帳の名前"><button class="go" id="dkGo">${GO_SVG}</button></div>`, b => {
    b.querySelectorAll('#stSeg button').forEach(x => x.onclick = () => openStudy(x.dataset.m));
    $('#dkGo').onclick = () => { const v = $('#dkN').value.trim(); if (v) lifeDo({ a: 'deck', n: v }, 'キキョウ：作った', () => openStudy()); };
    b.querySelectorAll('[data-go]').forEach(x => x.onclick = () => startReview(x.dataset.go));
    b.querySelectorAll('[data-dk]').forEach(x => x.onclick = () => openDeck(x.dataset.dk));
  }, { tall: true });
}
async function openDeck(id) {
  const d = LF().study.decks.find(x => x.id === id); if (!d) return openStudy();
  const j = await Sync.act({ a: 'cards', d: id }); const cards = j ? j.cards : [];
  openSheet('DECK', d.n, `
    <div class="sec"><span class="lbl">ADD ・ まとめて追加</span><span class="lbl" style="letter-spacing:.1em">1行1枚「問題,答え」</span></div>
    <textarea id="cdT" class="ta" rows="4" placeholder="apple,りんご&#10;民法の成年年齢,18歳"></textarea>
    <div class="btns" style="margin-top:8px"><button class="btn p" id="cdGo">追加</button></div>
    <div class="sec"><span class="lbl">AI ・ 文章からカードを作る</span><span class="lbl" style="letter-spacing:.1em">最大20枚</span></div>
    <textarea id="aiT" class="ta" rows="4" placeholder="教科書やメモの文章を貼り付け"></textarea>
    <div class="btns" style="margin-top:8px"><button class="btn" id="aiGo">ケイに作ってもらう</button></div>
    <div class="sec"><span class="lbl">CARDS ・ ${cards.length}枚</span></div>
    <div class="grp">${cards.length ? cards.slice(-60).reverse().map(c => `<div class="row"><div class="grow"><b>${esc(c.q)}</b><div class="r">${esc(c.a)} ・ Lv${c.lv} ・ 次 ${esc(c.nx.slice(5))}</div></div>${delBtn('data-dc', c.id)}</div>`).join('') : lifeEmpty('カードがありません')}</div>
    <div class="btns" style="margin-top:14px"><button class="btn" id="dkBack">‹ 単語帳へ</button><button class="btn" id="dkDel" style="margin-left:auto;color:var(--hot)">この単語帳を消す</button></div>`, b => {
    $('#cdGo').onclick = async () => { const v = $('#cdT').value.trim(); if (!v) return; const r = await lifeDo({ a: 'cardadd', d: id, lines: v }); if (r) { toast(`キキョウ：${r.n}枚、足した`); openDeck(id); } };
    $('#aiGo').onclick = async () => { const v = $('#aiT').value.trim(); if (!v) return; $('#aiGo').textContent = '作成中…'; const r = await lifeDo({ a: 'cardai', d: id, text: v }); if (r) { toast(`ケイ：${r.n}枚、作成しました`); openDeck(id); } else $('#aiGo').textContent = 'ケイに作ってもらう'; };
    b.querySelectorAll('[data-dc]').forEach(x => x.onclick = () => lifeDo({ a: 'delcard', id: x.dataset.dc }, '削除しました', () => openDeck(id)));
    $('#dkBack').onclick = () => openStudy();
    $('#dkDel').onclick = () => { if ($('#dkDel').dataset.sure) lifeDo({ a: 'deldeck', id }, '単語帳を消しました', () => openStudy()); else { $('#dkDel').dataset.sure = 1; $('#dkDel').textContent = 'もう一度押すと消えます'; } };
  }, { tall: true });
}
async function startReview(deckId) {
  const j = await Sync.act({ a: 'cards', d: deckId }); if (!j) return;
  const t = ymdNow(); let cs = j.cards.filter(c => c.nx <= t); if (!cs.length) cs = j.cards.slice();
  if (!cs.length) return toast('カードがありません');
  cs.sort(() => Math.random() - .5);
  Object.assign(study, { deck: deckId, all: j.cards, cards: cs.slice(0, 30), i: 0, show: false, done: 0, ok: 0 });
  drawReview();
}
function quizChoices(c) {
  const others = [...new Set(study.all.filter(x => x.id !== c.id && x.a !== c.a).map(x => x.a))].sort(() => Math.random() - .5).slice(0, 3);
  return others.length < 3 ? null : [c.a, ...others].sort(() => Math.random() - .5);
}
function drawReview() {
  const c = study.cards[study.i], who = study.mode === 'quiz' ? 'kei' : 'kikyou';
  if (!c) return openSheet('RESULT', '今日の結果', `<div class="flash"><div class="fq en">${study.ok} / ${study.done}</div><div class="fa">${av(who, 22)} ${study.mode === 'quiz' ? (study.ok === study.done ? '全問正解です。さすがですね、先生。' : '間違えたものは、明日また出題します。') : (study.ok === study.done ? '……全部覚えてた。やるじゃん。' : '覚えてなかったのは、明日また出す。')}</div></div><div class="btns"><button class="btn p" id="rvEnd">単語帳へ</button></div>`, () => { $('#rvEnd').onclick = () => { Sync.pull(true).then(() => openStudy()); }; }, { tall: true });
  const ch = study.mode === 'quiz' ? quizChoices(c) : null;
  openSheet(study.mode === 'quiz' ? 'QUIZ' : 'REVIEW', `${study.i + 1} / ${study.cards.length}`, `
    <div class="flash"><div class="fk">${av(who, 18)} ${who === 'kei' ? 'ケイの出題' : 'キキョウの復習'}</div><div class="fq">${esc(c.q)}</div>
      ${ch ? `<div class="choices">${ch.map((a, i) => `<button class="btn" data-ch="${i}">${esc(a)}</button>`).join('')}</div>` : study.show ? `<div class="fa">${esc(c.a)}</div>` : '<button class="btn p" id="rvShow" style="margin-top:18px">答えを見る</button>'}</div>
    ${!ch && study.show ? '<div class="btns"><button class="btn" id="rvNg">まだ</button><button class="btn p" id="rvOk">覚えてた</button></div>' : ''}`, b => {
    const ans = ok => { study.done++; if (ok) study.ok++; Sync.act({ a: 'review', id: c.id, ok }); study.i++; study.show = false; setTimeout(drawReview, ch ? 650 : 0); };
    $('#rvShow') && ($('#rvShow').onclick = () => { study.show = true; drawReview(); });
    $('#rvOk') && ($('#rvOk').onclick = () => ans(true)); $('#rvNg') && ($('#rvNg').onclick = () => ans(false));
    b.querySelectorAll('[data-ch]').forEach(x => x.onclick = () => { const ok = ch[+x.dataset.ch] === c.a; b.querySelectorAll('[data-ch]').forEach(y => { if (ch[+y.dataset.ch] === c.a) y.classList.add('p'); y.disabled = true; }); if (!ok) x.classList.add('ng'); ans(ok); });
  }, { tall: true });
}

// ---------- 料理（ミヨ・ニコ） ----------
var kitTab = 'fridge', rcpRes = null;
function openKitchen(tabName) {
  if (tabName) kitTab = tabName;
  const n = needLife(); if (n) return openSheet('KITCHEN', 'ミヨ・ニコの台所', n);
  const L = LF(), D = L.dish, want = D.filter(x => x.k === 'want'), fav = D.filter(x => x.k === 'fav'), log = D.filter(x => x.k === 'log').slice().reverse();
  const dishRow = x => `<div class="row">${x.img ? `<i class="thumb" style="background-image:url('${esc(x.img)}')"></i>` : ''}<div class="grow"><b>${esc(x.n)}</b><div class="r">${esc(x.t.slice(5, 10))}${x.url ? ` ・ <a href="${esc(x.url)}" target="_blank" rel="noopener">レシピ</a>` : ''}</div></div>${x.k === 'want' ? `<button class="btn" data-made="${esc(x.id)}">作った</button>` : ''}${delBtn('data-dd', x.id)}</div>`;
  const body = kitTab === 'fridge' ? `
      <div class="inp" style="margin-top:0"><input id="frN" placeholder="食材（例：鶏もも）"></div><div class="inp"><span class="r" style="white-space:nowrap">期限</span><input id="frL" type="date"><button class="go" id="frGo">${GO_SVG}</button></div>
      <div class="sec"><span class="lbl">FRIDGE ・ ${L.fridge.length}品</span><span class="lbl" style="letter-spacing:.1em">タップで献立を探す</span></div>
      <div class="grp">${L.fridge.length ? L.fridge.map(f => `<div class="row"><button class="grow" style="text-align:left" data-rw="${esc(f.n)}"><b>${esc(f.n)}</b><div class="r">${f.lim ? '期限 ' + esc(f.lim.slice(5)) : '期限なし'}</div></button>${f.left != null ? `<span class="pill ${f.left <= 1 ? 'w' : ''}">${f.left < 0 ? '切れ' : f.left === 0 ? '今日' : 'あと' + f.left + '日'}</span>` : ''}${delBtn('data-df', f.id)}</div>`).join('') : lifeEmpty('冷蔵庫は空です')}</div>`
    : kitTab === 'menu' ? `
      <div class="inp" style="margin-top:0"><input id="rcW" placeholder="食材や料理（例：キャベツ、豚肉、スープ）" value="${esc(rcpRes ? rcpRes.w : '')}"><button class="go" id="rcGo">${GO_SVG}</button></div>
      ${rcpRes ? (rcpRes.items.length ? `<div class="sec"><span class="lbl">RECIPES ・ ${esc(rcpRes.cat)}</span><span class="lbl" style="letter-spacing:.1em">楽天レシピの人気順</span></div>${rcpRes.items.map((x, i) => `<div class="c rc"><i class="thumb big" style="background-image:url('${esc(x.img)}')"></i><span class="g"><div class="m">${esc(x.n)}</div><div class="s">${esc([x.time, x.cost].filter(Boolean).join(' ・ '))}</div><div class="s">${esc((x.mat || []).join('、'))}</div><div class="minirow"><a class="btn" href="${esc(x.url)}" target="_blank" rel="noopener">見る</a><button class="btn" data-sv="want" data-i="${i}">作りたい</button><button class="btn" data-sv="log" data-i="${i}">作った</button><button class="btn" data-sv="fav" data-i="${i}">♡</button></div></span></div>`).join('')}` : `<div class="infob">${av('nico', 18)} 「${esc(rcpRes.w)}」のレシピは見つからなかったわ。食材名を短くしてみて。</div>`) : `<div class="infob">${av('nico', 18)} 何を使う？ 冷蔵庫の食材をタップしても探せるわよ。</div>`}`
    : `<div class="sec"><span class="lbl">WANT ・ 作りたい</span></div><div class="grp">${want.length ? want.map(dishRow).join('') : lifeEmpty('なし')}</div>
       <div class="sec"><span class="lbl">FAVORITE ・ お気に入り</span></div><div class="grp">${fav.length ? fav.map(dishRow).join('') : lifeEmpty('なし')}</div>
       <div class="sec"><span class="lbl">LOG ・ 作った記録 ${log.length}</span></div><div class="grp">${log.length ? log.slice(0, 20).map(dishRow).join('') : lifeEmpty('まだありません')}</div>
       <div class="inp"><input id="dsN" placeholder="作ってみたい料理をメモ（本のレシピなど）"><button class="go" id="dsGo">${GO_SVG}</button></div>`;
  openSheet('KITCHEN', 'ミヨ・ニコの台所', `<div class="seg" id="kSeg" style="margin-bottom:12px">${[['fridge', '冷蔵庫'], ['menu', '献立'], ['book', '記録']].map(([k, t]) => `<button data-k="${k}" class="${kitTab === k ? 'on' : ''}">${t}</button>`).join('')}</div>${body}`, b => {
    b.querySelectorAll('#kSeg button').forEach(x => x.onclick = () => openKitchen(x.dataset.k));
    $('#frGo') && ($('#frGo').onclick = () => { const v = $('#frN').value.trim(); if (v) lifeDo({ a: 'fridge', n: v, lim: $('#frL').value }, 'ニコ：入れといたわ', () => openKitchen()); });
    b.querySelectorAll('[data-df]').forEach(x => x.onclick = () => lifeDo({ a: 'delfridge', id: x.dataset.df }, '使い切りました', () => openKitchen()));
    b.querySelectorAll('[data-rw]').forEach(x => x.onclick = () => searchRcp(x.dataset.rw));
    $('#rcGo') && ($('#rcGo').onclick = () => searchRcp($('#rcW').value.trim()));
    b.querySelectorAll('[data-sv]').forEach(x => x.onclick = () => { const r = rcpRes.items[+x.dataset.i]; lifeDo({ a: 'dish', k: x.dataset.sv, n: r.n, url: r.url, img: r.img }, x.dataset.sv === 'log' ? 'ミヨ：……記録した。えらい' : x.dataset.sv === 'fav' ? 'ミヨ：お気に入りに入れた' : 'ニコ：作りたいリストに入れたわ', null); });
    b.querySelectorAll('[data-made]').forEach(x => x.onclick = () => { const d = D.find(y => y.id === x.dataset.made); lifeDo({ a: 'dish', k: 'log', n: d.n, url: d.url, img: d.img }, 'ミヨ：……記録した。えらい', () => openKitchen()); });
    b.querySelectorAll('[data-dd]').forEach(x => x.onclick = () => lifeDo({ a: 'deldish', id: x.dataset.dd }, '削除しました', () => openKitchen()));
    $('#dsGo') && ($('#dsGo').onclick = () => { const v = $('#dsN').value.trim(); if (v) lifeDo({ a: 'dish', k: 'want', n: v }, 'ミヨ：メモした', () => openKitchen()); });
  }, { tall: true });
}
async function searchRcp(w) {
  if (!w) return; toast('ニコ：探してくるわね');
  const j = await Sync.act({ a: 'rcp2', w }); if (!j) return;
  rcpRes = { w, cat: j.cat || w, items: j.items || [] }; openKitchen('menu');
}

// ---------- 趣味ニュース（イロハ） ----------
function openNews() {
  const n = needLife(); if (n) return openSheet('NEWS', 'イロハの趣味ニュース', n);
  const N = LF().news, today = ymdNow(), G = {};
  (N.items || []).forEach(x => (G[x.g] = G[x.g] || []).push(x));
  openSheet('NEWS', 'イロハの趣味ニュース', `
    <div class="infob">${av('iroha', 18)} ${N.items.length ? (N.d === today ? 'ふぁ……今朝のぶん、まとめといたよ〜。' : `これ、${esc(N.d.slice(5))}のぶんね〜。`) : 'まだ集めてないよ〜。明日の朝7時に集めとく〜。'}</div>
    ${Object.keys(G).map(g => `<div class="sec"><span class="lbl">${esc(g)}</span></div>${G[g].map(x => `<a class="c" href="${esc(x.u)}" target="_blank" rel="noopener" style="--th:${SM.iroha.th}"><span class="g"><div class="m">${esc(x.t)}</div><div class="s">${esc(x.s)}</div></span></a>`).join('')}`).join('')}
    <div class="btns" style="margin-top:10px"><button class="btn" id="nwNow">今すぐ集める</button><span class="r" style="align-self:center;font-size:10.5px">1時間に1回まで・1回 数円</span></div>
    <div class="sec"><span class="lbl">KEYWORDS ・ 集めるジャンル</span></div>
    <textarea id="nwKw" class="ta" rows="3">${esc(N.kw || '')}</textarea>
    <div class="btns" style="margin-top:8px"><button class="btn p" id="nwSave">保存</button></div>`, () => {
    $('#nwNow').onclick = async () => { $('#nwNow').textContent = '集めています…'; const j = await Sync.act({ a: 'news' }); if (j && j.wait) toast('イロハ：さっき集めたばっかだよ〜'); else if (j && !j.ok) toast('イロハ：うまく集められなかった〜'); await Sync.pull(true); openNews(); };
    $('#nwSave').onclick = () => lifeDo({ a: 'newskw', kw: $('#nwKw').value.trim() }, 'イロハ：りょ〜かい', openNews);
  }, { tall: true });
}

// ---------- お出かけ（ヒカリ・ノゾミ） ----------
function openOut() {
  const n = needLife(); if (n) return openSheet('TRANSIT', 'ヒカリ・ノゾミのお出かけ', n);
  const O = LF().out, w = Sync.wx, st = Sync.st, t = new Date(Date.now() + 864e5);
  const tm = `${t.getFullYear()}/${String(t.getMonth() + 1).padStart(2, '0')}/${String(t.getDate()).padStart(2, '0')}`;
  const tp = (st.plans || []).filter(p => p.t.startsWith(tm)), todo = O.spots.filter(s => s.st !== '済'), done = O.spots.filter(s => s.st === '済');
  openSheet('TRANSIT', 'ヒカリ・ノゾミのお出かけ', `
    <div class="sec"><span class="lbl">DELAY ・ いつもの路線</span><span class="lbl" style="letter-spacing:.1em">${O.ok ? '10分ごとに確認' : '遅延情報を取れませんでした'}</span></div>
    <div class="grp">${O.lines.length ? O.lines.map(l => `<div class="row"><div class="grow"><b>${esc(l)}</b></div><span class="pill ${O.hit.includes(l) ? 'w' : 'a'}">${O.hit.includes(l) ? '遅延あり' : O.ok ? '平常' : '—'}</span></div>`).join('') : lifeEmpty('路線を登録すると、ヒカリが見張ります')}</div>
    <textarea id="lnT" class="ta" rows="2" placeholder="路線名を1行ずつ（例：大阪環状線、御堂筋線）">${esc(O.lines.join('\n'))}</textarea>
    <div class="btns" style="margin-top:8px"><button class="btn" id="lnGo">路線を保存</button></div>
    <div class="sec"><span class="lbl">TOMORROW ・ 明日</span></div>
    <div class="infob">${av('hikari', 18)} ${tp.length ? tp.map(p => `<b>${p.t.slice(11, 16) === '09:00' ? '' : p.t.slice(11, 16) + ' '}${esc(p.n)}</b>`).join('、') : '明日の予定はありません。'}${w && w.tmr ? `　天気は${WMO(w.tmr.code)}・最高${w.tmr.max}°・雨${w.tmr.rain}%。` : ''}<br><span class="r" style="font-size:11px">予定がある日は、前の晩21時にLINEでご案内します。</span></div>
    <div class="sec"><span class="lbl">WISH ・ 行きたい場所 ${todo.length}</span><span class="lbl" style="letter-spacing:.1em">休みの前の晩にノゾミが提案</span></div>
    <div class="grp">${todo.length ? todo.map(s => `<div class="row"><div class="grow"><b>${esc(s.n)}</b>${s.memo ? `<div class="r">${esc(s.memo)}</div>` : ''}</div><button class="btn" data-sd="${esc(s.id)}">行った</button>${delBtn('data-sx', s.id)}</div>`).join('') : lifeEmpty('行きたい場所はまだありません')}</div>
    <div class="inp"><input id="spN2" placeholder="場所（例：海遊館）"><input id="spM" placeholder="メモ" style="max-width:110px"><button class="go" id="spGo2">${GO_SVG}</button></div>
    ${done.length ? `<div class="sec"><span class="lbl">DONE ・ 行った ${done.length}</span></div><div class="grp">${done.slice(-10).reverse().map(s => `<div class="row"><div class="grow r">${esc(s.n)}</div>${delBtn('data-sx', s.id)}</div>`).join('')}</div>` : ''}`, b => {
    $('#lnGo').onclick = () => lifeDo({ a: 'lines', lines: $('#lnT').value }, 'ヒカリ：路線を登録しました', openOut);
    $('#spGo2').onclick = () => { const v = $('#spN2').value.trim(); if (v) lifeDo({ a: 'spot', n: v, memo: $('#spM').value.trim() }, 'ノゾミ：いいじゃん、行こ行こ！', openOut); };
    b.querySelectorAll('[data-sd]').forEach(x => x.onclick = () => lifeDo({ a: 'spotdone', id: x.dataset.sd }, 'ノゾミ：楽しかったね！', openOut));
    b.querySelectorAll('[data-sx]').forEach(x => x.onclick = () => lifeDo({ a: 'delspot', id: x.dataset.sx }, '削除しました', openOut));
  }, { tall: true });
}

// ---------- 報告・ボード（実データ） ----------
function lifeBoard(set) {
  const L = LF(); if (!L) return;
  const low = L.stock.filter(r => r.left != null && r.left <= (r.warn || 7));
  set('rio', L.stock.length ? { m: low.length ? `${low[0].n} あと${low[0].left}日` : '備品は足りています', s: L.stock.slice(0, 3).map(r => `${r.n} ${r.left == null ? '—' : 'あと' + r.left + '日'}`).join(' ・ '), hot: !!low.length } : { m: '備品 0品', s: '残り日数を数えたい物を登録してください' });
  const bad = L.rules.filter(r => r.ok === false);
  set('kisaki', L.rules.length ? { m: bad.length ? `違反 ${bad.length}件` : '規則は守られています', s: (bad.length ? bad : L.rules).slice(0, 2).map(r => `${r.n}（${r.now}）`).join(' ・ '), hot: !!bad.length } : { m: '規則 0件', s: '守りたいルールを定めると見張ります' });
  set('kikyou', { m: `今日の復習 ${L.study.due}枚`, s: L.study.decks.length ? L.study.decks.slice(0, 3).map(d => `${d.n} ${d.total}枚`).join(' ・ ') : '単語帳を作ると始められます', hot: L.study.due > 0 });
  const soon = L.fridge.filter(f => f.left != null && f.left <= 1), want = L.dish.filter(d => d.k === 'want');
  set('miyo', { m: soon.length ? `${soon.map(f => f.n).slice(0, 2).join('・')}の期限が近い` : want.length ? `作りたい：${want[want.length - 1].n}` : `冷蔵庫 ${L.fridge.length}品`, s: `作った記録 ${L.dish.filter(d => d.k === 'log').length}回 ・ 作りたい ${want.length}品`, hot: !!soon.length });
  set('hikari', { m: L.out.hit.length ? `${L.out.hit[0]} 遅延あり` : L.out.lines.length ? 'いつもの路線 遅延なし' : '路線 未登録', s: `行きたい場所 ${L.out.spots.filter(s => s.st !== '済').length}件`, hot: !!L.out.hit.length });
  const today = ymdNow();
  set('iroha', L.news.items.length ? { m: L.news.d === today ? `新着 ${L.news.items.length}件` : `${L.news.d.slice(5)} の ${L.news.items.length}件`, s: L.news.items[0].t } : { m: 'ニュースはまだありません', s: '毎朝7時に集めます' });
  set('hifumi', { m: `買い物リスト ${L.buy.length}件`, s: L.buy.slice(0, 3).map(b => b.n).join(' ・ ') || '買うものはありません' });
}
function lifeEvt(id) {
  const L = LF(); if (!L) return null;
  if (id === 'rio' || id === 'ibuki') { const low = L.stock.filter(r => r.left != null && r.left <= (r.warn || 7)); if (low.length) return id === 'rio' ? `先生、<b>${esc(low[0].n)}</b>があと${low[0].left}日で切れるわ。` : `せんせー！<b>${esc(low[0].n)}</b>もうすぐなくなるよ！`; }
  if (id === 'kisaki' || id === 'ako') { const bad = L.rules.filter(r => r.ok === false); if (bad.length) return id === 'kisaki' ? `先生、規則「<b>${esc(bad[0].n)}</b>」に違反しておる。` : `「<b>${esc(bad[0].n)}</b>」、守れていませんね。記録しておきます。`; const ck = L.rules.filter(r => r.k === 'check' && r.ok == null); if (ck.length && sim.h >= 20) return `先生、今日の「<b>${esc(ck[0].n)}</b>」はどうでしたか？`; }
  if ((id === 'kikyou' || id === 'kei') && L.study.due) return id === 'kikyou' ? `今日の復習、<b>${L.study.due}枚</b>残ってる。` : `先生、本日の出題は<b>${L.study.due}問</b>です。`;
  if (id === 'nico' || id === 'miyo') { const soon = L.fridge.filter(f => f.left != null && f.left <= 1); if (soon.length) return id === 'nico' ? `<b>${esc(soon[0].n)}</b>、そろそろ使わないとダメよ？` : `……<b>${esc(soon[0].n)}</b>、期限が近い。`; }
  if ((id === 'hikari' || id === 'nozomi') && L.out.hit.length) return id === 'hikari' ? `先生、<b>${esc(L.out.hit[0])}</b>が遅れています。` : `先生！<b>${esc(L.out.hit[0])}</b>止まってるっぽいよ！`;
  if (id === 'iroha' && L.news.d === ymdNow() && L.news.items.length) return `ふぁ……今朝のニュース、<b>${L.news.items.length}件</b>あるよ〜。`;
  if (id === 'hifumi' && L.buy.length) return `先生、買い物リストが<b>${L.buy.length}件</b>あります！`;
  return null;
}
