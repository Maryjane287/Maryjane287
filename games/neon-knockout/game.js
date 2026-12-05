import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const $ = id => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = a => a[Math.floor(Math.random() * a.length)];

/* ================= save ================= */
let save = { coins: 0, stage: 0, up: { power: 0, health: 0, speed: 0, special: 0 }, wins: 0 };
try { const s = JSON.parse(localStorage.getItem('neonko') || 'null'); if (s) save = Object.assign(save, s, { up: Object.assign(save.up, s.up || {}) }); } catch (e) {}
const persist = () => { try { localStorage.setItem('neonko', JSON.stringify(save)); } catch (e) {} };

const RIVALS = [
  { name: 'Blaze',  col: 0xff5a1f, glow: 0xffb000, lvl: 0, scale: 1.0, line: 'You picked the wrong street.' },
  { name: 'Viper',  col: 0x2bd96b, glow: 0xb6ff3b, lvl: 1, scale: .97, line: 'Fast hands, faster feet.' },
  { name: 'Frost',  col: 0x8fd8ff, glow: 0xffffff, lvl: 2, scale: 1.0, line: 'Stay cool. You will not.' },
  { name: 'Titan',  col: 0x6b6f80, glow: 0xff3b3b, lvl: 3, scale: 1.14, line: 'I do not move. You do.' },
  { name: 'Nova',   col: 0xc83bff, glow: 0xff7af5, lvl: 4, scale: .98, line: 'Bright lights. Big hits.' },
  { name: 'Shadow', col: 0x15121c, glow: 0x7b2bff, lvl: 5, scale: 1.02, line: 'You never see it coming.' },
  { name: 'Raze',   col: 0xd40f2f, glow: 0xff8a00, lvl: 6, scale: 1.06, line: 'Nobody gets past me.' },
  { name: 'Kingpin',col: 0xf2c94c, glow: 0xffffff, lvl: 7, scale: 1.1, line: 'This whole city is mine.' },
];
const UPS = [
  { id: 'power', name: 'Power', desc: 'Hit harder' },
  { id: 'health', name: 'Health', desc: 'Take more hits' },
  { id: 'speed', name: 'Speed', desc: 'Move and strike faster' },
  { id: 'special', name: 'Energy', desc: 'Fireball charges faster' },
];
const upCost = id => Math.round(60 * Math.pow(1.7, save.up[id]));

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
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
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
// buildings behind
const bGeo = new THREE.BoxGeometry(1, 1, 1);
const bMat = new THREE.MeshStandardMaterial({ color: 0x1c1430, emissive: 0xffffff, emissiveMap: windowTex, emissiveIntensity: .9, roughness: .9, map: windowTex });
for (let i = 0; i < 26; i++) {
  const w = rnd(4, 8), h = rnd(10, 34), d = rnd(4, 7);
  const m = new THREE.Mesh(bGeo, bMat); m.scale.set(w, h, d);
  const row = i % 2; m.position.set(-46 + i * 3.7 + rnd(-1, 1), h / 2, -10 - row * 9 - rnd(0, 4)); scene.add(m);
}
// neon signs
const SIGNS = [['KNOCKOUT', '#ff2d95', -5.5, 5.2, -7.8], ['24 / 7', '#20e3ff', 3.8, 4.2, -7.6], ['NOODLES', '#ffb000', 9, 6.5, -9], ['ARCADE', '#b26bff', -11, 7, -9.5], ['GYM', '#2bd96b', 0, 8.5, -11]];
const signs = [];
for (const [w, c, x, y, z] of SIGNS) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.38), new THREE.MeshBasicMaterial({ map: signTex(w, c), transparent: true, toneMapped: false, color: 0xffffff }));
  m.position.set(x, y, z); scene.add(m); signs.push(m);
  const l = new THREE.PointLight(new THREE.Color(c), 6, 12, 1.6); l.position.set(x, y - .4, z + 1.2); scene.add(l);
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

/* ================= fighters ================= */
let GLTF = null;
const ATK = {
  jab:   { anim: 'Punch_Jab',   speed: 1.9, dur: .42, on: .12, off: .24, range: 1.3,  dmg: 6,  stun: .34, push: 1.6, height: 'head', next: 'cross' },
  cross: { anim: 'Punch_Cross', speed: 1.7, dur: .55, on: .2,  off: .34, range: 1.4,  dmg: 10, stun: .45, push: 2.8, height: 'head', next: 'kick' },
  kick:  { anim: null,          speed: 1,   dur: .6,  on: .2,  off: .36, range: 1.7,  dmg: 13, stun: .55, push: 4.4, height: 'body' },
  spec:  { anim: 'Spell_Simple_Shoot', speed: 1.1, dur: .62, fire: .22 },
};
const KICK = { thigh: -1.5, shin: .9, lean: .35 };

class Fighter {
  constructor(opts) {
    this.isPlayer = !!opts.isPlayer; this.boss = !!opts.boss;
    this.root = new THREE.Group(); scene.add(this.root);
    this.model = SkeletonUtils.clone(GLTF.scene);
    this.model.traverse(o => {
      if (o.isMesh) { o.castShadow = true; o.frustumCulled = false;
        o.material = new THREE.MeshStandardMaterial({ color: opts.col, roughness: .38, metalness: .35, emissive: new THREE.Color(opts.glow), emissiveIntensity: .06, transparent: true }); }
    });
    this.root.add(this.model);
    this.bones = {}; this.model.traverse(o => { if (o.isBone) this.bones[o.name] = o; });
    const gMat = new THREE.MeshStandardMaterial({ color: opts.glow, emissive: opts.glow, emissiveIntensity: 1.6, toneMapped: false, roughness: .3, transparent: true });
    this.gMat = gMat;
    ['DEF-handL', 'DEF-handR'].forEach(n => { const g = new THREE.Mesh(new THREE.SphereGeometry(.075, 16, 12), gMat); g.scale.set(1, 1.15, 1); g.position.y = .06; this.bones[n]?.add(g); });
    const band = new THREE.Mesh(new THREE.TorusGeometry(.1, .018, 8, 24), gMat); band.rotation.x = Math.PI / 2; band.position.y = .1; this.bones['DEF-head']?.add(band);
    if (opts.boss) { // a glowing crown of spikes marks the boss
      for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.ConeGeometry(.025, .12, 6), gMat); const a = i / 5 * Math.PI * 2; s.position.set(Math.cos(a) * .1, .2, Math.sin(a) * .1); this.bones['DEF-head']?.add(s); }
    }
    this.model.scale.setScalar(opts.scale || 1);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.acts = {}; for (const c of GLTF.animations) this.acts[c.name] = this.mixer.clipAction(c);
    Object.assign(this, { name: opts.name, col: opts.glow, maxHp: opts.hp, hp: opts.hp, power: opts.power, spd: opts.spd, meterRate: opts.meterRate, x: opts.x, face: opts.face });
    this.vx = 0; this.kb = 0; this.state = 'idle'; this.t = 0; this.cur = null; this.atk = null; this.hitDone = false;
    this.meter = 0; this.combo = 0; this.comboT = 0; this.blocking = false; this.walk = 0; this.aiT = rnd(.2, .8); this.fade = 1; this.flash = 0;
    this.play('Punch_Enter', .1, true, .9);
  }
  play(name, fade = .12, once = false, speed = 1) {
    const a = this.acts[name]; if (!a) return;
    if (this.cur && this.cur !== a) this.cur.fadeOut(fade);
    a.reset(); a.setEffectiveTimeScale(speed); a.setEffectiveWeight(1);
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = once; a.fadeIn(fade).play();
    this.cur = a;
  }
  get busy() { return ['attack', 'hit', 'ko', 'spec', 'win'].includes(this.state); }
  get alive() { return this.state !== 'ko'; }
  attack(kind) {
    if (!this.alive || this.state === 'win' || this.state === 'hit') return;
    if (this.state === 'attack') { if (this.atk && this.atk.next === kind && this.t > this.atk.on && this.hitDone) this.queued = kind; return; }
    if (kind === 'spec') { if (this.meter < 1) return; this.meter = 0; this.state = 'spec'; this.t = 0; this.fired = false; this.play(ATK.spec.anim, .08, true, ATK.spec.speed * this.spd); return; }
    const a = ATK[kind]; this.atk = a; this.state = 'attack'; this.t = 0; this.hitDone = false; this.kind = kind; this.queued = null;
    if (a.anim) this.play(a.anim, .06, true, a.speed * this.spd); else this.play('Punch_Enter', .08, true, 1);
    sfx.whoosh();
  }
  takeHit(dmg, push, stun, attacker, height) {
    if (!this.alive) return false;
    const facingAttacker = Math.sign(attacker.x - this.x) === this.face;
    if (this.blocking && facingAttacker && this.state !== 'attack') {
      this.hp -= dmg * .12; this.kb = -this.face * push * .5; sfx.block();
      burst(new THREE.Vector3((this.x + attacker.x) / 2, 1.3, 0), 0xffffff, 8, 3, false); this.meter = Math.min(1, this.meter + .05);
      return 'block';
    }
    this.hp -= dmg; this.kb = Math.sign(this.x - attacker.x || 1) * push; this.state = 'hit'; this.t = 0; this.stun = stun; this.flash = .12;
    this.face = attacker.x > this.x ? 1 : -1;
    this.play(height === 'head' ? 'Hit_Head' : 'Hit_Chest', .05, true, 1.2);
    this.meter = Math.min(1, this.meter + .08 * this.meterRate);
    if (this.hp <= 0) { this.hp = 0; this.state = 'ko'; this.koT = 0; this.play('Death01', .1, true, 1); this.kb = Math.sign(this.x - attacker.x || 1) * 3.5; }
    return 'hit';
  }
  targets() { return this.isPlayer ? enemies.filter(e => e.alive && !e.entering) : [P]; }
  update(dt) {
    this.t += dt; this.mixer.update(dt);
    if (this.flash > 0) { this.flash -= dt; }
    const em = this.flash > 0 ? 1.2 : .06; this.model.traverse(o => { if (o.isMesh && o.material !== this.gMat && o.material.emissiveIntensity !== undefined) o.material.emissiveIntensity = em; });
    // facing
    if (!this.busy) {
      if (this.isPlayer) {
        if (Math.abs(this.walk) > .1 && !this.blocking) this.face = Math.sign(this.walk);
        else { const n = nearestEnemy(); if (n) this.face = n.x > this.x ? 1 : -1; }
      } else this.face = P.x > this.x ? 1 : -1;
    }
    const targetRot = this.face > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.model.rotation.y += (targetRot - this.model.rotation.y) * Math.min(1, dt * 14);
    this.x += this.kb * dt; this.kb *= Math.pow(.02, dt);
    if (this.state === 'idle' || this.state === 'walk' || this.state === 'block') {
      const want = this.walk * (this.isPlayer ? 2.8 : 2.3) * this.spd;
      this.vx += (want - this.vx) * Math.min(1, dt * 12); this.x += this.vx * dt;
      const ns = this.blocking ? 'block' : Math.abs(this.walk) > .1 ? 'walk' : 'idle';
      const fwd = Math.sign(this.walk) === this.face;
      if (ns !== this.state || !this.cur) {
        this.state = ns;
        if (ns === 'walk') this.play(fwd && Math.abs(this.walk) > .9 && !this.isPlayer ? 'Jog_Fwd_Loop' : 'Walk_Loop', .15, false, fwd ? 1.4 : -1.2);
        else this.play('Punch_Enter', ns === 'block' ? .1 : .2, true, ns === 'block' ? 1.6 : .9);
      }
    } else this.vx = 0;
    // keep bodies apart
    if (this.alive) for (const o of [P, ...enemies]) {
      if (o === this || !o.alive) continue;
      const gap = .8, d = o.x - this.x;
      if (Math.abs(d) < gap) this.x -= Math.sign(d || (this.isPlayer ? -1 : 1)) * (gap - Math.abs(d)) * .5;
    }
    this.x = clamp(this.x, -ARENA, ARENA);
    this.root.position.x = this.x;
    if (this.state === 'attack') {
      const a = this.atk;
      if (!this.hitDone && this.t >= a.on / this.spd && this.t <= a.off / this.spd) {
        let landed = false;
        for (const f of this.targets()) {
          if (Math.abs(f.x - this.x) <= a.range && Math.sign(f.x - this.x) === this.face) {
            const r = f.takeHit(a.dmg * this.power, a.push, a.stun, this, a.height); onHit(this, f, r, this.kind); landed = true;
            if (!this.isPlayer) break; // enemies hit one target, the player can hit a crowd
          }
        }
        if (landed) this.hitDone = true;
      }
      if (this.t >= a.dur / this.spd) { if (this.queued) { const q = this.queued; this.state = 'idle'; this.attack(q); } else { this.state = 'idle'; this.cur = null; } }
    } else if (this.state === 'spec') {
      if (!this.fired && this.t >= ATK.spec.fire) { this.fired = true; spawnFireball(this); }
      if (this.t >= ATK.spec.dur) { this.state = 'idle'; this.cur = null; }
    } else if (this.state === 'hit') {
      if (this.t >= this.stun) { this.state = 'idle'; this.cur = null; }
    } else if (this.state === 'ko' && !this.isPlayer) {
      this.koT += dt;
      if (this.koT > 2.2) { this.fade -= dt * 1.5; this.model.traverse(o => { if (o.isMesh) o.material.opacity = Math.max(0, this.fade); }); if (this.fade <= 0) this.gone = true; }
    }
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    if (this.state === 'attack' && this.kind === 'kick') {
      const p = clamp(this.t / (ATK.kick.dur / this.spd), 0, 1), w = p < .35 ? p / .35 : p < .6 ? 1 : 1 - (p - .6) / .4;
      this.bones['DEF-thighR']?.rotateX(KICK.thigh * w); this.bones['DEF-shinR']?.rotateX(KICK.shin * (1 - Math.abs(w - .5) * 2) * .8); this.bones['DEF-spine001']?.rotateX(KICK.lean * w);
    }
    if (this.state === 'block') { for (const n of ['DEF-upper_armL', 'DEF-upper_armR']) this.bones[n]?.rotateX(-.5); for (const n of ['DEF-forearmL', 'DEF-forearmR']) this.bones[n]?.rotateX(-.6); }
  }
  dispose() { scene.remove(this.root); }
}

/* ---------- fireballs ---------- */
const balls = [];
function spawnFireball(f) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(.16, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
  const halo = new THREE.Mesh(new THREE.SphereGeometry(.3, 16, 12), new THREE.MeshBasicMaterial({ color: f.col, toneMapped: false, transparent: true, opacity: .55 }));
  g.add(core, halo, new THREE.PointLight(f.col, 10, 5, 1.5)); g.position.set(f.x + f.face * .7, 1.3, 0); scene.add(g);
  balls.push({ g, halo, owner: f, dir: f.face, t: 0 }); sfx.fire();
}
function updateBalls(dt) {
  for (const b of balls) {
    b.t += dt; b.g.position.x += b.dir * 8 * dt; b.halo.scale.setScalar(1 + Math.sin(b.t * 30) * .15);
    if (Math.random() < .7) burst(b.g.position.clone(), b.owner.col, 1, 1, false);
    for (const foe of b.owner.targets()) {
      if (Math.abs(b.g.position.x - foe.x) < .45 && foe.alive) { const r = foe.takeHit(22 * b.owner.power, 5, .8, b.owner, 'body'); onHit(b.owner, foe, r, 'spec'); if (!b.owner.isPlayer) { b.dead = true; break; } }
    }
    if (Math.abs(b.g.position.x) > 14 || b.t > 2.5) b.dead = true;
    if (b.dead) scene.remove(b.g);
  }
  for (let i = balls.length - 1; i >= 0; i--) if (balls[i].dead) balls.splice(i, 1);
}

/* ================= stage flow: waves of street thugs, then the boss ================= */
const THUGS = [
  { name: 'Thug', col: 0x4a4458, glow: 0xff3b3b }, { name: 'Brawler', col: 0x5b3a2e, glow: 0xff8a00 },
  { name: 'Punk', col: 0x2e3b5b, glow: 0xb6ff3b }, { name: 'Bruiser', col: 0x3a3a3a, glow: 0xff2d95 },
];
let P = null, enemies = [], rival = null, mode = 'title', waves = [], waveNo = 0, bossOut = false;
let hitstop = 0, slowmo = 1, slowT = 0, shake = 0, stats = null;
const camPos = new THREE.Vector3(0, 1.8, 6), camLook = new THREE.Vector3(0, 1.1, 0);
const nearestEnemy = () => { let best = null, bd = 1e9; for (const e of enemies) if (e.alive && !e.entering) { const d = Math.abs(e.x - P.x); if (d < bd) { bd = d; best = e; } } return best; };

function makePlayer(x = -1) {
  if (P) P.dispose();
  const u = save.up;
  P = new Fighter({ isPlayer: true, name: 'You', col: 0x2a7cff, glow: 0x20e3ff, hp: 120 * (1 + u.health * .15), power: 1 + u.power * .15, spd: 1 + u.speed * .07, meterRate: 1 + u.special * .3, x, face: 1 });
}
function spawnEnemy(boss, side) {
  const lv = rival.lvl, t = pick(THUGS);
  const x = clamp(P.x + side * rnd(6.5, 8), -ARENA - 2, ARENA + 2);
  const e = boss
    ? new Fighter({ boss: true, name: rival.name, col: rival.col, glow: rival.glow, scale: rival.scale * 1.06, hp: 130 + lv * 28, power: .9 + lv * .1, spd: .95 + lv * .04, meterRate: .8 + lv * .1, x, face: -side })
    : new Fighter({ name: t.name, col: t.col, glow: t.glow, scale: rnd(.94, 1.06), hp: 34 + lv * 7, power: .6 + lv * .07, spd: .9 + lv * .035, meterRate: 0, x, face: -side });
  e.entering = true; enemies.push(e); return e;
}
function startStage() {
  rival = RIVALS[Math.min(save.stage, RIVALS.length - 1)];
  enemies.forEach(e => e.dispose()); enemies = []; balls.forEach(b => scene.remove(b.g)); balls.length = 0;
  makePlayer(0);
  const lv = rival.lvl;
  waves = lv < 2 ? [2, 3] : lv < 5 ? [3, 3, 4] : [3, 4, 4];
  waveNo = 0; bossOut = false; stats = { maxCombo: 0, hits: 0, kos: 0, dmgTaken: 0, hp0: P.hp };
  showScreen(null); $('hud').style.display = 'block'; $('pad').style.display = 'grid'; $('keys').classList.add('on');
  mode = 'intro'; shout(`STAGE ${save.stage + 1}`); sfx.bell();
  setTimeout(() => { shout('FIGHT!'); mode = 'fight'; nextWave(); }, 1300);
}
function nextWave() {
  if (waveNo < waves.length) {
    const n = waves[waveNo++]; if (waveNo > 1) { shout(`WAVE ${waveNo}`, '#20e3ff'); P.hp = Math.min(P.maxHp, P.hp + P.maxHp * .15); }
    for (let i = 0; i < n; i++) setTimeout(() => { if (mode === 'fight') spawnEnemy(false, i % 2 ? -1 : 1); }, i * 650);
  } else if (!bossOut) {
    bossOut = true; shout(rival.name.toUpperCase(), '#' + rival.glow.toString(16).padStart(6, '0')); sfx.bell();
    setTimeout(() => { if (mode === 'fight') { spawnEnemy(true, P.x < 0 ? 1 : -1); if (rival.lvl >= 3) spawnEnemy(false, P.x < 0 ? -1 : 1); } }, 900);
  }
}
let comboTO = null;
function showCombo(n) {
  const c = $('combo'); c.innerHTML = `${n} HITS<small>${n >= 8 ? 'UNSTOPPABLE!' : n >= 5 ? 'BRUTAL!' : n >= 3 ? 'NICE COMBO' : 'COMBO'}</small>`;
  c.style.opacity = 1; c.style.transform = 'scale(1.15) rotate(-4deg)'; setTimeout(() => c.style.transform = 'scale(1) rotate(-4deg)', 90);
  clearTimeout(comboTO); comboTO = setTimeout(() => { c.style.opacity = 0; }, 1200);
}
function shout(txt, col) { const s = $('shout'); s.textContent = txt; s.style.color = col || '#fff'; s.classList.remove('show'); void s.offsetWidth; s.classList.add('show'); }
function onHit(att, def, r, kind) {
  if (r !== 'hit') return;
  const pos = new THREE.Vector3((att.x + def.x) / 2, kind === 'kick' || kind === 'spec' ? 1.05 : 1.45, .1);
  const big = kind === 'cross' || kind === 'kick' || kind === 'spec';
  hitstop = Math.max(hitstop, big ? .09 : .05); shake = Math.max(shake, def.isPlayer ? .2 : big ? .18 : .08); sfx.hit(big);
  burst(pos, att.col, big ? 26 : 14, big ? 7 : 5);
  if (att.isPlayer) {
    att.combo++; att.comboT = 1.2; att.meter = Math.min(1, att.meter + .07 * att.meterRate);
    stats.hits++; stats.maxCombo = Math.max(stats.maxCombo, att.combo); if (att.combo >= 2) showCombo(att.combo);
  } else { stats.dmgTaken++; P.combo = 0; }
  if (!def.alive) {
    if (def.isPlayer) playerDown();
    else {
      stats.kos++; att.meter = Math.min(1, att.meter + .15 * att.meterRate);
      if (def.boss) bossDown(); else { slowmo = .35; slowT = .35; shout(pick(['DOWN!', 'BOOM!', 'NEXT!', 'OUT COLD!']), '#ffc83d'); }
    }
  }
}
function bossDown() {
  mode = 'ko'; slowmo = .22; slowT = 2; sfx.ko(); shout('K.O.', '#ff2d95');
  for (const e of enemies) if (e.alive) { e.hp = 0; e.state = 'ko'; e.koT = 0; e.play('Death01', .2, true); }
  setTimeout(() => { P.state = 'win'; P.play('Dance_Loop', .3); }, 900);
  setTimeout(() => endStage(true), 3600);
}
function playerDown() {
  if (mode !== 'fight') return; mode = 'ko'; slowmo = .25; slowT = 1.6; sfx.ko(); shout('K.O.', '#ff2d95');
  setTimeout(() => { for (const e of enemies) if (e.alive) { e.state = 'win'; e.play('Dance_Loop', .3); } }, 900);
  setTimeout(() => endStage(false), 3600);
}
function endStage(won) {
  mode = 'result'; $('pad').style.display = 'none'; $('hud').style.display = 'none'; $('keys').classList.remove('on');
  const lines = []; let coins;
  if (won) {
    coins = 50 + rival.lvl * 30; lines.push(`You took down ${rival.name} and the gang! +${coins}`);
    if (stats.dmgTaken === 0) { coins += 60; lines.push('Untouchable! No hits taken +60'); }
  } else { coins = 10 + stats.kos * 6; lines.push(`${stats.kos} enemies down before they got you. +${coins}`); }
  if (stats.maxCombo >= 3) { const b = stats.maxCombo * 5; coins += b; lines.push(`Best combo ${stats.maxCombo} hits +${b}`); }
  save.coins += coins; if (won) { save.stage++; save.wins++; } persist(); sfx.coin();
  const champ = won && save.stage >= RIVALS.length;
  $('resTitle').textContent = champ ? 'CITY CHAMPION' : won ? 'STAGE CLEAR' : 'YOU GOT JUMPED';
  $('resTitle').style.color = won ? '#ffc83d' : '#ff2d95';
  $('resBody').innerHTML = lines.map(l => `<div class="res">${l}</div>`).join('') + `<div class="coins" style="margin-top:10px">Total coins: ${save.coins}</div>` + (won ? '' : '<div class="sub">Upgrade your Health and Power and go back for revenge.</div>');
  if (champ) { save.stage = 0; persist(); }
  showScreen('sResult');
}

/* ================= enemy AI: two attack at once, the rest circle and wait their turn ================= */
function aiThink(dt) {
  if (mode !== 'fight') { for (const e of enemies) { if (e.state !== 'win') { e.walk = 0; e.blocking = false; } } return; }
  const lv = rival.lvl;
  const active = enemies.filter(e => e.alive && !e.entering).sort((a, b) => Math.abs(a.x - P.x) - Math.abs(b.x - P.x));
  const maxAggro = lv >= 4 ? 3 : 2;
  active.forEach((e, i) => {
    e.aiT -= dt;
    const d = Math.abs(P.x - e.x), dir = Math.sign(P.x - e.x), aggro = i < maxAggro || e.boss;
    // react to the player's attacks between decisions
    if ((P.state === 'attack' || P.state === 'spec') && d < 2 && e.state !== 'attack' && !e.blockRolled) {
      e.blockRolled = true; if (Math.random() < (e.boss ? .3 : .12) + lv * .05) { e.blocking = true; e.walk = 0; e.aiT = .45; }
    }
    if (P.state !== 'attack' && P.state !== 'spec') e.blockRolled = false;
    if (e.aiT > 0) return;
    e.aiT = rnd(.22, .45) - lv * .015; e.blocking = false;
    if (!aggro) { // hold back at a distance, stepping in and out
      const want = 2.6 + (i - maxAggro) * .7; e.walk = d > want + .4 ? dir * .7 : d < want - .4 ? -dir * .6 : 0; return;
    }
    if (e.boss && e.meter >= 1 && d > 2.2 && Math.random() < .6) { e.walk = 0; e.attack('spec'); return; }
    if (d > 1.35) { e.walk = dir; return; }
    e.walk = 0;
    if (P.state === 'hit' || Math.random() < .72 + lv * .03) {
      const k = pick(['jab', 'jab', 'cross', 'kick']); e.attack(k);
      if (k === 'jab' && Math.random() < .35 + lv * .06) setTimeout(() => e.attack('cross'), 230);
      if (e.boss) e.meter = Math.min(1, e.meter + .12);
    } else if (Math.random() < .5) e.walk = -dir * .8;
  });
  for (const e of enemies) if (e.entering) { e.walk = Math.sign(P.x - e.x); if (Math.abs(e.x) <= ARENA - .2 || Math.abs(P.x - e.x) < 5) e.entering = false; }
  // a wave ends when everyone in it is down
  if (enemies.length && enemies.every(e => !e.alive)) { if (!bossOut || waveNo < waves.length) { if (!waveTO) waveTO = setTimeout(() => { waveTO = null; nextWave(); }, 900); } }
}
let waveTO = null;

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
bindHold('bBlock', () => { if (P) P.blocking = true; }, () => { if (P) P.blocking = false; });
function playerAttack(k) {
  if (mode !== 'fight' || !P) return;
  if (k === 'punch') { if (P.state === 'attack' && P.kind === 'jab') P.attack('cross'); else P.attack('jab'); }
  else P.attack(k);
}
addEventListener('keydown', e => {
  audio(); if (e.repeat) return; const k = e.key.toLowerCase();
  if (k === 'a' || k === 'arrowleft') keys.left = true; if (k === 'd' || k === 'arrowright') keys.right = true;
  if (k === 'j') playerAttack('punch'); if (k === 'k') playerAttack('kick'); if (k === 'i') playerAttack('spec');
  if (k === 'l' && P) P.blocking = true;
});
addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  if (k === 'a' || k === 'arrowleft') keys.left = false; if (k === 'd' || k === 'arrowright') keys.right = false;
  if (k === 'l' && P) P.blocking = false;
});

/* ================= menus ================= */
function showScreen(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id); }
function renderLadder() {
  const cur = Math.min(save.stage, RIVALS.length - 1);
  $('ladderTitle').textContent = `STAGE ${cur + 1}: ${RIVALS[cur].name.toUpperCase()}'S GANG`;
  $('ladderCoins').textContent = `${save.coins} coins  ·  "${RIVALS[cur].line}"`;
  $('ladder').innerHTML = RIVALS.map((r, i) => `<div class="rung ${i < save.stage ? 'done' : i === cur ? 'now' : ''}"><i style="background:#${r.glow.toString(16).padStart(6, '0')};box-shadow:0 0 10px #${r.glow.toString(16).padStart(6, '0')}"></i>${r.name}</div>`).join('');
  $('ups').innerHTML = UPS.map(u => { const c = upCost(u.id), lv = save.up[u.id], max = lv >= 6;
    return `<button class="up" data-id="${u.id}" ${max || save.coins < c ? 'disabled' : ''}><span><b>${u.name}</b><span class="dots">${Array.from({ length: 6 }, (_, i) => `<s class="${i < lv ? 'on' : ''}"></s>`).join('')}</span><small>${u.desc}</small></span><span class="cost">${max ? 'MAX' : c + ' coins'}</span></button>`; }).join('');
  for (const b of document.querySelectorAll('.up')) b.onclick = () => { const id = b.dataset.id, c = upCost(id); if (save.coins >= c && save.up[id] < 6) { save.coins -= c; save.up[id]++; persist(); sfx.coin(); renderLadder(); } };
}
$('goTitle').onclick = () => { audio(); sfx.coin(); renderLadder(); showScreen('sLadder'); mode = 'menu'; };
$('goFight').onclick = () => { audio(); startStage(); };
$('goNext').onclick = () => { renderLadder(); showScreen('sLadder'); mode = 'menu'; };

/* ================= loop ================= */
const clock = new THREE.Clock();
let ghostP = 1, ghostE = 1, hudTarget = null;
function frame() {
  requestAnimationFrame(frame);
  let dt = Math.min(clock.getDelta(), .05); const realDt = dt;
  if (hitstop > 0) { hitstop -= dt; dt = 0; }
  if (slowT > 0) { slowT -= realDt; if (slowT <= 0) slowmo = 1; }
  dt *= slowmo;
  if (P) {
    P.walk = mode === 'fight' ? (keys.right ? 1 : 0) - (keys.left ? 1 : 0) : 0;
    if (mode !== 'fight') P.blocking = false;
    aiThink(dt);
    P.update(dt); for (const e of enemies) e.update(dt);
    for (const e of enemies) if (e.gone) e.dispose();
    enemies = enemies.filter(e => !e.gone);
    updateBalls(dt);
    // HUD: your health, and the boss (or the nearest enemy)
    const boss = enemies.find(e => e.boss && e.alive);
    const tgt = boss || nearestEnemy() || hudTarget; if (tgt !== hudTarget) { hudTarget = tgt; ghostE = tgt ? tgt.hp / tgt.maxHp : 0; }
    const pf = P.hp / P.maxHp, ef = tgt ? tgt.hp / tgt.maxHp : 0;
    ghostP += (pf - ghostP) * Math.min(1, realDt * 2.5); ghostE += (ef - ghostE) * Math.min(1, realDt * 2.5);
    $('hpP').children[1].style.transform = `scaleX(${pf})`; $('hpP').children[0].style.transform = `scaleX(${ghostP})`;
    $('hpE').children[1].style.transform = `scaleX(${ef})`; $('hpE').children[0].style.transform = `scaleX(${ghostE})`;
    $('nameE').textContent = tgt ? tgt.name : '';
    const left = enemies.filter(e => e.alive).length;
    $('timer').textContent = mode === 'fight' || mode === 'ko' ? (bossOut ? 'BOSS' : `${waveNo}/${waves.length}`) : '';
    $('timer').style.fontSize = '30px';
    $('pipsP').textContent = ''; $('pipsE').textContent = left > 1 ? `x${left}` : '';
    $('meter').style.width = P.meter * 100 + '%';
    $('meterWrap').classList.toggle('full', P.meter >= 1); $('bSpecial').classList.toggle('ready', P.meter >= 1);
    // camera frames you and the enemies close to you
    let lo = P.x, hi = P.x;
    for (const e of enemies) if (e.alive && Math.abs(e.x - P.x) < 6) { lo = Math.min(lo, e.x); hi = Math.max(hi, e.x); }
    if (mode === 'title' || mode === 'menu') { lo = -2.4; hi = 2.4; }
    const mid = (lo + hi) / 2, sep = hi - lo;
    const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
    const dist = clamp((sep / 2 + 1.1) / Math.tan(hfov / 2), 3.8, 10.5);
    camPos.lerp(new THREE.Vector3(mid, 1.55 + dist * .08, dist), Math.min(1, realDt * 3));
    camLook.lerp(new THREE.Vector3(mid, 1.15, 0), Math.min(1, realDt * 4));
  }
  camera.position.copy(camPos);
  if (shake > 0) { camera.position.x += rnd(-shake, shake); camera.position.y += rnd(-shake, shake); shake = Math.max(0, shake - realDt * 1.2); }
  camera.lookAt(camLook);
  const rp = rain.geometry.attributes.position.array;
  for (let i = 0; i < rp.length; i += 6) { rp[i + 1] -= realDt * 16; rp[i + 4] -= realDt * 16; if (rp[i + 4] < 0) { rp[i + 1] += 14; rp[i + 4] += 14; } }
  rain.geometry.attributes.position.needsUpdate = true;
  rain.position.x = camLook.x;
  const tt = performance.now() / 1000;
  signs.forEach((s, i) => { s.material.opacity = Math.sin(tt * (7 + i) + i) > -.92 ? 1 : .25; });
  rimPink.intensity = 12 + Math.sin(tt * 2) * 3; rimCyan.intensity = 12 + Math.cos(tt * 2.3) * 3;
  rimPink.position.x = camLook.x + 5; rimCyan.position.x = camLook.x - 5; key.position.x = camLook.x + 3; key.target.position.x = camLook.x;
  updateSparks(realDt * (slowmo < 1 ? .5 : 1));
  composer.render();
}

/* ================= boot ================= */
resize();
scene.add(key.target);
function onModel(g) {
  GLTF = g; $('loading').style.display = 'none';
  rival = RIVALS[Math.min(save.stage, RIVALS.length - 1)];
  makePlayer(-1.1);
  const a = spawnEnemy(false, 1); a.x = 1.1; a.entering = false;
  frame();
}
const fail = err => { $('loading').textContent = 'Could not load fighters'; console.error(err); };
// The artifact viewer cannot serve .glb files, so there the model comes base64-encoded in a .js module.
new GLTFLoader().load('./models/fighter.glb', onModel, undefined, () => {
  import('./models/fighter-data.js').then(m => {
    const bin = atob(m.default), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    new GLTFLoader().parse(buf.buffer, './', onModel, fail);
  }).catch(fail);
});
window.__ko = { get P() { return P; }, get enemies() { return enemies; }, get mode() { return mode; }, save, startStage, playerAttack };
