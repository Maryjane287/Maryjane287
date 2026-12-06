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
let save = { cash: 0, turf: 0, owned: [], up: { power: 0, health: 0, speed: 0, special: 0 }, crew: ['ace'], pick: 'ace', day: '', streak: 0, best: 0 };
try { const s = JSON.parse(localStorage.getItem('streetkings') || 'null'); if (s) save = Object.assign(save, s, { up: Object.assign(save.up, s.up || {}) }); } catch (e) {}
const persist = () => { try { localStorage.setItem('streetkings', JSON.stringify(save)); } catch (e) {} };

/* the crew you can play: each has a signature special move */
const CREW = [
  { id: 'ace',   char: 'remy',     name: 'ACE',   style: 'Street boxer',  special: 'combo', alt: 'bicycle', sname: 'Four Punch Fury', price: 0,    col: 0x20e3ff, hp: 1, pow: 1, spd: 1 },
  { id: 'kenji', char: 'kachujin', name: 'KENJI', style: 'Martial artist', special: 'bicycle', alt: 'hurricane', sname: 'Bicycle Storm', price: 900, soon: true,  col: 0xb6ff3b, hp: .95, pow: 1.05, spd: 1.08 },
  { id: 'vex',   char: 'kaya',     name: 'VEX',   style: 'Kickboxer',     special: 'aerial', alt: 'flykick', sname: '360 Tornado Kick',     price: 1800, soon: true, col: 0xff7af5, hp: .9, pow: 1.12, spd: 1.12 },
];
/* the city: six turfs, each owned by a gang with a boss */
const TURFS = [
  { name: 'Neon Row',      gang: 'Red Dogs',    col: 0xff3b3b, thugs: ['prisoner'],          boss: { char: 'brute', name: 'TANK', size: 2.02 }, type: 'clear',   line: 'The Red Dogs run the arcades. Knock them out of Neon Row.' },
  { name: 'Lantern Alley', gang: 'Jade Fists',  col: 0x2bd96b, thugs: ['prisoner', 'brute'], boss: { char: 'kaya', name: 'LOTUS', size: 1.78, her: true }, type: 'survive', line: 'Hold the alley for 40 seconds. Then Lotus comes for you.' },
  { name: 'The Docks',     gang: 'Dock Rats',   col: 0xff8a00, thugs: ['brute', 'prisoner'], boss: { char: 'boss', name: 'HOOK', size: 1.9 }, type: 'clear',   line: 'Crates, cranes and the meanest crew on the water.' },
  { name: 'Downtown',      gang: 'Blue Line',   col: 0x3b7bff, thugs: ['swat'],              boss: { char: 'kachujin', name: 'RONIN', size: 1.85 }, type: 'survive', line: 'Dirty cops own downtown. Survive the raid.' },
  { name: 'Casino Strip',  gang: 'Golden Hand', col: 0xffc83d, thugs: [],                    boss: { char: 'boss', name: 'DON VALE', size: 1.95 }, type: 'duel',    line: 'One on one with the Don. Best of three rounds.' },
  { name: 'King Tower',    gang: 'The Kingpin', col: 0xb26bff, thugs: [],                    boss: { char: 'warrok', name: 'GOLIATH', size: 2.5 }, type: 'duel',    line: 'The last boss. Beat Goliath and the city is yours.' },
];
const UPS = [
  { id: 'power', name: 'Power', desc: 'Hit harder' },
  { id: 'health', name: 'Health', desc: 'Take more hits' },
  { id: 'speed', name: 'Speed', desc: 'Move and strike faster' },
  { id: 'special', name: 'Energy', desc: 'Special move charges faster' },
];
const upCost = id => Math.round(150 * Math.pow(1.65, save.up[id]));
const CHAR_H = { remy: 1.8, kachujin: 1.78, kaya: 1.72, brute: 1.95, prisoner: 1.8, swat: 1.82, boss: 1.85, warrok: 2.3 };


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

/* ---------- textures made in code ---------- */
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const windowTex = canvasTex(256, 512, (g, w, h) => {
  g.fillStyle = '#0d0818'; g.fillRect(0, 0, w, h);
  for (let y = 12; y < h; y += 26) for (let x = 10; x < w; x += 22) {
    const r = Math.random(); g.fillStyle = r < .55 ? '#120c20' : r < .75 ? '#ffcf7a' : r < .88 ? '#ff6fb5' : '#7fe8ff';
    g.globalAlpha = r < .55 ? 1 : rnd(.5, 1); g.fillRect(x, y, 12, 16); g.globalAlpha = 1;
  }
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
let PLATS = [], platGroup = null;
const PLAT_LAYOUT = [
  [{ x: -3.54, w: 1.7, h: .95, c: 0x6b4a2a, edge: 0xff2d95, kind: 'crate' }, { x: 3.13, w: 2.4, h: 1.15, c: 0x2c4a3a, edge: 0x20e3ff, kind: 'dumpster' }],
  [{ x: -4.08, w: 1.6, h: .8, c: 0x6b3a1a, edge: 0xffb000, kind: 'crate' }, { x: 3.67, w: 2.6, h: 1.3, c: 0x4a4440, edge: 0xff3b1f, kind: 'rock' }],
  [{ x: -3.13, w: 1.8, h: 1, c: 0x7a5a2a, edge: 0xff8a00, kind: 'crate' }, { x: 4.08, w: 2.4, h: 1.5, c: 0xb5432a, edge: 0x3bd1ff, kind: 'container' }],
  [{ x: -3.81, w: 3, h: 1.1, c: 0x101420, edge: 0x1f5bff, kind: 'car' }, { x: 3.26, w: 1.6, h: .85, c: 0x6b4a2a, edge: 0xff1f3d, kind: 'crate' }],
  [{ x: -3.4, w: 2.6, h: .8, c: 0x8a0016, edge: 0xffc83d, kind: 'stage' }, { x: 3.54, w: 1.6, h: 1.4, c: 0x2a1a40, edge: 0xff2d95, kind: 'slot' }],
  [{ x: -3.4, w: 2.2, h: 1.1, c: 0x50505e, edge: 0xb26bff, kind: 'vent' }, { x: 3.67, w: 1.8, h: .9, c: 0x3a3a48, edge: 0x20e3ff, kind: 'vent' }],
];
const crateTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#8a6a44'; g.fillRect(0, 0, w, h); g.strokeStyle = '#4a3420'; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14);
  g.beginPath(); g.moveTo(10, 10); g.lineTo(w - 10, h - 10); g.stroke();
  for (let y = 0; y < h; y += 32) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, y, w, 3); }
});
const rockTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#5a5450'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { const v = Math.random() * 60 + 50; g.fillStyle = `rgb(${v},${v - 4},${v - 8})`; g.fillRect(Math.random() * w, Math.random() * h, rnd(2, 9), rnd(2, 9)); }
});
function buildPlats(i) {
  if (platGroup) scene.remove(platGroup); platGroup = new THREE.Group(); scene.add(platGroup); PLATS = [];
  for (const d of PLAT_LAYOUT[i]) {
    const tex = d.kind === 'crate' ? crateTex : d.kind === 'rock' ? rockTex : null;
    const m = new THREE.Mesh(bGeo, stdMat(tex ? 0xffffff : d.c, { map: tex, roughness: d.kind === 'car' || d.kind === 'container' ? .35 : .85, metalness: d.kind === 'car' || d.kind === 'container' || d.kind === 'vent' ? .6 : .1 }));
    m.scale.set(d.w, d.h, 1.3); m.position.set(d.x, d.h / 2, -.3); m.castShadow = m.receiveShadow = true; platGroup.add(m);
    const edge = new THREE.Mesh(bGeo, glowMat(d.edge)); edge.scale.set(d.w + .04, .05, 1.34); edge.position.set(d.x, d.h, -.3); platGroup.add(edge);
    if (d.kind === 'slot') { const scr = new THREE.Mesh(new THREE.PlaneGeometry(d.w * .7, .5), glowMat(0xffc83d)); scr.position.set(d.x, d.h * .65, .36); platGroup.add(scr); flashers.push({ m: scr, k: 1 }); }
    if (d.kind === 'car') { for (const s of [-1, 1]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(.36, .36, .3, 16), stdMat(0x0a0a0a)); wh.rotation.x = Math.PI / 2; wh.position.set(d.x + s * d.w * .32, .36, .37); platGroup.add(wh); }
      const r = new THREE.Mesh(bGeo, glowMat(0xff1f3d)); r.scale.set(.4, .14, .4); r.position.set(d.x - .3, d.h + .07, -.3); platGroup.add(r); flashers.push({ m: r, k: 0, siren: 0 });
      const b = new THREE.Mesh(bGeo, glowMat(0x1f5bff)); b.scale.set(.4, .14, .4); b.position.set(d.x + .3, d.h + .07, -.3); platGroup.add(b); flashers.push({ m: b, k: 0, siren: 1 }); }
    PLATS.push({ x0: d.x - d.w / 2, x1: d.x + d.w / 2, top: d.h });
  }
}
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
for (const x of [-7.5, 7.5]) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, 5.2), new THREE.MeshStandardMaterial({ color: 0x222233, metalness: .8, roughness: .3 })); pole.position.set(x, 2.6, -2.9); scene.add(pole);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.18), new THREE.MeshBasicMaterial({ color: 0xfff0c8, toneMapped: false })); bulb.position.set(x, 5.2, -2.6); scene.add(bulb);
  const sl = new THREE.SpotLight(0xffe2b0, 40, 14, .7, .6, 1.4); sl.position.set(x, 5.1, -2.6); sl.target.position.set(x * .5, 0, 0); scene.add(sl, sl.target);
}
// lights
scene.add(new THREE.HemisphereLight(0x6a4cff, 0x200a18, .55));
const key = new THREE.DirectionalLight(0xffd6f0, 1.6); key.position.set(3, 9, 6); key.castShadow = true;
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
  if (!ringOn) return;
  const ring = new THREE.Mesh(new THREE.RingGeometry(.05, .12, 24), new THREE.MeshBasicMaterial({ color: col, toneMapped: false, transparent: true, side: THREE.DoubleSide }));
  ring.position.copy(pos); ring.lookAt(camera.position); scene.add(ring); sparks.push({ m: ring, ring: true, t: 0, life: .25 });
}
function updateSparks(dt) {
  for (const s of sparks) {
    s.t += dt;
    if (s.ring) { const k = 1 + s.t * 30; s.m.scale.set(k, k, k); s.m.material.opacity = 1 - s.t / s.life; }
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
    .catch(err => { if (id === 'remy') throw err; console.warn('fighter missing, using stand-in', id); const sub = ['brute', 'boss', 'warrok'].includes(id) ? 'swat' : 'remy'; return loadChar(sub).then(r => (CHARS[id] = { scene: r.scene, minY: r.minY, hipsY: r.hipsY, clips: r.clips, scale: r.scale * (CHAR_H[id] || 1.8) / (CHAR_H[sub] || 1.8), standin: sub === 'remy' })); });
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
};
const has = k => !!ANIMS[k];
let CHAIN_P = ['jab', 'cross', 'hook', 'uppercut'], CHAIN_K = ['kick', 'round'];
function setupMoves() {
  // jump-kick in the air uses the flying bicycle kick if we have it
  if (!ANIMS.airkick) { const c = ANIMS.bicycle || ANIMS.flykick; if (c) { ANIMS.airkick = c; } }
  CHAIN_K = ['kick', has('mmaround') ? 'mmaround' : null, has('spinback') ? 'spinback' : null, has('flipkick') ? 'flipkick' : 'round'].filter(Boolean);
  for (let i = 0; i < CHAIN_K.length - 1; i++) MOVES[CHAIN_K[i]].next = CHAIN_K[i + 1];
  if (has('highkick')) MOVES.uppercut.next = 'highkick';
  for (const c of CREW) if (!has(c.special)) c.special = c.alt && has(c.alt) ? c.alt : 'hurricane';
}
// find when the fist or foot is furthest forward (the moment of impact) by sampling the motion capture
function findHits(ref) {
  const m = SkeletonUtils.clone(CHARS[ref].scene); const mixer = new THREE.AnimationMixer(m);
  const bones = {}; m.traverse(o => { if (o.isBone) bones[o.name] = o; });
  const hips = bones.Hips; const v = new THREE.Vector3(), h = new THREE.Vector3();
  for (const [k, mv] of Object.entries(MOVES)) {
    const clip = ANIMS[k]; if (!clip) continue; mv.dur = clip.duration;
    const parts = mv.foot ? ['RightFoot', 'LeftFoot'] : ['RightHand', 'LeftHand'];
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
    Object.assign(this, { isPlayer: !!o.isPlayer, boss: !!o.boss, name: o.name, col: o.col, maxHp: o.hp, hp: o.hp, power: o.power, spd: o.spd, meterRate: o.meterRate || 1, x: o.x, z: o.z || 0, face: o.face, special: o.special, her: o.her });
    const C = CHARS[o.char]; this.C = C;
    this.root = new THREE.Group(); scene.add(this.root);
    this.model = SkeletonUtils.clone(C.scene); const k = C.scale * (o.size || CHAR_H[o.char]) / (CHAR_H[o.char] || 1.8); this.model.scale.setScalar(k); this.model.position.y = -(C.minY || 0) * k;
    this.mats = [];
    this.model.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.material.transparent = false; if (m.material.emissive) this.mats.push(m.material);
      // gang colours: enemies wear their gang's shirt
      if (!o.isPlayer && C.standin && /Top/i.test(m.name)) { m.material.map = null; m.material.color.set(o.col).multiplyScalar(.75); }
      if (!o.isPlayer && C.standin && /Bottom/i.test(m.name)) { m.material.color.set(0x2a2a33); } } });
    this.root.add(this.model);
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
    if (this.air || this.busy || !this.alive) return false;
    this.vy = 9; this.air = true; this.state = 'air'; this.blocking = false; sfx.whoosh();
    if (ANIMS.jump) this.play('jump', .06, true, 1.6, ANIMS.jump.duration * .22); else this.play('run', .08, false, .7);
    return true;
  }
  get busy() { return ['attack', 'hit', 'down', 'ko', 'win', 'dizzy', 'cine', 'getup'].includes(this.state); }
  get alive() { return this.state !== 'ko'; }
  get hittable() { return this.alive && !['down', 'getup', 'dizzy', 'cine'].includes(this.state) && !this.entering; }
  attack(kind) {
    if (!this.alive || ['win', 'hit', 'down', 'getup', 'dizzy', 'cine'].includes(this.state)) return;
    if (this.air && this.state !== 'attack' && !MOVES[kind]?.special) kind = 'airkick';
    const mv = MOVES[kind]; if (!mv || !ANIMS[kind]) return;
    if (this.state === 'attack') { // chain into the next move once the current one has landed
      if (this.t > .08 && (this.mv.next === kind || kind === 'chain')) this.queued = kind === 'chain' ? this.mv.next : kind; return; // buffered: fires the moment the current strike lands
    }
    if (mv.special) { if (this.meter < 1) return; this.meter = 0; flashScreen(.25); }
    this.mv = mv; this.kind = kind; this.state = 'attack'; this.t = 0; this.hitIdx = 0; this.cancelOK = false; this.queued = null;
    this.play(kind, .06, true, mv.ts * this.spd); sfx.whoosh();
    if (mv.special && this.isPlayer) { shout(CREW.find(c => c.special === kind)?.sname.toUpperCase() || 'SPECIAL', '#ffc83d'); slowmo = .45; slowT = .25; }
  }
  takeHit(dmg, mv, attacker) {
    if (!this.hittable) return false;
    const facing = Math.sign(attacker.x - this.x) === this.face;
    if (this.blocking && facing && this.state !== 'attack' && !mv.special) {
      this.hp -= dmg * .1; this.kb = -this.face * mv.push * .5; sfx.block();
      burst(new THREE.Vector3((this.x + attacker.x) / 2, 1.3, this.z), 0xffffff, 8, 3, false); this.meter = Math.min(1, this.meter + .06); return 'block';
    }
    this.hp -= dmg; this.flash = .12; this.face = attacker.x > this.x ? 1 : -1;
    if (this.air) this.vy = Math.max(this.vy, 3);
    // swarmed: after a flurry of hits you get knocked down (and get a breather while you get up)
    if (this.isPlayer) { const now = performance.now(); this.hitsTaken = this.hitsTaken.filter(t => now - t < 1400); this.hitsTaken.push(now); if (this.hitsTaken.length >= 4 && this.hp > 0) { this.hitsTaken = []; mv = Object.assign({}, mv, { down: true, push: Math.max(mv.push, 3) }); attacker = Object.assign({}, attacker, { boss: true, x: attacker.x }); } }
    this.kb = Math.sign(this.x - attacker.x || 1) * mv.push;
    this.meter = Math.min(1, this.meter + .07 * this.meterRate);
    if (this.hp <= 0) {
      this.hp = 0;
      if (this.boss && finishable()) { this.state = 'dizzy'; this.t = 0; this.play('hitbody', .1, false, .35); return 'finish'; }
      this.state = 'ko'; this.t = 0; this.play('ko', .08, true, 1.15); this.kb *= 1.4; return 'hit';
    }
    if (mv.down && !(this.boss && Math.random() < .5) && !(this.isPlayer && !attacker.boss)) { this.state = 'down'; this.t = 0; this.play('ko', .08, true, 1.25); return 'hit'; }
    this.state = 'hit'; this.t = 0; this.stun = this.isPlayer ? .26 : this.boss ? .3 : .45; this.play(mv.react === 'ko' ? 'hithead' : mv.react, .05, true, 1.6);
    return 'hit';
  }
  targets() { return this.isPlayer ? enemies.filter(e => e.hittable) : (P.hittable ? [P] : []); }
  update(dt) {
    this.t += dt; this.mixer.update(dt);
    if (this.flash > 0) this.flash -= dt;
    const em = this.flash > 0 ? .9 : 0; for (const m of this.mats) { m.emissive.setRGB(em, em * .85, em * .7); }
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
    if (this.alive && this.hittable && P) for (const o of [P, ...enemies]) {
      if (o === this || !o.hittable || Math.abs(o.y - this.y) > 1) continue;
      const gap = .75, d = o.x - this.x;
      if (Math.abs(d) < gap) this.x -= Math.sign(d || (this.isPlayer ? -1 : 1)) * (gap - Math.abs(d)) * .5;
    }
    const lim = ARENA + (this.entering ? 6 : 0); this.x = clamp(this.x, -lim, lim);
    // crates, rocks and ledges: solid from the side, you can jump up and fight on top
    this.blockedBy = 0;
    for (const pl of PLATS) {
      if (this.y >= pl.top - .08) continue;
      const a = pl.x0 - .3, b = pl.x1 + .3;
      if (this.x > a && this.x < b) { const toLeft = this.x - a < b - this.x; this.blockedBy = toLeft ? 1 : -1; this.x = toLeft ? a : b; this.kb = 0; }
    }
    if (this.state !== 'cine') {
      const g = groundAt(this.x);
      if (this.air || this.y > g + .01) {
        this.air = true; this.vy -= 24 * dt; this.y += this.vy * dt;
        if (this.y <= g && this.vy <= 0) {
          this.y = g; this.vy = 0; this.air = false;
          if (this.state === 'air') { this.state = 'idle'; this.cur = null; burst(new THREE.Vector3(this.x, this.y + .05, this.z), 0xbbbbcc, 8, 2.5, false); }
          if (this.state === 'attack' && this.kind === 'airkick') this.cancelT = this.cancelT || this.t;
        }
      } else this.y = g;
    }
    this.root.position.set(this.x, this.y, this.z);
    if (this.state === 'attack') {
      const mv = this.mv, D = mv.dur / (mv.ts * this.spd);
      if (mv.dash && this.t > D * .12 && this.t < D * .55) this.x += this.face * mv.dash * dt;
      // lunge: step in so chained strikes keep connecting
      else if (this.hitIdx < mv.hits.length && this.t < mv.hits[this.hitIdx] * D) {
        const tg = this.isPlayer ? nearestEnemy() : P;
        if (tg) { const gap = (tg.x - this.x) * this.face; if (gap > .85 && gap < mv.range + 1.4) this.x += this.face * Math.min(gap - .85, 3.2 * dt); }
      }
      if (this.hitIdx < mv.hits.length && this.t >= mv.hits[this.hitIdx] * D) {
        this.hitIdx++; let landed = false;
        for (const f of this.targets()) {
          const d = (f.x - this.x) * this.face;
          if (d > -.2 && d <= mv.range && Math.abs(f.y - this.y) < 1.1) {
            const last = this.hitIdx === mv.hits.length;
            const m2 = mv.multi && !last ? Object.assign({}, mv, { down: false }) : mv;
            const r = f.takeHit(mv.dmg * this.power, m2, this); onHit(this, f, r, mv); landed = true;
            if (!this.isPlayer) break;
          }
        }
        if (this.hitIdx === mv.hits.length) this.cancelT = this.t + .12;
      }
      if (this.cancelT && this.t >= this.cancelT) this.cancelOK = true;
      const endAt = this.queued ? this.cancelT || D : Math.min(D, (this.cancelT || D) + .38);
      if (this.t >= endAt) { this.cancelT = 0; const q = this.queued; this.state = this.air ? 'air' : 'idle'; this.cur && (this.cur.paused = false); this.cur = null; if (q) this.attack(q); }
    } else if (this.state === 'hit') {
      if (this.t >= this.stun) { this.state = 'idle'; this.cur = null; }
    } else if (this.state === 'down') {
      if (this.t > 1.1) { this.state = 'getup'; this.t = 0; this.play('getup', .15, true, 2.6); }
    } else if (this.state === 'getup') {
      if (this.t > 1.2) { this.state = 'idle'; this.cur = null; }
    } else if (this.state === 'ko' && !this.isPlayer) {
      if (this.t > 2.4) { this.fade -= dt * 2; this.root.scale.setScalar(Math.max(.01, this.fade)); this.ring.material.opacity = Math.max(0, this.fade) * .7; if (this.fade <= 0) this.gone = true; }
    }
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    this.ring.material.opacity = this.alive ? (this.boss ? .95 : .7) * (.75 + Math.sin(performance.now() / 180) * .25) : this.ring.material.opacity;
  }
  dispose() { scene.remove(this.root); this.mixer.stopAllAction(); }
}

/* ================= game state ================= */
let P = null, enemies = [], turf = null, mode = 'title', waves = [], waveNo = 0, bossOut = false, bossF = null;
let camKick = 0, hitstop = 0, slowmo = 1, slowT = 0, shake = 0, stats = null, heat = 0, runCash = 0, timeLeft = 0, round = 1, wins = [0, 0];
let finishT = 0, cine = null, sirenT = 0, swatT = 0;
const camPos = new THREE.Vector3(0, 1.8, 6), camLook = new THREE.Vector3(0, 1.1, 0);
const nearestEnemy = () => { let best = null, bd = 1e9; for (const e of enemies) if (e.alive && !e.entering) { const d = Math.abs(e.x - P.x); if (d < bd) { bd = d; best = e; } } return best; };
const stars = () => Math.min(5, Math.floor(heat));
const finishable = () => turf && (turf.type !== 'duel' || wins[0] >= 1);
const crewMember = () => CREW.find(c => c.id === save.pick) || CREW[0];

function makePlayer(x) {
  if (P) P.dispose(); const c = crewMember(), u = save.up;
  P = new Fighter({ isPlayer: true, char: c.char, name: c.name, col: c.col, special: c.special, hp: 140 * c.hp * (1 + u.health * .15), power: c.pow * (1 + u.power * .15), spd: c.spd * (1 + u.speed * .06), meterRate: 1 + u.special * .3, x, face: 1 });
  $('nameP').firstChild.textContent = c.name;
}
function spawnEnemy(kind, side, char) {
  const lv = save.turf ? TURFS.indexOf(turf) : 0, T = turf;
  const x = clamp(P.x + side * rnd(7, 9), -ARENA - 5, ARENA + 5);
  let e;
  if (kind === 'boss') e = new Fighter({ boss: true, char: T.boss.char, name: T.boss.name, her: T.boss.her, size: T.boss.size, col: T.col, hp: 150 + lv * 40, power: .8 + lv * .12, spd: .95 + lv * .04, meterRate: .8 + lv * .1, x, face: -side, special: 'spin' });
  else if (kind === 'swat') e = new Fighter({ swatTag: 1, char: 'swat', name: 'SWAT', col: 0x3b7bff, hp: 55 + lv * 8, power: .75 + lv * .08, spd: 1, x, z: rnd(-.5, .5), face: -side });
  else e = new Fighter({ char, name: T.gang.toUpperCase(), col: T.col, size: CHAR_H[char] * rnd(.95, 1.05), hp: 36 + lv * 9, power: .62 + lv * .08, spd: .92 + lv * .035, x, z: rnd(-.6, .6), face: -side });
  e.entering = true; e.swat = kind === 'swat'; enemies.push(e); if (kind === 'boss') bossF = e; return e;
}
async function startTurf(i) {
  turf = TURFS[i]; mode = 'loading'; applyTheme(i);
  $('loading').style.display = 'grid'; $('loadTxt').textContent = `ENTERING ${turf.name.toUpperCase()}…`;
  const need = new Set([crewMember().char, turf.boss.char, ...turf.thugs, 'swat']);
  let n = 0; await Promise.all([...need].map(c => loadChar(c).then(() => { n++; $('loadBar').firstChild.style.width = (n / need.size * 100) + '%'; })));
  $('loading').style.display = 'none';
  enemies.forEach(e => e.dispose()); enemies = []; bossF = null;
  makePlayer(0); round = 1; wins = [0, 0];
  heat = 0; runCash = 0; stats = { maxCombo: 0, hits: 0, kos: 0, dmgTaken: 0, finisher: false };
  waveNo = 0; bossOut = false; timeLeft = turf.type === 'survive' ? 40 : 0;
  waves = turf.type === 'clear' ? [3, 4, 4] : [];
  showScreen(null); $('hud').style.display = 'block'; $('pad').style.display = 'grid'; $('keys').classList.add('on');
  $('mission').textContent = turf.type === 'duel' ? `${turf.boss.name} · BEST OF 3` : turf.type === 'survive' ? `SURVIVE THE ${turf.gang.toUpperCase()}` : `CLEAR OUT THE ${turf.gang.toUpperCase()}`;
  if (turf.type === 'duel') return startRound();
  mode = 'intro'; shout(turf.name.toUpperCase(), '#' + turf.col.toString(16).padStart(6, '0')); sfx.bell(); say(turf.name);
  setTimeout(() => { shout('FIGHT!'); say('Fight!'); mode = 'fight'; nextWave(); }, 1500);
}
function startRound() {
  enemies.forEach(e => e.dispose()); enemies = [];
  const keepHp = P ? null : null; makePlayer(-1.6);
  const b = spawnEnemy('boss', 1); b.x = 1.6; b.entering = false; bossOut = true;
  timeLeft = 60; mode = 'intro'; sfx.bell();
  shout(`ROUND ${round}`, '#ffc83d'); say(`Round ${round === 1 ? 'one' : round === 2 ? 'two' : 'three'}`);
  setTimeout(() => { shout('FIGHT!'); say('Fight!'); mode = 'fight'; }, 1500);
}
function nextWave() {
  if (turf.type === 'survive') return; // survive mode keeps the gang coming until the clock runs out
  if (waveNo < waves.length) {
    const n = waves[waveNo++]; if (waveNo > 1) { shout(`WAVE ${waveNo}`, '#20e3ff'); P.hp = Math.min(P.maxHp, P.hp + P.maxHp * .15); }
    for (let i = 0; i < n; i++) setTimeout(() => { if (mode === 'fight') spawnEnemy('thug', i % 2 ? -1 : 1, pick(turf.thugs)); }, i * 350);
  } else if (!bossOut) bossArrives();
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
  hitstop = Math.max(hitstop, big ? .13 : mv.foot ? .08 : .06); shake = Math.max(shake, def.isPlayer ? .22 : big ? .3 : mv.foot ? .14 : .09); sfx.hit(big || mv.foot);
  burst(pos, att.isPlayer ? 0xfff2c0 : 0xff3355, big ? 34 : 16, big ? 8 : 5);
  burst(pos, 0x9a0010, big ? 22 : mv.foot ? 10 : 5, big ? 6 : 4, false); // blood
  camKick = big ? .16 : mv.foot ? .08 : .04;
  if (mv.foot && !def.isPlayer && (mv.down || MOVES[att.kind] === mv && ['spinback', 'flipkick', 'aerial', 'frontflip', 'dropkick', 'highkick', 'airkick'].includes(att.kind))) { slowmo = .3; slowT = .28; if (att.isPlayer && Math.random() < .5) shout(pick(['BRUTAL!', 'CRUSHED!', 'SAVAGE!', 'FLAWLESS!']), '#ff1f3d'); }
  if (big && !def.isPlayer && mv.down) { slowmo = .4; slowT = .22; }
  if (att.isPlayer) {
    att.combo++; att.comboT = 1.3; att.meter = Math.min(1, att.meter + .06 * att.meterRate);
    stats.hits++; stats.maxCombo = Math.max(stats.maxCombo, att.combo); if (att.combo >= 2) showCombo(att.combo);
  } else { stats.dmgTaken++; P.combo = 0; }
  if (r === 'finish') return startFinish(def);
  if (!def.alive) {
    if (def.isPlayer) playerDown();
    else {
      stats.kos++; att.meter = Math.min(1, att.meter + .12 * att.meterRate); sfx.thud();
      heat += def.boss ? 1 : .4; const mult = 1 + stars() * .25;
      cashPop(Math.round((def.boss ? 150 : 25 + Math.min(att.combo, 10) * 3) * mult), pos);
      if (stars() >= 2 && heat - (def.boss ? 1 : .4) < Math.floor(heat)) { sfx.siren(); shout(`${'★'.repeat(stars())}`, '#ff3b3b'); }
      if (def.boss) roundWon(false); else { slowmo = .35; slowT = .35; shout(pick(['DOWN!', 'BOOM!', 'NEXT!', 'OUT COLD!', 'WRECKED!']), '#ffc83d'); }
    }
  }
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
  P.play('uppercut', .05, true, .9);
  cine = { t: 0, hit: false, b, ang: 0 };
  slowmo = .55; slowT = 99;
}
function updateCine(dt, realDt) {
  const c = cine; c.t += realDt; const b = c.b;
  const hitAt = (MOVES.uppercut.hits?.[0] || .4) * ANIMS.uppercut.duration / .9;
  if (!c.hit && P.t >= hitAt) {
    c.hit = true; b.state = 'ko'; b.t = -99; b.play('rockedup', .03, true, 1); b.kb = P.face * 4;
    flashScreen(1); sfx.ko(); sfx.hit(true); shake = .45; slowmo = .2; hitstop = .18;
    const pos = new THREE.Vector3(b.x, 1.7, b.z); burst(pos, 0xffffff, 40, 9); burst(pos, 0xff1f3d, 50, 11); burst(pos, 0xffc83d, 30, 6);
  }
  if (c.hit && c.t > 3.2 && !c.said) { c.said = true; shout('DESTROYED!', '#ff1f3d'); say('Destroyed!', .2); cashPop(Math.round(300 * (1 + stars() * .25)), new THREE.Vector3(b.x, 2, 0)); }
  if (c.t > 4.6 && !c.done) { c.done = true; slowmo = 1; slowT = 0; P.state = 'win'; P.play('victory', .3, true); setTimeout(() => endTurf(true), 2600); }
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
  setTimeout(() => { P.state = 'win'; P.play('victory', .3, true); }, 900);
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
  mode = 'result'; $('pad').style.display = 'none'; $('hud').style.display = 'none'; $('keys').classList.remove('on'); $('mission').textContent = '';
  $('bFinish').style.display = 'none'; $('bars2').classList.remove('on'); scene.fog.color.set(THEMES[Math.max(0, themeNow)].fog);
  const i = TURFS.indexOf(turf), first = won && !save.owned.includes(i);
  const lines = [`Street cash +$${runCash}`];
  let bonus = 0;
  if (won) { bonus = first ? 250 + i * 150 : 120 + i * 40; lines.push(first ? `${turf.name} is yours now! +$${bonus}` : `You held ${turf.name} +$${bonus}`); }
  if (stats.finisher) { lines.push('Finisher! The whole city saw that.'); }
  if (stats.maxCombo >= 4) { const b = stats.maxCombo * 10; bonus += b; lines.push(`Best combo ${stats.maxCombo} hits +$${b}`); }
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
function aiThink(dt) {
  if (mode !== 'fight') { for (const e of enemies) if (e.state !== 'win') { e.walk = 0; e.blocking = false; } return; }
  const lv = TURFS.indexOf(turf);
  const active = enemies.filter(e => e.alive && !e.entering && e.hittable).sort((a, b) => Math.abs(a.x - P.x) - Math.abs(b.x - P.x));
  const maxAggro = 99; // the whole gang comes at you at once
  active.forEach((e, i) => {
    e.aiT -= dt;
    const d = Math.abs(P.x - e.x), dir = Math.sign(P.x - e.x), aggro = i < maxAggro || e.boss;
    if (P.state === 'attack' && d < 2.2 && e.state !== 'attack' && !e.blockRolled) {
      e.blockRolled = true; if (Math.random() < (e.boss ? .32 : .1) + lv * .04) { e.blocking = true; e.walk = 0; e.aiT = .5; }
    }
    if (P.state !== 'attack') e.blockRolled = false;
    if (e.aiT > 0) return;
    e.aiT = rnd(.28, .6) - lv * .035; e.blocking = false;
    if (e.air) { e.walk = dir; if (d < 1.7 && e.state !== 'attack') e.attack('airkick'); return; }
    // jump up after you, or over a crate in the way
    if ((P.y > e.y + .4 && d < 2.6) || (e.blockedBy && Math.random() < .8)) { e.walk = dir; if (e.jump()) { e.aiT = .2; return; } }
    // flashy entries: jump-kick and drop-kick from range
    if (d > 2.2 && d < 3.6 && Math.random() < .18 + lv * .05) {
      const fancy = ['dropkick', 'frontflip'].filter(has);
      if (e.boss && fancy.length && Math.random() < .5) { e.attack(pick(fancy)); return; }
      e.walk = dir; if (e.jump()) return;
    }
    if (!aggro) { const want = 2.7 + (i - maxAggro) * .7; e.walk = d > want + .4 ? dir * .7 : d < want - .4 ? -dir * .6 : 0; return; }
    if (e.boss && e.meter >= 1 && d < 1.9 && Math.random() < .55) { e.walk = 0; e.attack(pick(['spin', 'aerial', 'bicycle'].filter(has))); return; }
    if (d > 1.3) { e.walk = dir; return; }
    e.walk = 0;
    if (Math.random() < (e.boss ? .55 : .4) + lv * .06) {
      const k = pick((e.boss ? ['jab', 'cross', 'hook', 'kick', 'uppercut', 'spinback', 'highkick', 'sidekick', 'mmaround', 'round'] : ['jab', 'jab', 'cross', 'hook', 'kick', 'lowkick', 'snapkick', 'mmaround']).filter(has)); e.attack(k);
      if (Math.random() < .25 + lv * .08) setTimeout(() => e.attack('chain'), 220);
      if (e.boss) e.meter = Math.min(1, e.meter + .14);
    } else if (Math.random() < .5) e.walk = -dir * .8;
  });
  for (const e of enemies) if (e.entering) { e.walk = Math.sign(P.x - e.x); if (e.blockedBy) e.jump(); if (Math.abs(e.x) <= ARENA - .3) { e.entering = false; e.walk = 0; e.aiT = 0; } }
  // survive mode: keep the gang coming
  if (turf.type === 'survive' && !bossOut) {
    if (enemies.filter(e => e.alive).length < 4 + Math.min(2, lv)) { if (!spawnTO) spawnTO = setTimeout(() => { spawnTO = null; if (mode === 'fight' && !bossOut) spawnEnemy('thug', Math.random() < .5 ? -1 : 1, pick(turf.thugs)); }, 700); }
  }
  // wanted stars: from 2 stars the SWAT team starts showing up
  if (stars() >= 2 && !bossOut) { swatT -= dt; if (swatT <= 0) { swatT = 14 - stars() * 1.5; sfx.siren(); spawnEnemy('swat', Math.random() < .5 ? -1 : 1); } }
  if (turf.type !== 'survive' && enemies.length && enemies.filter(e => e.alive && !e.swat).length <= (waveNo < waves.length ? 1 : 0) && !bossF) { if (!waveTO) waveTO = setTimeout(() => { waveTO = null; nextWave(); }, 600); }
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
bindHold('bLeft', () => keys.left = true, () => keys.left = false);
bindHold('bRight', () => keys.right = true, () => keys.right = false);
bindHold('bPunch', () => playerAttack('punch'));
bindHold('bKick', () => playerAttack('kick'));
bindHold('bSpecial', () => playerAttack('spec'));
bindHold('bJump', () => { if (mode === 'fight' && P) P.jump(); });
bindHold('bBlock', () => { if (P) P.blocking = true; }, () => { if (P) P.blocking = false; });
$('bFinish').addEventListener('pointerdown', e => { e.preventDefault(); doFinisher(); });
function playerAttack(k) {
  if (mode === 'finish') return doFinisher();
  if (mode !== 'fight' || !P) return;
  if (k === 'spec') return P.attack(ANIMS[P.special] ? P.special : 'hurricane');
  if (P.air) return P.attack('airkick');
  const chainP = CHAIN_P, chainK = CHAIN_K;
  if (P.state === 'attack') {
    const ch = k === 'punch' ? chainP : chainK; const i = ch.indexOf(P.kind);
    if (i >= 0 && i < ch.length - 1) P.attack(ch[i + 1]);
    else if (k === 'kick' && P.kind === 'uppercut' && has('highkick')) P.attack('highkick');
    else if (k === 'kick' && chainP.includes(P.kind)) P.attack(has('mmaround') ? 'mmaround' : 'kick');
    else if (k === 'kick' && P.kind === 'highkick') P.attack(has('spinback') ? 'spinback' : 'round');
    return;
  }
  const n = nearestEnemy(), d = n ? Math.abs(n.x - P.x) : 9, toward = n && P.walk && Math.sign(P.walk) === Math.sign(n.x - P.x), away = n && P.walk && !toward;
  if (k === 'kick') {
    // running in from range: flying drop kick or front flip kick
    if (toward && d > 2 && d < 4 && (has('dropkick') || has('frontflip'))) return P.attack(has('frontflip') && Math.random() < .5 ? 'frontflip' : has('dropkick') ? 'dropkick' : 'frontflip');
    // holding back: a big side kick that blasts them away
    if (away && has('sidekick')) return P.attack('sidekick');
    return P.attack('kick');
  }
  if (away && has('lowkick')) return P.attack('lowkick');
  P.attack('jab');
}
// let a punch chain flow into a kick too
MOVES.jab.next = 'cross'; MOVES.cross.next = 'hook'; MOVES.hook.next = 'uppercut';
addEventListener('keydown', e => {
  audio(); if (e.repeat) return; const k = e.key.toLowerCase();
  if (k === 'a' || k === 'arrowleft') keys.left = true; if (k === 'd' || k === 'arrowright') keys.right = true;
  if ((k === 'w' || k === 'arrowup' || k === ' ') && mode === 'fight' && P) P.jump();
  if (k === 'j') playerAttack('punch'); if (k === 'k') playerAttack('kick'); if (k === 'i') playerAttack('spec'); if (k === 'f') doFinisher();
  if (k === 'l' && P) P.blocking = true;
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
  $('tabMap').style.display = tab === 'map' ? '' : 'none'; $('tabCrew').style.display = tab === 'crew' ? '' : 'none'; $('tabGym').style.display = tab === 'gym' ? '' : 'none';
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
  dt *= slowmo; const gdt = dt; dt *= 1.3; // faster, harder fights
  if (P) {
    P.walk = mode === 'fight' ? (keys.right ? 1 : 0) - (keys.left ? 1 : 0) : 0;
    if (mode !== 'fight') P.blocking = false;
    aiThink(dt);
    if (mode === 'fight' && timeLeft > 0) { timeLeft -= gdt; if (timeLeft <= 0) { timeLeft = 0; if (turf.type === 'survive' && !bossOut) { bossArrives(); } else if (turf.type === 'duel') { if (P.hp / P.maxHp >= bossF.hp / bossF.maxHp) { bossF.hp = 0; bossF.state = 'ko'; bossF.play('ko', .1, true); roundWon(true); } else { P.hp = 0; playerDown(); } } } }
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
    $('timer').textContent = timeLeft > 0 ? Math.ceil(timeLeft) : bossOut ? 'BOSS' : turf ? `${waveNo}/${waves.length}` : '';
    $('timer').style.fontSize = timeLeft > 0 ? '40px' : '28px';
    const s = stars(); $('stars').innerHTML = '<b>' + '★'.repeat(s) + '</b>' + '★'.repeat(5 - s); $('stars').classList.toggle('flash', s >= 2 && mode === 'fight');
    $('cash').textContent = '$' + (save.cash + runCash).toLocaleString();
    $('meter').style.width = P.meter * 100 + '%';
    $('meterWrap').classList.toggle('full', P.meter >= 1); $('bSpecial').classList.toggle('ready', P.meter >= 1);
    if (mode === 'cine') updateCine(dt, realDt);
    else {
      let lo = P.x, hi = P.x;
      for (const e of enemies) if (e.alive && !e.entering && Math.abs(e.x - P.x) < 6) { lo = Math.min(lo, e.x); hi = Math.max(hi, e.x); }
      if (mode === 'title' || mode === 'menu') { lo = -2; hi = 2; }
      const mid = (lo + hi) / 2, sep = hi - lo;
      const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
      let dist = clamp((sep / 2 + .9) / Math.tan(hfov / 2), 3.1, 9.5);
      if (mode === 'finish') dist = 3.2;
      camPos.lerp(new THREE.Vector3(mid, 1.05 + dist * .04, dist), Math.min(1, realDt * 3));
      camLook.lerp(new THREE.Vector3(mid, 1.55 + dist * .02 + P.y * .5, 0), Math.min(1, realDt * 4)); camPos.y += P.y * .02;
    }
  }
  camera.position.copy(camPos); if (camKick > 0) { camera.position.z -= camKick * 4; camKick = Math.max(0, camKick - realDt * .8); }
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
  updateSparks(realDt * (slowmo < 1 ? .5 : 1));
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
    for (const c of ['prisoner', 'swat']) loadChar(c); // warm up the next gang in the background
  } catch (err) { $('loadTxt').textContent = 'Could not load the fighters'; console.error(err); }
})();
window.__sk = { set mode(v) { mode = v; }, get stats() { return stats; }, get P() { return P; }, get enemies() { return enemies; }, get mode() { return mode; }, save, startTurf, playerAttack, doFinisher, MOVES };
