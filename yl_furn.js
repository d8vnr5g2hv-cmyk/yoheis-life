// yl_furn.js — ロビー・自室の家具（形はすべてコードで作る）
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
// ---------- toon material kit ----------
const grad = new THREE.DataTexture(new Uint8Array([178, 178, 178, 255, 222, 222, 222, 255, 255, 255, 255, 255]), 3, 1);
grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
const mcache = {}, ocache = {};
const toon = (c, o = {}) => {
  const k = c + JSON.stringify(o);
  return mcache[k] ||= new THREE.MeshToonMaterial({ color: c, gradientMap: grad, ...o });
};
const oline = (c, t) => {
  const k = c + t;
  if (ocache[k]) return ocache[k];
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(0.55), side: THREE.BackSide });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${t.toFixed(4)};`); };
  return ocache[k] = m;
};
function mk(geo, c, o = {}) {
  const m = new THREE.Mesh(geo, toon(c, o.mat));
  if (o.line !== false) m.add(new THREE.Mesh(geo, oline(c, o.line || 0.012)));
  return m;
}
const at = (m, x, y, z, ry = 0) => { m.position.set(x, y, z); m.rotation.y = ry; return m; };
const rb = (w, h, d, r, c, o) => mk(new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2, h / 2, d / 2) * 0.999), c, o);
const cy = (rt, rbm, h, c, o) => mk(new THREE.CylinderGeometry(rt, rbm, h, 32), c, o);
const sp = (r, c, o) => mk(new THREE.SphereGeometry(r, 24, 16), c, o);

// blob shadow
const blobTex = (() => {
  const k = document.createElement('canvas'); k.width = k.height = 128; const g = k.getContext('2d');
  const r = g.createRadialGradient(64, 64, 8, 64, 64, 64); r.addColorStop(0, 'rgba(40,60,120,.55)'); r.addColorStop(1, 'rgba(40,60,120,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(k); return t;
})();
const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
function blob(parent, sx, sz, x = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), blobMat);
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.012, z); m.renderOrder = 1; parent.add(m); return m;
}
function canvasTex(w, h, draw) {
  const k = document.createElement('canvas'); k.width = w; k.height = h; draw(k.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// ---------- furniture ----------

function windowF() {
  const g = new THREE.Group();
  const sky = canvasTex(256, 256, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#7ec3ff'); gr.addColorStop(1, '#dff3ff'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,.9)';[[60, 90, 34], [95, 80, 26], [190, 150, 30], [215, 160, 22]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); });
  });
  g.userData.skyMat = new THREE.MeshBasicMaterial({ map: sky });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.6), g.userData.skyMat); glass.position.z = 0.02; g.add(glass);
  g.add(at(rb(2.4, 0.12, 0.12, 0.04, '#ffffff'), 0, 0.86, 0.05));
  g.add(at(rb(2.4, 0.12, 0.12, 0.04, '#ffffff'), 0, -0.86, 0.05));
  g.add(at(rb(0.12, 1.8, 0.12, 0.04, '#ffffff'), -1.14, 0, 0.05));
  g.add(at(rb(0.12, 1.8, 0.12, 0.04, '#ffffff'), 1.14, 0, 0.05));
  g.add(at(rb(0.06, 1.6, 0.06, 0.02, '#ffffff'), 0, 0, 0.05));
  g.add(at(rb(2.6, 0.1, 0.3, 0.04, '#ffffff'), 0, -0.95, 0.15));
  // curtains
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) g.add(at(cy(0.09, 0.12, 2.1, '#bfe4ff', { line: 0.008 }), s * (1.25 + i * 0.13), -0.05, 0.22));
  const rod = at(cy(0.03, 0.03, 3.6, '#e9eef8', { line: 0.006 }), 0, 1.02, 0.22); rod.rotation.z = Math.PI / 2; g.add(rod);
  return g;
}
function desk() {
  const g = new THREE.Group();
  g.add(at(rb(2.0, 0.1, 0.9, 0.04, '#f6f8fd'), 0, 0.76, 0));
  g.add(at(rb(0.08, 0.72, 0.82, 0.03, '#5b7fc9'), -0.92, 0.36, 0));
  const dr = at(rb(0.55, 0.66, 0.82, 0.04, '#e4eaf7'), 0.66, 0.34, 0); g.add(dr);
  for (let i = 0; i < 3; i++) g.add(at(rb(0.18, 0.035, 0.04, 0.015, '#5b7fc9', { line: false }), 0.66, 0.16 + i * 0.2, 0.43));
  // monitor (faces -z toward chair)
  const mon = new THREE.Group();
  mon.add(at(rb(0.95, 0.58, 0.05, 0.03, '#2b3550'), 0, 0.42, 0));
  const scr = canvasTex(256, 160, (c, w, h) => {
    c.fillStyle = '#e8f4ff'; c.fillRect(0, 0, w, h); c.fillStyle = '#2a6fd4'; c.fillRect(0, 0, w, 22);
    c.fillStyle = '#9fc6f2'; for (let i = 0; i < 5; i++) c.fillRect(14, 36 + i * 22, 120 + (i * 37) % 90, 10);
    c.fillStyle = '#ffd86b'; c.fillRect(180, 40, 60, 60);
  });
  const sm = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.51), new THREE.MeshBasicMaterial({ map: scr })); sm.position.set(0, 0.42, -0.027); sm.rotation.y = Math.PI; mon.add(sm);
  mon.add(at(cy(0.03, 0.03, 0.22, '#9aa6c4'), 0, 0.13, 0.04));
  mon.add(at(rb(0.32, 0.03, 0.2, 0.012, '#9aa6c4'), 0, 0.02, 0.02));
  g.add(at(mon, -0.1, 0.81, 0.18));
  g.add(at(rb(0.6, 0.03, 0.2, 0.01, '#ffffff'), -0.1, 0.83, -0.18));
  const mug = cy(0.05, 0.045, 0.11, '#ffb3c7'); g.add(at(mug, 0.6, 0.87, -0.15));
  for (let i = 0; i < 4; i++) g.add(at(rb(0.3, 0.012, 0.4, 0.004, i % 2 ? '#ffffff' : '#f3f3f3', { line: 0.004 }), -0.75, 0.82 + i * 0.014, 0.05, i * 0.08));
  blob(g, 2.6, 1.5);
  return g;
}
function chair() {
  const g = new THREE.Group();
  g.add(at(rb(0.56, 0.1, 0.54, 0.05, '#4a6fc4'), 0, 0.5, 0));
  g.add(at(rb(0.52, 0.62, 0.08, 0.05, '#4a6fc4'), 0, 0.88, 0.25));
  g.add(at(cy(0.035, 0.035, 0.36, '#9aa6c4'), 0, 0.28, 0));
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2, l = new THREE.Group(); l.rotation.y = a;
    l.add(at(rb(0.3, 0.04, 0.05, 0.02, '#9aa6c4'), 0.15, 0.08, 0)); l.add(at(sp(0.04, '#2b3550'), 0.29, 0.04, 0)); g.add(l);
  }
  blob(g, 0.9, 0.9);
  return g;
}
function sofa() {
  const g = new THREE.Group(), c1 = '#7fb2ea', c2 = '#a9cdf4';
  g.add(at(rb(2.3, 0.4, 0.95, 0.12, c1), 0, 0.26, 0));
  g.add(at(rb(2.3, 0.62, 0.26, 0.12, c1), 0, 0.72, 0.36));
  for (const s of [-1, 1]) g.add(at(rb(0.26, 0.58, 0.95, 0.12, c1), s * 1.1, 0.42, 0));
  for (const s of [-1, 1]) g.add(at(rb(0.96, 0.17, 0.72, 0.08, c2), s * 0.49, 0.53, -0.06));
  const p1 = rb(0.42, 0.42, 0.14, 0.1, '#f7a8c0'); p1.rotation.set(-0.25, 0, 0.12); g.add(at(p1, -0.7, 0.8, 0.18)); p1.rotation.set(-0.25, 0.2, 0.12);
  const p2 = rb(0.38, 0.38, 0.14, 0.1, '#ffd86b'); g.add(at(p2, 0.72, 0.78, 0.18)); p2.rotation.set(-0.25, -0.2, -0.1);
  for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(at(cy(0.04, 0.03, 0.08, '#e4eaf7'), x * 1.1, 0.04, z * 0.38));
  blob(g, 3.0, 1.6);
  return g;
}
function coffeeTable() {
  const g = new THREE.Group();
  g.add(at(cy(0.6, 0.6, 0.06, '#ffffff'), 0, 0.46, 0));
  g.add(at(cy(0.62, 0.62, 0.025, '#5b8fd9', { line: false }), 0, 0.43, 0));
  g.add(at(cy(0.06, 0.08, 0.42, '#e4eaf7'), 0, 0.22, 0));
  g.add(at(cy(0.32, 0.36, 0.04, '#e4eaf7'), 0, 0.02, 0));
  for (const [x, z, c] of [[-0.25, 0.12, '#ffffff'], [0.2, 0.22, '#fff1c9']]) {
    g.add(at(cy(0.13, 0.13, 0.015, '#f3f3f3', { line: 0.005 }), x, 0.5, z));
    g.add(at(cy(0.055, 0.045, 0.09, c), x, 0.55, z));
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.01, 8, 16), toon(c)); h.position.set(x + 0.06, 0.555, z); g.add(h);
  }
      blob(g, 1.6, 1.6);
  return g;
}
function rug() {
  const g = new THREE.Group();
  const shape = (w, d, r) => { const s = new THREE.Shape(); s.moveTo(-w / 2 + r, -d / 2); s.lineTo(w / 2 - r, -d / 2); s.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r); s.lineTo(w / 2, d / 2 - r); s.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2); s.lineTo(-w / 2 + r, d / 2); s.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r); s.lineTo(-w / 2, -d / 2 + r); s.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2); return s; };
  const a = new THREE.Mesh(new THREE.ExtrudeGeometry(shape(3.4, 2.6, 0.5), { depth: 0.02, bevelEnabled: false }), toon('#8fc1f0'));
  const b = new THREE.Mesh(new THREE.ExtrudeGeometry(shape(3.0, 2.2, 0.38), { depth: 0.02, bevelEnabled: false }), toon('#ffffff'));
  a.rotation.x = b.rotation.x = -Math.PI / 2; a.position.y = 0.005; b.position.y = 0.012; g.add(a, b);
  for (let i = 0; i < 9; i++) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.09, 20), toon(i % 2 ? '#ffd0dc' : '#cfe6ff')); d.rotation.x = -Math.PI / 2; d.position.set(-1.1 + (i % 3) * 1.1, 0.034, -0.75 + Math.floor(i / 3) * 0.75); g.add(d); }
  return g;
}
function bookshelf() {
  const g = new THREE.Group(), W = 1.5, H = 2.1, D = 0.42, c = '#ffffff';
  g.add(at(rb(W, H, 0.04, 0.02, '#dfe7f6', { line: false }), 0, H / 2, -D / 2 + 0.02));
  for (const s of [-1, 1]) g.add(at(rb(0.07, H, D, 0.03, c), s * (W / 2 - 0.035), H / 2, 0));
  const shelves = [0.04, 0.55, 1.07, 1.58, H - 0.035];
  shelves.forEach(y => g.add(at(rb(W, 0.07, D, 0.03, c), 0, y, 0)));
  const pal = ['#5b8fd9', '#ff9fb6', '#ffd86b', '#7fd1b0', '#b59cf2', '#f2a65a', '#8fc1f0'];
  let k = 0;
  for (let s = 0; s < 3; s++) {
    let x = -W / 2 + 0.12;
    while (x < W / 2 - 0.25) {
      const w = 0.05 + ((k * 7) % 4) * 0.012, h = 0.3 + ((k * 13) % 5) * 0.03;
      const bk = rb(w, h, 0.28, 0.01, pal[k % pal.length], { line: 0.005 });
      at(bk, x + w / 2, shelves[s] + 0.035 + h / 2, 0.02); if (k % 9 === 8) { bk.rotation.z = 0.25; x += 0.06; }
      g.add(bk); x += w + 0.008; k++;
    }
  }
  g.add(at(sp(0.11, '#7fd1b0'), 0.3, shelves[3] + 0.15, 0));
  g.add(at(cy(0.08, 0.06, 0.12, '#ffffff'), 0.3, shelves[3] + 0.1, 0));
  g.add(at(rb(0.3, 0.22, 0.04, 0.02, '#ffd86b'), -0.35, shelves[3] + 0.15, -0.05));
  blob(g, 1.9, 0.9);
  return g;
}
function whiteboard() {
  const g = new THREE.Group();
  const tex = canvasTex(512, 300, (c, w, h) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#2a6fd4'; c.font = 'bold 34px sans-serif'; c.fillText('TODAY', 24, 50);
    c.strokeStyle = '#9aa6c4'; c.lineWidth = 5; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(60, 90 + i * 50); c.lineTo(240 + (i * 53) % 90, 90 + i * 50); c.stroke(); c.strokeRect(24, 76 + i * 50, 24, 24); }
    c.strokeStyle = '#ff6b8a'; c.lineWidth = 6; c.beginPath(); c.moveTo(27, 88); c.lineTo(36, 98); c.lineTo(50, 74); c.stroke();
    [['#ffd86b', 340, 40], ['#ffb3c7', 420, 70], ['#bfe6c9', 350, 150], ['#cfe6ff', 430, 180]].forEach(([col, x, y]) => { c.fillStyle = col; c.fillRect(x, y, 66, 66); });
  });
  g.add(at(rb(2.0, 1.25, 0.06, 0.03, '#c7d2ea'), 0, 0, 0));
  const p = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 1.13), new THREE.MeshBasicMaterial({ map: tex })); p.position.z = 0.032; g.add(p);
  g.add(at(rb(1.4, 0.05, 0.12, 0.02, '#c7d2ea'), 0, -0.66, 0.05));
  ['#2a6fd4', '#ff6b8a', '#2b3550'].forEach((c, i) => { const m = cy(0.015, 0.015, 0.14, c, { line: false }); m.rotation.z = Math.PI / 2; g.add(at(m, -0.2 + i * 0.2, -0.62, 0.06)); });
  return g;
}
function tvSet() {
  const g = new THREE.Group();
  g.add(at(rb(2.0, 0.5, 0.48, 0.06, '#e9eef8'), 0, 0.29, 0));
  for (const s of [-1, 1]) g.add(at(rb(0.9, 0.36, 0.02, 0.03, '#8fc1f0', { line: 0.006 }), s * 0.48, 0.29, 0.245));
  for (const x of [-0.85, 0.85]) g.add(at(cy(0.04, 0.03, 0.06, '#c7d2ea'), x, 0.03, 0));
  g.add(at(rb(1.7, 0.98, 0.07, 0.04, '#2b3550'), 0, 1.15, -0.05));
  const tex = canvasTex(512, 288, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2a6fd4'); gr.addColorStop(1, '#7fd1f0'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,.92)'; c.fillRect(24, 24, 300, 130); c.fillRect(24, 170, 300, 46); c.fillRect(24, 226, 300, 40);
    c.fillStyle = '#ff6b8a'; c.fillRect(24, 24, 80, 24); c.fillStyle = '#fff'; c.font = 'bold 16px sans-serif'; c.fillText('NEWS', 40, 42);
    c.fillStyle = '#ffd86b'; c.beginPath(); c.arc(420, 140, 60, 0, 7); c.fill();
  });
  const sc = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.9), new THREE.MeshBasicMaterial({ map: tex })); sc.position.set(0, 1.15, -0.012); g.add(sc);
  g.add(at(rb(0.4, 0.05, 0.2, 0.02, '#2b3550'), 0, 0.57, -0.05));
  g.add(at(sp(0.09, '#7fd1b0'), 0.75, 0.6, 0.05)); g.add(at(cy(0.07, 0.05, 0.1, '#ffffff'), 0.75, 0.58, 0.05));
  blob(g, 2.4, 0.9);
  return g;
}
function plant(scale = 1, c1 = '#5cc48c') {
  const g = new THREE.Group();
  g.add(at(cy(0.22, 0.16, 0.42, '#ffffff'), 0, 0.21, 0));
  g.add(at(cy(0.223, 0.21, 0.08, '#5b8fd9', { line: false }), 0, 0.34, 0));
  g.add(at(cy(0.2, 0.2, 0.03, '#8a6a4f', { line: false }), 0, 0.41, 0));
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, r = 0.12 + (i % 3) * 0.05, y = 0.75 + (i % 4) * 0.16;
    const l = sp(0.17, i % 2 ? c1 : '#3fae74', { line: 0.008 }); l.scale.set(1, 0.45, 0.7); l.rotation.set(0.3, a, 0.5);
    g.add(at(l, Math.cos(a) * r, y, Math.sin(a) * r));
  }
  g.add(at(cy(0.02, 0.02, 0.5, '#3fae74', { line: false }), 0, 0.65, 0));
  g.scale.setScalar(scale); blob(g, 0.8, 0.8);
  return g;
}
function lamp() {
  const g = new THREE.Group();
  g.add(at(cy(0.2, 0.22, 0.05, '#e9eef8'), 0, 0.025, 0));
  g.add(at(cy(0.025, 0.025, 1.45, '#c7d2ea'), 0, 0.75, 0));
  const shade = mk(new THREE.CylinderGeometry(0.17, 0.3, 0.34, 32, 1, true), '#fff2c8', { mat: { side: THREE.DoubleSide, emissive: '#3a2f10' } });
  g.add(at(shade, 0, 1.55, 0)); g.userData.shade = shade;
  const light = new THREE.PointLight('#ffd59a', 0, 6, 1.6); light.position.set(0, 1.45, 0); g.add(light); g.userData.light = light;
  blob(g, 0.6, 0.6);
  return g;
}
function beanbag() {
  const g = new THREE.Group();
  const b = sp(0.5, '#ffb3c7'); b.scale.set(1, 0.62, 1); g.add(at(b, 0, 0.3, 0));
  const d = sp(0.36, '#ffc7d6', { line: 0.008 }); d.scale.set(1, 0.4, 1); g.add(at(d, 0, 0.52, 0.04));
  blob(g, 1.3, 1.3);
  return g;
}
function counter() {
  const g = new THREE.Group();
  g.add(at(rb(1.8, 0.95, 0.62, 0.05, '#f0d9b5'), 0, 0.475, 0));
  g.add(at(rb(1.9, 0.07, 0.7, 0.03, '#ffffff'), 0, 0.98, 0));
  for (let i = 0; i < 3; i++) g.add(at(rb(0.5, 0.7, 0.02, 0.02, '#e6c79a', { line: 0.005 }), -0.58 + i * 0.58, 0.47, 0.315));
  const mach = new THREE.Group();
  mach.add(at(rb(0.42, 0.5, 0.36, 0.05, '#2b3550'), 0, 0.25, 0));
  mach.add(at(rb(0.3, 0.06, 0.2, 0.02, '#c7d2ea'), 0, 0.06, 0.12));
  mach.add(at(sp(0.03, '#ff6b8a'), 0.12, 0.4, 0.18));
  mach.add(at(sp(0.03, '#7fd1b0'), 0.04, 0.4, 0.18));
  g.add(at(mach, -0.5, 1.015, -0.05));
  for (let i = 0; i < 3; i++) g.add(at(cy(0.05, 0.042, 0.1, ['#ffffff', '#cfe6ff', '#ffd0dc'][i]), 0.1 + i * 0.16, 1.065, 0.05));
  const jar = cy(0.1, 0.1, 0.22, '#e8f6ff', { mat: { transparent: true, opacity: 0.75 } }); g.add(at(jar, 0.65, 1.125, -0.05));
  for (let i = 0; i < 5; i++) g.add(at(sp(0.035, ['#ffd86b', '#ff9fb6', '#f2a65a'][i % 3], { line: false }), 0.6 + (i % 3) * 0.04, 1.06 + Math.floor(i / 3) * 0.06, -0.05 + (i % 2) * 0.03));
  blob(g, 2.3, 1.1);
  return g;
}
function clock() {
  const g = new THREE.Group();
  const f = cy(0.32, 0.32, 0.06, '#2a6fd4'); f.rotation.x = Math.PI / 2; g.add(f);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.27, 32), toon('#ffffff')); face.position.z = 0.035; g.add(face);
  const hh = rb(0.025, 0.16, 0.01, 0.005, '#2b3550', { line: false }); hh.position.set(0, 0.07, 0.045); g.add(hh);
  const mm = rb(0.018, 0.22, 0.01, 0.005, '#2b3550', { line: false }); mm.geometry.translate(0, 0.1, 0); mm.position.set(0, 0, 0.05); mm.rotation.z = -1.1; g.add(mm);
  g.add(at(sp(0.025, '#ff6b8a', { line: false }), 0, 0, 0.055));
  return g;
}
function frame(c) {
  const g = new THREE.Group();
  g.add(rb(0.6, 0.75, 0.05, 0.02, '#ffffff'));
  const p = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.63), toon(c)); p.position.z = 0.027; g.add(p);
  const s = new THREE.Mesh(new THREE.CircleGeometry(0.12, 24), toon('#ffffff')); s.position.set(0.06, 0.1, 0.03); g.add(s);
  return g;
}


function whale() {
  const g = new THREE.Group(), c = '#8fc8f2';
  const b = sp(0.34, c); b.scale.set(1.45, 0.82, 1); g.add(at(b, 0, 0.28, 0));
  const belly = sp(0.3, '#ffffff', { line: 0.006 }); belly.scale.set(1.25, 0.55, 0.85); g.add(at(belly, 0.04, 0.18, 0));
  const tail = new THREE.Group(); tail.position.set(-0.5, 0.36, 0); tail.rotation.z = 0.5;
  for (const s of [-1, 1]) { const f = sp(0.12, c, { line: 0.006 }); f.scale.set(0.5, 0.25, 1.2); f.position.set(-0.08, 0.04, s * 0.11); f.rotation.y = s * 0.5; tail.add(f); }
  g.add(tail);
  for (const s of [-1, 1]) { const f = sp(0.09, c, { line: 0.006 }); f.scale.set(1.2, 0.3, 0.6); g.add(at(f, 0.12, 0.14, s * 0.3)); f.rotation.x = s * 0.6; }
  for (const s of [-1, 1]) g.add(at(sp(0.035, '#2b3550', { line: false }), 0.4, 0.33, s * 0.17));
  for (const s of [-1, 1]) { const ch = new THREE.Mesh(new THREE.CircleGeometry(0.035, 16), toon('#ffb3c7')); ch.position.set(0.43, 0.25, s * 0.2); ch.rotation.y = Math.PI / 2 + s * 0.6; g.add(ch); }
  return g;
}
function rollCake() {
  const g = new THREE.Group();
  g.add(at(cy(0.2, 0.2, 0.015, '#ffffff', { line: 0.005 }), 0, 0.008, 0));
  const r = cy(0.075, 0.075, 0.26, '#f3c27a'); r.rotation.z = Math.PI / 2; g.add(at(r, 0, 0.09, 0));
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.074, 32), new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (c, w, h) => {
    c.fillStyle = '#f3c27a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff8ec'; c.lineWidth = 12; c.beginPath();
    for (let a = 0; a < 14; a += 0.1) { const rr = 4 + a * 4; c.lineTo(64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr); } c.stroke();
  }) }));
  face.position.set(0.131, 0.09, 0); face.rotation.y = Math.PI / 2; g.add(face);
  for (let i = 0; i < 4; i++) { g.add(at(sp(0.028, '#ffffff', { line: false }), -0.09 + i * 0.06, 0.17, 0)); g.add(at(sp(0.018, '#ff6b8a', { line: false }), -0.09 + i * 0.06, 0.2, 0)); }
  return g;
}
function telescope() {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; const l = cy(0.015, 0.015, 1.15, '#c7d2ea'); l.position.set(Math.cos(a) * 0.18, 0.55, Math.sin(a) * 0.18); l.rotation.set(Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16); g.add(l); }
  const t = new THREE.Group(); t.position.set(0, 1.12, 0); t.rotation.set(0, 0, 0.55);
  t.add(at(cy(0.07, 0.09, 0.8, '#ffffff'), 0, 0, 0)); t.add(at(cy(0.095, 0.095, 0.1, '#ff9fb6'), 0, 0.38, 0)); t.add(at(cy(0.03, 0.03, 0.12, '#2b3550'), 0, -0.44, 0));
  const star = new THREE.Mesh(new THREE.CircleGeometry(0.05, 5), toon('#ffd86b')); star.position.set(0.075, 0.1, 0); star.rotation.y = Math.PI / 2; t.add(star);
  const w = new THREE.Group(); w.rotation.y = -Math.PI / 2; w.add(t); g.add(w);
  blob(g, 0.7, 0.7);
  return g;
}


export { grad, toon, mk, at, rb, cy, sp, blob, canvasTex, windowF, desk, chair, sofa, coffeeTable, rug, bookshelf, whiteboard, tvSet, plant, lamp, beanbag, counter, clock, frame, whale, rollCake, telescope };
