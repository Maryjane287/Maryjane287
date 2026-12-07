import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/* STREET KINGS: real Mixamo fighters (Adobe Mixamo characters and motion capture).
   Mortal Kombat feel: roster, chained combos, knockdowns, rounds, "FINISH HIM!" cinematic finishers.
   GTA feel: a city split into gang turf, cash for every knockout, wanted stars that bring the SWAT team. */
const $ = id => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = a => a[Math.floor(Math.random() * a.length)];

/* ================= save ================= */
let save = { cash: 0, turf: 0, owned: [], up: { power: 0, health: 0, speed: 0, special: 0 }, crew: ['ace'], pick: 'ace', day: '', streak: 0, best: 0, seen: [] };
try { const s = JSON.parse(localStorage.getItem('streetkings') || 'null'); if (s) save = Object.assign(save, s, { up: Object.assign(save.up, s.up || {}) }); } catch (e) {}
const persist = () => { try { localStorage.setItem('streetkings', JSON.stringify(save)); } catch (e) {} };

/* the crew you can play: each has a signature special move */
const CREW = [
  { id: 'ace',   char: 'remy',     name: 'ACE',   style: 'Street boxer',  special: 'combo', alt: 'bicycle', sname: 'Four Punch Fury', price: 0,    col: 0x20e3ff, hp: 1, pow: 1, spd: 1 },
  { id: 'kenji', char: 'james', name: 'KENJI', style: 'Martial artist', special: 'bicycle', alt: 'hurricane', sname: 'Bicycle Storm', price: 900, col: 0xb6ff3b, hp: .95, pow: 1.05, spd: 1.08 },
  { id: 'vex',   char: 'jennifer',     name: 'VEX',   style: 'Kickboxer',     special: 'aerial', alt: 'flykick', sname: '360 Tornado Kick',     price: 1800, col: 0xff7af5, hp: .9, pow: 1.12, spd: 1.12 },
];
/* the city: six turfs, each owned by a gang with a boss */
const TURFS = [
  { name: 'Neon Row',      gang: 'Red Dogs',    col: 0xff3b3b, thugs: ['bryce', 'brian', 'alex'],boss: { char: 'brute', name: 'TANK', size: 2.02 }, type: 'clear',   line: 'The Red Dogs run the arcades. Knock them out of Neon Row.' },
  { name: 'Lantern Alley', gang: 'Jade Fists',  col: 0x2bd96b, thugs: ['alex', 'james', 'bryce'],     boss: { char: 'arissa', name: 'LOTUS', size: 1.78, her: true }, type: 'survive', line: 'Hold the alley for 40 seconds. Then Lotus comes for you.' },
  { name: 'The Docks',     gang: 'Dock Rats',   col: 0xff8a00, thugs: ['james', 'brian', 'alex'],    boss: { char: 'gasmask', name: 'HOOK', size: 1.92 }, type: 'clear',   line: 'Crates, cranes and the meanest crew on the water.' },
  { name: 'Downtown',      gang: 'Blue Line',   col: 0x3b7bff, thugs: ['swat', 'james', 'brian'],      boss: { char: 'kachujin', name: 'RONIN', size: 1.8, her: true }, type: 'survive', line: 'Dirty cops own downtown. Survive the raid.' },
  { name: 'Casino Strip',  gang: 'Golden Hand', col: 0xffc83d, thugs: [],                    boss: { char: 'joe', name: 'DON VALE', size: 1.9 }, type: 'duel',    line: 'One on one with the Don. Best of three rounds.' },
  { name: 'King Tower',    gang: 'The Kingpin', col: 0xb26bff, thugs: [],                    boss: { char: 'warrok', name: 'GOLIATH', size: 2.5 }, type: 'duel',    line: 'The last boss. Beat Goliath and the city is yours.' },
];
const UPS = [
  { id: 'power', name: 'Power', desc: 'Hit harder' },
  { id: 'health', name: 'Health', desc: 'Take more hits' },
  { id: 'speed', name: 'Speed', desc: 'Move and strike faster' },
  { id: 'special', name: 'Energy', desc: 'Special move charges faster' },
];
const upCost = id => Math.round(150 * Math.pow(1.65, save.up[id]));
const CHAR_H = { remy: 1.8, kachujin: 1.74, brute: 1.95, swat: 1.82, warrok: 2.3, bryce: 1.8, brian: 1.82, drake: 1.83, alex: 1.8, joe: 1.82, gasmask: 1.84, arissa: 1.72, peasant: 1.85, james: 1.84, yaku: 1.8, jennifer: 1.72 };


/* ================= audio ================= */
let ac = null;
function audio() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (ac && ac.state === 'suspended') ac.resume(); }
let noiseBuf = null;
function noise(d, f, v, type = 'lowpass', q = 1) {
  if (!ac) return; const t = ac.currentTime;
  if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const x = noiseBuf.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; }
  const s = ac.createBufferSource(); s.buffer = noiseBuf; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  const g = ac.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
  s.connect(fl); fl.connect(g); g.connect(ac.destination); s.start(t); s.stop(t + d);
}
function tone(f, d, type = 'sine', v = .2, slide = 0, delay = 0) {
  if (!ac) return; const t = ac.currentTime + delay; const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d + .02);
}
const sfx = {
  whoosh() { noise(.14, 1800, .12, 'bandpass', .8); },
  hit(big) { tone(big ? 90 : 130, big ? .25 : .16, 'sine', .55, -60); noise(big ? .16 : .1, big ? 900 : 1600, .45); },
  block() { tone(420, .08, 'square', .1, -200); noise(.06, 3000, .2, 'highpass'); },
  ko() { tone(60, 1.2, 'sine', .6, -30); noise(.8, 400, .4); },
  fire() { tone(220, .5, 'sawtooth', .12, 500); noise(.4, 2500, .15, 'bandpass', 2); },
  coin() { tone(1320, .07, 'square', .06); tone(1760, .12, 'square', .06, 0, .06); },
  bell() { [880, 660].forEach((f, i) => tone(f, .7, 'triangle', .18, 0, i * .18)); },
};

/* ================= renderer & scene ================= */
const stage = $('stage'), canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x1a0b2e, .045);
scene.background = new THREE.Color(0x12081f);
const camera = new THREE.PerspectiveCamera(48, 9 / 16, .1, 200);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .9, .5, .72);
composer.addPass(bloom);
composer.addPass(new OutputPass());
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
canvas.addEventListener('pointerdown', e => { if (mode !== 'fight' && mode !== 'finish') return; const r = stage.getBoundingClientRect(); strikeSide(e.clientX < r.left + r.width / 2 ? -1 : 1); });
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { document.body.classList.remove('kb'); } });
new ResizeObserver(resize).observe(stage);

/* ---------- textures made in code ---------- */
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const windowTex = canvasTex(512, 1024, (g, w, h) => {
  g.fillStyle = '#0b0912'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 4) { g.fillStyle = `rgba(255,255,255,${Math.random() * .025})`; g.fillRect(0, y, w, 4); }
  for (let y = 10; y < h; y += 15) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y - 3, w, 2);
    for (let x = 6; x < w; x += 9) {
      const r = Math.random(); if (r < .62) { g.fillStyle = '#0e0c16'; g.fillRect(x, y, 5, 8); continue; }
      const c = r < .86 ? [255, 196 + Math.random() * 30, 120] : r < .95 ? [170, 210, 255] : [255, 120, 190]; const a = rnd(.35, .95);
      g.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; g.fillRect(x, y, 5, 8);
    } }
});
windowTex.wrapS = windowTex.wrapT = THREE.RepeatWrapping;
const groundTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#1a1622'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * .05})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, rnd(20, 70), rnd(8, 24), 0, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 2; for (let x = 0; x < w; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
});
groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.repeat.set(12, 12);
function signTex(word, col) {
  return canvasTex(512, 160, (g, w, h) => {
    g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(0, 0, w, h);
    g.font = 'bold 110px "Bebas Neue", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = col; g.shadowBlur = 24; g.fillStyle = col; g.fillText(word, w / 2, h / 2 + 6);
    g.shadowBlur = 0; g.fillStyle = '#fff'; g.globalAlpha = .7; g.fillText(word, w / 2, h / 2 + 6);
  });
}

/* ---------- arena ---------- */
const ARENA = 9;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ map: groundTex, color: 0x8c80a0, roughness: .18, metalness: .55 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
// kerb lines
for (const z of [-2.6, 2.4]) { const k = new THREE.Mesh(new THREE.BoxGeometry(120, .12, .35), new THREE.MeshStandardMaterial({ color: 0x2a2236, roughness: .6 })); k.position.set(0, .06, z); scene.add(k); }
// buildings behind (one skyline, re-coloured and moved per turf)
const bGeo = new THREE.BoxGeometry(1, 1, 1);
const bMat = new THREE.MeshStandardMaterial({ color: 0x1c1430, emissive: 0xffffff, emissiveMap: windowTex, emissiveIntensity: .9, roughness: .9, map: windowTex });
const skyline = new THREE.Group(); scene.add(skyline);
for (let i = 0; i < 26; i++) {
  const w = rnd(4, 8), h = rnd(10, 34), d = rnd(4, 7);
  const m = new THREE.Mesh(bGeo, bMat); m.scale.set(w, h, d);
  const row = i % 2; m.position.set(-46 + i * 3.7 + rnd(-1, 1), h / 2, -10 - row * 9 - rnd(0, 4)); skyline.add(m);
}
let signs = [], themeGroup = null, flashers = [];
const stdMat = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .7, metalness: .2 }, o));
const glowMat = c => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
function addSign(g, w, c, x, y, z, s = 1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(4.4 * s, 1.38 * s), new THREE.MeshBasicMaterial({ map: signTex(w, c), transparent: true, toneMapped: false }));
  m.position.set(x, y, z); g.add(m); signs.push(m);
  const l = new THREE.PointLight(new THREE.Color(c), 6, 12, 1.6); l.position.set(x, y - .4, z + 1.2); g.add(l);
}
/* every turf has its own scenery */
const THEMES = [
  { fog: 0x1a0b2e, bg: 0x12081f, win: 0xffffff, rimA: 0xff2d95, rimB: 0x20e3ff, rain: true, signs: [['KINGS', '#ff2d95', -5.5, 5.2, -7.8], ['24 / 7', '#20e3ff', 3.8, 4.2, -7.6], ['ARCADE', '#b26bff', -11, 7, -9.5], ['PLAY', '#ffb000', 9, 6.5, -9], ['GYM', '#2bd96b', 0, 8.5, -11]],
    build(g) { for (let i = 0; i < 6; i++) { const cab = new THREE.Mesh(bGeo, stdMat(0x15101f)); cab.scale.set(.8, 1.9, .7); cab.position.set(-9 + i * 3.6, .95, -3.6); g.add(cab); const scr = new THREE.Mesh(new THREE.PlaneGeometry(.6, .45), glowMat([0xff2d95, 0x20e3ff, 0xffb000][i % 3])); scr.position.set(-9 + i * 3.6, 1.45, -3.24); g.add(scr); flashers.push({ m: scr, k: i }); } } },
  { fog: 0x2a0a06, bg: 0x1a0604, win: 0xffc070, rimA: 0xff3b1f, rimB: 0xffb000, rain: true, signs: [['NOODLES', '#ff3b1f', -5, 5, -7.8], ['MARKET', '#ffb000', 5, 6, -8.5], ['TEA', '#2bd96b', -11, 6.8, -9.4], ['LUCKY', '#ff2d95', 10, 5, -9]],
    build(g) { // strings of red paper lanterns over the alley
      for (let r = 0; r < 3; r++) for (let i = 0; i < 14; i++) { const x = -13 + i * 2, y = 3.4 + r * .7 + Math.sin(i * .7) * .25; const l = new THREE.Mesh(new THREE.SphereGeometry(.22, 12, 8), glowMat(r === 1 ? 0xffb000 : 0xff3b1f)); l.scale.y = 1.3; l.position.set(x, y, -3.2 - r * 1.6); g.add(l); flashers.push({ m: l, k: i + r, soft: true }); }
      for (let i = 0; i < 5; i++) { const st = new THREE.Mesh(bGeo, stdMat(0x5a1d12)); st.scale.set(1.8, 1, 1); st.position.set(-10 + i * 5, .5, -3.8); g.add(st); const roof = new THREE.Mesh(bGeo, stdMat(0xb32020)); roof.scale.set(2.1, .12, 1.4); roof.position.set(-10 + i * 5, 2.1, -3.7); roof.rotation.x = .25; g.add(roof); } } },
  { fog: 0x0a1820, bg: 0x06121a, win: 0xffd28a, rimA: 0xff8a00, rimB: 0x3bd1ff, rain: true, signs: [['DOCK 9', '#ff8a00', -4, 6.5, -9], ['NO ENTRY', '#ff3b3b', 7, 4.5, -8]],
    build(g) { // stacked shipping containers and a crane
      const cols = [0xb5432a, 0x2a5fb5, 0x2f8a4a, 0xc79a2a, 0x7a2ab5];
      for (let i = 0; i < 9; i++) for (let h = 0; h < 1 + (i % 3); h++) { const c = new THREE.Mesh(bGeo, stdMat(cols[(i + h) % 5], { roughness: .55, metalness: .5 })); c.scale.set(5.8, 2.4, 2.4); c.position.set(-20 + i * 6.2, 1.2 + h * 2.45, -6 - (i % 2) * 2.6); g.add(c); }
      const cm = stdMat(0xffb000, { metalness: .6 }); const tower = new THREE.Mesh(bGeo, cm); tower.scale.set(1, 22, 1); tower.position.set(12, 11, -14); g.add(tower);
      const arm = new THREE.Mesh(bGeo, cm); arm.scale.set(26, .9, .9); arm.position.set(3, 21.5, -14); g.add(arm);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(.4), glowMat(0xff3b3b)); lamp.position.set(-10, 22, -14); g.add(lamp); flashers.push({ m: lamp, k: 0, blink: true });
      const water = new THREE.Mesh(new THREE.PlaneGeometry(200, 60), new THREE.MeshStandardMaterial({ color: 0x041018, roughness: .05, metalness: .9 })); water.rotation.x = -Math.PI / 2; water.position.set(0, -.6, -40); g.add(water); } },
  { fog: 0x081026, bg: 0x050a1c, win: 0xbfe0ff, rimA: 0xff1f3d, rimB: 0x1f5bff, rain: true, signs: [['POLICE', '#3b7bff', -5, 5.5, -8], ['DOWNTOWN', '#ffffff', 6, 7, -9.5], ['BANK', '#ffc83d', -12, 6, -9.5]],
    build(g) { // parked squad cars with flashing light bars, and barriers
      for (let i = 0; i < 4; i++) { const x = -12 + i * 8; const body = new THREE.Mesh(bGeo, stdMat(0x101420, { metalness: .7, roughness: .3 })); body.scale.set(4.2, .9, 1.8); body.position.set(x, .65, -4.4); g.add(body);
        const top = new THREE.Mesh(bGeo, stdMat(0xe8e8f0, { metalness: .5, roughness: .3 })); top.scale.set(2.2, .6, 1.6); top.position.set(x - .2, 1.4, -4.4); g.add(top);
        const r = new THREE.Mesh(bGeo, glowMat(0xff1f3d)); r.scale.set(.5, .15, .5); r.position.set(x - .55, 1.78, -4.4); g.add(r); flashers.push({ m: r, k: i, siren: 0 });
        const b = new THREE.Mesh(bGeo, glowMat(0x1f5bff)); b.scale.set(.5, .15, .5); b.position.set(x + .15, 1.78, -4.4); g.add(b); flashers.push({ m: b, k: i, siren: 1 });
        const bar = new THREE.Mesh(bGeo, stdMat(0xffffff)); bar.scale.set(2.4, .35, .12); bar.position.set(x + 4, .7, -3.2); g.add(bar); }
    } },
  { fog: 0x241a04, bg: 0x140e02, win: 0xffe08a, rimA: 0xffc83d, rimB: 0xff2d95, rain: false, signs: [['CASINO', '#ffc83d', -4.5, 6, -8.2, 1.3], ['JACKPOT', '#ff2d95', 7, 5, -8.6], ['777', '#ff3b1f', -12, 6, -9.4], ['VIP', '#20e3ff', 12, 7.5, -9.8]],
    build(g) { // rows of marquee bulbs and a red carpet
      for (let i = 0; i < 40; i++) { const bulb = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6), glowMat(0xfff0b0)); bulb.position.set(-14 + i * .7, 3.6, -3.4); g.add(bulb); flashers.push({ m: bulb, k: i, chase: true }); }
      const carpet = new THREE.Mesh(new THREE.PlaneGeometry(60, 1.6), stdMat(0x8a0016, { roughness: .9 })); carpet.rotation.x = -Math.PI / 2; carpet.position.set(0, .015, -1.1); g.add(carpet);
      for (let i = 0; i < 6; i++) { const col = new THREE.Mesh(new THREE.CylinderGeometry(.25, .25, 3.4, 16), stdMat(0xd4af37, { metalness: .9, roughness: .25 })); col.position.set(-12 + i * 5, 1.7, -3.8); g.add(col); } } },
  { fog: 0x14082a, bg: 0x0a0418, win: 0xd0b0ff, rimA: 0xb26bff, rimB: 0x20e3ff, rain: true, roof: true, signs: [['KING', '#b26bff', 0, 4.2, -9, 1.4]],
    build(g) { // a rooftop high above the city: helipad, railings, a big moon
      const pad = new THREE.Mesh(new THREE.RingGeometry(3, 3.25, 48), glowMat(0xb26bff)); pad.rotation.x = -Math.PI / 2; pad.position.y = .02; g.add(pad);
      const h = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.2), new THREE.MeshBasicMaterial({ map: signTex('H', '#ffffff'), transparent: true, toneMapped: false })); h.rotation.x = -Math.PI / 2; h.position.y = .03; g.add(h);
      for (let i = 0; i < 30; i++) { const post = new THREE.Mesh(bGeo, stdMat(0x333344, { metalness: .8 })); post.scale.set(.08, 1.1, .08); post.position.set(-15 + i, .55, -3.4); g.add(post); }
      const rail = new THREE.Mesh(bGeo, glowMat(0xb26bff)); rail.scale.set(30, .06, .06); rail.position.set(0, 1.1, -3.4); g.add(rail);
      const moon = new THREE.Mesh(new THREE.SphereGeometry(4, 32, 16), glowMat(0xfff4dc)); moon.position.set(-18, 22, -60); g.add(moon); } },
];
/* ---------- things to jump on: every turf has its own crates, rocks and ledges ---------- */
let PLATS = [], PLATV = [], platGroup = null;
const PLAT_LAYOUT = [
  [{ x: -3.54, w: 1.7, h: .95, c: 0x6b4a2a, edge: 0xff2d95, kind: 'crate' }, { x: 3.13, w: 2.4, h: 1.15, c: 0x2c4a3a, edge: 0x20e3ff, kind: 'dumpster' }, { x: 7.9, w: 2.2, h: 2.5, c: 0x2a2236, edge: 0xff2d95, kind: 'ledge' }, { x: -8.0, w: 2, h: 2.1, c: 0x2a2236, edge: 0x20e3ff, kind: 'ledge' }],
  [{ x: -4.08, w: 1.6, h: .8, c: 0x6b3a1a, edge: 0xffb000, kind: 'crate' }, { x: 3.67, w: 2.6, h: 1.3, c: 0x4a4440, edge: 0xff3b1f, kind: 'rock' }, { x: -7.8, w: 2.4, h: 2.4, c: 0x5a1d12, edge: 0xffb000, kind: 'ledge' }, { x: 8.0, w: 2, h: 2, c: 0x4a4440, edge: 0xff3b1f, kind: 'rock' }],
  [{ x: -3.13, w: 1.8, h: 1, c: 0x7a5a2a, edge: 0xff8a00, kind: 'crate' }, { x: 4.08, w: 2.4, h: 1.5, c: 0xb5432a, edge: 0x3bd1ff, kind: 'container' }, { x: -7.7, w: 2.6, h: 2.6, c: 0x2a5fb5, edge: 0xff8a00, kind: 'container' }, { x: 8.1, w: 1.8, h: 2.2, c: 0x7a5a2a, edge: 0x3bd1ff, kind: 'crate' }],
  [{ x: -3.81, w: 3, h: 1.1, c: 0x101420, edge: 0x1f5bff, kind: 'car' }, { x: 3.26, w: 1.6, h: .85, c: 0x6b4a2a, edge: 0xff1f3d, kind: 'crate' }, { x: 7.8, w: 2.4, h: 2.3, c: 0x202838, edge: 0x1f5bff, kind: 'ledge' }, { x: -8.1, w: 1.8, h: 1.9, c: 0x6b4a2a, edge: 0xff1f3d, kind: 'crate' }],
  [{ x: -3.4, w: 2.6, h: .8, c: 0x8a0016, edge: 0xffc83d, kind: 'stage' }, { x: 3.54, w: 1.6, h: 1.4, c: 0x2a1a40, edge: 0xff2d95, kind: 'slot' }, { x: 7.9, w: 2.2, h: 2.4, c: 0x2a1a40, edge: 0xffc83d, kind: 'ledge' }, { x: -8.0, w: 2, h: 2, c: 0x8a0016, edge: 0xff2d95, kind: 'stage' }],
  [{ x: -3.4, w: 2.2, h: 1.1, c: 0x50505e, edge: 0xb26bff, kind: 'vent' }, { x: 3.67, w: 1.8, h: .9, c: 0x3a3a48, edge: 0x20e3ff, kind: 'vent' }, { x: -7.8, w: 2.4, h: 2.6, c: 0x50505e, edge: 0xb26bff, kind: 'vent' }, { x: 8.0, w: 2, h: 2.1, c: 0x3a3a48, edge: 0x20e3ff, kind: 'vent' }],
];
const crateTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#8a6a44'; g.fillRect(0, 0, w, h); g.strokeStyle = '#4a3420'; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14);
  g.beginPath(); g.moveTo(10, 10); g.lineTo(w - 10, h - 10); g.stroke();
  for (let y = 0; y < h; y += 32) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, y, w, 3); }
});
const panelTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 22) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x, 0, 5, h); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + 6, 0, 2, h); }
  for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(${60 + Math.random() * 60},${30 + Math.random() * 30},10,${Math.random() * .35})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, rnd(2, 14), 0, 7); g.fill(); }
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 14, w, 14);
});
const rockTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#5a5450'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { const v = Math.random() * 60 + 50; g.fillStyle = `rgb(${v},${v - 4},${v - 8})`; g.fillRect(Math.random() * w, Math.random() * h, rnd(2, 9), rnd(2, 9)); }
});
function buildPlats(i) {
  if (platGroup) scene.remove(platGroup); platGroup = new THREE.Group(); scene.add(platGroup); PLATS = []; PLATV = [];
  for (const d of PLAT_LAYOUT[i]) {
    const tex = d.kind === 'crate' ? crateTex : d.kind === 'rock' ? rockTex : d.kind === 'stone' ? brickTex : d.kind === 'car' ? null : panelTex;
    const m = new THREE.Mesh(bGeo, stdMat(tex === crateTex || tex === rockTex ? 0xffffff : d.c, { map: tex, roughness: d.kind === 'car' || d.kind === 'container' ? .35 : .85, metalness: d.kind === 'car' || d.kind === 'container' || d.kind === 'vent' ? .6 : .1 }));
    m.scale.set(d.w, d.h, 1.3); m.position.set(d.x, d.h / 2, -2.2); m.castShadow = m.receiveShadow = true; platGroup.add(m);
    const edge = new THREE.Mesh(bGeo, glowMat(d.edge)); edge.scale.set(d.w + .04, .05, 1.34); edge.position.set(d.x, d.h, -2.2); platGroup.add(edge);
    if (d.kind === 'slot') { const scr = new THREE.Mesh(new THREE.PlaneGeometry(d.w * .7, .5), glowMat(0xffc83d)); scr.position.set(d.x, d.h * .65, -1.54); platGroup.add(scr); flashers.push({ m: scr, k: 1 }); }
    if (d.kind === 'car') { for (const s of [-1, 1]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(.36, .36, .3, 16), stdMat(0x0a0a0a)); wh.rotation.x = Math.PI / 2; wh.position.set(d.x + s * d.w * .32, .36, -1.53); platGroup.add(wh); }
      const r = new THREE.Mesh(bGeo, glowMat(0xff1f3d)); r.scale.set(.4, .14, .4); r.position.set(d.x - .3, d.h + .07, -2.2); platGroup.add(r); flashers.push({ m: r, k: 0, siren: 0 });
      const b = new THREE.Mesh(bGeo, glowMat(0x1f5bff)); b.scale.set(.4, .14, .4); b.position.set(d.x + .3, d.h + .07, -2.2); platGroup.add(b); flashers.push({ m: b, k: 0, siren: 1 }); }
    PLATV.push({ x0: d.x - d.w / 2, x1: d.x + d.w / 2, top: d.h });
  }
}
// leap up and over a crate or ledge that is in the way, like a free runner
function vault(e) { e.vy = 12.5; e.air = true; e.vx = e.walk * 3; e.state = 'air'; e.cur = null; e.play('jump', .1, true, 1); e.startFlip(1, 1); dust(e, .3); }
function groundAt(x) { let g = 0; for (const p of PLATS) if (x >= p.x0 - .15 && x <= p.x1 + .15) g = Math.max(g, p.top); return g; }
let themeNow = -1;
function applyTheme(i) {
  if (themeNow === i) return; themeNow = i; const T = THEMES[i];
  if (themeGroup) { scene.remove(themeGroup); themeGroup.traverse(o => { o.geometry?.dispose?.(); }); }
  themeGroup = new THREE.Group(); signs = []; flashers = []; scene.add(themeGroup);
  for (const sg of T.signs) addSign(themeGroup, ...sg);
  T.build(themeGroup); buildPlats(i);
  scene.fog.color.set(T.fog); scene.background.set(T.bg); bMat.emissive.set(T.win);
  skyline.position.y = T.roof ? -26 : 0; skyline.scale.y = T.roof ? .8 : 1;
  rimPink.color.set(T.rimA); rimCyan.color.set(T.rimB); rain.visible = T.rain;
}
function themeTick(tt) {
  for (const f of flashers) {
    if (f.siren !== undefined) f.m.visible = (Math.floor(tt * 6 + f.k) % 2) === f.siren;
    else if (f.chase) f.m.visible = (Math.floor(tt * 8) + f.k) % 4 !== 0;
    else if (f.blink) f.m.visible = Math.sin(tt * 3) > 0;
    else if (f.soft) f.m.scale.setScalar(1 + Math.sin(tt * 2 + f.k) * .06);
    else f.m.material.color.setHSL(((tt * .1 + f.k * .17) % 1), .9, .6);
  }
}
// street lamps
const lamps = [];
for (const x of [-7.5, 7.5]) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, 5.2), new THREE.MeshStandardMaterial({ color: 0x222233, metalness: .8, roughness: .3 })); pole.position.set(x, 2.6, -2.9); scene.add(pole);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.18), new THREE.MeshBasicMaterial({ color: 0xfff0c8, toneMapped: false })); bulb.position.set(x, 5.2, -2.6); scene.add(bulb);
  const sl = new THREE.SpotLight(0xffe2b0, 40, 14, .7, .6, 1.4); sl.position.set(x, 5.1, -2.6); sl.target.position.set(x * .5, 0, 0); scene.add(sl, sl.target); lamps.push(pole, bulb);
}
// lights
scene.add(new THREE.HemisphereLight(0x8a70ff, 0x301020, .9));
const fill = new THREE.DirectionalLight(0xfff0f4, 1.1); fill.position.set(0, 2.6, 9); scene.add(fill, fill.target);
const key = new THREE.DirectionalLight(0xffd6f0, 2); key.position.set(3, 9, 6); key.castShadow = true;
key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -2, near: 1, far: 30 }); key.shadow.bias = -.0005; scene.add(key);
const rimPink = new THREE.PointLight(0xff2d95, 14, 10, 1.5); rimPink.position.set(5, 2.5, -2); scene.add(rimPink);
const rimCyan = new THREE.PointLight(0x20e3ff, 14, 10, 1.5); rimCyan.position.set(-5, 2.5, -2); scene.add(rimCyan);
// rain
const RAIN = 1400, rainGeo = new THREE.BufferGeometry(), rainPos = new Float32Array(RAIN * 6);
for (let i = 0; i < RAIN; i++) { const x = rnd(-14, 14), y = rnd(0, 14), z = rnd(-8, 6); rainPos.set([x, y, z, x - .04, y - .45, z], i * 6); }
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x9fb7ff, transparent: true, opacity: .35 }));
scene.add(rain);

/* ---------- effects ---------- */
const sparks = [];
const sparkGeo = new THREE.SphereGeometry(.035, 6, 4);
function burst(pos, col, n = 18, speed = 5, ringOn = true) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: col, toneMapped: false, transparent: true }));
    m.position.copy(pos); scene.add(m);
    const v = new THREE.Vector3(rnd(-1, 1), rnd(-.4, 1.2), rnd(-1, 1)).normalize().multiplyScalar(rnd(speed * .4, speed));
    sparks.push({ m, v, life: rnd(.25, .5), t: 0 });
  }
  if (!ringOn || true) return;
  const ring = new THREE.Mesh(new THREE.RingGeometry(.05, .12, 24), new THREE.MeshBasicMaterial({ color: col, toneMapped: false, transparent: true, side: THREE.DoubleSide }));
  ring.position.copy(pos); ring.lookAt(camera.position); scene.add(ring); sparks.push({ m: ring, ring: true, t: 0, life: .2 });
}

// ---------- big effects: fire, shockwaves, blood pools ----------
const fireTex = canvasTex(128, 128, (g, w, h) => {
  const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  r.addColorStop(0, 'rgba(255,230,150,.9)'); r.addColorStop(.25, 'rgba(255,150,40,.75)'); r.addColorStop(.55, 'rgba(230,60,10,.4)'); r.addColorStop(1, 'rgba(120,10,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, h);
});
const smokeTex = canvasTex(128, 128, (g, w, h) => {
  const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  r.addColorStop(0, 'rgba(70,64,72,.7)'); r.addColorStop(.6, 'rgba(40,36,44,.35)'); r.addColorStop(1, 'rgba(20,18,24,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, h);
});
const bloodTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = 'rgba(0,0,0,0)'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2, d = i < 6 ? Math.random() * 20 : 30 + Math.random() * 70, x = w / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d * .8, rr = i < 6 ? 50 + Math.random() * 25 : 6 + Math.random() * 22;
    const r = g.createRadialGradient(x, y, 0, x, y, rr); r.addColorStop(0, 'rgba(110,0,8,.95)'); r.addColorStop(.75, 'rgba(80,0,6,.9)'); r.addColorStop(1, 'rgba(60,0,4,0)');
    g.fillStyle = r; g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill();
  }
});
const fxList = [];
function fireBurst(pos, n = 14, size = 1, smoke = true) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireTex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.position.copy(pos).add(new THREE.Vector3(rnd(-.25, .25) * size, rnd(-.2, .3) * size, rnd(-.2, .2)));
    const s0 = rnd(.22, .5) * size; m.scale.setScalar(s0); scene.add(m);
    fxList.push({ m, v: new THREE.Vector3(rnd(-2.2, 2.2) * size, rnd(1, 4.5) * size, rnd(-1, 1)), t: 0, life: rnd(.3, .6), s0, grow: 1.4, kind: 'fire' });
  }
  if (smoke) for (let i = 0; i < Math.ceil(n / 3); i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false }));
    m.position.copy(pos).add(new THREE.Vector3(rnd(-.3, .3), rnd(0, .4), -.1)); const s0 = rnd(.5, .9) * size; m.scale.setScalar(s0); scene.add(m);
    fxList.push({ m, v: new THREE.Vector3(rnd(-.6, .6), rnd(.8, 1.8), 0), t: 0, life: rnd(.9, 1.4), s0, grow: 2.2, kind: 'smoke' });
  }
}
function shockRing(x, z, col = 0xffa030, size = 1) {
  const m = new THREE.Mesh(new THREE.RingGeometry(.3, .38, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, .04, z); scene.add(m);
  fxList.push({ m, t: 0, life: .4, s0: 1, grow: 3 * size, kind: 'ring' });
}
function bloodPool(f) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({ map: bloodTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2; m.rotation.z = rnd(0, 6.28); m.position.set(f.x + Math.sign(f.kb || 1) * .7, groundAt(f.x) + .015, f.z); m.scale.setScalar(.05); scene.add(m);
  const fx = { m, t: 0, life: 99, s0: 1, kind: 'pool', owner: f }; fxList.push(fx); return fx;
}
function updateFx(dt) {
  for (const f of fxList) {
    f.t += dt; const k = f.t / f.life;
    if (f.kind === 'pool') {
      f.m.scale.setScalar(Math.min(1, .05 + f.t * .8) * 1.1);
      if (f.owner && f.owner.gone) { f.owner = null; f.fadeT = 0; }
      if (f.fadeT !== undefined) { f.fadeT += dt; f.m.material.opacity = Math.max(0, 1 - f.fadeT / 1.5); if (f.fadeT > 1.5) f.dead = true; }
    } else if (f.kind === 'ring') { const sc = 1 + k * f.grow; f.m.scale.setScalar(sc); f.m.material.opacity = 1 - k; if (k >= 1) f.dead = true; }
    else {
      f.m.position.addScaledVector(f.v, dt); f.v.multiplyScalar(Math.pow(.15, dt)); if (f.kind === 'fire') f.v.y += 2 * dt;
      f.m.scale.setScalar(f.s0 * (1 + k * f.grow)); f.m.material.opacity = f.kind === 'smoke' ? (1 - k) * .8 : 1 - k * k;
      if (f.kind === 'fire') f.m.material.color.setRGB(1, .85 - k * .5, .6 - k * .6);
      if (k >= 1) f.dead = true;
    }
    if (f.dead) { scene.remove(f.m); f.m.material.dispose(); if (f.kind === 'ring' || f.kind === 'pool') f.m.geometry.dispose(); }
  }
  for (let i = fxList.length - 1; i >= 0; i--) if (fxList[i].dead) fxList.splice(i, 1);
}
function clearFx() { for (const f of fxList) { scene.remove(f.m); f.m.material.dispose(); } fxList.length = 0; }

// ---------- missions: after the street fight, grab the loot, survive the ambush, then break into the hideout ----------
const LAIRS = ['THE ARCADE BASEMENT', 'THE TEMPLE CELLAR', 'THE SHIP HOLD', 'THE EVIDENCE VAULT', 'THE COUNT ROOM', 'THE PENTHOUSE'];
const LOOT = [['THE STOLEN DIAMOND', 0x7ff8ff], ['THE JADE DRAGON', 0x3bff8a], ['THE GOLD WATCH', 0xffc83d], ['THE EVIDENCE CASE', 0x6ba8ff], ['THE CASINO CHIP', 0xff5ad1], ['THE KINGPIN CROWN', 0xffd84a]];
PLAT_LAYOUT.push([{ x: -3.6, w: 1.8, h: 1, c: 0x4a3a32, edge: 0xff6a1a, kind: 'stone' }, { x: 3.4, w: 2.2, h: 1.4, c: 0x3e302a, edge: 0xff6a1a, kind: 'stone' }, { x: -7.9, w: 2.2, h: 2.2, c: 0x3a2c26, edge: 0xffa030, kind: 'stone' }, { x: 8.2, w: 1.6, h: 1.8, c: 0x3a2c26, edge: 0xffa030, kind: 'stone' }]);
const brickTex = canvasTex(512, 256, (g, w, h) => {
  g.fillStyle = '#1a0f0c'; g.fillRect(0, 0, w, h);
  for (let y = 0, r = 0; y < h; y += 32, r++) for (let x = (r % 2) * -32; x < w; x += 64) {
    const v = 40 + Math.random() * 30; g.fillStyle = `rgb(${v + 20},${v * .55},${v * .4})`; g.fillRect(x + 3, y + 3, 58, 26);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 3, y + 22, 58, 7);
  }
});
brickTex.wrapS = brickTex.wrapT = THREE.RepeatWrapping; brickTex.repeat.set(6, 2);
let quest = null, questG = null, lairG = null, torches = [];
const qArrow = document.createElement('div'); qArrow.id = 'qArrow'; qArrow.innerHTML = '<b></b><span></span>';
function startQuest() {
  if (quest) return; bossOut = true; // no more gang reinforcements
  const i = TURFS.indexOf(turf), [lootName, lootCol] = LOOT[i];
  quest = { stage: 'clear', lootName, lootCol, t: 0 };
  $('mission').textContent = 'FINISH OFF THE GANG';
}
function questLoot() {
  const far = PLATV.slice().sort((a, b) => b.top - a.top)[0];
  const x = clamp((far.x0 + far.x1) / 2, -ARENA + 1, ARENA - 1), y = .9;
  questG = new THREE.Group(); scene.add(questG);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.24), new THREE.MeshStandardMaterial({ color: quest.lootCol, emissive: quest.lootCol, emissiveIntensity: 1.4, metalness: .3, roughness: .1 }));
  gem.position.set(x, y, 0); questG.add(gem);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.18, .35, 9, 16, 1, true), new THREE.MeshBasicMaterial({ color: quest.lootCol, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  beam.position.set(x, 4.5, 0); questG.add(beam);
  const l = new THREE.PointLight(quest.lootCol, 6, 4, 1.5); l.position.set(x, y + .3, .2); questG.add(l);
  Object.assign(quest, { stage: 'loot', gem, beam, target: new THREE.Vector3(x, y, -.3), x, y });
  $('mission').textContent = 'GRAB ' + quest.lootName; shout('FIND THE LOOT', '#' + quest.lootCol.toString(16).padStart(6, '0')); say('Grab the loot!');
}
function questDoor() {
  const side = P.x > 0 ? -1 : 1, x = side * 5.4, col = turf.col;
  const g = new THREE.Group(); g.position.set(x, 0, -2.25); questG.add(g);
  const frame = new THREE.Mesh(bGeo, stdMat(0x15101a)); frame.scale.set(1.7, 2.7, .3); frame.position.y = 1.35; g.add(frame);
  const inner = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.4), new THREE.MeshBasicMaterial({ color: 0x050205 })); inner.position.set(0, 1.25, .16); g.add(inner);
  for (const [w, h, px, py] of [[1.75, .07, 0, 2.7], [.07, 2.7, -.86, 1.35], [.07, 2.7, .86, 1.35]]) { const e = new THREE.Mesh(bGeo, glowMat(col)); e.scale.set(w, h, .34); e.position.set(px, py, 0); g.add(e); }
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.4), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); glow.position.set(0, 1.25, .17); g.add(glow);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, .7), new THREE.MeshBasicMaterial({ map: signTex('HIDEOUT', '#' + col.toString(16).padStart(6, '0')), transparent: true, toneMapped: false })); sign.position.set(0, 3.15, .1); g.add(sign);
  Object.assign(quest, { stage: 'door', doorX: x, doorGlow: glow, target: new THREE.Vector3(x, 1.4, -2.25) });
  $('mission').textContent = 'BREAK INTO THE HIDEOUT'; shout('HIDEOUT FOUND', '#20e3ff');
}
function enterLair() {
  quest.stage = 'enter'; mode = 'intro'; const f = $('fade'); f.style.opacity = 1; sfx.whoosh();
  setTimeout(() => {
    const i = TURFS.indexOf(turf);
    for (const e of enemies) e.dispose(); enemies = []; clearFx();
    if (questG) { scene.remove(questG); questG = null; }
    buildLair(i);
    P.x = -4; P.y = 0; P.vy = 0; P.air = false; P.kb = 0; P.state = 'idle'; P.cur = null; P.face = 1;
    camPos.set(0, 1.4, 6); camLook.set(0, 1.6, 0);
    f.style.opacity = 0; quest.stage = 'lair'; quest.target = null;
    shout(LAIRS[i], '#ffa030'); $('mission').textContent = 'TAKE DOWN ' + turf.boss.name;
    setTimeout(() => { mode = 'fight'; bossOut = false; bossArrives(); }, 1300);
  }, 450);
}
function buildLair(i) {
  clearPickups(); dropWeapon('pipe', -1.2);
  lairG = new THREE.Group(); scene.add(lairG);
  skyline.visible = false; if (themeGroup) themeGroup.visible = false; rain.visible = false; lamps.forEach(m => m.visible = false);
  scene.fog.color.set(0x140806); scene.background.set(0x0b0504); ground.material.color.set(0x5a4038);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 10), new THREE.MeshStandardMaterial({ map: brickTex, color: 0x8a6a5a, roughness: .95 })); wall.position.set(0, 5, -3.3); lairG.add(wall);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(40, 8), stdMat(0x0a0504)); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 7, 0); lairG.add(ceil);
  addSign(lairG, turf.gang.toUpperCase(), '#' + turf.col.toString(16).padStart(6, '0'), 0, 4.6, -3.2, .9);
  torches = [];
  for (const x of [-6.4, -2.2, 2.2, 6.4]) {
    const br = new THREE.Mesh(bGeo, stdMat(0x2a1a10, { metalness: .6 })); br.scale.set(.12, .5, .2); br.position.set(x, 2.5, -3.15); lairG.add(br);
    const l = new THREE.PointLight(0xff7a20, 7, 7, 1.4); l.position.set(x, 3.1, -2.6); lairG.add(l);
    torches.push({ x, l, k: Math.random() * 9, acc: 0 });
  }
  // the gang's treasure chest
  const chest = new THREE.Group(); chest.position.set(7.2, 0, -.3);
  const base = new THREE.Mesh(bGeo, stdMat(0x5a3418)); base.scale.set(.9, .5, .55); base.position.y = .25; chest.add(base);
  const lid = new THREE.Mesh(bGeo, stdMat(0x6a3e1c)); lid.scale.set(.92, .2, .57); lid.position.y = .6; chest.add(lid);
  for (const x of [-.3, .3]) { const b = new THREE.Mesh(bGeo, glowMat(0xffc83d)); b.scale.set(.06, .72, .6); b.position.set(x, .36, 0); chest.add(b); }
  lairG.add(chest); quest.chest = chest; quest.lid = lid;
  // chains hanging from the ceiling
  for (const x of [-4.8, 0.6, 5]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 3), stdMat(0x777777, { metalness: .9, roughness: .3 })); c.position.set(x, 5.5, -2.4); lairG.add(c); }
  buildPlats(6);
}
function leaveLair() {
  if (questG) { scene.remove(questG); questG = null; }
  if (lairG) { scene.remove(lairG); lairG = null; torches = []; skyline.visible = true; lamps.forEach(m => m.visible = true); if (themeGroup) themeGroup.visible = true; ground.material.color.set(0x8c80a0); const t = themeNow; themeNow = -1; applyTheme(t); }
  quest = null; qArrow.style.display = 'none'; $('fade').style.opacity = 0;
}
function openChest() {
  if (!quest || !quest.chest || quest.opened) return; quest.opened = true;
  const c = quest.chest.position, pos = new THREE.Vector3(c.x, c.y + .8, c.z);
  quest.lid.rotation.x = -1.1; quest.lid.position.set(0, .75, -.25);
  burst(pos, 0xffc83d, 60, 7); fireBurst(pos, 12, .8, false); sfx.coin();
  cashPop(Math.round(200 * (1 + stars() * .25)), pos); shout('TREASURE!', '#ffc83d');
}
function updateQuest(dt) {
  const tt = performance.now() / 1000;
  for (const t of torches) {
    t.l.intensity = 6 + Math.sin(tt * 13 + t.k) * 1.2 + Math.sin(tt * 31 + t.k) * .8;
    t.acc += dt; if (t.acc > .07) { t.acc = 0; fireBurst(new THREE.Vector3(t.x + rnd(-.05, .05), 2.85, -3.05), 1, .75, false); }
  }
  if (!qArrow.parentNode) stage.appendChild(qArrow);
  if (!quest || !P) { qArrow.style.display = 'none'; return; }
  quest.t += dt;
  if (quest.stage === 'clear' && mode === 'fight' && !enemies.some(e => e.alive && !e.entering)) questLoot();
  if (quest.stage === 'loot') {
    quest.gem.rotation.y += dt * 2.5; quest.gem.position.y = quest.y + Math.sin(tt * 3) * .1;
    if (Math.abs(P.x - quest.x) < .75 && P.y > quest.y - 1.4) {
      const pos = quest.gem.position.clone(); questG.remove(quest.gem, quest.beam); burst(pos, quest.lootCol, 50, 6); fireBurst(pos, 8, .7, false); sfx.coin();
      cashPop(Math.round(150 * (1 + stars() * .25)), pos); shout('GOT IT!', '#ffc83d');
      quest.stage = 'ambush'; quest.target = null; $('mission').textContent = 'AMBUSH! SURVIVE';
      setTimeout(() => { if (mode !== 'fight') return; shout('AMBUSH!', '#ff3b3b'); say('Ambush!'); for (let k = 0; k < 2 + Math.min(2, lvNow()); k++) setTimeout(() => { if (mode === 'fight') spawnEnemy('thug', k % 2 ? -1 : 1, nextThug()); }, k * 300); setTimeout(() => { quest.spawned = true; }, 1500); }, 700);
    }
  }
  if (quest.stage === 'ambush' && quest.spawned && mode === 'fight' && !enemies.some(e => e.alive)) questDoor();
  if (quest.stage === 'door') {
    quest.doorGlow.material.opacity = .25 + Math.sin(tt * 4) * .15;
    if (Math.abs(P.x - quest.doorX) < .7 && P.y < .2 && mode === 'fight') enterLair();
  }
  // objective arrow: points at the target, or bobs over it when it is on screen
  if (quest.target && mode === 'fight') {
    const v = quest.target.clone().add(new THREE.Vector3(0, .7, 0)).project(camera), r = stage.getBoundingClientRect();
    let sx = (v.x + 1) / 2 * r.width, sy = (1 - v.y) / 2 * r.height; const m = 46, on = sx > m && sx < r.width - m && sy > 150 && sy < r.height - 200 && v.z < 1;
    let ang = 90;
    if (!on) { const cx = r.width / 2, cy = r.height / 2; ang = Math.atan2(sy - cy, sx - cx) * 180 / Math.PI; sx = clamp(sx, m, r.width - m); sy = clamp(sy, 160, r.height - 210); }
    else sy -= 10 + Math.abs(Math.sin(tt * 4)) * 14;
    qArrow.style.display = 'block'; qArrow.style.left = sx + 'px'; qArrow.style.top = sy + 'px';
    qArrow.firstChild.style.transform = `translate(-50%,-50%) rotate(${ang}deg)`;
    const d = Math.abs(quest.target.x - P.x); qArrow.lastChild.textContent = d > 1.5 ? Math.round(d) + 'm' : '';
  } else qArrow.style.display = 'none';
}

// ---------- grabs, weapons and the low-health super ----------
function grab(e) {
  e.state = 'grabbed'; e.t = 0; e.walk = 0; e.kb = 0; e.tellT = 0; e.cur = null; e.play('hitbody', .08, false, .5);
  P.holding = e; P.face = e.x > P.x ? 1 : -1; P.nextStr = 'PPK'; P.attack(has('muayknee') ? 'muayknee' : 'tripleknee');
  shout('GRAB!', '#ffc83d'); moveLearned('Grab and Throw');
}
const WEAPONS = {
  bat:    { name: 'BASEBALL BAT', len: .95, r: .045, col: 0x9a6a3a, dmg: 1.9, uses: 8, metal: .1 },
  pipe:   { name: 'LEAD PIPE',    len: .85, r: .03,  col: 0x9aa0a8, dmg: 1.7, uses: 12, metal: .9 },
  bottle: { name: 'BOTTLE',       len: .32, r: .045, col: 0x2f8a3a, dmg: 2.4, uses: 2, metal: 0, glass: 1 },
};
let pickups = [];
function weaponMesh(id) {
  const w = WEAPONS[id], g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(w.r * (w.glass ? .55 : .8), w.r, w.len, 10), stdMat(w.col, { metalness: w.metal, roughness: w.glass ? .1 : .5, transparent: !!w.glass, opacity: w.glass ? .85 : 1 }));
  m.position.y = w.len / 2; g.add(m);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(w.r * .75, w.r * .75, .16, 8), stdMat(0x111111)); grip.position.y = .08; g.add(grip);
  return g;
}
function dropWeapon(id, x) {
  const g = weaponMesh(id); g.rotation.z = Math.PI / 2; g.position.set(x, groundAt(x) + .06, .3); scene.add(g);
  const ring = new THREE.Mesh(new THREE.RingGeometry(.3, .36, 32), new THREE.MeshBasicMaterial({ color: 0xffc83d, transparent: true, opacity: .8, toneMapped: false, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.set(x, groundAt(x) + .03, .3); scene.add(ring);
  pickups.push({ id, x, g, ring });
}
function clearPickups() { for (const pk of pickups) scene.remove(pk.g, pk.ring); pickups = []; }
function equip(f, id) {
  if (f.weapon) unequip(f, false);
  const hand = f.bones.RightHand; if (!hand) return;
  const g = weaponMesh(id); hand.updateWorldMatrix(true, false); const ws = new THREE.Vector3(); hand.getWorldScale(ws);
  g.scale.setScalar(1 / ws.x); g.rotation.set(-Math.PI / 2, 0, 0); g.position.set(0, .08 / ws.x, 0); hand.add(g);
  f.weapon = Object.assign({ id, mesh: g, left: WEAPONS[id].uses }, WEAPONS[id]);
}
function unequip(f, broke) {
  if (!f.weapon) return; const w = f.weapon; w.mesh.parent && w.mesh.parent.remove(w.mesh);
  if (broke) { const pos = new THREE.Vector3(f.x + f.face * .6, f.y + 1.3, f.z); burst(pos, w.glass ? 0x9fffb0 : w.col, 30, 6, false); sfx.block(); if (f.isPlayer) shout(w.name + ' BROKE!', '#ff8a00'); }
  f.weapon = null;
}
function weaponSwing() {
  if (P.air) return P.attack('airkick');
  const seq = ['hook', 'hook', 'vertelbow'].filter(has);
  if (P.state === 'attack') { if (P.t < .04) return; P.wi = ((P.wi || 0) + 1) % seq.length; P.queued = seq[P.wi]; P.nextStr = 'W'; return; }
  if (P.busy) return; P.wi = 0; P.nextStr = 'W'; P.attack(seq[0] || 'hook');
}
function weaponHit(att, def) {
  const w = att.weapon; sfx.hit(true); if (w.metal > .5) sfx.block();
  burst(new THREE.Vector3(def.x, 1.5, def.z), w.glass ? 0x9fffb0 : 0xffffff, 14, 5);
  if (!def.alive && att.isPlayer) moveLearned('Weapon Kill');
  if (--w.left <= 0) unequip(att, true);
}
function updatePickups(dt) {
  const tt = performance.now() / 1000;
  for (const pk of pickups) { pk.g.position.y = groundAt(pk.x) + .1 + Math.sin(tt * 3 + pk.x) * .05; pk.g.rotation.y += dt * 1.5; pk.ring.material.opacity = .5 + Math.sin(tt * 5) * .3; }
  if (!P || P.air || P.busy || mode !== 'fight') return;
  const i = pickups.findIndex(pk => Math.abs(pk.x - P.x) < .55);
  if (i >= 0) { const pk = pickups[i]; scene.remove(pk.g, pk.ring); pickups.splice(i, 1); equip(P, pk.id); shout(WEAPONS[pk.id].name, '#ffc83d'); sfx.coin(); }
}
function streetRage() {
  P.meter = 0; P.rageT = 7; P.hp = Math.min(P.maxHp, P.hp + P.maxHp * .15);
  shout('STREET RAGE!', '#ff3b1f'); say('Street rage!'); flashScreen(.5); slowmo = .25; slowT = .6; shake = .35; sfx.ko(); moveLearned('Street Rage');
  const pos = new THREE.Vector3(P.x, 1, P.z); fireBurst(pos, 30, 1.6); shockRing(P.x, P.z, 0xff3b1f, 3);
  for (const e of enemies) if (e.hittable && Math.abs(e.x - P.x) < 3.2) { const r = e.takeHit(20 * P.power, { dmg: 20, push: 6, react: 'ko', down: true, foot: true, special: true }, P); onHit(P, e, r, { dmg: 20, push: 6, down: true, special: true }); }
  if (has('capkicks')) { P.nextStr = ''; const m = P.meter; P.meter = 1; P.attack('capkicks'); P.meter = m; }
}
function updateSparks(dt) {
  for (const s of sparks) {
    s.t += dt;
    if (s.ring) { const k = 1 + s.t * 14; s.m.scale.set(k, k, k); s.m.material.opacity = 1 - s.t / s.life; }
    else { s.v.y -= 12 * dt; s.m.position.addScaledVector(s.v, dt); s.m.material.opacity = 1 - s.t / s.life; }
    if (s.t > s.life) { scene.remove(s.m); s.m.material.dispose(); s.dead = true; }
  }
  for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].dead) sparks.splice(i, 1);
}

/* ---------- extra sounds and the announcer ---------- */
sfx.siren = () => { tone(700, .45, 'sawtooth', .05, 300); tone(1000, .45, 'sawtooth', .05, -300, .45); };
sfx.cash = () => { tone(1568, .06, 'square', .05); tone(2093, .1, 'square', .05, 0, .05); };
sfx.thud = () => { tone(55, .4, 'sine', .6, -20); noise(.3, 300, .5); };
let voice = null;
function say(text, pitch = .3) {
  try {
    const s = window.speechSynthesis; if (!s) return;
    if (!voice) { const vs = s.getVoices(); voice = vs.find(v => /en-GB|en-US/.test(v.lang) && /male|daniel|david|george|guy/i.test(v.name)) || vs.find(v => /^en/.test(v.lang)) || null; }
    s.cancel(); const u = new SpeechSynthesisUtterance(text); if (voice) u.voice = voice; u.pitch = pitch; u.rate = .82; u.volume = 1; s.speak(u);
  } catch (e) {}
}

/* ================= assets: Mixamo characters and moves ================= */
const ANIMS = {}; // name -> THREE.AnimationClip (bone names without the mixamorig prefix)
const CHARS = {}; // char id -> { scene, height }
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const cleanName = n => n.replace(/^mixamorig\d*[:_]?/, '');
function b64buf(s) { const bin = atob(s), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i); return buf.buffer; }
function loadChar(id) {
  if (CHARS[id]) return CHARS[id].p || Promise.resolve(CHARS[id]);
  const done = g => {
    const sc = g.scene; sc.traverse(o => { o.name = cleanName(o.name); if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    sc.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(sc); const h = box.max.y - box.min.y;
    let hy = 1; sc.traverse(o => { if (o.isBone && o.name === 'Hips') hy = o.position.y; });
    CHARS[id] = { scene: sc, scale: (CHAR_H[id] || 1.8) / h, minY: box.min.y, hipsY: hy, clips: {} }; return CHARS[id];
  };
  const p = fetch(`./models/${id}.glb`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); })
    .catch(() => import(`./models/${id}-data.js`).then(m => b64buf(m.default)))
    .then(buf => new Promise((res, rej) => loader.parse(buf, './', res, rej))).then(done)
    .catch(err => { if (id === 'remy') throw err; console.warn('fighter missing, using stand-in', id); const sub = ['brute', 'peasant', 'warrok', 'gasmask'].includes(id) ? 'swat' : 'remy'; return loadChar(sub).then(r => (CHARS[id] = { scene: r.scene, minY: r.minY, hipsY: r.hipsY, clips: r.clips, scale: r.scale * (CHAR_H[id] || 1.8) / (CHAR_H[sub] || 1.8), standin: sub === 'remy' })); });
  CHARS[id] = { p }; return p;
}
function loadAnims() {
  return import('./models/anims.js').then(m => { for (const [k, j] of Object.entries(m.default)) { const c = THREE.AnimationClip.parse(j); c.name = k; ANIMS[k] = c; } });
}

/* ================= moves ================= */
// hits: moments (0..1 of the clip) when the strike lands. Found automatically from the motion capture when possible.
const MOVES = {
  jab:       { ts: 1.55, dmg: 6,  range: 1.35, push: .6, react: 'hithead', next: 'cross' },
  cross:     { ts: 1.45, dmg: 9,  range: 1.45, push: .9, react: 'hithead', next: 'hook' },
  hook:      { ts: 1.45, dmg: 11, range: 1.4, push: 1.1, react: 'hithead', next: 'uppercut' },
  uppercut:  { ts: 1.35, dmg: 15, range: 1.3, push: 3.5, react: 'ko', down: true },
  kick:      { ts: 1.45, dmg: 12, range: 1.7, push: 1.4, react: 'hitbody', next: 'round', foot: true },
  round:     { ts: 1.35, dmg: 16, range: 1.75, push: 4, react: 'ko', down: true, foot: true },
  combo:     { ts: 1.25, dmg: 9,  range: 1.5, push: .5, react: 'hithead', multi: 4, down: true, special: true },
  hurricane: { ts: 1.15, dmg: 9,  range: 1.95, push: .6, react: 'hitbody', multi: 4, down: true, special: true, foot: true },
  flykick:   { ts: 1.2,  dmg: 28, range: 1.7, push: 6, react: 'ko', down: true, special: true, dash: 5.5, foot: true },
  spin:      { ts: 1.3,  dmg: 18, range: 1.8, push: 5, react: 'ko', down: true, special: true, foot: true },
  // pro kicks (Mixamo MMA and martial arts motion capture)
  mmaround:  { ts: 1.5,  dmg: 13, range: 1.8, push: 1.3, react: 'hithead', next: 'spinback', foot: true },
  spinback:  { ts: 1.45, dmg: 16, range: 1.85, push: 1.8, react: 'hitbody', next: 'flipkick', foot: true },
  flipkick:  { ts: 1.35, dmg: 24, range: 1.9, push: 5, react: 'ko', down: true, foot: true },
  highkick:  { ts: 1.5,  dmg: 14, range: 1.8, push: 1.5, react: 'hithead', next: 'spinback', foot: true },
  sidekick:  { ts: 1.45, dmg: 14, range: 1.9, push: 4, react: 'hitbody', foot: true },
  lowkick:   { ts: 1.6,  dmg: 8,  range: 1.6, push: .5, react: 'hitbody', next: 'highkick', foot: true },
  snapkick:  { ts: 1.5,  dmg: 8,  range: 1.6, push: .8, react: 'hitbody', multi: 2, foot: true },
  dropkick:  { ts: 1.35, dmg: 20, range: 1.9, push: 6, react: 'ko', down: true, dash: 4, foot: true },
  frontflip: { ts: 1.35, dmg: 22, range: 1.9, push: 5, react: 'ko', down: true, dash: 3.5, foot: true },
  bicycle:   { ts: 1.35, dmg: 9,  range: 1.9, push: .8, react: 'hitbody', multi: 3, down: true, special: true, foot: true },
  aerial:    { ts: 1.3,  dmg: 26, range: 1.95, push: 5.5, react: 'ko', down: true, special: true, foot: true },
  airkick:   { ts: 1.5,  dmg: 15, range: 1.8, push: 3.5, react: 'ko', down: true, foot: true, air: true },
  bfupper:   { ts: 2.2,  dmg: 9,  range: 1.6, push: .6, react: 'hithead', multi: 4, down: true },
  lucha:     { ts: 1.9,  dmg: 30, range: 1.9, push: 6, react: 'ko', down: true, special: true, dash: 4.5, foot: true },
  // ---- the big expansion: elbows, knees, sweeps, capoeira, power combos, rolls (T = how long it plays, in seconds)
  rearhook:  { T: .5,  dmg: 9,  range: 1.4, push: .8, react: 'hithead', auto: 1 },
  elbow:     { T: .6,  dmg: 11, range: 1.15, push: 1, react: 'hithead', auto: 1 },
  longhook:  { T: .75, dmg: 12, range: 1.5, push: 1.2, react: 'hithead', auto: 1 },
  bodyhook:  { T: .75, dmg: 11, range: 1.35, push: 1, react: 'hitbody', auto: 1 },
  mmamedium: { T: .6,  dmg: 11, range: 1.6, push: 1.1, react: 'hitbody', auto: 1 },
  elbowupper:{ T: .8,  dmg: 15, range: 1.2, push: 2.5, react: 'hithead', auto: 1 },
  headbutt:  { T: .75, dmg: 16, range: 1.1, push: 2.2, react: 'hithead', auto: 1, hand: 1 },
  uppercutjab:{ T: 1.1, dmg: 9, range: 1.4, push: .7, react: 'hithead', multi: 2, auto: 1 },
  vertelbow: { T: 1.2, dmg: 22, range: 1.2, push: 4, react: 'ko', down: true, big: 1, auto: 1 },
  elbowcombo:{ T: 1.2, dmg: 8,  range: 1.3, push: .5, react: 'hithead', multi: 3, down: true, big: 1, auto: 1 },
  bodycombo: { T: 1,   dmg: 8,  range: 1.4, push: .5, react: 'hitbody', multi: 3, down: true, big: 1, auto: 1 },
  quadcombo: { T: 1,   dmg: 7,  range: 1.45, push: .5, react: 'hithead', multi: 4, down: true, big: 1, auto: 1 },
  eightcombo:{ T: 1.4, dmg: 6,  range: 1.5, push: .4, react: 'hithead', multi: 6, down: true, big: 1, auto: 1 },
  roundrear: { T: .65, dmg: 12, range: 1.75, push: 1.4, react: 'hitbody', foot: true },
  thrustkick:{ T: .8,  dmg: 14, range: 1.95, push: 4, react: 'hitbody', foot: true },
  doublesnap:{ T: 1,   dmg: 8,  range: 1.7, push: .8, react: 'hitbody', multi: 2, foot: true },
  muayknee:  { T: .8,  dmg: 14, range: 1.2, push: 1.6, react: 'hitbody', foot: true, knee: 1 },
  jumpknee:  { T: .85, dmg: 18, range: 1.4, push: 3.5, react: 'ko', down: true, foot: true, knee: 1, air: true, big: 1 },
  tripleknee:{ T: 1.5, dmg: 8,  range: 1.25, push: .6, react: 'hitbody', multi: 3, down: true, foot: true, knee: 1, big: 1 },
  capside:   { T: .7,  dmg: 15, range: 1.85, push: 2, react: 'hitbody', foot: true },
  capspin:   { T: .8,  dmg: 20, range: 1.9, push: 5, react: 'ko', down: true, foot: true, big: 1 },
  frontsweep:{ T: .7,  dmg: 10, range: 1.75, push: 1.5, react: 'ko', down: true, foot: true, low: 1 },
  backsweep: { T: .9,  dmg: 13, range: 1.85, push: 2, react: 'ko', down: true, foot: true, low: 1, big: 1 },
  sweep360:  { T: 1.1, dmg: 16, range: 1.95, push: 2.5, react: 'ko', down: true, foot: true, low: 1, big: 1 },
  rollkick:  { T: 1,   dmg: 20, range: 1.9, push: 5, react: 'ko', down: true, foot: true, dash: 2.5, big: 1 },
  takedown:  { T: 1.5, dmg: 24, range: 1.5, push: 2.5, react: 'ko', down: true, dash: 3.5, auto: 1, big: 1 },
  capkicks:  { T: 2.2, dmg: 8,  range: 2, push: .7, react: 'hitbody', multi: 5, down: true, special: true, foot: true, big: 1 },
  // evasive: no damage, can't be hit while moving
  diveroll:  { T: .7,  evade: 1, dash: 7 },
  sprintroll:{ T: .55, evade: 1, dash: 7.5 },
  cartwheel: { T: .9,  evade: 1, dash: 6, back: 1 },
  capescape: { T: .8,  evade: 1, dash: 5.5, back: 1 },
};
// names the player sees, and how to do each move (the moves list in the city)
const MOVE_INFO = {
  jab: ['Jab', 'Punch'], rearhook: ['Rear Hook', 'Punch'], elbow: ['Elbow Smash', 'Punch'],
  cross: ['Cross', 'Punch, Punch'], longhook: ['Long Hook', 'Punch, Punch'], bodyhook: ['Liver Shot', 'Punch, Punch'], mmamedium: ['Cage Strike', 'Punch, Punch'],
  hook: ['Hook', 'Punch x3'], elbowupper: ['Rising Elbow', 'Punch x3'], headbutt: ['Headbutt', 'Punch x3'],
  uppercut: ['Uppercut', 'Punch x4'], vertelbow: ['Hammer Elbow', 'Punch x4'], uppercutjab: ['Uppercut Jab', 'Punch x4'],
  bfupper: ['Brawler Barrage', 'Punch x5 (half energy)'],
  elbowcombo: ['Elbow Storm', 'Kick, Kick, Punch'], bodycombo: ['Body Breaker', 'Kick, Kick, Punch'], quadcombo: ['Four Hit Rush', 'Kick, Kick, Punch'], eightcombo: ['Eight Hit Fury', 'Kick, Kick, Punch'],
  kick: ['Front Kick', 'Kick'], snapkick: ['Snap Kick', 'Kick'], lowkick: ['Leg Kick', 'Kick'], roundrear: ['Rear Roundhouse', 'Kick'],
  mmaround: ['MMA Roundhouse', 'Kick, Kick'], thrustkick: ['Thrust Kick', 'Kick, Kick'], doublesnap: ['Double Snap', 'Kick, Kick'], muayknee: ['Muay Thai Knee', 'Kick, Kick'],
  spinback: ['Spinning Back Kick', 'Kick x3'], highkick: ['Head Kick', 'Kick x3'], capside: ['Capoeira Side Kick', 'Kick x3'],
  flipkick: ['Flip Kick', 'Kick x4'], round: ['Roundhouse', 'Kick x4'], capspin: ['Capoeira Spin', 'Kick x4'], sweep360: ['360 Sweep', 'Kick x4'], backsweep: ['Back Sweep', 'Kick x4'], rollkick: ['Rolling Thunder', 'Kick x4'], tripleknee: ['Triple Knee', 'Kick x4'],
  sidekick: ['Side Kick', 'Back + Kick'], frontsweep: ['Ankle Sweep', 'Back + Punch'],
  dropkick: ['Drop Kick', 'Run in + Kick'], frontflip: ['Front Flip Kick', 'Run in + Kick'], takedown: ['Spear Takedown', 'Run in + Punch'],
  airkick: ['Flying Kick', 'Jump + Kick'], jumpknee: ['Flying Knee', 'Jump + Punch'],
  diveroll: ['Dive Roll', 'Jump next to an enemy'], sprintroll: ['Shoulder Roll', 'Jump next to an enemy'], cartwheel: ['Cartwheel Escape', 'Back + Jump'], capescape: ['Ginga Escape', 'Back + Jump'],
  combo: ['Four Punch Fury', 'Ace special'], bicycle: ['Bicycle Storm', 'Kenji special'], aerial: ['360 Tornado Kick', 'Vex special'], hurricane: ['Hurricane Kick', 'Special'],
  spin: ['Spinning Heel', 'Boss special'], flykick: ['Flying Kick', 'Special'], lucha: ['Lucha Dive', 'Special from far away'], capkicks: ['Capoeira Storm', 'Special'],
};
const PARKOUR = [['Double Jump Flip', 'Jump twice'], ['Wall Jump', 'Jump at a wall or crate'], ['Assassin Drop', 'Land on an enemy from above'], ['Parry', 'Block just before a hit lands'], ['Grab and Throw', 'Walk into an enemy + P'], ['Weapon Kill', 'Pick up a weapon and KO someone'], ['Juggle', 'Launch them, then hit them in the air'], ['Wall Bounce', 'Smash someone into a crate or wall'], ['Street Rage', 'SPECIAL when your health is low']];
const has = k => !!ANIMS[k] && !!MOVES[k];
// ---------- you choose every move: each button string is its own strike, like a real fighter ----------
const COMBO = {
  P: 'jab', PP: 'cross', PPP: 'hook', PPPP: 'uppercut', PPPPP: 'bfupper', PPPK: 'round', PPPPK: 'eightcombo',
  K: 'snapkick', KK: 'mmaround', KKK: 'spinback', KKKK: 'flipkick', KKKKK: 'sweep360', KKKP: 'vertelbow',
  PK: 'lowkick', PKK: 'roundrear', PKKK: 'capspin', PKKP: 'uppercutjab', PKP: 'rearhook', PKPP: 'bodycombo', PKPK: 'capside',
  PPK: 'muayknee', PPKK: 'highkick', PPKP: 'headbutt', PPKKK: 'rollkick',
  KP: 'elbow', KPP: 'elbowupper', KPPP: 'elbowcombo', KPK: 'doublesnap', KPKK: 'tripleknee', KPKP: 'mmamedium',
  KKP: 'bodyhook', KKPP: 'quadcombo', KKPK: 'backsweep',
  '>P': 'longhook', '>PP': 'takedown', '<P': 'frontsweep', '>K': 'kick', '>KK': 'frontflip', '<K': 'sidekick', '<KK': 'thrustkick',
  jP: 'jumpknee', jK: 'airkick',
};
const ARC_SEQ_ALL = () => ['jab', 'cross', 'roundrear', 'hook', 'spinback', 'elbow', 'highkick', 'uppercut', 'mmaround', 'flipkick', 'headbutt', 'capside', 'bodyhook', 'round', 'vertelbow', 'doublesnap', 'muayknee', 'elbowupper', 'capspin', 'snapkick', 'rearhook', 'backsweep', 'thrustkick', 'tripleknee', 'eightcombo', 'quadcombo', 'elbowcombo', 'bodycombo', 'bfupper', 'jumpknee'];
const COMBO_OF = {}; for (const [k, v] of Object.entries(COMBO)) if (!COMBO_OF[v] || k.length < COMBO_OF[v].length) COMBO_OF[v] = k;
const comboText = str => str.replace(/^j/, 'Jump + ').replace(/^>/, 'Forward + ').replace(/^</, 'Back + ').split('').map(c => c === 'P' ? 'P ' : c === 'K' ? 'K ' : c).join('').trim();

// combo trees: each press moves one level deeper, and every level has several real moves (rotated so you see them all)
let PL = [['jab', 'rearhook', 'elbow'], ['cross', 'longhook', 'bodyhook', 'mmamedium'], ['hook', 'elbowupper', 'headbutt'], ['uppercut', 'vertelbow', 'uppercutjab']];
let KL = [['kick', 'snapkick', 'lowkick', 'roundrear'], ['mmaround', 'thrustkick', 'doublesnap', 'muayknee'], ['spinback', 'highkick', 'capside'], ['flipkick', 'round', 'capspin', 'sweep360', 'backsweep', 'rollkick', 'tripleknee']];
let POWER = ['elbowcombo', 'bodycombo', 'quadcombo', 'eightcombo'];
let CHAIN_P = ['jab', 'cross', 'hook', 'uppercut'], CHAIN_K = ['kick', 'round'];
const rot = {}; // rotate through a pool so a new move comes out each time
function pickRot(pool, tag) { const a = pool.filter(has); if (!a.length) return null; rot[tag] = ((rot[tag] ?? -1) + 1) % a.length; return a[rot[tag]]; }
const levelOf = (k, T) => T.findIndex(l => l.includes(k));
// what comes next after move k, for the AI's chains
function nextOf(k) {
  let i = levelOf(k, PL); if (i >= 0) return i < 3 ? pick(PL[i + 1].filter(has)) : null;
  i = levelOf(k, KL); if (i >= 0) return i < 3 ? pick(KL[i + 1].filter(has)) : (Math.random() < .4 ? pick(POWER.filter(has)) : null);
  return MOVES[k]?.next || null;
}
function setupMoves() {
  for (const k of ['uppercut', 'flipkick', 'elbowupper', 'uppercutjab', 'jumpknee']) if (MOVES[k]) MOVES[k].launch = 1;
  // air motions: keep the body on the physics arc (we do the height ourselves)
  const idleY = (() => { const t = ANIMS.idle?.tracks.find(t => t.name === 'Hips.position'); return t ? t.values[1] : null; })();
  for (const n of ['jump', 'bigflip', 'backflip', 'wallflip', 'jumpknee']) { const c = ANIMS[n]; if (!c || idleY == null) continue; const t = c.tracks.find(t => t.name === 'Hips.position'); if (t) for (let i = 1; i < t.values.length; i += 3) t.values[i] = idleY; }
  // very long motion captures: keep the best part
  for (const [n, end] of [['capkicks', 4.4], ['takedown', 3.1], ['vertelbow', 2.6], ['tripleknee', 3.4], ['capescape', 2.4], ['cartwheel', 2.2], ['uppercutjab', 2.4], ['elbowcombo', 2.6]]) {
    const c = ANIMS[n]; if (!c || c.duration <= end) continue; for (const t of c.tracks) t.trim(0, end); c.duration = end;
  }
  for (const [k, mv] of Object.entries(MOVES)) if (mv.T && ANIMS[k]) mv.ts = ANIMS[k].duration / mv.T;
  // jump-kick in the air uses the flying bicycle kick if we have it
  if (!ANIMS.airkick) { const c = ANIMS.bicycle || ANIMS.flykick; if (c) { ANIMS.airkick = c; } }
  CHAIN_P = PL.map(l => l[0]); CHAIN_K = KL.map(l => l.find(has)).filter(Boolean);
  for (const c of CREW) if (!has(c.special)) c.special = c.alt && has(c.alt) ? c.alt : 'hurricane';
}
for (const [m, str] of Object.entries(COMBO_OF)) if (MOVE_INFO[m]) MOVE_INFO[m][1] = comboText(str);
for (const m of ARC_SEQ_ALL()) if (MOVE_INFO[m]) MOVE_INFO[m][1] = 'Tap toward an enemy';
Object.assign(MOVE_INFO.diveroll, ['Dive Roll', 'Double tap forward']); Object.assign(MOVE_INFO.sprintroll, ['Shoulder Roll', 'Double tap forward']);
Object.assign(MOVE_INFO.cartwheel, ['Cartwheel Escape', 'Double tap back']); Object.assign(MOVE_INFO.capescape, ['Ginga Escape', 'Double tap back']);
const allMoves = () => Object.keys(MOVE_INFO).filter(k => (has(k) || (k === 'airkick' && ANIMS.airkick)) && (COMBO_OF[k] || MOVE_INFO[k][1].includes('special') || MOVE_INFO[k][1].includes('Special') || MOVE_INFO[k][1].includes('Double tap')));
// find when the fist or foot is furthest forward (the moment of impact) by sampling the motion capture
function findHits(ref) {
  const m = SkeletonUtils.clone(CHARS[ref].scene); const mixer = new THREE.AnimationMixer(m);
  const bones = {}; m.traverse(o => { if (o.isBone) bones[o.name] = o; });
  const hips = bones.Hips; const v = new THREE.Vector3(), h = new THREE.Vector3();
  for (const [k, mv] of Object.entries(MOVES)) {
    const clip = ANIMS[k]; if (!clip) continue; mv.dur = clip.duration;
    if (mv.evade) { mv.hits = []; continue; }
    if (mv.auto && !mv.hand) { // is it a punch or a kick? whichever limb reaches furthest
      const a0 = mixer.clipAction(clip); a0.play(); let hf = 0, ff = 0;
      for (let i = 0; i <= 24; i++) { a0.time = clip.duration * i / 24; mixer.update(0); m.updateMatrixWorld(true); hips.getWorldPosition(h);
        for (const p of ['RightHand', 'LeftHand']) if (bones[p]) { bones[p].getWorldPosition(v); hf = Math.max(hf, v.z - h.z); }
        for (const p of ['RightFoot', 'LeftFoot']) if (bones[p]) { bones[p].getWorldPosition(v); ff = Math.max(ff, v.z - h.z); } }
      a0.stop(); mv.foot = ff > hf * 1.05;
    }
    const parts = mv.hand ? ['Head', 'Neck'] : mv.knee ? ['RightLeg', 'LeftLeg', 'RightFoot', 'LeftFoot'] : mv.foot ? ['RightFoot', 'LeftFoot'] : ['RightHand', 'LeftHand'];
    const a = mixer.clipAction(clip); a.play(); const N = 48, ext = [];
    for (let i = 0; i <= N; i++) {
      a.time = clip.duration * i / N; mixer.update(0); m.updateMatrixWorld(true); hips.getWorldPosition(h);
      let best = 0; for (const p of parts) { if (!bones[p]) continue; bones[p].getWorldPosition(v); best = Math.max(best, v.z - h.z); } ext.push(best);
    }
    a.stop();
    const want = mv.multi || 1, peaks = [];
    for (let i = 1; i < N; i++) if (ext[i] >= ext[i - 1] && ext[i] >= ext[i + 1] && ext[i] > Math.max(...ext) * .6) peaks.push(i);
    peaks.sort((x, y) => ext[y] - ext[x]); let hits = peaks.slice(0, want).sort((x, y) => x - y).map(i => i / N);
    if (hits.length < want) hits = Array.from({ length: want }, (_, i) => .3 + i * (.45 / Math.max(1, want - 1)));
    mv.hits = hits;
  }
}

/* ================= fighters ================= */
const ringGeo = new THREE.RingGeometry(.42, .55, 40);
class Fighter {
  constructor(o) {
    Object.assign(this, { char: o.char, isPlayer: !!o.isPlayer, boss: !!o.boss, name: o.name, col: o.col, maxHp: o.hp, hp: o.hp, power: o.power, spd: o.spd, meterRate: o.meterRate || 1, x: o.x, z: o.z || 0, face: o.face, special: o.special, her: o.her });
    const C = CHARS[o.char]; this.C = C;
    this.root = new THREE.Group(); scene.add(this.root);
    this.model = SkeletonUtils.clone(C.scene); const k = C.scale * (o.size || CHAR_H[o.char]) / (CHAR_H[o.char] || 1.8); this.model.scale.setScalar(k); this.model.position.y = -(C.minY || 0) * k;
    this.mats = [];
    this.model.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.material.transparent = false; if (m.material.emissive) this.mats.push(m.material);
      // gang colours: enemies wear their gang's shirt
      if (!o.isPlayer && C.standin && /Top/i.test(m.name)) { m.material.map = null; m.material.color.set(o.col).multiplyScalar(.75); }
      if (!o.isPlayer && C.standin && /Bottom/i.test(m.name)) { m.material.color.set(0x2a2a33); } } });
    // flip pivot at hip height: lets anyone somersault, wall-flip and roll like an assassin
    this.pivot = new THREE.Group(); this.pivot.position.y = 1; this.model.position.y -= 1; this.pivot.add(this.model); this.root.add(this.pivot);
    this.flip = 0; this.flipDir = 1; this.jumps = 0;
    this.bones = {}; this.model.traverse(b => { if (b.isBone) this.bones[b.name] = b; });
    // gang colour ring under their feet
    this.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: o.col, toneMapped: false, transparent: true, opacity: o.boss ? .95 : .7, side: THREE.DoubleSide }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = .03; if (o.boss) this.ring.scale.setScalar(1.4); this.root.add(this.ring);
    if (o.boss) { this.aura = new THREE.PointLight(o.col, 3, 3.5, 1.6); this.aura.position.set(0, 2.2, -.8); this.root.add(this.aura); }
    this.mixer = new THREE.AnimationMixer(this.model); this.acts = {};
    this.state = 'idle'; this.t = 0; this.cur = null; this.kb = 0; this.vx = 0; this.walk = 0; this.meter = 0; this.combo = 0; this.comboT = 0;
    this.y = 0; this.vy = 0; this.air = false; this.hitsTaken = []; this.blocking = false; this.aiT = rnd(.2, .8); this.flash = 0; this.fade = 1; this.downT = 0;
    this.play('idle', 0);
  }
  act(name) {
    if (!this.acts[name] && ANIMS[name]) {
      // the moves were captured on Ace: rescale the hip height for fighters built at a different size
      const C = this.C, ref = CHARS.remy && CHARS.remy.hipsY;
      let clip = ANIMS[name];
      if (ref && C.hipsY && Math.abs(C.hipsY / ref - 1) > .02) {
        clip = C.clips[name] || (C.clips[name] = (() => { const c = clip.clone(); const k = C.hipsY / ref; for (const t of c.tracks) if (t.name === 'Hips.position') for (let i = 0; i < t.values.length; i++) t.values[i] *= k; return c; })());
      }
      this.acts[name] = this.mixer.clipAction(clip);
    }
    return this.acts[name];
  }
  play(name, fade = .12, once = false, speed = 1, from = 0) {
    const a = this.act(name); if (!a) return;
    if (this.cur && this.cur !== a) this.cur.fadeOut(fade);
    a.reset(); a.time = from; a.setEffectiveTimeScale(speed); a.setEffectiveWeight(1);
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = once; a.fadeIn(fade).play(); this.cur = a; this.curName = name;
  }
  jump() {
    if (!this.alive || ['hit', 'down', 'getup', 'dizzy', 'cine', 'win', 'ko', 'juggle', 'grabbed'].includes(this.state)) return false;
    if (this.state === 'attack' && !this.air) return false;
    if (this.air) {
      // wall jump: kick off a crate side, a ledge or the edge of the street with a backflip
      const wall = this.wallSide();
      if (wall) { this.vy = 9.4; this.vx = -wall * 6.5; this.walk = -wall; this.face = -wall; this.startFlip(-1, 1.15); this.jumps = 1; this.state = 'air'; sfx.whoosh(); dust(this, .3); if (this.isPlayer) { shout('WALL JUMP', '#b6ff3b'); moveLearned('Wall Jump'); } return true; }
      // double jump with a somersault
      if (this.jumps < 2) { this.jumps = 2; this.vy = 8.6; this.startFlip(1, 1); this.state = 'air'; sfx.whoosh(); if (this.isPlayer) moveLearned('Double Jump Flip'); return true; }
      return false;
    }
    this.vy = 9.6; this.air = true; this.jumps = 1; this.state = 'air'; this.blocking = false; sfx.whoosh();
    if (Math.abs(this.walk) > .1) this.vx = this.walk * 5.2 * this.spd; // running leap
    if (ANIMS.jump) this.play('jump', .06, true, 1.6, ANIMS.jump.duration * .22); else this.play('run', .08, false, .7);
    return true;
  }
  wallSide() {
    for (const pl of PLATS) if (this.y < pl.top + .2) { if (Math.abs(this.x - (pl.x0 - .3)) < .25) return 1; if (Math.abs(this.x - (pl.x1 + .3)) < .25) return -1; }
    if (this.x >= ARENA - .2) return 1; if (this.x <= -ARENA + .2) return -1;
    return 0;
  }
  startFlip(dir, turns) {
    this.flip = 0.0001; this.flipDir = dir; this.flipTurns = turns || 1;
    if (ANIMS.bigflip && dir > 0) this.play('bigflip', .05, true, 1.8, ANIMS.bigflip.duration * .3), this.flip = 0; // real somersault motion capture
    else if (ANIMS.backflip && dir < 0) this.play('backflip', .05, true, 1.8, ANIMS.backflip.duration * .15), this.flip = 0;
  }
  get busy() { return ['attack', 'hit', 'down', 'ko', 'win', 'dizzy', 'cine', 'getup', 'juggle', 'grabbed'].includes(this.state); }
  get alive() { return this.state !== 'ko'; }
  get hittable() { return this.alive && !['down', 'getup', 'dizzy', 'cine'].includes(this.state) && !this.entering; }
  attack(kind) {
    if (!this.alive || ['win', 'hit', 'down', 'getup', 'dizzy', 'cine', 'juggle', 'grabbed'].includes(this.state)) return;
    if (this.state === 'attack') { // chain into the next move once the current one has landed
      if (this.t > .08 && (this.isPlayer ? !this.queued : kind === 'chain')) this.queued = kind === 'chain' ? nextOf(this.kind) : kind; return; // buffered: fires the moment the current strike lands
    }
    if (kind === 'chain' || !kind) return;
    if (this.air && !MOVES[kind]?.special && !MOVES[kind]?.air) kind = 'airkick';
    const mv = MOVES[kind]; if (!mv || !ANIMS[kind]) return;
    if (mv.special) { if (this.meter < 1) return; this.meter = 0; flashScreen(.25); }
    this.mv = mv; this.kind = kind; this.state = 'attack'; this.dodged = false; this.t = 0; this.hitIdx = 0; this.cancelOK = false; this.queued = null;
    { const first = (mv.hits?.[0] ?? .4) * mv.dur / (mv.ts * this.spd), cap = mv.special ? .42 : mv.evade ? 9 : mv.big || mv.multi ? .3 : mv.foot ? .24 : .17;
      this.rate = mv.ts * this.spd * clamp(first / cap, 1, this.isPlayer ? 2.1 : 1.35) * (this.rageT > 0 ? 1.2 : 1); }
    if (this.isPlayer) { this.cstr = this.nextStr || COMBO_OF[kind] || ''; this.nextStr = null; if (this.pressBuf) { const k = this.pressBuf[0]; this.pressBuf = this.pressBuf.slice(1); this.state = 'attack'; this.mv = mv; this.kind = kind; this.t = 0; chainKey(k); } }
    this.play(kind, .05, true, this.rate); sfx.whoosh();
    if (this.isPlayer) moveLearned(kind);
    if (mv.special && this.isPlayer) { shout(CREW.find(c => c.special === kind)?.sname.toUpperCase() || 'SPECIAL', '#ffc83d'); slowmo = .45; slowT = .25; }
  }
  takeHit(dmg, mv, attacker) {
    if (!this.hittable) return false;
    if (this.state === 'attack' && this.mv?.evade && this.t < this.mv.dur / this.rate * .85) { if (this.isPlayer && !this.dodged) { this.dodged = true; shout('DODGE!', '#20e3ff'); } return false; }
    const facing = Math.sign(attacker.x - this.x) === this.face;
    if (this.isPlayer && this.blocking && facing && this.state !== 'attack' && performance.now() - (this.blockAt || 0) < 220 && attacker.play) {
      attacker.state = 'hit'; attacker.t = 0; attacker.stun = attacker.boss ? .55 : .9; attacker.cur = null; attacker.play('hithead', .05, true, 1); attacker.kb = -attacker.face * 2.5; attacker.tellT = 0;
      const pp = new THREE.Vector3((this.x + attacker.x) / 2, 1.4, this.z); burst(pp, 0xffc83d, 26, 6); shockRing(pp.x, this.z, 0xffc83d, .7); sfx.block(); sfx.hit(true);
      shout('PARRY!', '#ffc83d'); slowmo = .3; slowT = .35; this.meter = Math.min(1, this.meter + .25); moveLearned('Parry'); return 'block';
    }
    if (this.blocking && facing && this.state !== 'attack' && !mv.special) {
      this.hp -= dmg * .1; this.kb = -this.face * mv.push * .5; sfx.block();
      burst(new THREE.Vector3((this.x + attacker.x) / 2, 1.3, this.z), 0xffffff, 8, 3, false); this.meter = Math.min(1, this.meter + .06); return 'block';
    }
    if (attacker.rageT > 0) dmg *= 1.8;
    this.hp -= dmg; this.flash = .09; this.face = attacker.x > this.x ? 1 : -1;
    this.snapT = .22; this.snapBone = mv.foot && !mv.down ? 'Spine1' : mv.react === 'hitbody' ? 'Spine1' : 'Head'; this.snapAmt = (mv.big || mv.down ? .9 : .55) * (this.snapBone === 'Head' ? -1 : 1);
    if (this.state === 'grabbed' && this.hp > 0) { this.kb = 0; return 'hit'; }
    if (this.air) this.vy = Math.max(this.vy, 3);
    // swarmed: after a flurry of hits you get knocked down (and get a breather while you get up)
    if (this.isPlayer) { const now = performance.now(); this.hitsTaken = this.hitsTaken.filter(t => now - t < 1400); this.hitsTaken.push(now); if (this.hitsTaken.length >= 4 && this.hp > 0) { this.hitsTaken = []; mv = Object.assign({}, mv, { down: true, push: Math.max(mv.push, 3) }); attacker = Object.assign({}, attacker, { boss: true, x: attacker.x }); } }
    this.kb = Math.sign(this.x - attacker.x || 1) * mv.push;
    this.meter = Math.min(1, this.meter + .07 * this.meterRate);
    if (this.hp <= 0) {
      this.hp = 0;
      if (this.boss && finishable()) { this.state = 'dizzy'; this.t = 0; this.play('hitbody', .1, false, .35); return 'finish'; }
      this.state = 'ko'; this.t = 0; { const r = Math.random(); this.play(!this.isPlayer && ANIMS.fallface && r < .3 ? 'fallface' : !this.isPlayer && ANIMS.dying && r < .65 ? 'dying' : 'ko', .06, true, 1.1); } this.kb *= 1.6; if (!this.isPlayer) { this.vy = (mv.big || mv.special || mv.down) ? 5.5 : 3.5; this.air = true; this.pool = null; } return 'hit';
    }
    if (!this.isPlayer && (this.state === 'juggle' || (mv.launch && !this.boss))) {
      const n = this.state === 'juggle' ? ++this.juggleN : (this.juggleN = 0);
      this.state = 'juggle'; this.t = 0; this.air = true; this.vy = n ? Math.max(this.vy, this.y > 1.3 ? .8 : Math.max(2, 3.8 - n * .4)) : 6.8; this.kb *= n ? .25 : .5;
      this.play(ANIMS.rockedup ? 'rockedup' : 'ko', .05, true, 1.3); if (attacker.isPlayer && n === 1) { shout('JUGGLE!', '#20e3ff'); moveLearned('Juggle'); }
      return 'hit';
    }
    if (attacker.throwing === this && !this.isPlayer) { this.state = 'down'; this.t = -.6; this.thrown = true; this.air = true; this.vy = 5; this.kb = attacker.face * 10; attacker.throwing = null; this.play('ko', .05, true, 1.2); return 'hit'; }
    if (mv.down && !(this.boss && Math.random() < .5) && !(this.isPlayer && !attacker.boss)) { this.state = 'down'; this.t = 0; this.play('ko', .08, true, 1.25); return 'hit'; }
    this.state = 'hit'; this.t = 0; this.stun = this.isPlayer ? .26 : this.boss ? .3 : .45; this.play(mv.react === 'ko' ? 'hithead' : mv.react, .05, true, 1.6);
    return 'hit';
  }
  wallBounce() {
    if (this.isPlayer || mode === 'cine' || Math.abs(this.kb) < 3.5 || !['down', 'ko', 'juggle', 'hit'].includes(this.state) || (this.bounceCD || 0) > performance.now()) return false;
    this.bounceCD = performance.now() + 500; this.kb = -this.kb * .45; this.vy = Math.max(this.vy, 4.5); this.air = true; if (this.state === 'hit') { this.state = 'juggle'; this.juggleN = 1; this.play('ko', .05, true, 1.2); }
    const pos = new THREE.Vector3(this.x, this.y + 1.2, this.z); burst(pos, 0xffffff, 20, 6); dust(this, .7); shake = Math.max(shake, .16); sfx.thud(); sfx.hit(true);
    if (this.alive) { this.hp -= 6; if (this.hp <= 0) { this.hp = 0; this.state = 'ko'; this.t = 0; } } shout('WALL BOUNCE!', '#ff8a00'); moveLearned('Wall Bounce'); return true;
  }
  targets() { return this.isPlayer ? enemies.filter(e => e.hittable) : (P.hittable ? [P] : []); }
  update(dt) {
    this.t += dt; this.mixer.update(dt);
    if (this.isPlayer && this.dashT > 0) { this.dashT -= dt; this.x += (this.dashTo - this.x) * Math.min(1, dt * 28); }
    if (this.isPlayer && this.arcQ && this.state !== 'attack' && !['hit', 'down', 'ko', 'getup'].includes(this.state)) { const d = this.arcQ; this.arcQ = 0; strikeSide(d); }
    if (this.snapT > 0) { this.snapT -= dt; const b = this.bones[this.snapBone]; if (b) b.rotation.x += this.snapAmt * Math.max(0, this.snapT / .22); }
    if (this.flash > 0) this.flash -= dt;
    if (this.tellT > 0) { this.tellT -= dt; if (!['idle', 'walk', 'back', 'run'].includes(this.state)) this.tellT = 0; else if (this.tellT <= 0) { this.attack(this.tellK); if (this.tellChain) setTimeout(() => this.attack('chain'), 200); } }
    const em = this.flash > 0 ? this.flash * 4 : 0, tg = this.tellT > 0 ? .5 + Math.sin(performance.now() / 30) * .5 : 0, rg = this.rageT > 0 ? .35 + Math.sin(performance.now() / 60) * .15 : 0;
    for (const m of this.mats) { m.emissive.setRGB(em * .55 + tg * .3 + rg, em * .08 + tg * .04 + rg * .15, em * .05); }
    if (this.rageT > 0) { this.rageT -= dt; if (Math.random() < dt * 25) fireBurst(new THREE.Vector3(this.x + rnd(-.3, .3), this.y + rnd(.2, 1.6), this.z), 1, .6, false); if (this.rageT <= 0) { this.rageT = 0; } }
    if (this.holding) { const e = this.holding; if (!e.alive || e.state !== 'grabbed' || ['hit', 'down', 'ko'].includes(this.state)) { if (e.state === 'grabbed') { e.state = 'idle'; e.cur = null; } this.holding = null; } else { e.x = this.x + this.face * .72; e.y = this.y; e.face = -this.face; e.kb = 0; if (this.state !== 'attack') { this.throwing = e; this.holding = null; e.state = 'hit'; e.stun = 1; this.attack(has('sidekick') ? 'sidekick' : 'thrustkick'); } } }
    if (this.state === 'grabbed' && this.t > 2.5) { this.state = 'idle'; this.cur = null; }
    if (this.thrown && this.air) for (const o of enemies) if (o !== this && o.hittable && Math.abs(o.x - this.x) < .75 && Math.abs(o.y - this.y) < 1) { const r = o.takeHit(14, { dmg: 14, push: 5, react: 'ko', down: true, foot: true }, { isPlayer: true, x: this.x - Math.sign(this.kb), face: Math.sign(this.kb) }); onHit(P, o, r, { dmg: 14, push: 5, down: true, foot: true }); shout('STRIKE!', '#ffc83d'); }
    if (!this.busy) {
      if (this.isPlayer) { if (Math.abs(this.walk) > .1 && !this.blocking) this.face = Math.sign(this.walk); else { const n = nearestEnemy(); if (n) this.face = n.x > this.x ? 1 : -1; } }
      else this.face = P.x > this.x ? 1 : -1;
    }
    const targetRot = this.face > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.model.rotation.y += (targetRot - this.model.rotation.y) * Math.min(1, dt * 14);
    this.x += this.kb * dt; this.kb *= Math.pow(.02, dt);
    if (this.state === 'air') {
      const want = this.walk * (this.isPlayer ? 3.4 : 3) * this.spd; this.vx += (want - this.vx) * Math.min(1, dt * 6); this.x += this.vx * dt;
    } else if (['idle', 'walk', 'back', 'block', 'run'].includes(this.state)) {
      const fast = this.entering, want = this.walk * (fast ? 4.2 : this.isPlayer ? 2.9 : 2.3) * this.spd;
      this.vx += (want - this.vx) * Math.min(1, dt * 12); this.x += this.vx * dt;
      const fwd = Math.sign(this.walk) === this.face;
      const ns = this.blocking ? 'block' : Math.abs(this.walk) > .1 ? (fast ? 'run' : fwd ? 'walk' : 'back') : 'idle';
      if (ns !== this.state || !this.cur) {
        this.state = ns;
        if (ns === 'walk') this.play('step', .15, false, 1.7);
        else if (ns === 'back') this.play('stepb', .15, false, 1.7);
        else if (ns === 'run') this.play('run', .15, false, 1);
        else if (ns === 'block') { this.play('block', .08, true, 2.2); }
        else this.play('idle', .2);
      }
      if (ns === 'block' && this.cur && ANIMS.block && this.cur.time > ANIMS.block.duration * .45) this.cur.paused = true;
    } else if (this.state !== 'attack' || !this.air) this.vx = 0; else this.x += this.vx * dt;
    // keep bodies apart
    const rolling = o => o.state === 'attack' && o.mv?.evade;
    if (this.alive && this.hittable && P && !rolling(this)) for (const o of [P, ...enemies]) {
      if (o === this || !o.hittable || rolling(o) || Math.abs(o.y - this.y) > 1) continue;
      const gap = .75, d = o.x - this.x;
      if (Math.abs(d) < gap) this.x -= Math.sign(d || (this.isPlayer ? -1 : 1)) * (gap - Math.abs(d)) * .5;
    }
    const lim = ARENA + (this.entering ? 6 : 0); if (Math.abs(this.x) > lim) { this.x = clamp(this.x, -lim, lim); this.wallBounce(); }
    // crates, rocks and ledges: solid from the side, you can jump up and fight on top
    this.blockedBy = 0;
    for (const pl of PLATS) {
      if (this.y >= pl.top - .08) continue;
      const a = pl.x0 - .3, b = pl.x1 + .3;
      if (this.x > a && this.x < b) { const toLeft = this.x - a < b - this.x; this.blockedBy = toLeft ? 1 : -1; this.x = toLeft ? a : b; if (!this.wallBounce()) this.kb = 0; }
    }
    if (this.state !== 'cine') {
      const g = groundAt(this.x);
      if (this.air || this.y > g + .01) {
        this.air = true; this.vy -= (this.state === 'juggle' ? 17 : 24) * dt; this.y += this.vy * dt;
        // assassin drop: fall from height onto someone below
        if (this.vy < -2 && this.alive && !this.dropped && ['air', 'attack'].includes(this.state)) {
          for (const f of this.targets()) if (Math.abs(f.x - this.x) < .85 && this.y - f.y > .7 && this.y - f.y < 2.2) { this.dropped = true; assassinate(this, f); break; }
        }
        if (this.y <= g && this.vy <= 0) {
          if (this.vy < -11) dust(this, .5);
          this.y = g; this.vy = 0; this.air = false; this.jumps = 0; this.dropped = false; this.flip = 0;
          if (this.state === 'air') { this.state = 'idle'; this.cur = null; burst(new THREE.Vector3(this.x, this.y + .05, this.z), 0xbbbbcc, 8, 2.5, false); }
          if (this.state === 'juggle') { this.state = 'down'; this.t = 0; this.play('ko', .1, true, 2.5); dust(this, .6); shake = Math.max(shake, .1); sfx.thud(); }
          if (this.thrown) { this.thrown = false; dust(this, .8); shake = Math.max(shake, .14); sfx.thud(); }
          if (this.state === 'attack' && this.kind === 'airkick') this.cancelT = this.cancelT || this.t;
        }
      } else { this.y = g; if (this.state === 'air') { this.state = 'idle'; this.cur = null; } }
    }
    if (this.flip > 0) { this.flip += dt * 2.4 / this.flipTurns; if (this.flip >= 1 || !this.air) this.flip = 0; }
    this.pivot.rotation.z = this.flip > 0 ? -this.face * this.flipDir * this.flip * Math.PI * 2 * this.flipTurns : 0;
    if (!this.isPlayer) { if (this.z0 === undefined) this.z0 = clamp(this.z, -.35, .35); const zw = this.zWant ?? this.z0; this.z += (zw - this.z) * Math.min(1, dt * 2.5); }
    this.root.position.set(this.x, this.y - (this.sink || 0), this.z);
    if (this.state === 'attack') {
      const mv = this.mv, D = mv.dur / this.rate;
      if (mv.dash && this.t > D * (mv.evade ? .05 : .12) && this.t < D * (mv.evade ? .75 : .55)) this.x += this.face * (mv.back ? -1 : 1) * mv.dash * dt;
      // lunge: step in so chained strikes keep connecting
      else if (this.hitIdx < mv.hits.length && this.t < mv.hits[this.hitIdx] * D) {
        const tg = this.isPlayer ? nearestEnemy() : P;
        if (tg) { const gap = (tg.x - this.x) * this.face; if (gap > .85 && gap < mv.range + 1.4) this.x += this.face * Math.min(gap - .85, 3.2 * dt); }
      }
      if (this.hitIdx < mv.hits.length && this.t >= mv.hits[this.hitIdx] * D) {
        this.hitIdx++; let landed = false;
        for (const f of this.targets()) {
          const d = (f.x - this.x) * this.face;
          if (d > -.2 && d <= mv.range + (this.weapon && !mv.foot ? .4 : 0) && (Math.abs(f.y - this.y) < 1.1 || (f.state === 'juggle' && f.y - this.y < 2.8))) {
            const last = this.hitIdx === mv.hits.length;
            const m2 = mv.multi && !last ? Object.assign({}, mv, { down: false }) : mv;
            const r = f.takeHit(mv.dmg * this.power * (this.weapon && !mv.foot ? (this.isPlayer ? this.weapon.dmg : 1 + (this.weapon.dmg - 1) * .35) : 1), m2, this); onHit(this, f, r, mv); landed = true; if (r && r !== 'block' && this.weapon && !mv.foot) weaponHit(this, f);
            if (!this.isPlayer) break;
          }
        }
        if (this.hitIdx === mv.hits.length) this.cancelT = this.t + (this.isPlayer ? .06 : .12);
      }
      if (this.cancelT && this.t >= this.cancelT) this.cancelOK = true;
      const endAt = this.queued || this.arcQ ? this.cancelT || D : Math.min(D, (this.cancelT || D) + (this.isPlayer ? .22 : .34));
      if (this.t >= endAt) { this.cancelT = 0; const q = this.queued; this.state = this.air ? 'air' : 'idle'; this.cur && (this.cur.paused = false); this.cur = null; if (q) this.attack(q); }
    } else if (this.state === 'hit') {
      if (this.t >= this.stun) { this.state = 'idle'; this.cur = null; }
    } else if (this.state === 'down') {
      if (this.t > 1.1) { this.state = 'getup'; this.t = 0; this.play('getup', .15, true, 2.6); }
    } else if (this.state === 'getup') {
      if (this.t > 1.2) { this.state = 'idle'; this.cur = null; }
    } else if (this.state === 'ko' && !this.isPlayer) {
      if (this.t > .7 && !this.air && !this.pool && this.t > 0) { this.pool = bloodPool(this); dust(this, .6); }
      this.ring.material.opacity = Math.max(0, .7 - this.t * .5);
      if (this.t > 4.5) { this.sink = (this.t - 4.5) * .7; if (this.sink > 1.6) this.gone = true; }
    }
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    if (this.tellT > 0) { this.ring.material.color.set(0xffffff); this.ring.scale.setScalar(1.25 + Math.sin(performance.now() / 25) * .15); }
    else { this.ring.material.color.set(this.col); this.ring.scale.setScalar(1); }
    this.ring.material.opacity = this.alive ? (this.boss ? .95 : .7) * (.75 + Math.sin(performance.now() / 180) * .25) : this.ring.material.opacity;
  }
  dispose() { this.gone = true; if (this.weapon) unequip(this, false); scene.remove(this.root); this.mixer.stopAllAction(); }
}

/* ================= game state ================= */
let thugI = 0; const nextThug = () => { const al = new Set(enemies.filter(e => e.alive).map(e => e.char)); const opts = turf.thugs.filter(c => !al.has(c)); const L = opts.length ? opts : turf.thugs; return L[thugI++ % L.length]; };
const lvNow = () => (turf ? TURFS.indexOf(turf) : 0);
let spawnQ = [], spawnQT = 0;
let P = null, enemies = [], turf = null, mode = 'title', waves = [], waveNo = 0, bossOut = false, bossF = null;
let camKick = 0, hitstop = 0, slowmo = 1, slowT = 0, shake = 0, stats = null, heat = 0, runCash = 0, timeLeft = 0, round = 1, wins = [0, 0];
let finishT = 0, cine = null, sirenT = 0, swatT = 0;
const camPos = new THREE.Vector3(0, 1.8, 6), camLook = new THREE.Vector3(0, 1.1, 0);
const nearestEnemy = () => { let best = null, bd = 1e9; for (const e of enemies) if (e.alive && !e.entering) { const d = Math.abs(e.x - P.x); if (d < bd) { bd = d; best = e; } } return best; };
const stars = () => Math.min(5, Math.floor(heat));
const finishable = () => turf && (turf.type !== 'duel' || wins[0] >= 1);
const crewMember = () => CREW.find(c => c.id === save.pick) || CREW[0];

function makePlayer(x) {
  if (P) P.dispose(); P = null; const c = crewMember(), u = save.up;
  P = new Fighter({ isPlayer: true, char: c.char, name: c.name, col: c.col, special: c.special, hp: 140 * c.hp * (1 + u.health * .15), power: c.pow * (1 + u.power * .15), spd: c.spd * (1 + u.speed * .06), meterRate: 1 + u.special * .3, x, face: 1 });
  $('nameP').firstChild.textContent = c.name;
}
function spawnEnemy(kind, side, char) {
  if (kind === 'thug' && enemies.filter(e => e.alive && !e.boss).length >= thugCap()) { spawnQ.push([side, char]); return null; }
  const lv = save.turf ? TURFS.indexOf(turf) : 0, T = turf;
  const x = clamp(P.x + side * rnd(7, 9), -ARENA - 5, ARENA + 5);
  let e;
  if (kind === 'boss') e = new Fighter({ boss: true, char: T.boss.char, name: T.boss.name, her: T.boss.her, size: T.boss.size, col: T.col, hp: 150 + lv * 40, power: .8 + lv * .12, spd: .95 + lv * .04, meterRate: .8 + lv * .1, x, face: -side, special: 'spin' });
  else if (kind === 'swat') e = new Fighter({ swatTag: 1, char: 'swat', name: 'SWAT', col: 0x3b7bff, hp: 55 + lv * 8, power: .75 + lv * .08, spd: 1, x, z: rnd(-.5, .5), face: -side });
  else e = new Fighter({ char, name: T.gang.toUpperCase(), col: T.col, size: CHAR_H[char] * rnd(.95, 1.05), hp: 22 + lv * 6, power: lv ? .55 + lv * .08 : .48, spd: .92 + lv * .035, x, z: rnd(-.6, .6), face: -side });
  if (kind === 'thug' && lv > 0 && Math.random() < .3) equip(e, pick(['bat', 'pipe', 'bottle']));
  e.entering = true; e.swat = kind === 'swat'; enemies.push(e); if (kind === 'boss') bossF = e; return e;
}
async function startTurf(i) {
  leaveLair(); clearPickups(); turf = TURFS[i]; mode = 'loading'; applyTheme(i);
  $('loading').style.display = 'grid'; $('loadTxt').textContent = `ENTERING ${turf.name.toUpperCase()}…`;
  const need = new Set([crewMember().char, turf.boss.char, ...turf.thugs, 'swat']);
  let n = 0; await Promise.all([...need].map(c => loadChar(c).then(() => { n++; $('loadBar').firstChild.style.width = (n / need.size * 100) + '%'; })));
  $('loading').style.display = 'none';
  enemies.forEach(e => e.dispose()); enemies = []; bossF = null;
  makePlayer(0); round = 1; wins = [0, 0];
  heat = 0; runCash = 0; stats = { maxCombo: 0, hits: 0, kos: 0, dmgTaken: 0, finisher: false };
  waveNo = 0; spawnQ = []; bossOut = false; timeLeft = turf.type === 'survive' ? 40 : 0;
  if (turf.type !== 'duel') { const ids = Object.keys(WEAPONS); for (const x of [-5.6, 5.9]) if (Math.random() < .8) dropWeapon(pick(ids), x + rnd(-.4, .4)); }
  waves = turf.type === 'clear' ? (lvNow() ? [4, 5, 6] : [3, 4, 5]) : [];
  showScreen(null); $('hud').style.display = 'block'; $('pad').style.display = 'grid'; $('keys').classList.add('on');
  $('mission').textContent = turf.type === 'duel' ? `${turf.boss.name} · BEST OF 3` : turf.type === 'survive' ? `SURVIVE THE ${turf.gang.toUpperCase()}` : `CLEAR OUT THE ${turf.gang.toUpperCase()}`;
  if (turf.type === 'duel') return startRound();
  mode = 'intro'; shout(turf.name.toUpperCase(), '#' + turf.col.toString(16).padStart(6, '0')); sfx.bell(); say(turf.name);
  setTimeout(() => { shout('FIGHT!'); say('Fight!'); mode = 'fight'; nextWave(); }, 1500);
  setTimeout(() => $('keys').classList.remove('on'), 9000);
}
function startRound() {
  enemies.forEach(e => e.dispose()); enemies = [];
  const keepHp = P ? null : null; makePlayer(-1.6);
  const b = spawnEnemy('boss', 1); b.x = 1.6; b.entering = false; bossOut = true;
  timeLeft = 60; mode = 'intro'; sfx.bell();
  shout(`ROUND ${round}`, '#ffc83d'); say(`Round ${round === 1 ? 'one' : round === 2 ? 'two' : 'three'}`);
  setTimeout(() => { shout('FIGHT!'); say('Fight!'); mode = 'fight'; }, 1500);
}
function thugCap() { const lv = lvNow(); return lv >= 3 ? 4 : 3; }
function nextWave() {
  if (turf.type === 'survive') return; // survive mode keeps the gang coming until the clock runs out
  if (waveNo < waves.length) {
    const n = waves[waveNo++]; if (waveNo > 1) { shout(`WAVE ${waveNo}`, '#20e3ff'); P.hp = Math.min(P.maxHp, P.hp + P.maxHp * .15); }
    for (let i = 0; i < n; i++) setTimeout(() => { if (mode === 'fight') spawnEnemy('thug', i % 2 ? -1 : 1, nextThug()); }, i * 350);
  } else if (!bossOut && !quest) startQuest();
}
function bossArrives() {
  bossOut = true; shout(turf.boss.name, '#' + turf.col.toString(16).padStart(6, '0')); sfx.bell(); say(turf.boss.name);
  setTimeout(() => { if (mode === 'fight') { const b = spawnEnemy('boss', P.x < 0 ? 1 : -1); setTimeout(() => { if (b.alive && b.state === 'idle') b.play('taunt', .2, true, 1.2); }, 1600); } }, 900);
}
let comboTO = null;
function showCombo(n) {
  const c = $('combo'); c.innerHTML = `${n} HITS<small>${n >= 10 ? 'SAVAGE!' : n >= 7 ? 'BRUTAL!' : n >= 4 ? 'WICKED!' : 'COMBO'}</small>`;
  c.style.opacity = 1; c.style.transform = 'scale(1.15) rotate(-4deg)'; setTimeout(() => c.style.transform = 'scale(1) rotate(-4deg)', 90);
  clearTimeout(comboTO); comboTO = setTimeout(() => { c.style.opacity = 0; }, 1200);
  if (n === 5 || n === 10) say(n === 5 ? 'Brutal' : 'Savage', .5);
}
// every move you pull off shows its name; new ones are added to your moves book
let mvTO = null;
function moveLearned(kind) {
  const info = MOVE_INFO[kind] || PARKOUR.find(q => q[0] === kind); if (!info) return;
  const el = $('moveName'), fresh = !save.seen.includes(kind);
  if (fresh) { save.seen.push(kind); persist(); stats.newMoves = (stats.newMoves || 0) + 1; }
  if (!fresh) return;
  el.innerHTML = '<em>NEW MOVE</em>' + info[0].toUpperCase() + `<small>${save.seen.length} / ${allMoves().length + PARKOUR.length} moves</small>`;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); if (fresh) sfx.coin();
}
function shout(txt, col) { const s = $('shout'); s.textContent = txt; s.style.color = col || '#fff'; s.classList.remove('show'); void s.offsetWidth; s.classList.add('show'); }
function flashScreen(v = .6) { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = v; requestAnimationFrame(() => { f.style.transition = 'opacity .4s'; f.style.opacity = 0; }); }
const tmpV = new THREE.Vector3();
function cashPop(amount, worldPos) {
  runCash += amount; sfx.cash();
  tmpV.copy(worldPos).project(camera); const r = stage.getBoundingClientRect();
  const el = document.createElement('div'); el.className = 'pop'; el.textContent = '+$' + amount;
  el.style.left = ((tmpV.x + 1) / 2 * r.width - 20) + 'px'; el.style.top = ((1 - tmpV.y) / 2 * r.height - 40) + 'px';
  stage.appendChild(el); setTimeout(() => el.remove(), 1000);
}
function onHit(att, def, r, mv) {
  if (r === 'block' || !r) return;
  const pos = new THREE.Vector3((att.x + def.x) / 2, mv.foot ? 1.1 : 1.5, def.z + .1);
  const big = mv.down || mv.special;
  hitstop = Math.max(hitstop, big ? .11 : mv.foot ? .07 : .05); shake = Math.max(shake, def.isPlayer ? .1 : big ? .18 : mv.foot ? .09 : .05); sfx.hit(big || mv.foot);
  burst(pos, att.isPlayer ? 0xfff2c0 : 0xff3355, big ? 34 : 16, big ? 8 : 5);
  burst(pos, 0x9a0010, big ? 22 : mv.foot ? 10 : 5, big ? 6 : 4, false); // blood
  camKick = big ? .16 : mv.foot ? .08 : .04;
  if (mv.special || (mv.big && att.hitIdx === mv.hits?.length)) { fireBurst(pos, 16, 1); shockRing(def.x, def.z, att.isPlayer ? 0xffa030 : 0xff3355, 1); }
  else if (mv.down) shockRing(def.x, def.z, 0xffffff, .6);
  if (mv.foot && !def.isPlayer && (mv.down || MOVES[att.kind] === mv && ['spinback', 'flipkick', 'aerial', 'frontflip', 'dropkick', 'highkick', 'airkick'].includes(att.kind)) || (mv.big && !def.isPlayer && att.hitIdx === mv.hits.length)) { slowmo = .3; slowT = .28; if (att.isPlayer && Math.random() < .5) shout(pick(['BRUTAL!', 'CRUSHED!', 'SAVAGE!', 'FLAWLESS!']), '#ff1f3d'); }
  if (big && !def.isPlayer && mv.down) { slowmo = .4; slowT = .22; }
  if (att.isPlayer) {
    att.combo++; att.comboT = 1.3; att.meter = Math.min(1, att.meter + .06 * att.meterRate);
    stats.hits++; stats.maxCombo = Math.max(stats.maxCombo, att.combo); if (att.combo >= 2) showCombo(att.combo);
  } else { stats.dmgTaken++; P.combo = 0; }
  if (r === 'finish') return startFinish(def);
  if (!def.alive) {
    if (def.isPlayer) playerDown();
    else {
      stats.kos++; att.meter = Math.min(1, att.meter + .12 * att.meterRate); sfx.thud(); sfx.ko();
      if (def.weapon) { const id = def.weapon.id; unequip(def, false); dropWeapon(id, def.x); }
      burst(pos, 0x9a0010, 40, 7, false); fireBurst(pos, mv.special || mv.big ? 22 : 10, mv.special || mv.big ? 1.2 : .8); shockRing(def.x, def.z, 0xff5020, 1.3); flashScreen(.25);
      heat += def.boss ? 1 : .4; const mult = (1 + stars() * .25) * (att.isPlayer ? killStreak() : 1);
      cashPop(Math.round((def.boss ? 150 : 25 + Math.min(att.combo, 10) * 3) * mult), pos);
      if (stars() >= 2 && heat - (def.boss ? 1 : .4) < Math.floor(heat)) { sfx.siren(); shout(`${'★'.repeat(stars())}`, '#ff3b3b'); }
      if (def.boss) roundWon(false); else if (streak.n < 2) { slowmo = .4; slowT = .18; }
    }
  }
}
function dust(f, k = .3) { burst(new THREE.Vector3(f.x, f.y + .05, f.z), 0xbbbbcc, Math.round(20 * k), 4 * k + 1.5, false); }
function assassinate(att, def) {
  const mv = { dmg: def.boss ? 30 : 60, push: 2.5, react: 'ko', down: true, foot: true, special: true };
  const r = def.takeHit(mv.dmg * att.power, mv, att); if (!r) return;
  att.vy = 5; att.flip = 0; att.startFlip(-1, 1);
  if (att.isPlayer) { moveLearned('Assassin Drop'); shout(def.alive ? 'DEATH FROM ABOVE!' : 'ASSASSINATED!', '#ff1f3d'); say('Assassinated', .2); flashScreen(.5); }
  slowmo = .22; slowT = .5; hitstop = .16; shake = .4;
  onHit(att, def, r, mv);
}
/* ---------- FINISH HIM ---------- */
function startFinish(b) {
  mode = 'finish'; finishT = 4; slowmo = .5; slowT = .6;
  for (const e of enemies) if (e !== b && e.alive) { e.walk = 0; }
  const t = b.her ? 'FINISH HER!' : 'FINISH HIM!';
  shout(t, '#ff1f3d'); say(b.her ? 'Finish her!' : 'Finish him!', .15);
  $('bFinish').textContent = t; $('bFinish').style.display = 'block';
  scene.fog.color.set(0x2a0010); $('bars2').classList.add('on');
}
function doFinisher() {
  if (mode !== 'finish' || !bossF) return;
  $('bFinish').style.display = 'none'; mode = 'cine'; stats.finisher = true;
  const b = bossF; P.state = 'cine'; P.t = 0; P.face = b.x > P.x ? 1 : -1; P.x = b.x - P.face * 1.05; P.kb = 0; b.kb = 0;
  const fk = ['uppercut', 'spinback', 'flipkick', 'bfupper', 'highkick', 'aerial'].filter(has)[TURFS.indexOf(turf) % 6] || 'uppercut';
  P.play(fk, .05, true, .9);
  cine = { t: 0, hit: false, b, ang: 0, fk };
  slowmo = .55; slowT = 99;
}
function updateCine(dt, realDt) {
  const c = cine; c.t += realDt; const b = c.b;
  const fk = c.fk || 'uppercut', hs = MOVES[fk].hits || [.4], hitAt = hs[hs.length - 1] * ANIMS[fk].duration / .9;
  if (!c.hit && P.t >= hitAt) {
    c.hit = true; b.state = 'ko'; b.t = -99; b.play('rockedup', .03, true, 1); b.kb = P.face * 4;
    flashScreen(.45); sfx.ko(); sfx.hit(true); shake = .45; slowmo = .2; hitstop = .18;
    const pos = new THREE.Vector3(b.x, 1.7, b.z); burst(pos, 0xffffff, 40, 9); burst(pos, 0xff1f3d, 50, 11); burst(pos, 0xffc83d, 30, 6); fireBurst(pos, 16, 1.1); shockRing(b.x, b.z, 0xff5020, 2); b.vy = 7; b.air = true;
    for (let i = 1; i < 5; i++) setTimeout(() => fireBurst(new THREE.Vector3(b.x, .3 + i * .45, b.z - .3), 6, .9), i * 160);
  }
  if (c.hit && c.t > 3.2 && !c.said) { c.said = true; shout('DESTROYED!', '#ff1f3d'); say('Destroyed!', .2); cashPop(Math.round(300 * (1 + stars() * .25)), new THREE.Vector3(b.x, 2, 0)); }
  if (c.t > 4.6 && !c.done) { c.done = true; openChest(); slowmo = 1; slowT = 0; P.state = 'win'; P.play('victory', .3, true); setTimeout(() => endTurf(true), 2600); }
  // orbiting cinematic camera
  c.ang += realDt * .55;
  const mid = (P.x + b.x) / 2, R = 3.4;
  camPos.set(mid + Math.sin(c.ang - .6) * R, 1.3 + Math.sin(c.t) * .2, Math.cos(c.ang - .6) * R);
  camLook.set(mid, 1.35, 0);
}
function finishTimeout() {
  $('bFinish').style.display = 'none'; const b = bossF; b.state = 'ko'; b.t = 0; b.play('ko', .1, true, 1);
  shout('TOO SLOW', '#ffffff'); roundWon(true);
}
function roundWon(noFinish) {
  scene.fog.color.set(THEMES[Math.max(0, themeNow)].fog); $('bars2').classList.remove('on');
  if (turf.type === 'duel' && wins[0] === 0 && !noFinish) {
    wins[0]++; mode = 'ko'; slowmo = .3; slowT = 1.2; sfx.ko(); shout(`${P.name} WINS`, '#20e3ff'); say(`${P.name} wins`);
    setTimeout(() => { round++; startRound(); renderPips(); }, 3000); renderPips(); return;
  }
  mode = 'ko'; slowmo = .25; slowT = 1.6; sfx.ko(); if (noFinish) {} else shout('K.O.', '#ff2d95');
  for (const e of enemies) if (e.alive) { e.hp = 0; e.state = 'ko'; e.t = 0; e.play('ko', .2, true); }
  setTimeout(() => { P.state = 'win'; P.play('victory', .3, true); openChest(); }, 900);
  setTimeout(() => endTurf(true), 3600);
}
function playerDown() {
  if (mode !== 'fight' && mode !== 'finish') return;
  P.state = 'ko'; P.t = 0; P.play('ko', .08, true, 1.1);
  $('bFinish').style.display = 'none'; $('bars2').classList.remove('on'); scene.fog.color.set(THEMES[Math.max(0, themeNow)].fog);
  mode = 'ko'; slowmo = .25; slowT = 1.6; sfx.ko(); shout('K.O.', '#ff2d95'); say('K O');
  if (turf.type === 'duel' && wins[1] === 0 && round < 3) {
    wins[1]++; renderPips();
    setTimeout(() => { if (bossF) { bossF.state = 'win'; bossF.play('taunt', .3, true); } }, 900);
    setTimeout(() => { round++; startRound(); }, 3200); return;
  }
  setTimeout(() => { for (const e of enemies) if (e.alive) { e.state = 'win'; e.play(e.boss ? 'taunt' : 'victory', .3, true); } }, 900);
  setTimeout(() => endTurf(false), 3600);
}
function renderPips() {
  if (turf.type !== 'duel') { $('pipsP').innerHTML = ''; return; }
  const p = n => `<span class="${n ? 'on' : ''}"></span>`; $('pipsP').innerHTML = p(wins[0] >= 1) + p(wins[0] >= 2); $('pipsE').innerHTML = p(wins[1] >= 1) + p(wins[1] >= 2);
}
function endTurf(won) {
  if (P) { P.rageT = 0; }
  setTimeout(leaveLair, 50);
  mode = 'result'; $('pad').style.display = 'none'; $('hud').style.display = 'none'; $('keys').classList.remove('on'); $('mission').textContent = '';
  $('bFinish').style.display = 'none'; $('bars2').classList.remove('on'); scene.fog.color.set(THEMES[Math.max(0, themeNow)].fog);
  const i = TURFS.indexOf(turf), first = won && !save.owned.includes(i);
  const lines = [`Street cash +$${runCash}`];
  let bonus = 0;
  if (won) { bonus = first ? 250 + i * 150 : 120 + i * 40; lines.push(first ? `${turf.name} is yours now! +$${bonus}` : `You held ${turf.name} +$${bonus}`); }
  if (stats.finisher) { lines.push('Finisher! The whole city saw that.'); }
  if (stats.maxCombo >= 4) { const b = stats.maxCombo * 10; bonus += b; lines.push(`Best combo ${stats.maxCombo} hits +$${b}`); }
  if (stats.newMoves) { const b = stats.newMoves * 25; bonus += b; lines.push(`${stats.newMoves} new move${stats.newMoves > 1 ? 's' : ''} learned +$${b}`); }
  lines.push(`Moves book ${save.seen.length} / ${allMoves().length + PARKOUR.length}`);
  if (won && stats.dmgTaken === 0) { bonus += 200; lines.push('Untouchable! No hits taken +$200'); }
  if (stars() >= 1) lines.push(`Wanted level ${'★'.repeat(stars())} paid x${(1 + stars() * .25).toFixed(2)}`);
  const total = runCash + bonus; save.cash += total; if (first) { save.owned.push(i); save.turf = Math.min(TURFS.length - 1, Math.max(save.turf, i + 1)); }
  save.best = Math.max(save.best, stats.maxCombo); persist(); sfx.coin();
  const champ = first && i === TURFS.length - 1;
  $('resTitle').textContent = champ ? 'KING OF THE CITY' : won ? 'TURF TAKEN' : 'WASTED';
  $('resTitle').style.color = won ? '#ffc83d' : '#ff2d95';
  $('resBody').innerHTML = lines.map(l => `<div class="res">${l}</div>`).join('') + `<div class="coins" style="margin-top:10px;font-size:26px">+$${total} · Bank $${save.cash}</div>` +
    (won ? '' : `<div class="sub">${turf.boss.name} is laughing at you. Hit the Gym and go back.</div>`);
  showScreen('sResult');
}

/* ================= enemy AI ================= */
// what each enemy can throw: street thugs start simple, later gangs and bosses use the whole arsenal
function aiPool(e, lv) {
  const deep = e.boss ? 4 : Math.min(4, 1 + Math.floor((lv + 1) / 2));
  let pool = []; for (let i = 0; i < deep; i++) pool.push(...PL[i], ...KL[i]);
  if (e.boss || lv >= 2) pool.push('frontsweep', 'sidekick', 'thrustkick');
  if (e.boss) pool.push(...POWER, 'tripleknee');
  pool = pool.filter(has); return pool.length ? pool : ['jab'];
}
function aiThink(dt) {
  if (mode !== 'fight') { for (const e of enemies) if (e.state !== 'win') { e.walk = 0; e.blocking = false; } return; }
  const lv = TURFS.indexOf(turf);
  const active = enemies.filter(e => e.alive && !e.entering && e.hittable).sort((a, b) => Math.abs(a.x - P.x) - Math.abs(b.x - P.x));
  const maxAggro = lv >= 3 ? 3 : 2; // a few strike at once, the rest circle close and swap in (so the screen stays readable)
  active.forEach((e, i) => {
    e.aiT -= dt;
    const d = Math.abs(P.x - e.x), dir = Math.sign(P.x - e.x), aggro = i < maxAggro || e.boss; if (aggro) e.zWant = null;
    if (P.state === 'attack' && d < 2.2 && e.state !== 'attack' && !e.blockRolled) {
      e.blockRolled = true; const r = Math.random();
      if (r < (e.boss ? .32 : .1) + lv * .04) { e.blocking = true; e.walk = 0; e.aiT = .5; }
      else if (r < (e.boss ? .44 : lv ? .12 : 0) + lv * .04 && P.mv && !P.mv.special) { const m = pick(['cartwheel', 'capescape', 'diveroll', 'sprintroll'].filter(has)); if (m) { e.attack(m); e.aiT = .3; } }
    }
    if (P.state !== 'attack') e.blockRolled = false;
    if (e.aiT > 0 || e.tellT > 0) return;
    e.aiT = (lv ? rnd(.26, .55) : rnd(.3, .55)) - lv * .035; e.blocking = false;
    if (e.air) { e.walk = dir; if (P.y > e.y + .7 && e.vy < 1.5) e.jump(); else if (d < 1.7 && e.state !== 'attack') e.attack('airkick'); return; }
    // jump up after you, or over a crate in the way
    if (e.blockedBy && !e.air && Math.sign(-e.blockedBy) !== dir) { e.walk = dir; vault(e); e.aiT = .3; return; }
    if ((P.y > e.y + .4 && d < 2.6) || (e.blockedBy && Math.random() < .8)) { e.walk = dir; if (e.jump()) { e.aiT = .2; return; } }
    // flashy entries: jump-kick and drop-kick from range
    if (d > 2.2 && d < 3.6 && Math.random() < .18 + lv * .05) {
      const fancy = ['dropkick', 'frontflip', 'takedown', 'rollkick'].filter(has);
      if ((e.boss || lv >= 3) && fancy.length && Math.random() < .5) { e.attack(pick(fancy)); return; }
      e.walk = dir;
    }
    if (!aggro) { if (e.y > .3) { e.walk = dir; return; } const want = 2.6 + (i - maxAggro) * .9; e.walk = d > want + .4 ? dir * .8 : d < want - .4 && Math.abs(e.x) < ARENA - 2.8 ? -dir * .6 : 0; e.zWant = -.9 - (i - maxAggro) * .35; return; }
    if (e.boss && e.meter >= 1 && d < 1.9 && Math.random() < .55) { e.walk = 0; e.tellK = pick(['spin', 'aerial', 'bicycle', 'lucha', 'bfupper', 'capkicks', 'eightcombo'].filter(has)); e.tellT = .35; e.tellChain = false; return; }
    if (d > 1.3) { e.walk = dir; return; }
    e.walk = 0;
    if (Math.random() < (e.boss ? .6 : .55) + lv * .06) {
      const k = pick(aiPool(e, lv)); e.tellK = k; e.tellT = e.boss ? .2 : lv ? .26 : .34; e.tellChain = Math.random() < .25 + lv * .08;
      if (e.boss) e.meter = Math.min(1, e.meter + .14);
    } else if (Math.random() < .5 && Math.abs(e.x) < ARENA - 2.8) e.walk = -dir * .8;
  });
  spawnQT -= dt; if (spawnQ.length && spawnQT <= 0 && enemies.filter(e => e.alive && !e.boss).length < thugCap()) { spawnQT = .8; const [sd, ch] = spawnQ.shift(); spawnEnemy('thug', sd, ch); }
  for (const e of enemies) if (e.entering) { e.walk = Math.sign(P.x - e.x); if (e.blockedBy && !e.air) vault(e); if (Math.abs(e.x) <= ARENA - .3) { e.entering = false; e.walk = 0; e.aiT = 0; } }
  // survive mode: keep the gang coming
  if (turf.type === 'survive' && !bossOut) {
    if (enemies.filter(e => e.alive).length < 4 + (lv >= 3 ? 1 : 0)) { if (!spawnTO) spawnTO = setTimeout(() => { spawnTO = null; if (mode === 'fight' && !bossOut && !quest) spawnEnemy('thug', Math.random() < .5 ? -1 : 1, nextThug()); }, 700); }
  }
  // wanted stars: from 2 stars the SWAT team starts showing up
  if (stars() >= 2 && lv > 0 && !bossOut && !quest) { swatT -= dt; if (swatT <= 0 && enemies.filter(e => e.alive).length < 5) { swatT = 14 - stars() * 1.5; sfx.siren(); spawnEnemy('swat', Math.random() < .5 ? -1 : 1); } }
  if (turf.type !== 'survive' && enemies.length && !spawnQ.length && enemies.filter(e => e.alive && !e.swat).length <= (waveNo < waves.length && lvNow() ? 1 : 0) && !bossF) { if (!waveTO) waveTO = setTimeout(() => { waveTO = null; nextWave(); }, 600); }
}
let waveTO = null, spawnTO = null;

/* ================= input ================= */
const keys = { left: false, right: false };
function bindHold(id, on, off) {
  const el = $(id);
  el.addEventListener('pointerdown', e => { e.preventDefault(); audio(); el.setPointerCapture(e.pointerId); el.classList.add('down'); on(); });
  const end = () => { el.classList.remove('down'); off && off(); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
}
bindHold('bLeft', () => { keys.left = true; strikeSide(-1); }, () => keys.left = false);
bindHold('bRight', () => { keys.right = true; strikeSide(1); }, () => keys.right = false);
bindHold('bSpecial', () => playerAttack('spec'));
bindHold('bJump', playerJump);
$('bFinish').addEventListener('pointerdown', e => { e.preventDefault(); doFinisher(); });
function playerAttack(k) {
  if (mode === 'finish') return doFinisher();
  if (mode !== 'fight' || !P) return;
  if (k === 'spec') {
    if (P.hp / P.maxHp < .35 && P.meter >= 1 && !P.rageT) return streetRage();
    const n = nearestEnemy(), d = n ? Math.abs(n.x - P.x) : 0; if (d > 2.4 && has('lucha')) return P.attack('lucha'); return P.attack(ANIMS[P.special] ? P.special : 'hurricane');
  }
  const key = k === 'punch' ? 'P' : 'K';
  if (P.weapon && key === 'P') return weaponSwing();
  if (P.air) { P.nextStr = 'j' + key; return P.attack(COMBO['j' + key]); }
  if (P.state === 'attack') {
    if (P.queued || P.t < .04) { if ((P.pressBuf || '').length < 2) P.pressBuf = (P.pressBuf || '') + key; return; }
    return chainKey(key);
  }
  P.pressBuf = '';
  if (P.busy) return;
  const n = nearestEnemy(), d = n ? Math.abs(n.x - P.x) : 9, toward = n && P.walk && Math.sign(P.walk) === Math.sign(n.x - P.x), away = n && P.walk && !toward;
  // walk into someone and punch: grab them
  if (key === 'P' && toward && d < 1.1 && n.hittable && !n.boss && !n.air) return grab(n);
  let str = (toward ? '>' : away ? '<' : '') + key, mv = COMBO[str];
  if (str === '>P' && d > 1.7 && d < 3.4 && has('takedown')) { str = '>PP'; mv = 'takedown'; }
  if (str === '>K' && d > 2 && d < 4 && has('dropkick')) mv = 'dropkick';
  if (!has(mv)) { str = key; mv = COMBO[key]; if (!has(mv)) mv = key === 'P' ? 'jab' : 'kick'; }
  P.nextStr = str; P.attack(mv);
}
// the next strike in a button string (buffered while the current one plays)
function chainKey(key) {
  if (P.weapon && key === 'P') return weaponSwing();
  let str = (P.nextStr || P.cstr || '') + key, mv = COMBO[str];
  if (!mv) { str = str.replace(/^[<>j]/, ''); mv = COMBO[str]; }
  if (mv === 'bfupper' && P.meter < .35) mv = null; else if (mv === 'bfupper') P.meter -= .35;
  if (!mv || !has(mv)) { str = key; mv = COMBO[key]; }
  P.queued = mv; P.nextStr = str;
}

// ---------- ARCADE: tap a side, dash to the nearest enemy there and hit them with the next flashy strike ----------
const ARC_SEQ = ['jab', 'cross', 'roundrear', 'hook', 'spinback', 'elbow', 'highkick', 'uppercut', 'mmaround', 'flipkick', 'headbutt', 'capside', 'bodyhook', 'round', 'vertelbow', 'doublesnap', 'muayknee', 'elbowupper', 'capspin', 'snapkick', 'rearhook', 'backsweep', 'thrustkick', 'tripleknee'];
const ARC_POWER = ['eightcombo', 'quadcombo', 'elbowcombo', 'bodycombo', 'bfupper'];
let arcI = 0, streak = { n: 0, t: 0 };
function strikeSide(dir) {
  if (mode === 'finish') return doFinisher();
  if (mode !== 'fight' || !P) return;
  const reach = 3.6;
  const n = enemies.filter(e => e.hittable && Math.sign(e.x - P.x || dir) === dir && Math.abs(e.x - P.x) < reach && (Math.abs(e.y - P.y) < 1.2 || e.state === 'juggle'))
    .sort((a, b) => Math.abs(a.x - P.x) - Math.abs(b.x - P.x))[0];
  if (!n) { if (!P.busy) P.face = dir; return false; }
  if (P.state === 'attack') { if (P.t > .04 && !P.arcQ) P.arcQ = dir; return true; }
  if (P.busy && P.state !== 'attack') return true;
  if (P.weapon && Math.random() < .7) { P.face = dir; P.dashTo = n.x - dir * .95; P.dashT = .1; return weaponSwing(), true; }
  let mv;
  if (n.state === 'juggle' && n.y > .5) mv = has('jumpknee') && Math.random() < .5 ? 'jumpknee' : 'uppercut';
  else if (P.combo >= 6 && P.combo % 6 === 0) mv = pick(ARC_POWER.filter(has));
  else { for (let k = 0; k < ARC_SEQ.length; k++) { const m = ARC_SEQ[(arcI++) % ARC_SEQ.length]; if (has(m)) { mv = m; break; } } }
  if (!mv) mv = 'jab';
  const range = MOVES[mv].range || 1.3;
  P.face = dir; P.dashTo = n.x - dir * Math.min(.95, range - .2); P.dashT = .1;
  if (Math.abs(P.dashTo - P.x) > .6) { dust(P, .25); sfx.whoosh(); }
  P.nextStr = ''; P.attack(mv); return true;
}
function killStreak() {
  const now = performance.now(); streak.n = now - streak.t < 2600 ? streak.n + 1 : 1; streak.t = now;
  const names = [null, null, 'DOUBLE KO!', 'TRIPLE KO!', 'RAMPAGE!', 'UNSTOPPABLE!', 'GODLIKE!', 'STREET KING!'];
  const nm = names[Math.min(streak.n, names.length - 1)];
  if (nm) { shout(nm, streak.n >= 5 ? '#ff3b1f' : '#ffc83d'); say(nm.replace('!', '').toLowerCase()); slowmo = .3; slowT = .35; if (streak.n >= 4) flashScreen(.2); }
  return 1 + Math.max(0, streak.n - 1) * .5;
}
// double tap a direction: roll through them or flip away
let lastTap = { dir: 0, t: 0 };
function dirTap(dir) {
  const now = performance.now(), dbl = lastTap.dir === dir && now - lastTap.t < 240; lastTap = { dir, t: now };
  if (!dbl || mode !== 'fight' || !P || P.busy || P.air) return;
  const n = nearestEnemy(), toward = !n || Math.sign(n.x - P.x) === dir;
  const m = toward ? pickRot(['diveroll', 'sprintroll'], 'roll') : pickRot(['cartwheel', 'capescape'], 'esc');
  if (m) { P.face = toward ? dir : -dir; P.attack(m); }
}
// jump button: next to an enemy you roll past them, holding back you flip away, otherwise a real jump
function playerJump() {
  if (mode !== 'fight' || !P) return;
  if (!P.air && !P.busy) {
    const n = nearestEnemy(), d = n ? Math.abs(n.x - P.x) : 9, away = n && P.walk && Math.sign(P.walk) !== Math.sign(n.x - P.x);
    if (away && d < 2.6) { const m = pickRot(['cartwheel', 'capescape'], 'esc'); if (m) { P.face = n.x > P.x ? 1 : -1; return P.attack(m); } }
    if (n && d < 1.25 && P.walk && !away && !n.air) { const m = pickRot(['diveroll', 'sprintroll'], 'roll'); if (m) { P.face = n.x > P.x ? 1 : -1; return P.attack(m); } }
  }
  P.jump();
}
// let a punch chain flow into a kick too
MOVES.jab.next = 'cross'; MOVES.cross.next = 'hook'; MOVES.hook.next = 'uppercut';
addEventListener('keydown', e => {
  document.body.classList.add('kb');
  audio(); if (e.repeat) return; const k = e.key.toLowerCase();
  if (k === 'a' || k === 'arrowleft') { keys.left = true; strikeSide(-1); } if (k === 'd' || k === 'arrowright') { keys.right = true; strikeSide(1); }
  if (k === 'w' || k === 'arrowup' || k === ' ') playerJump();
  if ((k === 'j' || k === 'k') && P) strikeSide(P.face); if (k === 'i') playerAttack('spec'); if (k === 'f') doFinisher();
  if (k === 'l' && P) { P.blocking = true; P.blockAt = performance.now(); }
});
addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  if (k === 'a' || k === 'arrowleft') keys.left = false; if (k === 'd' || k === 'arrowright') keys.right = false;
  if (k === 'l' && P) P.blocking = false;
});

/* ================= city menu ================= */
function showScreen(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id); }
let selTurf = 0, tab = 'map';
const hex = c => '#' + c.toString(16).padStart(6, '0');
function renderCity() {
  selTurf = Math.min(selTurf, save.turf);
  $('cityTitle').textContent = `${save.owned.length}/6 TURFS OWNED`;
  $('cityCash').textContent = `$${save.cash.toLocaleString()}  ·  Best combo ${save.best}`;
  $('city').innerHTML = TURFS.map((t, i) => { const mine = save.owned.includes(i), lock = i > save.turf;
    return `<div class="turf ${mine ? 'mine' : ''} ${lock ? 'lock' : ''} ${i === selTurf ? 'now' : ''}" data-i="${i}"><i class="own" style="background:${mine ? '#20e3ff' : hex(t.col)};box-shadow:0 0 10px ${mine ? '#20e3ff' : hex(t.col)}"></i><b>${t.name}</b><small>${lock ? 'Locked' : mine ? 'Your turf · replay for cash' : t.gang + ' · boss ' + t.boss.name}</small></div>`; }).join('');
  for (const el of document.querySelectorAll('.turf')) el.onclick = () => { const i = +el.dataset.i; if (i <= save.turf) { selTurf = i; applyTheme(i); sfx.coin(); renderCity(); } };
  $('missionText').textContent = TURFS[selTurf].line;
  $('roster').innerHTML = CREW.map(c => { const have = save.crew.includes(c.id);
    return `<button class="card ${save.pick === c.id ? 'sel' : ''}" data-id="${c.id}"><div class="face" style="background:${hex(c.col)}33;border:2px solid ${hex(c.col)};color:${hex(c.col)}">${c.name[0]}</div><b>${c.name}</b><small>${c.style}</small><small>${c.sname}</small>${have ? '' : c.soon ? '<small class="price">Coming soon</small>' : `<small class="price">$${c.price}</small>`}</button>`; }).join('');
  for (const el of document.querySelectorAll('.card')) el.onclick = () => { const c = CREW.find(x => x.id === el.dataset.id);
    if (c.soon) { $('crewText').textContent = `${c.name} is training. Coming soon!`; return; }
    if (!save.crew.includes(c.id)) { if (save.cash < c.price) { $('crewText').textContent = `${c.name} costs $${c.price}. Take more turf to earn it.`; return; } save.cash -= c.price; save.crew.push(c.id); }
    save.pick = c.id; persist(); sfx.coin(); $('crewText').textContent = `${c.name} is ready. Special: ${c.sname}.`; renderCity(); };
  $('ups').innerHTML = UPS.map(u => { const c = upCost(u.id), lv = save.up[u.id], max = lv >= 8;
    return `<button class="up" data-id="${u.id}" ${max || save.cash < c ? 'disabled' : ''}><span><b>${u.name}</b><span class="dots">${Array.from({ length: 8 }, (_, i) => `<s class="${i < lv ? 'on' : ''}"></s>`).join('')}</span><small>${u.desc}</small></span><span class="cost">${max ? 'MAX' : '$' + c}</span></button>`; }).join('');
  for (const b of document.querySelectorAll('.up')) b.onclick = () => { const id = b.dataset.id, c = upCost(id); if (save.cash >= c && save.up[id] < 8) { save.cash -= c; save.up[id]++; persist(); sfx.coin(); renderCity(); } };
  for (const t of document.querySelectorAll('.tab')) { t.classList.toggle('on', t.dataset.tab === tab); t.onclick = () => { tab = t.dataset.tab; renderCity(); }; }
  $('tabMap').style.display = tab === 'map' ? '' : 'none'; $('tabCrew').style.display = tab === 'crew' ? '' : 'none'; $('tabGym').style.display = tab === 'gym' ? '' : 'none'; $('tabMoves').style.display = tab === 'moves' ? '' : 'none';
  if (tab === 'moves') {
    const list = allMoves(), got = list.filter(k => save.seen.includes(k)).length + PARKOUR.filter(q => save.seen.includes(q[0])).length;
    $('movesHead').textContent = `${list.length + PARKOUR.length} moves. You have pulled off ${got}.`;
    $('moves').innerHTML = list.map(k => { const [n, how] = MOVE_INFO[k], mv = MOVES[k] || {}, ok = save.seen.includes(k);
      const tag = mv.evade ? 'Escape' : mv.special ? 'Special' : mv.multi ? mv.multi + ' hits' : mv.down ? 'Knockdown' : (mv.foot ? 'Kick' : 'Strike');
      return `<div class="mv ${ok ? 'ok' : ''}"><b>${ok ? n : '???'}</b><small>${how}</small><i>${tag}</i></div>`; }).join('') +
      PARKOUR.map(([n, how]) => `<div class="mv ${save.seen.includes(n) ? 'ok' : ''}"><b>${save.seen.includes(n) ? n : '???'}</b><small>${how}</small><i>Parkour</i></div>`).join('');
  }
}
function dailyReward() {
  const today = new Date().toDateString(); if (save.day === today) { $('daily').innerHTML = ''; return; }
  const y = new Date(Date.now() - 864e5).toDateString(); save.streak = save.day === y ? save.streak + 1 : 1; save.day = today;
  const amt = 100 * Math.min(save.streak, 7); save.cash += amt; persist();
  $('daily').innerHTML = `<div class="daily">Day ${save.streak} street bonus: +$${amt}. Come back tomorrow for more!</div>`;
}
$('goTitle').onclick = () => { audio(); sfx.coin(); dailyReward(); renderCity(); showScreen('sCity'); mode = 'menu'; };
$('goFight').onclick = () => { audio(); startTurf(selTurf); };
$('goNext').onclick = () => { if (P) { P.state = 'idle'; P.play('idle', .2); } enemies.forEach(e => e.dispose()); enemies = []; bossF = null; selTurf = Math.min(save.turf, TURFS.length - 1); $('daily').innerHTML = ''; renderCity(); showScreen('sCity'); mode = 'menu'; };

/* ================= loop ================= */
const clock = new THREE.Clock();
let ghostP = 1, ghostE = 1, hudTarget = null;
function frame() {
  requestAnimationFrame(frame);
  let dt = Math.min(clock.getDelta(), .05); const realDt = dt;
  if (hitstop > 0) { hitstop -= dt; dt = 0; }
  if (slowT > 0) { slowT -= realDt; if (slowT <= 0) slowmo = 1; }
  dt *= slowmo; const gdt = dt; dt *= 1.45; // faster, harder fights
  if (P) {
    P.walk = mode === 'fight' ? (keys.right ? 1 : 0) - (keys.left ? 1 : 0) : 0;
    if (P.walk && !P.busy && !P.air && mode === 'fight' && enemies.some(e => e.hittable && Math.sign(e.x - P.x) === P.walk && Math.abs(e.x - P.x) < 1.25)) { P.walk = 0; }
    if (mode !== 'fight') P.blocking = false;
    aiThink(dt);
    if (mode === 'fight' && timeLeft > 0) { timeLeft -= gdt; if (timeLeft <= 0) { timeLeft = 0; if (turf.type === 'survive' && !quest) { startQuest(); } else if (turf.type === 'duel') { if (P.hp / P.maxHp >= bossF.hp / bossF.maxHp) { bossF.hp = 0; bossF.state = 'ko'; bossF.play('ko', .1, true); roundWon(true); } else { P.hp = 0; playerDown(); } } } }
    if (mode === 'finish') { finishT -= realDt; if (finishT <= 0) finishTimeout(); }
    P.update(dt); for (const e of enemies) e.update(dt);
    for (const e of enemies) if (e.gone) e.dispose();
    enemies = enemies.filter(e => !e.gone);
    const boss = enemies.find(e => e.boss && e.alive) || (bossF && mode === 'finish' ? bossF : null);
    const tgt = boss || nearestEnemy() || hudTarget; if (tgt !== hudTarget) { hudTarget = tgt; ghostE = tgt ? tgt.hp / tgt.maxHp : 0; }
    const pf = P.hp / P.maxHp, ef = tgt ? tgt.hp / tgt.maxHp : 0;
    ghostP += (pf - ghostP) * Math.min(1, realDt * 2.5); ghostE += (ef - ghostE) * Math.min(1, realDt * 2.5);
    $('hpP').children[1].style.transform = `scaleX(${pf})`; $('hpP').children[0].style.transform = `scaleX(${ghostP})`;
    $('hpE').children[1].style.transform = `scaleX(${ef})`; $('hpE').children[0].style.transform = `scaleX(${ghostE})`;
    $('nameE').textContent = tgt ? tgt.name : '';
    $('timer').textContent = timeLeft > 0 ? Math.ceil(timeLeft) : quest && quest.stage !== 'lair' ? '★' : bossOut ? 'BOSS' : turf ? `${waveNo}/${waves.length}` : '';
    $('timer').style.fontSize = timeLeft > 0 ? '40px' : '28px';
    const s = stars(); $('stars').innerHTML = '<b>' + '★'.repeat(s) + '</b>' + '★'.repeat(5 - s); $('stars').classList.toggle('flash', s >= 2 && mode === 'fight');
    $('cash').textContent = '$' + (save.cash + runCash).toLocaleString();
    $('meter').style.width = P.meter * 100 + '%';
    $('meterWrap').classList.toggle('full', P.meter >= 1); $('bSpecial').classList.toggle('ready', P.meter >= 1);
    if (mode === 'cine') updateCine(dt, realDt);
    else {
      let lo = P.x, hi = P.x;
      for (const e of enemies) if (e.alive && !e.entering && Math.abs(e.x - P.x) < 3.8) { lo = Math.min(lo, e.x); hi = Math.max(hi, e.x); }
      if (quest && quest.target && Math.abs(quest.target.x - P.x) < 8.5) { lo = Math.min(lo, quest.target.x); hi = Math.max(hi, quest.target.x); }
      if (mode === 'title' || mode === 'menu') { lo = -2; hi = 2; }
      const mid = (lo + hi) / 2, sep = hi - lo;
      const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
      let dist = clamp((sep / 2 + 1.4) / Math.tan(hfov / 2), 5, 8.5) + P.y * .7;
      if (mode === 'finish') dist = 3.2;
      camPos.lerp(new THREE.Vector3(mid, 1.05 + dist * .04, dist), Math.min(1, realDt * 3));
      camLook.lerp(new THREE.Vector3(mid, 1.55 + dist * .02 + P.y * .5, 0), Math.min(1, realDt * 4)); camPos.y += P.y * .02;
    }
  }
  camera.position.copy(camPos); fill.position.set(camPos.x, 2.6, 9); fill.target.position.set(camPos.x, 1, 0); rimPink.position.x = camPos.x + 4; rimCyan.position.x = camPos.x - 4; if (camKick > 0) { camera.position.z -= camKick * 1.6; camKick = Math.max(0, camKick - realDt * .8); }
  if (shake > 0) { camera.position.x += rnd(-shake, shake); camera.position.y += rnd(-shake, shake); shake = Math.max(0, shake - realDt * 1.2); }
  camera.lookAt(camLook);
  const rp = rain.geometry.attributes.position.array;
  for (let i = 0; i < rp.length; i += 6) { rp[i + 1] -= realDt * 16; rp[i + 4] -= realDt * 16; if (rp[i + 4] < 0) { rp[i + 1] += 14; rp[i + 4] += 14; } }
  rain.geometry.attributes.position.needsUpdate = true; rain.position.x = camLook.x;
  const tt = performance.now() / 1000;
  signs.forEach((s, i) => { s.material.opacity = Math.sin(tt * (7 + i) + i) > -.92 ? 1 : .25; }); themeTick(tt);
  const siren = stars() >= 2 && mode === 'fight';
  const TT = THEMES[Math.max(0, themeNow)]; rimPink.color.set(siren && Math.sin(tt * 9) > 0 ? 0xff1f1f : TT.rimA); rimCyan.color.set(siren && Math.sin(tt * 9) <= 0 ? 0x1f5bff : TT.rimB);
  rimPink.intensity = 12 + Math.sin(tt * 2) * 3 + (siren ? 8 : 0); rimCyan.intensity = 12 + Math.cos(tt * 2.3) * 3 + (siren ? 8 : 0);
  rimPink.position.x = camLook.x + 5; rimCyan.position.x = camLook.x - 5; key.position.x = camLook.x + 3; key.target.position.x = camLook.x;
  updateSparks(realDt * (slowmo < 1 ? .5 : 1)); updateQuest(realDt); updatePickups(realDt); updateFx(realDt * (slowmo < 1 ? .5 : 1));
  composer.render();
}

/* ================= boot ================= */
resize(); scene.add(key.target); applyTheme(0);
(async () => {
  try {
    $('loadBar').firstChild.style.width = '15%';
    await loadAnims(); $('loadBar').firstChild.style.width = '45%';
    await loadChar(crewMember().char); $('loadBar').firstChild.style.width = '80%';
    setupMoves(); findHits(crewMember().char);
    await loadChar('brute'); $('loadBar').firstChild.style.width = '100%';
    turf = TURFS[0];
    makePlayer(-1.2); P.face = 1;
    const e = new Fighter({ char: 'brute', name: 'TANK', col: 0xff3b3b, boss: true, size: 2.02, hp: 100, power: 1, spd: 1, x: 1.3, face: -1 }); e.play('taunt', 0, false, 1); e.state = 'win'; enemies.push(e);
    $('loading').style.display = 'none'; frame();
    for (const c of ['bryce', 'brian']) loadChar(c); // warm up the next gang in the background
  } catch (err) { $('loadTxt').textContent = 'Could not load the fighters'; console.error(err); }
})();
window.__sk = { set mode(v) { mode = v; }, get stats() { return stats; }, get P() { return P; }, get enemies() { return enemies; }, get mode() { return mode; }, save, startTurf, playerAttack, doFinisher, MOVES, get quest() { return quest; }, skip() { timeLeft = .05; }, get PLATS() { return PLATS; }, get pickups() { return pickups; } };
