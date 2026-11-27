// SIGAK — a watch built entirely in code. Real time on the dial, an exploded view on scroll, colourways on click.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);
const lenis = new Lenis({ lerp: 0.08 });
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((t) => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0);
document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); lenis.scrollTo(a.getAttribute('href'), { duration: 2 }); }));

const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0e1311);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.02).texture; scene.environmentIntensity = 0.9;
const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100); camera.position.set(0, 0, 13);
const key = new THREE.SpotLight(0xfff0d8, 160, 40, 0.45, 0.6); key.position.set(-5, 6, 8); scene.add(key);
const rim = new THREE.DirectionalLight(0x8fb4a0, 1.5); rim.position.set(6, -2, -4); scene.add(rim);

const W = new THREE.Group(); scene.add(W);
const steel = new THREE.MeshStandardMaterial({ color: 0xd8d6d0, metalness: 1, roughness: 0.22 });
const brushed = new THREE.MeshStandardMaterial({ color: 0xc9c6be, metalness: 1, roughness: 0.42 });
const brass = new THREE.MeshStandardMaterial({ color: 0xc9a56a, metalness: 1, roughness: 0.3 });

/* layers (index = exploded order front→back) */
const layers = [];
const add = (obj, i) => { obj.userData.i = i; W.add(obj); layers[i] = layers[i] || []; layers[i].push(obj); return obj; };
// 0 crystal
add(new THREE.Mesh(new THREE.SphereGeometry(3.2, 64, 16, 0, Math.PI * 2, 0, 0.42).translate(0, 0, 0).rotateX(Math.PI / 2).translate(0, 0, -2.83),
  new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, roughness: 0.02, thickness: 0.2, ior: 1.77, clearcoat: 1 })), 0);
// 1 bezel + case
const caseProf = [[1.32, -0.42], [1.55, -0.42], [1.66, -0.3], [1.7, 0], [1.66, 0.22], [1.5, 0.34], [1.36, 0.36]].map(([r, y]) => new THREE.Vector2(r, y));
add(new THREE.Mesh(new THREE.LatheGeometry(caseProf, 128).rotateX(Math.PI / 2), steel), 1);
for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const lug = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.75, 0.42), brushed); lug.position.set(sx * 1.05, sy * 1.75, -0.08); lug.rotation.z = sx * sy * -0.12; add(lug, 1); }
const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 32).rotateZ(Math.PI / 2), brushed); crown.position.set(1.82, 0, -0.05); add(crown, 1);
// 2 dial (canvas, redrawn every second)
const dc = document.createElement('canvas'); dc.width = dc.height = 1024; const dg = dc.getContext('2d');
const dialTex = new THREE.CanvasTexture(dc); dialTex.colorSpace = THREE.SRGBColorSpace; dialTex.anisotropy = 8;
const DIALS = [['#16233a', '#e8e2d4'], ['#d9cdb4', '#1b1c1e'], ['#1f3a2c', '#e8e2d4'], ['#6b2b22', '#efe6d6']];
let dialIdx = 0;
function drawDial(now) {
  const [bg, ink] = DIALS[dialIdx]; const S = 1024, c = S / 2;
  const g = dg.createRadialGradient(c * 0.8, c * 0.7, 20, c, c, c); g.addColorStop(0, shade(bg, 30)); g.addColorStop(1, shade(bg, -25));
  dg.fillStyle = g; dg.fillRect(0, 0, S, S);
  dg.save(); dg.translate(c, c); dg.globalAlpha = 0.08; for (let a = 0; a < 360; a += 1) { dg.rotate(Math.PI / 180); dg.fillStyle = a % 2 ? '#fff' : '#000'; dg.fillRect(0, -1, c, 2); } dg.restore();
  dg.strokeStyle = ink; dg.fillStyle = ink;
  for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2; const r1 = c * 0.9, r2 = i % 5 ? c * 0.86 : c * 0.78;
    dg.lineWidth = i % 5 ? 3 : 14; dg.beginPath(); dg.moveTo(c + Math.sin(a) * r1, c - Math.cos(a) * r1); dg.lineTo(c + Math.sin(a) * r2, c - Math.cos(a) * r2); dg.stroke(); }
  dg.font = '800 62px "Archivo Variable", sans-serif'; dg.textAlign = 'center'; dg.fillText('SIGAK', c, c - 170);
  dg.font = '400 26px "IBM Plex Mono", monospace'; dg.fillText('AUTOMATIC · BUSAN', c, c + 230);
  // date window
  dg.fillStyle = ink; dg.fillRect(c + 230, c - 30, 88, 60); dg.fillStyle = bg; dg.font = '500 40px "IBM Plex Mono", monospace'; dg.fillText(String(now.getDate()).padStart(2, '0'), c + 274, c + 14);
  dialTex.needsUpdate = true;
}
function shade(hex, amt) { const n = parseInt(hex.slice(1), 16); const f = (v) => Math.max(0, Math.min(255, v + amt)); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
const dial = add(new THREE.Mesh(new THREE.CircleGeometry(1.36, 96), new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.45, metalness: 0.2 })), 2); dial.position.z = 0.0;
// 3 hands
const handMat = new THREE.MeshStandardMaterial({ color: 0xece6da, metalness: 0.9, roughness: 0.25 });
const mkHand = (len, w, z, mat = handMat) => { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.03), mat); m.position.y = len / 2 - 0.12; g.add(m); g.position.z = z; return add(g, 3); };
const hH = mkHand(0.8, 0.09, 0.04), hM = mkHand(1.2, 0.06, 0.07), hS = mkHand(1.32, 0.022, 0.1, new THREE.MeshStandardMaterial({ color: 0xc9a56a, metalness: 1, roughness: 0.3 }));
const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08).rotateX(Math.PI / 2), brass); pin.position.z = 0.12; add(pin, 3);
// 4 movement: gears + rotor
function gear(r, teeth, depth) {
  const s = new THREE.Shape(); for (let i = 0; i <= teeth * 2; i++) { const a = i / (teeth * 2) * Math.PI * 2; const rr = i % 2 ? r : r * 0.88; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
  const h = new THREE.Path(); h.absarc(0, 0, r * 0.25, 0, Math.PI * 2, true); s.holes.push(h);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
}
const gears = [[0, 0, 0.9, 40], [0.95, 0.5, 0.45, 22], [-0.7, 0.7, 0.38, 18], [0.3, -0.95, 0.5, 26], [-0.85, -0.45, 0.3, 14]].map(([x, y, r, n], j) => {
  const m = new THREE.Mesh(gear(r, n, 0.06), j % 2 ? brass : brushed); m.position.set(x, y, -0.35 - j * 0.02); m.userData.sp = (j % 2 ? -1 : 1) * (1.2 / r); return add(m, 4);
});
const rotor = new THREE.Mesh(new THREE.RingGeometry(0.5, 1.3, 64, 1, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0xc9a56a, metalness: 1, roughness: 0.28, side: THREE.DoubleSide })); rotor.position.z = -0.5; add(rotor, 4);
// 5 case back
add(new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.08, 96).rotateX(Math.PI / 2), brushed), 5).position.z = -0.6;
// strap
const STRAPS = [0x2b1d14, 0xb9a27d, 0x1b1d20];
const strapMat = new THREE.MeshStandardMaterial({ color: STRAPS[0], roughness: 0.85 });
const strap = new THREE.Group(); W.add(strap);
for (const s of [1, -1]) { const m = new THREE.Mesh(new RoundedBoxGeometry(1.6, 3.2, 0.16, 4, 0.06), strapMat); m.position.set(0, s * 3.45, -0.55); m.rotation.x = s * 0.42; strap.add(m); }

function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

/* ui */
const live = document.getElementById('live');
document.querySelectorAll('#dial button').forEach((b) => b.addEventListener('click', () => { dialIdx = +b.dataset.c; drawDial(new Date()); document.querySelectorAll('#dial button').forEach((x) => x.classList.toggle('on', x === b)); }));
document.querySelectorAll('#strap button').forEach((b) => b.addEventListener('click', () => { strapMat.color.set(STRAPS[+b.dataset.c]); document.querySelectorAll('#strap button').forEach((x) => x.classList.toggle('on', x === b)); }));
const parts = [...document.querySelectorAll('#parts li')];
const secs = [...document.querySelectorAll('[data-stage]')];
function stageNow() { const mid = scrollY + innerHeight * 0.5; for (const s of secs) { if (mid >= s.offsetTop && mid < s.offsetTop + s.offsetHeight) return { k: +s.dataset.stage, f: (mid - s.offsetTop) / s.offsetHeight }; } return { k: 3, f: 1 }; }
const mouse = { x: 0, y: 0, sx: 0, sy: 0 }; addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; });
const S = { ex: 0, x: 0, ry: 0, rx: 0, scale: 1 };
let lastSec = -1; document.fonts.ready.then(() => drawDial(new Date())); drawDial(new Date());
const clock = new THREE.Clock();
(function loop() {
  const t = clock.getElapsedTime(), now = new Date();
  if (now.getSeconds() !== lastSec) { lastSec = now.getSeconds(); live.textContent = now.toTimeString().slice(0, 8); if (lastSec === 0) drawDial(now); }
  const sec = now.getSeconds() + now.getMilliseconds() / 1000, min = now.getMinutes() + sec / 60, hr = (now.getHours() % 12) + min / 60;
  hS.rotation.z = -sec / 60 * Math.PI * 2; hM.rotation.z = -min / 60 * Math.PI * 2; hH.rotation.z = -hr / 12 * Math.PI * 2;
  gears.forEach((g) => { g.rotation.z += g.userData.sp * 0.01; }); rotor.rotation.z = Math.sin(t * 0.6) * 1.4;
  const { k, f } = stageNow();
  const T = { ex: 0, x: 0, ry: 0, rx: 0, scale: 1 };
  if (k === 0) { T.ry = 0; T.scale = 1.05; }
  if (k === 1) { T.ex = Math.min(1, f * 2.2); T.x = 2.2; T.ry = -1.05; T.rx = 0.12; T.scale = 0.85; }
  if (k === 2) { T.x = -2.6; T.ry = 0.25; T.scale = 1.1; }
  if (k === 3) { T.x = 2.6; T.ry = -0.3; T.scale = 0.95; }
  for (const kk in T) S[kk] += (T[kk] - S[kk]) * 0.06;
  mouse.sx += (mouse.x - mouse.sx) * 0.05; mouse.sy += (mouse.y - mouse.sy) * 0.05;
  W.position.x = S.x; W.rotation.y = S.ry + mouse.sx * 0.5; W.rotation.x = S.rx + mouse.sy * 0.35; W.scale.setScalar(S.scale);
  // explode: spread layers along local z
  const OFF = [3.2, 0, 0.9, 1.9, -1.5, -2.8];
  layers.forEach((objs, i) => objs.forEach((o) => { const base = o.userData.z0 ?? (o.userData.z0 = o.position.z); o.position.z = base + OFF[i] * S.ex; }));
  strap.visible = S.ex < 0.15; strap.position.z = -S.ex * 4;
  const active = k === 1 ? Math.min(5, Math.floor(f * 2.2 * 6 - 0.5)) : -1;
  parts.forEach((li, i) => li.classList.toggle('on', i === active));
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
})();
gsap.from('h1', { scale: 0.92, opacity: 0, duration: 2, ease: 'expo.out' });
