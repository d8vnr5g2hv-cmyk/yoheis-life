// ============================================================
// Yohei's Life — ロビーの3D部屋（生徒・家具・ガチャ）
// 生徒の3D表示は ba-puppet.js（ba-motion-swap / MIT）、家具は KayKit Furniture Bits（CC0）
// ============================================================
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { preparePuppet, playOn, stepPuppet, disposePuppet, mxSharedUniforms, updateMxLightDirection, outlineUniforms } from "./ba-puppet.js";

const { $, pop, toast, playVoice, se } = UI;                 // ui.js の UI（クラシックスクリプトのグローバル）
const SYNC = () => (typeof Sync !== "undefined" ? Sync : null);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const LS = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || "null"); localStorage.setItem(k, JSON.stringify(v)); } catch { return null; } };

/* ============================================================
   生徒（20人・40衣装）
   ============================================================ */
const STU = {
  mika:    { n: "ミカ",   o: [["mika", "制服"], ["mika_sw", "水着"]], l: ["先生、おかえり☆ 今日は何に使ったの？", "えへへ、構ってくれるの？", "先生、ちゃんと休んでる？"] },
  hoshino: { n: "ホシノ", o: [["hoshino", "制服"], ["hoshino_sw", "水着"], ["hoshino_bt", "臨戦"]], l: ["うへ〜、先生おかえり〜", "おじさん、ちょっとだけお昼寝……", "予定はおじさんが見とくからね〜"] },
  ako:     { n: "アコ",   o: [["ako", "制服"], ["ako_dr", "ドレス"]], l: ["先生、また仕事を溜めていませんか？", "……べ、別に先生を待っていたわけでは"] },
  hifumi:  { n: "ヒフミ", o: [["hifumi", "制服"], ["hifumi_sw", "水着"]], l: ["あはは……先生、お疲れさまです！", "今日もいい一日になりますように"] },
  hikari:  { n: "ヒカリ", o: [["hikari", "制服"]], l: ["先生、この部屋、線路は通らないの？", "ノゾミ、どこ行ったんだろ"] },
  nozomi:  { n: "ノゾミ", o: [["nozomi", "制服"]], l: ["この部屋、もっと派手にしよ！", "先生、遊んで遊んで〜！"] },
  hina:    { n: "ヒナ",   o: [["hina", "制服"], ["hina_dr", "ドレス"], ["hina_sw", "水着"]], l: ["……少しだけ、ここで休ませて", "先生の顔を見たら、疲れが取れた"] },
  kei:     { n: "ケイ",   o: [["kei", "制服"]], l: ["この部屋の警備は、私が引き受けます", "……先生、何か用ですか"] },
  kikyou:  { n: "キキョウ", o: [["kikyou", "制服"], ["kikyou_sw", "水着"]], l: ["……別に、先生に会いに来たわけじゃない", "ここ、悪くない匂いがする"] },
  kisaki:  { n: "キサキ", o: [["kisaki", "制服"], ["kisaki_sw", "水着"]], l: ["ふむ、居心地は悪くない部屋じゃな", "先生、少し話し相手になってくれぬか"] },
  mari:    { n: "マリー", o: [["mari", "制服"], ["mari_idol", "アイドル"], ["mari_sp", "体操服"]], l: ["先生に、穏やかな一日がありますように", "お手伝いできることはありますか？"] },
  miyako:  { n: "ミヤコ", o: [["miyako", "制服"], ["miyako_sw", "水着"]], l: ["周囲の安全、確認しました", "先生、ご命令を"] },
  miyo:    { n: "ミヨ",   o: [["miyo", "制服"]], l: ["……ここ、静かで落ち着きます", "少しだけ、ここにいてもいいですか"] },
  nagisa:  { n: "ナギサ", o: [["nagisa", "制服"], ["nagisa_sw", "水着"]], l: ["先生、紅茶でもいかがですか？", "たまには、ゆっくりするのも大切ですよ"] },
  noa:     { n: "ノア",   o: [["noa", "制服"], ["noa_pj", "パジャマ"]], l: ["先生の今日のこと、ちゃんと記録しておきますね", "ふふ、楽しそうですね"] },
  shiroko: { n: "シロコ", o: [["shiroko", "制服"], ["shiroko_rd", "ライディング"], ["shiroko_sw", "水着"]], l: ["ん、先生。一緒に走りに行こう", "……ここ、走るには狭い"] },
  rio:     { n: "リオ",   o: [["rio", "制服"], ["rio_bt", "臨戦"]], l: ["合理的に考えて、この配置が最適よ", "……先生、少し休むべきだと思うわ"] },
  iroha:   { n: "イロハ", o: [["iroha", "制服"]], l: ["あ〜、ここで昼寝しててもいいですか〜", "めんどくさいことは、先生にお任せします"] },
  yuuka:   { n: "ユウカ", o: [["yuuka", "制服"], ["yuuka_pj", "パジャマ"], ["yuuka_sp", "体操服"]], l: ["先生、また無駄遣いしてませんよね？", "家計簿、ちゃんとつけてますか？"] },
  seia:    { n: "セイア", o: [["seia", "制服"], ["seia_sw", "水着"]], l: ["ふむ……今日は穏やかな日になりそうだ", "先生の未来に、良い兆しが見える"] },
};
const MAIN = ["mika", "hoshino"], VISIT_MAX = 3;              // 常にいる2人＋来客3人＝5人まで
const VOICE = { hoshino: [12, (i) => `c1_v${String(i).padStart(2, "0")}.mp3`], mika: [10, (i) => `c2_v${String(i).padStart(2, "0")}.mp3`] };

/* ============================================================
   家具（KayKit Furniture Bits）
   ============================================================ */
const FN = {
  armchair: "アームチェア", armchair_pillows: "クッション付きアームチェア", bed_double_A: "ダブルベッド（白）", bed_double_B: "ダブルベッド（青）",
  bed_single_A: "シングルベッド（白）", bed_single_B: "シングルベッド（青）", book_set: "本のセット", book_single: "本",
  cabinet_medium: "キャビネット", cabinet_medium_decorated: "飾り付きキャビネット", cabinet_small: "小さなキャビネット", cabinet_small_decorated: "飾り付き小キャビネット",
  cactus_medium_A: "サボテン（中）", cactus_medium_B: "サボテン（中・花）", cactus_small_A: "サボテン（小）", cactus_small_B: "サボテン（小・花）",
  chair_A: "チェアA", chair_A_wood: "木のチェアA", chair_B: "チェアB", chair_B_wood: "木のチェアB", chair_C: "デザインチェア", chair_stool: "スツール", chair_stool_wood: "木のスツール",
  couch: "ソファ", couch_pillows: "クッション付きソファ", lamp_standing: "フロアランプ", lamp_table: "テーブルランプ",
  pictureframe_large_A: "大きな額縁", pictureframe_large_B: "横長の額縁", pictureframe_medium: "額縁", pictureframe_small_A: "小さな額縁A", pictureframe_small_B: "小さな額縁B", pictureframe_small_C: "小さな額縁C",
  pictureframe_standing_A: "写真立てA", pictureframe_standing_B: "写真立てB", pillow_A: "クッションA", pillow_B: "クッションB",
  rug_oval_A: "楕円ラグ", rug_oval_B: "楕円ラグ（柄）", rug_rectangle_A: "ラグ", rug_rectangle_B: "ラグ（柄）", rug_rectangle_stripes_A: "ストライプラグ", rug_rectangle_stripes_B: "ストライプラグ（青）",
  shelf_A_big: "壁棚（大）", shelf_A_small: "壁棚（小）", shelf_B_large: "飾り棚（大）", shelf_B_large_decorated: "飾り棚（大・本入り）", shelf_B_small: "飾り棚（小）", shelf_B_small_decorated: "飾り棚（小・本入り）",
  table_low: "ローテーブル", table_medium: "テーブル", table_medium_long: "ロングテーブル", table_small: "小さなテーブル",
};
const CAT = {
  bed: (id) => id.startsWith("bed_"), sofa: (id) => /^(couch|armchair)/.test(id), table: (id) => id.startsWith("table_"), chair: (id) => id.startsWith("chair_"),
  rug: (id) => id.startsWith("rug_"), cabinet: (id) => id.startsWith("cabinet_"), shelf: (id) => id.startsWith("shelf_"), lamp: (id) => id.startsWith("lamp_"),
  plant: (id) => id.startsWith("cactus_"), frame: (id) => /^pictureframe_(large|medium|small)/.test(id), deco: (id) => /^(book_|pillow_|pictureframe_standing)/.test(id),
};
const CATN = { bed: "ベッド", sofa: "ソファ", table: "テーブル", chair: "イス", rug: "ラグ", cabinet: "キャビネット", shelf: "壁の棚", lamp: "ランプ", plant: "観葉植物", frame: "額縁", deco: "小物" };
const H = 2, WALL_H = 1.5, FS = 0.42;                          // 部屋の半分の広さ／壁の高さ／家具の縮尺
const P2 = Math.PI / 2;
// 家具の置き場所（枠）。on: その上に乗せる枠
const SLOTS = {
  bed:    { cat: "bed",     x: -1.25, z: -1.36, r: 0,   def: "bed_single_A" },
  sofa:   { cat: "sofa",    x: 0.75,  z: -1.64, r: 0,   def: "armchair" },
  lamp:   { cat: "lamp",    x: -0.3,  z: -1.76, r: 0,   def: "lamp_table" },
  rug:    { cat: "rug",     x: -0.15, z: 0.1,   r: 0,   def: "rug_oval_A", flat: true },
  table:  { cat: "table",   x: 1.2,   z: 0.95,  r: 0,   def: "table_small" },
  chair1: { cat: "chair",   x: 0.6,   z: 0.95,  r: P2,  def: "chair_stool_wood" },
  chair2: { cat: "chair",   x: 1.8,   z: 0.95,  r: -P2, def: "chair_stool_wood" },
  cabinet:{ cat: "cabinet", x: -1.78, z: 0.35,  r: P2,  def: "cabinet_small" },
  plant1: { cat: "plant",   x: 1.72,  z: -0.95, r: 0,   def: "cactus_small_A" },
  plant2: { cat: "plant",   x: -1.7,  z: 1.7,   r: 0,   def: "" },
  shelf:  { cat: "shelf",   x: 0.75,  z: -H,    y: 0.95, r: 0,  wall: "back", def: "shelf_A_small" },
  frame1: { cat: "frame",   x: -1.25, z: -H,    y: 1.0,  r: 0,  wall: "back", def: "pictureframe_medium" },
  frame2: { cat: "frame",   x: -H,    z: -0.8,  y: 0.95, r: P2, wall: "left", def: "" },
  frame3: { cat: "frame",   x: -H,    z: 1.3,   y: 0.95, r: P2, wall: "left", def: "" },
  deco1:  { cat: "deco",    on: "cabinet", def: "book_set" },
  deco2:  { cat: "deco",    on: "table",   def: "" },
};
const STAR = (r) => "★".repeat(r);

/* ============================================================
   描画の土台
   ============================================================ */
let renderer, scene, camera, controls, sun, hemi, lampLight, room, furnRoot, walls = [], winMat;
let started = false, ready = false, lowFor = 0, pixelRatio = Math.min(devicePixelRatio, 2);
const canvas = $("#room3d"), lobby = $("#lobby");

function initScene() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(36, 1, 0.05, 60);
  camera.position.set(4.9, 4.4, 6.1);
  controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 0.35, 0);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, enablePan: false, minDistance: 0.8, maxDistance: 11, minPolarAngle: 0.3, maxPolarAngle: 1.45, rotateSpeed: 0.7 });
  hemi = new THREE.HemisphereLight(0xffffff, 0xC9B9A3, 1.5); scene.add(hemi);
  sun = new THREE.DirectionalLight(0xffffff, 2.0); sun.position.set(3, 6, 3.5); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005;
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 18 });
  scene.add(sun, sun.target);
  lampLight = new THREE.PointLight(0xFFC27A, 0, 3.5, 1.6); scene.add(lampLight);
  updateMxLightDirection(32, 48);
  room = new THREE.Group(); scene.add(room);
  furnRoot = new THREE.Group(); scene.add(furnRoot);
  buildRoom();
  addEventListener("resize", resize); resize();
}
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(pixelRatio); renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = w < h ? 44 : 32; camera.updateProjectionMatrix();
  outlineUniforms.uRes.value.set(w * pixelRatio, h * pixelRatio); outlineUniforms.uWidth.value = 1.3 * pixelRatio;
}

/* ---------- 部屋（床・4枚の壁・窓・ドア） ---------- */
function canvasTex(w, h, draw, rep) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); }
  return t;
}
function buildRoom() {
  const floorTex = canvasTex(512, 512, (g) => {
    for (let i = 0; i < 8; i++) {
      const s = 214 + ((i * 37) % 5) * 5; g.fillStyle = `rgb(${s},${s - 40},${s - 84})`; g.fillRect(0, i * 64, 512, 64);
      g.fillStyle = "rgba(96,62,30,.22)"; g.fillRect(0, i * 64, 512, 2); g.fillRect((i * 173) % 512, i * 64, 2, 64); g.fillRect((i * 173 + 256) % 512, i * 64, 2, 64);
    }
  }, [4, 4]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(H * 2, H * 2), new THREE.MeshLambertMaterial({ map: floorTex }));
  floor.rotation.x = -P2; floor.receiveShadow = true; room.add(floor);
  const wallTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = "#EEF3F8"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#E3EBF3"; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 14, h);
  }, [6, 1]);
  const wallMat = new THREE.MeshLambertMaterial({ map: wallTex });
  const trimMat = new THREE.MeshLambertMaterial({ color: 0xFFFFFF }), lowMat = new THREE.MeshLambertMaterial({ color: 0xC7D7E8 });
  // name, 位置, 回転, 外向きの向き
  const defs = [
    ["back", [0, WALL_H / 2, -H - 0.05], 0, [0, 0, -1]], ["front", [0, WALL_H / 2, H + 0.05], Math.PI, [0, 0, 1]],
    ["left", [-H - 0.05, WALL_H / 2, 0], P2, [-1, 0, 0]], ["right", [H + 0.05, WALL_H / 2, 0], -P2, [1, 0, 0]],
  ];
  for (const [name, p, ry, n] of defs) {
    const g = new THREE.Group(); g.position.set(...p); g.rotation.y = ry;
    const w = new THREE.Mesh(new THREE.BoxGeometry(H * 2 + 0.2, WALL_H, 0.1), wallMat); w.receiveShadow = true; g.add(w);
    const low = new THREE.Mesh(new THREE.BoxGeometry(H * 2 + 0.2, 0.42, 0.12), lowMat); low.position.set(0, -WALL_H / 2 + 0.21, 0.01); g.add(low);
    const base = new THREE.Mesh(new THREE.BoxGeometry(H * 2 + 0.2, 0.06, 0.16), trimMat); base.position.set(0, -WALL_H / 2 + 0.03, 0.02); g.add(base);
    const top = new THREE.Mesh(new THREE.BoxGeometry(H * 2 + 0.2, 0.04, 0.14), trimMat); top.position.set(0, -WALL_H / 2 + 0.44, 0.02); g.add(top);
    room.add(g); walls.push({ name, g, n: new THREE.Vector3(...n), p: new THREE.Vector3(...p), items: [] });
  }
  // 右の壁に窓、手前の壁にドア
  const R = walls.find((w) => w.name === "right").g;
  winMat = new THREE.MeshBasicMaterial({ color: 0xBFE3F7 });
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75), winMat); win.position.set(-0.3, 0.25, 0.06); R.add(win);
  for (const [w, h, x, y] of [[1.62, 0.06, -0.3, 0.64], [1.62, 0.06, -0.3, -0.14], [0.05, 0.75, -0.3, 0.25], [0.06, 0.8, -1.08, 0.25], [0.06, 0.8, 0.48, 0.25]]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), trimMat); f.position.set(x, y, 0.08); R.add(f);
  }
  const F = walls.find((w) => w.name === "front").g;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.1, 0.04), new THREE.MeshLambertMaterial({ color: 0xB78E64 })); door.position.set(-1.35, -WALL_H / 2 + 0.55, 0.07); F.add(door);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshLambertMaterial({ color: 0xE8C25A })); knob.position.set(-1.12, -WALL_H / 2 + 0.55, 0.11); F.add(knob);
}
const DOOR = new THREE.Vector2(1.35, H - 0.25);              // 来客の出入り口（手前の壁の右寄り）

// カメラ側の壁は透かす（ドールハウス式）
const tmpV = new THREE.Vector3();
function updateWalls() {
  for (const w of walls) {
    const outside = tmpV.copy(camera.position).sub(w.p).dot(w.n) > 0;
    w.g.visible = !outside; for (const it of w.items) it.visible = !outside;
  }
}

/* ---------- 時間帯の照明 ---------- */
const LIGHTS = {
  day:     { bg: 0xEAF2F8, hemi: 1.5, sun: 2.0, sunC: 0xffffff, win: 0xBFE3F7, lamp: 0, tint: [1, 1, 1] },
  evening: { bg: 0xF4E2D2, hemi: 1.25, sun: 1.6, sunC: 0xFFC79A, win: 0xF6B98A, lamp: 0.6, tint: [1, 0.93, 0.86] },
  night:   { bg: 0x1F2A44, hemi: 0.8, sun: 0.55, sunC: 0x9DB4FF, win: 0x2B3A66, lamp: 2.2, tint: [0.86, 0.88, 1] },
};
let lightKey = "";
function applyLight(force) {
  const h = new Date().getHours(), k = h >= 6 && h < 16 ? "day" : h >= 16 && h < 19 ? "evening" : "night";
  if (k === lightKey && !force) return; lightKey = k;
  const L = LIGHTS[k];
  scene.background = new THREE.Color(L.bg); hemi.intensity = L.hemi; sun.intensity = L.sun; sun.color.set(L.sunC); winMat.color.set(L.win);
  lampLight.intensity = L.lamp; mxSharedUniforms.uLightColor.value.setRGB(...L.tint);
}

/* ============================================================
   家具
   ============================================================ */
let FURN = null;                                               // 名前 -> 元の3D
const placed = {};                                             // slot -> Object3D
let BLOCKS = [];
async function loadFurniture() {
  const gltf = await new GLTFLoader().loadAsync("furniture.glb");
  FURN = {};
  for (const c of gltf.scene.children) FURN[c.name] = c;
}
function placeMap() {
  const st = SYNC() && Sync.state(), srv = (st && st.room && st.room.place) || {}, out = {};
  for (const k of Object.keys(SLOTS)) out[k] = k in srv ? srv[k] : SLOTS[k].def;
  return out;
}
function ownMap() { const st = SYNC() && Sync.state(); return (st && st.room && st.room.own) || Object.fromEntries(Object.values(SLOTS).map((s) => [s.def, 1]).filter(([k]) => k)); }
const boxOf = (o) => new THREE.Box3().setFromObject(o);
function putSlot(slot, id) {
  const s = SLOTS[slot];
  if (placed[slot]) { placed[slot].parent?.remove(placed[slot]); walls.forEach((w) => { w.items = w.items.filter((x) => x !== placed[slot]); }); delete placed[slot]; }
  if (!id || !FURN[id]) return;
  const o = FURN[id].clone(true); o.scale.setScalar(FS);
  o.traverse((m) => { if (m.isMesh) { m.castShadow = !s.flat; m.receiveShadow = true; } });
  if (s.on) {
    const base = placed[s.on]; if (!base) return;
    const b = boxOf(base), c = b.getCenter(new THREE.Vector3());
    o.position.set(c.x, b.max.y, c.z); o.rotation.y = SLOTS[s.on].r;
    const ob = boxOf(o); o.position.y += b.max.y - ob.min.y;         // 天板にぴったり乗せる
  } else {
    o.position.set(s.x, s.y || 0, s.z); o.rotation.y = s.r;
    if (s.wall) { const w = walls.find((x) => x.name === s.wall); w.items.push(o); }
  }
  furnRoot.add(o); placed[slot] = o;
}
function buildFurniture() {
  const map = placeMap();
  for (const slot of Object.keys(SLOTS)) if (!SLOTS[slot].on) putSlot(slot, map[slot]);
  for (const slot of Object.keys(SLOTS)) if (SLOTS[slot].on) putSlot(slot, map[slot]);
  calcBlocks();
}
function calcBlocks() {
  BLOCKS = [];
  for (const [slot, o] of Object.entries(placed)) {
    const s = SLOTS[slot]; if (s.flat || s.wall || s.on) continue;
    const b = boxOf(o); BLOCKS.push({ minX: b.min.x - 0.16, maxX: b.max.x + 0.16, minZ: b.min.z - 0.16, maxZ: b.max.z + 0.16 });
  }
  const lamp = placed.lamp; if (lamp) { const b = boxOf(lamp); lampLight.position.set((b.min.x + b.max.x) / 2, b.max.y - 0.05, (b.min.z + b.max.z) / 2 + 0.1); }
}
const blocked = (x, z) => x < -H + 0.25 || x > H - 0.25 || z < -H + 0.25 || z > H - 0.2 || BLOCKS.some((b) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ);

/* ---------- 家具の絵（一覧用に一度だけ描く） ---------- */
const THUMB = {};
let thumbR = null;
function thumb(id) {
  if (THUMB[id]) return THUMB[id];
  if (!FURN || !FURN[id]) return "";
  if (!thumbR) { thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); thumbR.setSize(112, 112); thumbR.outputColorSpace = THREE.SRGBColorSpace; }
  const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff, 0xB8A890, 2.2)); const d = new THREE.DirectionalLight(0xffffff, 1.4); d.position.set(2, 3, 2); sc.add(d);
  const o = FURN[id].clone(true); sc.add(o);
  const b = boxOf(o), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3()).length();
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
  cam.position.copy(c).add(new THREE.Vector3(0.9, 0.75, 1.25).normalize().multiplyScalar(sz * 1.7)); cam.lookAt(c);
  thumbR.render(sc, cam);
  return (THUMB[id] = thumbR.domElement.toDataURL("image/png"));
}

/* ============================================================
   生徒（読み込み・歩き回り）
   ============================================================ */
const MODEL_CACHE = "yl-models-v1";
async function fetchModel(id) {
  const url = `bm_${id}.glb`;
  try { const c = await caches.open(MODEL_CACHE), hit = await c.match(url); if (hit) return hit.arrayBuffer(); } catch {}
  const res = await fetch(url); if (!res.ok) throw new Error(`${url} (${res.status})`);
  try { const c = await caches.open(MODEL_CACHE); await c.put(url, res.clone()); } catch {}
  return res.arrayBuffer();
}
const GLB = {};
const clipName = (p, base) => (p.clips.find((c) => c.name === base) || p.clips.find((c) => c.name.endsWith("_" + base)) || {}).name;
function makeInPlace(p, name) {                                  // 歩きの前進分を消してその場歩きに（移動はこちらで）
  const clip = p.clips.find((c) => c.name === name); if (!clip) return;
  for (const t of clip.tracks) {
    if (!/^(Bip001|root)\.position$/i.test(t.name)) continue;
    const v = t.values, n = v.length / 3; for (let i = 0; i < n; i++) { v[i * 3] = v[0]; v[i * 3 + 2] = v[2]; }
  }
}
function walkLift(p) {                                           // 歩きの時に足が床に沈む分を測る
  const clip = p.clips.find((c) => c.name === p.walk); if (!clip) return 0;
  const feet = ["Bip001_L_Foot", "Bip001_R_Foot"].map((n) => p.bones.get(n)).filter(Boolean); if (!feet.length) return 0;
  const rest = Math.min(...feet.map((f) => p.rest.get(f).wp.y));
  const a = p.mixer.clipAction(clip); a.play(); let low = Infinity; const v = new THREE.Vector3();
  for (let i = 0; i <= 16; i++) { p.mixer.setTime(clip.duration * i / 16); p.root.updateMatrixWorld(true); for (const f of feet) low = Math.min(low, f.getWorldPosition(v).y); }
  a.stop(); p.mixer.stopAllAction(); p.mixer.setTime(0);
  return Math.max(0, rest - low);
}
async function loadPuppet(id) {
  if (!GLB[id]) GLB[id] = fetchModel(id).then((buf) => new GLTFLoader().parseAsync(buf, ""));
  const gltf = await GLB[id];
  const p = preparePuppet({ ...gltf, scene: SkeletonUtils.clone(gltf.scene), animations: gltf.animations }, { name: id });
  p.idle = clipName(p, "Cafe_Idle"); p.walk = clipName(p, "Cafe_Walk"); p.react = clipName(p, "Cafe_Reaction");
  makeInPlace(p, p.walk);
  p.lift = walkLift(p);
  p.walkSpeed = p.height * 0.6;
  return p;
}
const students = [];
function hitbox(h) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, h + 0.12, 10), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  m.position.y = (h + 0.12) / 2; return m;
}
async function spawn(key, at, enter) {
  const outfit = outfitOf(key), p = await loadPuppet(outfit);
  const holder = new THREE.Group(); holder.add(p.root); holder.position.set(at.x, 0, at.y);
  const hit = hitbox(p.height); holder.add(hit); scene.add(holder);
  mxSharedUniforms.uModelScale.value = Math.max(0.01, p.height / 1.25);
  const s = { key, outfit, p, holder, hit, state: "idle", timer: 1 + Math.random() * 4, yaw: Math.random() * 6.28, target: null, bubble: null, lift: 0 };
  hit.userData.s = s; holder.rotation.y = s.yaw;
  playOn(p, p.idle, { fade: 0 });
  students.push(s);
  if (enter) { s.yaw = Math.PI; holder.rotation.y = s.yaw; const t = pickTarget(s); if (t) { s.target = t; s.state = "turn"; } }
  return s;
}
function despawn(s) {
  s.bubble?.el.remove(); scene.remove(s.holder); disposePuppet(s.p);
  students.splice(students.indexOf(s), 1);
  if (focus === s) setFocus(null);
}
function setIdle(s, wait = 4 + Math.random() * 7) { s.state = "idle"; s.timer = wait; s.target = null; playOn(s.p, s.p.idle, { fade: 0.3 }); }
function pathBlocked(x0, z0, x1, z1) { for (let t = 0.08; t < 1; t += 0.08) if (blocked(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return true; return false; }
function pickTarget(s, to) {
  const p0 = s.holder.position;
  if (to) return pathBlocked(p0.x, p0.z, to.x, to.y) ? null : to.clone();
  for (let i = 0; i < 40; i++) {
    const x = THREE.MathUtils.lerp(-H + 0.3, H - 0.3, Math.random()), z = THREE.MathUtils.lerp(-H + 0.3, H - 0.3, Math.random());
    if (blocked(x, z) || Math.hypot(x - p0.x, z - p0.z) < 0.7) continue;
    if (students.some((o) => o !== s && Math.hypot(x - o.holder.position.x, z - o.holder.position.z) < 0.5)) continue;
    if (pathBlocked(p0.x, p0.z, x, z)) continue;
    return new THREE.Vector2(x, z);
  }
  return null;
}
function turnToward(s, yaw, dt, speed = 6) {
  let d = yaw - s.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
  s.yaw += THREE.MathUtils.clamp(d, -speed * dt, speed * dt); s.holder.rotation.y = s.yaw;
  return Math.abs(d) < 0.05;
}
function update(s, dt) {
  const pos = s.holder.position;
  if (s.state === "idle") {
    s.timer -= dt;
    if (s.timer <= 0) { const t = pickTarget(s); if (t) { s.target = t; s.state = "turn"; } else s.timer = 2; }
  } else if (s.state === "turn") {
    if (turnToward(s, Math.atan2(s.target.x - pos.x, s.target.y - pos.z), dt)) { s.state = "walk"; playOn(s.p, s.p.walk, { fade: 0.25 }); }
  } else if (s.state === "walk") {
    const dx = s.target.x - pos.x, dz = s.target.y - pos.z, dist = Math.hypot(dx, dz), step = s.p.walkSpeed * dt;
    turnToward(s, Math.atan2(dx, dz), dt, 4);
    const ahead = students.find((o) => o !== s && Math.hypot(pos.x + dx / dist * 0.3 - o.holder.position.x, pos.z + dz / dist * 0.3 - o.holder.position.z) < 0.26);
    if (ahead && !s.leaving) setIdle(s, 1.5 + Math.random() * 2);
    else if (dist <= step) { pos.x = s.target.x; pos.z = s.target.y; if (s.leaving) return s.leaving(); setIdle(s); }
    else { pos.x += dx / dist * step; pos.z += dz / dist * step; }
  } else if (s.state === "react" && s.faceTo != null) turnToward(s, s.faceTo, dt, 7);
  // 歩いている間だけ、足が床に沈む分を持ち上げる
  s.lift += ((s.state === "walk" ? s.p.lift : 0) - s.lift) * Math.min(1, dt * 8);
  s.p.root.position.y = s.lift;
  stepPuppet(s.p, dt);
}
function react(s) {
  s.state = "react"; s.target = null;
  const c = camera.position, pos = s.holder.position; s.faceTo = Math.atan2(c.x - pos.x, c.z - pos.z);
  playOn(s.p, s.p.react, { once: true, fade: 0.2, onEnd: () => setIdle(s, 3 + Math.random() * 4) });
}
function leave(s) {                                              // ドアまで歩いて帰る
  return new Promise((res) => {
    const t = pickTarget(s, DOOR) || DOOR.clone();
    s.target = t; s.state = "turn"; s.leaving = () => { despawn(s); res(); };
    setTimeout(() => { if (students.includes(s)) { despawn(s); res(); } }, 12000);
  });
}

/* ---------- 来客・衣装（端末に保存） ---------- */
const OUTFIT_KEY = "yl-room-outfit", VISIT_KEY = "yl-room-visit";
const outfitOf = (k) => (LS(OUTFIT_KEY) || {})[k] || STU[k].o[0][0];
function todayVisitors() {
  const d = new Date().toDateString(), v = LS(VISIT_KEY);
  if (v && v.d === d) return v.list;
  const pool = Object.keys(STU).filter((k) => !MAIN.includes(k)), list = [];
  while (list.length < VISIT_MAX) { const k = rnd(pool); if (!list.includes(k)) list.push(k); }
  LS(VISIT_KEY, { d, list }); return list;
}
function saveVisitors() { LS(VISIT_KEY, { d: new Date().toDateString(), list: students.map((s) => s.key).filter((k) => !MAIN.includes(k)) }); }

/* ============================================================
   吹き出し・タップ・カメラ
   ============================================================ */
const headV = new THREE.Vector3();
function screenOf(s, up = 0.12) {
  (s.p.head ?? s.holder).getWorldPosition(headV); headV.y += up; headV.project(camera);
  return { x: (headV.x * 0.5 + 0.5) * innerWidth, y: (-headV.y * 0.5 + 0.5) * innerHeight, front: headV.z < 1 };
}
function say(s, text) {
  s.bubble?.el.remove();
  const el = document.createElement("div"); el.className = "rbub"; el.innerHTML = `<b>${esc(STU[s.key].n)}</b>${esc(text)}`; lobby.appendChild(el);
  s.bubble = { el, until: performance.now() + 3000 };
}
function paintBubbles() {
  for (const s of students) {
    if (!s.bubble) continue;
    if (performance.now() > s.bubble.until) { s.bubble.el.remove(); s.bubble = null; continue; }
    const q = screenOf(s); s.bubble.el.style.transform = `translate(${q.x}px,${q.y}px) translate(-50%,-100%)`; s.bubble.el.style.opacity = q.front ? 1 : 0;
  }
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let down = null;
function onTap(e) {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8 || performance.now() - down.t > 500) return;
  if (lobby.classList.contains("hideui")) return;
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(students.map((s) => s.hit))[0]; if (!hit) return;
  const s = hit.object.userData.s;
  react(s); say(s, rnd(STU[s.key].l));
  if (VOICE[s.key]) { const [n, f] = VOICE[s.key]; playVoice(f(1 + Math.floor(Math.random() * n))); }
}

// 「1/2」ボタン：全体 → 1人ずつ寄る → 全体
let focus = null, focusIdx = -1;
const HOME = { t: new THREE.Vector3(0, 0.35, 0), d: 8.6 };
function setFocus(s) { focus = s; paintFocus(); }
function paintFocus() {
  const b = $("#swap"); if (!b) return;
  b.textContent = focus ? STU[focus.key].n : "全体";
}
function followCamera(dt) {
  if (!focus) return;
  focus.p.root.updateMatrixWorld(); (focus.p.hips ?? focus.holder).getWorldPosition(headV);
  const before = controls.target.clone();
  controls.target.lerp(headV.setY(Math.max(0.2, headV.y + 0.05)), Math.min(1, dt * 4));
  camera.position.add(before.sub(controls.target).negate());        // カメラも一緒についていく
}
function flyTo(t, d) {
  const dir = camera.position.clone().sub(controls.target).normalize();
  const from = { t: controls.target.clone(), p: camera.position.clone() }, toP = t.clone().add(dir.multiplyScalar(d)), t0 = performance.now();
  (function step(now) {
    const k = Math.min(1, (now - t0) / 600), e = 1 - Math.pow(1 - k, 3);
    controls.target.lerpVectors(from.t, t, e); camera.position.lerpVectors(from.p, toP, e);
    if (k < 1) requestAnimationFrame(step);
  })(t0);
}

/* ============================================================
   ボタン（招待・着替え・模様替え・ガチャ）
   ============================================================ */
const credit = () => { const st = SYNC() && Sync.state(); return (st && st.room) || null; };
function paintCredit() {
  const r = credit(), c = $("#rCr"); if (!c) return;
  c.textContent = r ? r.cr.toLocaleString("ja-JP") : "—";
}
function inviteDialog() {
  const here = students.map((s) => s.key);
  const body = `<p class="rnote">遊びに来られるのは${VISIT_MAX}人まで。いっぱいの時は、一番前に来た子が帰ります。</p><div class="rgrid">` +
    Object.keys(STU).filter((k) => !MAIN.includes(k)).map((k) => `<button class="rpick${here.includes(k) ? " on" : ""}" data-k="${k}">${STU[k].n}${here.includes(k) ? "<small>在室</small>" : ""}</button>`).join("") + "</div>";
  const d = pop({ title: "招待", body, buttons: [{ label: "閉じる", cls: "navy" }] });
  d.querySelector(".rgrid").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-k]"); if (!b) return; const k = b.dataset.k; d.close();
    const already = students.find((s) => s.key === k);
    if (already) { flyTo(already.holder.position.clone().setY(0.35), 2.6); setFocus(already); return; }
    const guests = students.filter((s) => !MAIN.includes(s.key));
    if (guests.length >= VISIT_MAX) { say(guests[0], "じゃあ、またね"); leave(guests[0]); }
    toast({ who: "ホシノ", av: "av_hoshino.webp", text: `${STU[k].n}ちゃんを呼んだよ〜。もうすぐ来るからね〜` });
    const s = await spawn(k, DOOR, true); saveVisitors();
    setTimeout(() => say(s, rnd(STU[k].l)), 1200);
  });
}
function dressDialog() {
  const list = students.filter((s) => STU[s.key].o.length > 1);
  const body = `<div class="rlist">` + list.map((s) => `<div class="rrow"><b>${STU[s.key].n}</b><div>` +
    STU[s.key].o.map(([id, l]) => `<button class="rpick sm${s.outfit === id ? " on" : ""}" data-k="${s.key}" data-o="${id}">${l}</button>`).join("") + `</div></div>`).join("") + `</div>`;
  const d = pop({ title: "着替え", body: list.length ? body : '<p class="rnote">今いる子は、着替えがありません</p>', buttons: [{ label: "閉じる", cls: "navy" }] });
  d.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-o]"); if (!b) return;
    const { k, o } = b.dataset, old = students.find((s) => s.key === k); if (!old || old.outfit === o) return;
    d.close();
    const m = LS(OUTFIT_KEY) || {}; m[k] = o; LS(OUTFIT_KEY, m);
    loading(true);
    try {
      const pos = new THREE.Vector2(old.holder.position.x, old.holder.position.z), yaw = old.yaw, wasFocus = focus === old;
      const s = await spawn(k, pos, false); s.yaw = yaw; s.holder.rotation.y = yaw;
      despawn(old); if (wasFocus) setFocus(s);
      react(s); say(s, "どう？似合う？");
    } finally { loading(false); }
  });
}

/* ---------- 模様替え ---------- */
let editing = false;
const marks = {};
function toggleEdit(on = !editing) {
  editing = on; lobby.classList.toggle("redit", on);
  $("#rEdit").classList.toggle("on", on);
  for (const m of Object.values(marks)) m.remove();
  for (const k of Object.keys(marks)) delete marks[k];
  if (!on) return;
  for (const slot of Object.keys(SLOTS)) {
    const b = document.createElement("button"); b.className = "rmark"; b.dataset.slot = slot;
    b.innerHTML = `<span>${CATN[SLOTS[slot].cat]}</span>`; lobby.appendChild(b); marks[slot] = b;
  }
  if (!focus) flyTo(HOME.t, 8);
}
function slotPoint(slot) {
  const s = SLOTS[slot], o = placed[slot];
  if (o) { const b = boxOf(o); return new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y + 0.06, (b.min.z + b.max.z) / 2); }
  if (s.on) { const base = placed[s.on]; if (!base) return null; const b = boxOf(base); return new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y + 0.08, (b.min.z + b.max.z) / 2); }
  const off = s.wall === "back" ? [0, 0, 0.1] : s.wall === "left" ? [0.1, 0, 0] : [0, 0, 0];
  return new THREE.Vector3(s.x + off[0], (s.y || 0) + 0.1, s.z + off[2]);
}
function paintMarks() {
  if (!editing) return;
  for (const [slot, el] of Object.entries(marks)) {
    const p = slotPoint(slot), w = SLOTS[slot].wall && walls.find((x) => x.name === SLOTS[slot].wall);
    if (!p || (w && !w.g.visible)) { el.style.display = "none"; continue; }
    p.project(camera); el.style.display = p.z < 1 ? "" : "none";
    el.style.transform = `translate(${(p.x * 0.5 + 0.5) * innerWidth}px,${(-p.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-50%)`;
  }
}
function slotDialog(slot) {
  const s = SLOTS[slot], own = ownMap(), cur = placeMap()[slot], r = credit();
  const ids = Object.keys(FN).filter(CAT[s.cat]);
  const card = (id) => {
    const has = !!own[id], ra = rarity(id);
    return `<button class="fcard r${ra}${cur === id ? " on" : ""}${has ? "" : " lock"}" data-id="${id}"><img src="${thumb(id)}" alt=""><i>${STAR(ra)}</i><span>${esc(FN[id])}</span>${has ? "" : `<em>交換 ${r ? r.exch[ra] : "—"}pt</em>`}</button>`;
  };
  const body = `<p class="rnote">${r ? `交換ポイント <b>${r.pt}</b>pt　` : ""}持っていない家具は、ガチャのかぶりで貯まるポイントと交換できます</p>
    <div class="fgrid">${s.def === "" || ["deco", "frame", "plant"].includes(s.cat) ? `<button class="fcard${cur ? "" : " on"}" data-id=""><span class="none">なし</span></button>` : ""}${ids.map(card).join("")}</div>`;
  const d = pop({ title: `${CATN[s.cat]}を選ぶ`, body, buttons: [{ label: "閉じる", cls: "navy" }] });
  d.querySelector(".fgrid").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-id]"); if (!b) return; const id = b.dataset.id;
    if (id && !own[id]) {
      if (!SYNC() || !Sync.hasConf()) return toast({ who: "ミカ", av: "av_mika.webp", text: "交換はデータの設定をしてからだよ☆" });
      const j = await Sync.send({ a: "exch", id });
      if (j && j.ok) { toast({ who: "ミカ", av: "av_mika.webp", text: `${FN[id]}と交換したよ☆` }); d.close(); slotDialog(slot); }
      else if (j) toast({ who: "ミカ", av: "av_mika.webp", text: j.error === "point" ? "ポイントが足りないみたい…" : "交換できなかったよ…" });
      return;
    }
    d.close(); place(slot, id);
  });
}
async function place(slot, id) {
  putSlot(slot, id);
  for (const k of Object.keys(SLOTS)) if (SLOTS[k].on === slot) putSlot(k, placeMap()[k]);   // 上に乗っている小物も載せ直す
  calcBlocks(); se.ok();
  if (SYNC() && Sync.hasConf()) {
    const st = Sync.state(); if (st && st.room) st.room.place[slot] = id;
    const j = await Sync.send({ a: "place", slot, id });
    if (!j || !j.ok) { buildFurniture(); }
  }
}

/* ---------- ガチャ ---------- */
const R3 = "bed_double_A bed_double_B couch_pillows armchair_pillows cabinet_medium_decorated shelf_B_large_decorated rug_rectangle_stripes_A rug_rectangle_stripes_B pictureframe_large_B".split(" ");
const R2 = "bed_single_B couch cabinet_medium cabinet_small_decorated shelf_B_large shelf_B_small_decorated shelf_A_big table_medium table_medium_long table_low rug_rectangle_A rug_rectangle_B rug_oval_B lamp_standing pictureframe_large_A chair_C cactus_medium_A cactus_medium_B pictureframe_standing_A".split(" ");
const rarity = (id) => (R3.includes(id) ? 3 : R2.includes(id) ? 2 : 1);
function gachaDialog() {
  const r = credit();
  if (!SYNC() || !Sync.hasConf() || !r) return toast({ who: "ミカ", av: "av_mika.webp", text: "ガチャはデータの設定をしてからだよ☆" });
  const owned = Object.keys(r.own).filter((k) => FN[k]).length, all = Object.keys(FN).length;
  const body = `<div class="gtop"><div><small>クレジット</small><b class="num">${r.cr.toLocaleString("ja-JP")}</b></div><div><small>交換ポイント</small><b class="num">${r.pt}</b></div><div><small>家具</small><b class="num">${owned}/${all}</b></div></div>
    <p class="rnote">★3 ${r.rate[3]}%　★2 ${r.rate[2]}%　10回は★2以上を1つ保証</p>
    <div class="gfeed">${(r.feed || []).map((f) => `<div><span>${esc(f.t)}</span>${esc(f.n)}<b>+${f.a}</b></div>`).join("") || '<div>秘書の機能を使うとクレジットが貯まります</div>'}</div>`;
  pop({ title: "家具ガチャ", body, buttons: [
    { label: `1回 ${r.cost}`, onClick: () => { roll(1); } },
    { label: `10回 ${r.cost * 10}`, onClick: () => { roll(10); } },
  ] });
}
async function roll(n) {
  const r = credit(); if (!r || r.cr < r.cost * n) return toast({ who: "ミカ", av: "av_mika.webp", text: "クレジットが足りないみたい…記録とかタスクで貯まるよ☆" });
  const j = await Sync.send({ a: "gacha", n });
  if (!j || !j.ok) return toast({ who: "ミカ", av: "av_mika.webp", text: "ガチャを回せなかったよ…" });
  paintCredit();
  const top = Math.max(...j.res.map((x) => x.r));
  const d = pop({ title: "結果", body: `<div class="gres${top === 3 ? " gold" : ""}">${j.res.map((x, i) => `<div class="gcard r${x.r}" style="animation-delay:${i * 90}ms"><img src="${thumb(x.id)}" alt=""><i>${STAR(x.r)}</i><span>${esc(FN[x.id])}</span><em>${x.dup ? `+${r.dup[x.r]}pt` : "NEW"}</em></div>`).join("")}</div>`,
    buttons: [{ label: "模様替えする", onClick: () => toggleEdit(true) }, { label: "OK", cls: "navy" }] });
  if (top === 3) se.ok();
}

/* ============================================================
   起動・毎フレーム
   ============================================================ */
function loading(on) { $("#rLoad").classList.toggle("on", on); }
const clock = new THREE.Clock();
let frames = 0, fpsT = 0;
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 1 / 20);
  if (!lobby.classList.contains("on") || document.hidden) return;   // ロビー以外では描かない
  for (const s of students) update(s, dt);
  followCamera(dt);
  controls.update(); updateWalls(); applyLight();
  renderer.render(scene, camera);
  paintBubbles(); paintMarks();
  frames++; fpsT += dt;
  if (fpsT >= 1) {                                               // 重い端末では解像度を少し下げてなめらかさを優先
    const fps = frames / fpsT; lowFor = fps < 40 ? lowFor + 1 : 0;
    if (lowFor >= 3 && pixelRatio > 1.25) { pixelRatio = Math.max(1.25, pixelRatio - 0.25); resize(); lowFor = 0; }
    frames = 0; fpsT = 0;
  }
}
async function start() {
  if (started) return; started = true;
  initScene(); applyLight(true); loop();
  loading(true);
  try {
    await loadFurniture(); buildFurniture();
    await Promise.all([spawn("mika", new THREE.Vector2(-0.45, 0.45)), spawn("hoshino", new THREE.Vector2(0.45, -0.6))]);
    ready = true;
  } catch (e) { console.error(e); toast({ who: "ホシノ", av: "av_hoshino.webp", text: "うへ〜、部屋の読み込みに失敗しちゃった〜。電波を見てね〜" }); }
  finally { loading(false); }
  // 来客は少しずつドアから入ってくる
  for (const k of todayVisitors()) {
    try { await spawn(k, DOOR, true); } catch (e) { console.error(e); }
    await new Promise((r) => setTimeout(r, 1500));
  }
}

/* ---------- 画面のボタン ---------- */
canvas.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
canvas.addEventListener("pointerup", onTap);
lobby.addEventListener("click", (e) => {
  const m = e.target.closest(".rmark"); if (m) { e.stopPropagation(); return slotDialog(m.dataset.slot); }
});
$("#rInvite").addEventListener("click", (e) => { e.stopPropagation(); inviteDialog(); });
$("#rDress").addEventListener("click", (e) => { e.stopPropagation(); dressDialog(); });
$("#rEdit").addEventListener("click", (e) => { e.stopPropagation(); toggleEdit(); });
$("#rGacha").addEventListener("click", (e) => { e.stopPropagation(); gachaDialog(); });
window.addEventListener("ylroom", () => { paintCredit(); if (FURN && !editing) buildFurniture(); });

window.Room = {
  start,
  next() {                                                        // 全体 → 1人ずつ → 全体
    if (!students.length) return null;
    focusIdx = focusIdx + 1 >= students.length ? -1 : focusIdx + 1;
    const s = focusIdx < 0 ? null : students[focusIdx]; setFocus(s);
    if (s) { const p = s.holder.position.clone(); p.y = 0.35; flyTo(p, 2.8); } else flyTo(HOME.t, HOME.d);
    return s ? s.key : null;
  },
};
paintCredit(); paintFocus();
