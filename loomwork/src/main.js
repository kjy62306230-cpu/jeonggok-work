import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

/* ---------- smooth scroll ---------- */
const lenis = new Lenis({ lerp: 0.085, smoothWheel: true });
window.__lenis = lenis;
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((t) => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);
document.querySelectorAll('a[href^="#"]').forEach((a) =>
  a.addEventListener('click', (e) => { e.preventDefault(); lenis.scrollTo(a.getAttribute('href'), { duration: 2 }); }));

/* ---------- renderer ---------- */
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor(0x000000, 1);
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x08080a, 0.055);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
camera.position.set(0, 0, 9);
const world = new THREE.Group();
scene.add(world);

/* ---------- node layouts (targets) ---------- */
const N = 240;
const rand = mulberry(7);
const layouts = [];
// 0 — hero: fibonacci sphere
layouts.push(build((i) => {
  const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = i * 2.399963;
  const R = 2.7 + (rand() - 0.5) * 0.25;
  return [Math.cos(th) * r * R + 1.6, y * R, Math.sin(th) * r * R];
}));
// 1 — connect: 6 tool clusters on a tilted ring + hub
layouts.push(build((i) => {
  const k = i % 7;
  if (k === 6) { const u = sph(0.55); return [u[0] + 2.0, u[1], u[2]]; }
  const a = (k / 6) * Math.PI * 2 + 0.3, R = 3.0;
  const c = [Math.cos(a) * R + 2.0, Math.sin(a) * R * 0.78, Math.sin(a) * 0.8];
  const u = sph(0.42);
  return [c[0] + u[0], c[1] + u[1], c[2] + u[2]];
}));
// 2 — weave: loom grid 20 x 12
layouts.push(build((i) => {
  const cx = i % 20, cy = Math.floor(i / 20);
  const x = -4.2 + cx * (8.4 / 19), y = -2.5 + cy * (5.0 / 11);
  return [x + 0.6, y, Math.sin(cx * 0.7) * 0.35 + Math.cos(cy * 0.9) * 0.35];
}));
// 3 — deliver: dense core
layouts.push(build(() => { const u = sph(0.8); return [u[0] + 2.4, u[1], u[2]]; }));
// 4 — cta: halo ring
layouts.push(build((i) => {
  const a = (i / N) * Math.PI * 2, R = 3.6 + (rand() - 0.5) * 0.5;
  return [Math.cos(a) * R, Math.sin(a) * R * 0.92, (rand() - 0.5) * 0.6];
}));

const pos = new Float32Array(layouts[0]);
const vel = new Float32Array(N * 3);
const phase = Float32Array.from({ length: N }, () => rand() * Math.PI * 2);
const tint = Float32Array.from({ length: N }, () => rand());

/* ---------- glow points ---------- */
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
pGeo.setAttribute('aTint', new THREE.BufferAttribute(tint, 1));
const pMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uTime: { value: 0 }, uWarm: { value: 0 }, uSize: { value: 1 }, uPR: { value: renderer.getPixelRatio() } },
  vertexShader: `
    attribute float aTint; uniform float uTime, uSize, uPR; varying float vT; varying float vF;
    void main(){ vT=aTint; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv;
      float tw = .75+.25*sin(uTime*2.+aTint*40.);
      gl_PointSize = (aTint>.92?2.6:1.)*uSize*tw*uPR*42./-mv.z; vF = clamp((-mv.z-4.)/10.,0.,1.); }`,
  fragmentShader: `
    uniform float uWarm; varying float vT; varying float vF;
    void main(){ vec2 c=gl_PointCoord-.5; float d=length(c); float a=smoothstep(.5,0.,d); a*=a;
      float core=smoothstep(.12,0.,d);
      vec3 violet=vec3(.49,.42,.94), amber=vec3(.96,.65,.14), white=vec3(1.,.96,.9);
      vec3 col=mix(violet,amber,clamp(vT*.9+uWarm*.8-.25,0.,1.));
      col=mix(col,white,core*.8);
      gl_FragColor=vec4(col,a*(1.-vF*.6)); }`,
});
world.add(new THREE.Points(pGeo, pMat));

/* ---------- threads (dynamic segments) ---------- */
const MAXSEG = 2200;
const lPos = new Float32Array(MAXSEG * 6), lCol = new Float32Array(MAXSEG * 6);
const lGeo = new THREE.BufferGeometry();
lGeo.setAttribute('position', new THREE.BufferAttribute(lPos, 3));
lGeo.setAttribute('color', new THREE.BufferAttribute(lCol, 3));
const lines = new THREE.LineSegments(lGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
world.add(lines);
let segs = []; // [a,b] pairs from last frame

/* ---------- pulses travelling along threads ---------- */
const P = 90;
const pulse = Array.from({ length: P }, () => ({ a: 0, b: 1, t: rand(), sp: 0.6 + rand() * 1.2 }));
const puPos = new Float32Array(P * 3);
const puGeo = new THREE.BufferGeometry();
puGeo.setAttribute('position', new THREE.BufferAttribute(puPos, 3));
const puMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uPR: { value: renderer.getPixelRatio() }, uOn: { value: 0 } },
  vertexShader: `uniform float uPR; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=uPR*70./-mv.z; }`,
  fragmentShader: `uniform float uOn; void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,0.,d); gl_FragColor=vec4(vec3(1.,.78,.35),a*a*uOn); }`,
});
world.add(new THREE.Points(puGeo, puMat));

/* ---------- post ---------- */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.8, 0.5, 0.18);
composer.addPass(bloom);
composer.addPass(new OutputPass());

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h); bloom.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

/* ---------- scroll → stage ---------- */
const sections = [...document.querySelectorAll('[data-stage]')];
function stageFromScroll() {
  const mid = scrollY + innerHeight * 0.5;
  for (let i = 0; i < sections.length; i++) {
    const s = sections[i], top = s.offsetTop, h = s.offsetHeight;
    if (mid >= top && mid < top + h) {
      const a = +s.dataset.stage, b = sections[i + 1] ? +sections[i + 1].dataset.stage : a;
      const f = (mid - top) / h;
      return a + (b - a) * smooth(0.62, 1.0, f);
    }
  }
  return mid < sections[0].offsetTop ? 0 : +sections.at(-1).dataset.stage;
}

/* ---------- pointer parallax ---------- */
const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; });

/* ---------- loop ---------- */
const tgt = new Float32Array(N * 3);
let stage = 0, clock = new THREE.Clock();
const camZ = [9, 9.6, 8.4, 7.2, 9.4];
const thrByStage = [0.95, 0.9, 0.62, 0.55, 0.9];

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  const fs = dt * 60, damp = Math.pow(0.78, fs);
  const raw = window.__forceStage ?? stageFromScroll();
  stage += (raw - stage) * Math.min(1, dt * 5);
  const i0 = Math.floor(stage), i1 = Math.min(i0 + 1, 4), f = ease(stage - i0);
  const A = layouts[i0], B = layouts[i1];

  for (let i = 0; i < N; i++) {
    const k = i * 3, ph = phase[i];
    const wv = clamp(1 - Math.abs(stage - 2) * 1.8, 0, 1);
    const drift = (0.06 + (stage > 2.5 && stage < 3.5 ? 0.02 : 0.05)) * (1 - wv * 0.85);
    tgt[k] = A[k] + (B[k] - A[k]) * f + Math.sin(t * 0.7 + ph) * drift;
    tgt[k + 1] = A[k + 1] + (B[k + 1] - A[k + 1]) * f + Math.cos(t * 0.6 + ph * 1.3) * drift;
    tgt[k + 2] = A[k + 2] + (B[k + 2] - A[k + 2]) * f + Math.sin(t * 0.5 + ph * 0.7) * drift;
    if (stage > 1.6 && stage < 2.6) tgt[k + 2] += Math.sin(t * 1.6 + (i % 20) * 0.55) * 0.25 * (1 - Math.abs(stage - 2) * 1.6);
    for (let j = 0; j < 3; j++) {
      vel[k + j] += (tgt[k + j] - pos[k + j]) * 0.055 * fs;
      vel[k + j] *= damp;
      pos[k + j] += vel[k + j] * fs;
    }
  }
  pGeo.attributes.position.needsUpdate = true;

  // threads
  const si0 = thrByStage[i0], si1 = thrByStage[i1];
  const thr = si0 + (si1 - si0) * f, thr2 = thr * thr;
  let n = 0; segs = [];
  const warm = clamp(stage - 1.2, 0, 1) * (1 - clamp(stage - 3.4, 0, 1) * 0.3);
  for (let a = 0; a < N && n < MAXSEG; a++) {
    const ka = a * 3;
    for (let b = a + 1; b < N && n < MAXSEG; b++) {
      const kb = b * 3;
      const dx = pos[ka] - pos[kb], dy = pos[ka + 1] - pos[kb + 1], dz = pos[ka + 2] - pos[kb + 2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > thr2) continue;
      if (stage > 1.5 && stage < 2.5) { // weave: only grid neighbours (rows & columns)
        const sameRow = Math.floor(a / 20) === Math.floor(b / 20) && b - a === 1;
        const sameCol = b - a === 20;
        if (!sameRow && !sameCol && d2 > thr2 * 0.35) continue;
      }
      const s = 1 - Math.sqrt(d2) / thr;
      const o = n * 6;
      lPos[o] = pos[ka]; lPos[o + 1] = pos[ka + 1]; lPos[o + 2] = pos[ka + 2];
      lPos[o + 3] = pos[kb]; lPos[o + 4] = pos[kb + 1]; lPos[o + 5] = pos[kb + 2];
      const r = 0.42 + 0.5 * warm, g = 0.38 + 0.25 * warm, bl = 0.92 - 0.75 * warm;
      const k = s * s * (0.55 + 0.6 * clamp(1 - Math.abs(stage - 2) * 1.8, 0, 1));
      lCol[o] = lCol[o + 3] = r * k; lCol[o + 1] = lCol[o + 4] = g * k; lCol[o + 2] = lCol[o + 5] = bl * k;
      segs.push(a, b); n++;
    }
  }
  lGeo.setDrawRange(0, n * 2);
  lGeo.attributes.position.needsUpdate = true; lGeo.attributes.color.needsUpdate = true;

  // pulses
  const sc = segs.length / 2;
  for (let p = 0; p < P; p++) {
    const q = pulse[p];
    q.t += dt * q.sp * (0.8 + warm);
    if (q.t >= 1 && sc) {
      // continue from b along a connected segment if possible
      let next = -1;
      for (let tries = 0; tries < 6; tries++) {
        const s = (rand() * sc) | 0;
        if (segs[s * 2] === q.b || segs[s * 2 + 1] === q.b) { next = s; break; }
      }
      if (next < 0) next = (rand() * sc) | 0;
      const a = segs[next * 2], b = segs[next * 2 + 1];
      if (a === q.b) { q.a = a; q.b = b; } else if (b === q.b) { q.a = b; q.b = a; } else { q.a = a; q.b = b; }
      q.t = 0;
    }
    const ka = q.a * 3, kb = q.b * 3, tt = Math.min(q.t, 1);
    puPos[p * 3] = pos[ka] + (pos[kb] - pos[ka]) * tt;
    puPos[p * 3 + 1] = pos[ka + 1] + (pos[kb + 1] - pos[ka + 1]) * tt;
    puPos[p * 3 + 2] = pos[ka + 2] + (pos[kb + 2] - pos[ka + 2]) * tt;
  }
  puGeo.attributes.position.needsUpdate = true;
  puMat.uniforms.uOn.value = 0.25 + warm * 0.75;

  // material / camera
  pMat.uniforms.uTime.value = t;
  pMat.uniforms.uWarm.value = warm;
  pMat.uniforms.uSize.value = 1 + clamp(stage - 2.6, 0, 1) * 0.5 * (1 - clamp(stage - 3.5, 0, 1));
  bloom.strength = 0.75 + clamp(1 - Math.abs(stage - 3), 0, 1) * 0.35;

  mouse.sx += (mouse.x - mouse.sx) * 0.04; mouse.sy += (mouse.y - mouse.sy) * 0.04;
  const cz = camZ[i0] + (camZ[i1] - camZ[i0]) * f;
  camera.position.set(mouse.sx * 1.2, -mouse.sy * 0.8, cz);
  camera.lookAt(0, 0, 0);
  const spin = stage < 1.5 ? 0.12 : stage < 2.5 ? 0.02 : 0.18;
  const weaving = stage > 1.55 && stage < 2.45;
  if (weaving) {
    const goal = Math.sin(t * 0.3) * 0.16;
    let d = goal - world.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    world.rotation.y += d * Math.min(1, dt * 2.5);
  } else world.rotation.y += dt * spin;
  world.rotation.y = Math.atan2(Math.sin(world.rotation.y), Math.cos(world.rotation.y));
  world.rotation.x = -0.12 + Math.sin(t * 0.2) * 0.04;

  composer.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* ---------- DOM motion ---------- */
// headline split
document.querySelectorAll('.split').forEach((el) => {
  el.innerHTML = el.innerHTML.split(/(<br\/?>)/).map((chunk) => chunk.startsWith('<br') ? chunk :
    chunk.replace(/(<em>.*?<\/em>|[^\s<]+)/g, (w) => `<span class="w"><span>${w}</span></span>`)).join('');
});
gsap.to('.split .w>span', { y: 0, duration: 1.3, ease: 'expo.out', stagger: 0.08, delay: 0.2 });
gsap.from(['.eyebrow', '.hero .sub', '.ctas', '.scrollhint'], { opacity: 0, y: 24, duration: 1.2, ease: 'expo.out', stagger: 0.1, delay: 0.7 });

const nav = document.getElementById('nav');
lenis.on('scroll', ({ scroll }) => nav.classList.toggle('scrolled', scroll > 40));

document.querySelectorAll('.chapter').forEach((ch) => {
  const copy = ch.querySelector('.copy');
  gsap.fromTo(copy.children, { opacity: 0, y: 50 }, {
    opacity: 1, y: 0, stagger: 0.08, ease: 'power3.out',
    scrollTrigger: { trigger: ch, start: 'top 75%', end: 'top 10%', scrub: 1 },
  });
  gsap.to(copy, { opacity: 0, y: -60, ease: 'power2.in', scrollTrigger: { trigger: ch, start: 'bottom 95%', end: 'bottom 55%', scrub: 1 } });
});

// live log driven by scroll progress through #weave
const logItems = [...document.querySelectorAll('#log li')];
gsap.fromTo('#log', { opacity: 0, x: 60 }, { opacity: 1, x: 0, scrollTrigger: { trigger: '#weave', start: 'top 60%', end: 'top 5%', scrub: 1 } });
gsap.to('#log', { opacity: 0, y: -60, scrollTrigger: { trigger: '#weave', start: 'bottom 95%', end: 'bottom 55%', scrub: 1 } });
ScrollTrigger.create({
  trigger: '#weave', start: 'top top', end: 'bottom bottom',
  onUpdate: (st) => {
    const k = Math.floor(st.progress * (logItems.length + 0.6));
    logItems.forEach((li, i) => { li.classList.toggle('on', i < k); li.classList.toggle('now', i === k - 1); });
  },
});

// product peek: tilt in
gsap.to('.app', { transform: 'perspective(1600px) rotateX(0deg) scale(1)', ease: 'none', scrollTrigger: { trigger: '#peek', start: 'top 85%', end: 'top 10%', scrub: 1 } });
gsap.from('.peek-head', { opacity: 0, y: 40, scrollTrigger: { trigger: '#peek', start: 'top 80%', end: 'top 40%', scrub: 1 } });
gsap.from('.cta .inner > *', { opacity: 0, y: 60, stagger: 0.1, scrollTrigger: { trigger: '#cta', start: 'top 70%', end: 'top 20%', scrub: 1 } });

/* ---------- product board with agent cursors ---------- */
const tasks = [
  ['Invoice #4471 from vendor', 0], ['Refund request — order 2213', 1], ['Weekly KPI sheet', 0],
  ['Lead: Studio Han (demo)', 3], ['Reschedule supplier call', 2], ['Contract renewal draft', 1],
];
const colEl = [...document.querySelectorAll('.col')];
const cards = tasks.map(([txt, a]) => {
  const c = document.createElement('div'); c.className = 'card';
  const color = ['var(--amber)', '#A89CFF', 'var(--teal)', 'var(--rose)'][a];
  c.innerHTML = `${txt}<small><span style="background:${color}"></span>${['Intake', 'Analyst', 'Scheduler', 'Closer'][a]}</small>`;
  return c;
});
const state = [0, 0, 0, 1, 1, 3];
cards.forEach((c, i) => colEl[state[i]].appendChild(c));

const app = document.getElementById('app');
const cur = [...document.querySelectorAll('.cursor')].map((el, i) => ({ el, x: 300 + i * 200, y: 300, tx: 0, ty: 0 }));
// script: [cursorIndex, cardIndex, toColumn]
const script = [[0, 0, 1], [1, 2, 1], [2, 1, 2], [0, 0, 3], [1, 5, 2], [2, 2, 3], [0, 4, 1], [1, 1, 3], [2, 4, 3], [0, 5, 3]];
let step = 0, running = false;

function cardCenter(c) {
  const r = c.getBoundingClientRect(), b = app.getBoundingClientRect();
  return [(r.left + r.width * 0.55 - b.left) / (b.width / app.offsetWidth), (r.top + r.height * 0.5 - b.top) / (b.height / app.offsetHeight)];
}
async function runScript() {
  if (running) return; running = true;
  while (true) {
    const [ci, cardI, col] = script[step % script.length];
    const c = cards[cardI], cu = cur[ci];
    if (state[cardI] === col) { step++; continue; }
    [cu.tx, cu.ty] = cardCenter(c);
    await wait(900);
    c.classList.add('hot');
    await wait(350);
    // FLIP move
    const first = c.getBoundingClientRect();
    colEl[col].appendChild(c); state[cardI] = col;
    const last = c.getBoundingClientRect();
    const sx = app.offsetWidth / app.getBoundingClientRect().width;
    c.style.transition = 'none';
    c.style.transform = `translate(${(first.left - last.left) * sx}px, ${(first.top - last.top) * sx}px)`;
    c.getBoundingClientRect();
    c.style.transition = ''; c.style.transform = '';
    [cu.tx, cu.ty] = cardCenter(c);
    await wait(700);
    c.classList.remove('hot');
    step++;
    if (step % script.length === 0) { // reset board quietly
      await wait(800);
      const init = [0, 0, 0, 1, 1, 3];
      cards.forEach((cc, i) => { state[i] = init[i]; colEl[init[i]].appendChild(cc); });
    }
    await wait(250);
  }
}
(function moveCursors() {
  cur.forEach((c, i) => {
    if (!c.tx) { c.tx = 260 + i * 260; c.ty = 260 + i * 60; }
    c.x += (c.tx - c.x) * 0.09; c.y += (c.ty - c.y) * 0.09;
    c.el.style.transform = `translate(${c.x}px, ${c.y}px)`;
  });
  requestAnimationFrame(moveCursors);
})();
ScrollTrigger.create({ trigger: '#peek', start: 'top 70%', once: true, onEnter: runScript });

/* ---------- utils ---------- */
function build(fn) { const a = new Float32Array(N * 3); for (let i = 0; i < N; i++) a.set(fn(i), i * 3); return a; }
function sph(r) { const u = rand() * 2 - 1, th = rand() * Math.PI * 2, s = Math.sqrt(1 - u * u), rr = r * Math.cbrt(rand()); return [Math.cos(th) * s * rr, u * rr, Math.sin(th) * s * rr]; }
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function smooth(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }
