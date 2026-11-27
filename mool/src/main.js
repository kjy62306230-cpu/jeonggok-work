// MOOL — one bottle, built in code (LatheGeometry), carried through five scroll stages.
import * as THREE from 'three';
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
renderer.localClippingEnabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
const BG = [0xdfe6e8, 0xe9e3d6, 0xd3dcd8, 0xdfe6e8, 0xd5dde0];
scene.background = new THREE.Color(BG[0]);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.02).texture;
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
camera.position.set(0, 1.9, 11);
const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-4, 6, 6); scene.add(key);
scene.add(new THREE.AmbientLight(0xffffff, 0.4));

/* ---------- giant word behind the glass (it refracts through the bottle) ---------- */
function wordTex(txt, color) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 900; const g = c.getContext('2d');
  g.fillStyle = color; g.font = '700 700px "Familjen Grotesk Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(txt, 1024, 470); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const word = new THREE.Mesh(new THREE.PlaneGeometry(8, 3.5), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }));
word.position.set(2.6, 2.3, -3.2); scene.add(word);
document.fonts.ready.then(() => { word.material.map = wordTex('MOOL', '#1b232a'); word.material.needsUpdate = true; });

/* ---------- the bottle ---------- */
const prof = [[0, 0], [0.52, 0], [0.56, 0.04], [0.57, 0.3], [0.57, 2.25], [0.55, 2.45], [0.45, 2.75], [0.3, 3.0], [0.2, 3.18], [0.185, 3.7], [0.2, 3.74], [0.2, 3.8]].map(([x, y]) => new THREE.Vector2(x, y));
const glassGeo = new THREE.LatheGeometry(prof, 96);
const liquidGeo = new THREE.CylinderGeometry(0.53, 0.53, 1, 64); liquidGeo.translate(0, 0.5, 0);
const capGeo = new THREE.CylinderGeometry(0.215, 0.215, 0.42, 48); capGeo.translate(0, 3.92, 0);
const labelTex = (() => {
  const c = document.createElement('canvas'); c.width = 1400; c.height = 700; const g = c.getContext('2d');
  g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 1400, 700); g.fillStyle = '#111';
  const draw = () => { g.clearRect(0, 0, 1400, 700); g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 1400, 700); g.fillStyle = '#111';
    g.font = '700 300px "Hahmlet Variable", serif'; g.textAlign = 'center'; g.fillText('물', 700, 360);
    g.font = '600 64px "Familjen Grotesk Variable", sans-serif'; g.fillText('MOOL · 25%', 700, 500);
    g.font = '300 34px "Martian Mono Variable", monospace'; g.fillText('ANDONG RICE · 375 ML', 700, 590); t.needsUpdate = true; };
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; document.fonts.ready.then(draw); draw(); return t;
})();
const labelGeo = new THREE.CylinderGeometry(0.575, 0.575, 1.15, 64, 1, true, -Math.PI * 0.42, Math.PI * 0.84); labelGeo.translate(0, 1.25, 0);
const FLAV = [{ tint: 0xf3f6f7, bg: 0xdfe6e8 }, { tint: 0xf4dd8a, bg: 0xefe4c2 }, { tint: 0xdfeac8, bg: 0xe3e8d6 }];

function bottle(tint, planes = []) {
  const g = new THREE.Group();
  const glass = new THREE.Mesh(glassGeo, new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, thickness: 0.35, roughness: 0.04, ior: 1.5, clearcoat: 1, side: THREE.DoubleSide, clippingPlanes: planes }));
  const liquid = new THREE.Mesh(liquidGeo, new THREE.MeshPhysicalMaterial({ color: tint, transmission: 0.92, thickness: 1.0, roughness: 0.02, ior: 1.33, attenuationColor: new THREE.Color(tint), attenuationDistance: 2.5, clippingPlanes: planes }));
  const cap = new THREE.Mesh(capGeo, new THREE.MeshStandardMaterial({ color: 0x23282c, metalness: 0.8, roughness: 0.35, clippingPlanes: planes }));
  const label = new THREE.Mesh(labelGeo, new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.8, side: THREE.DoubleSide, clippingPlanes: planes }));
  liquid.scale.y = 2.15; g.add(glass, liquid, cap, label); g.userData = { glass, liquid, cap, label }; return g;
}
// main bottle = three bands, each clipped by two planes (lets it split apart)
const main = new THREE.Group(); scene.add(main);
const CUTS = [0, 1.3, 2.55, 4.2];
const bands = [0, 1, 2].map((i) => {
  const lo = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hi = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  const b = bottle(FLAV[0].tint, [lo, hi]); main.add(b); return { b, lo, hi, i };
});
// two extra bottles for the fan
const extra = [1, 2].map((i) => { const b = bottle(FLAV[i].tint); b.visible = false; scene.add(b); return b; });

// droplets into the neck
const DN = 140, dp = new Float32Array(DN * 3), dv = new Float32Array(DN);
for (let i = 0; i < DN; i++) { dp[i * 3] = (Math.random() - 0.5) * 0.12; dp[i * 3 + 1] = 4.5 + Math.random() * 4; dp[i * 3 + 2] = (Math.random() - 0.5) * 0.12; dv[i] = 0.02 + Math.random() * 0.03; }
const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
const drops = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0x9fb7c4, size: 0.05, transparent: true, opacity: 0 })); main.add(drops);

function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

/* ---------- scroll → stage ---------- */
const secs = [...document.querySelectorAll('[data-stage]')];
function stageNow() {
  const mid = scrollY + innerHeight * 0.5;
  for (let i = 0; i < secs.length; i++) { const s = secs[i], top = s.offsetTop, h = s.offsetHeight;
    if (mid >= top && mid < top + h) return { k: +s.dataset.stage, f: (mid - top) / h }; }
  return { k: 4, f: 1 };
}
let flavour = 0;
document.querySelectorAll('#flv button').forEach((b) => b.addEventListener('click', () => {
  flavour = +b.dataset.i; document.querySelectorAll('#flv button').forEach((x) => x.classList.toggle('on', x === b));
}));
document.querySelectorAll('.cnt').forEach((el) => { const o = { v: 0 };
  gsap.to(o, { v: +el.dataset.n, duration: 1.6, ease: 'power2.out', onUpdate: () => { el.textContent = Math.round(o.v); }, scrollTrigger: { trigger: '#make', start: 'top 40%', once: true } }); });
const abv = document.getElementById('abv');
const mouse = { x: 0, sx: 0 }; addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - 0.5; });

const S = { x: 2.6, y: -0.2, rz: 0, split: 0, fill: 0.78, fan: 0, tilt: 0 };
const bgC = new THREE.Color(), tmpC = new THREE.Color(); const clock = new THREE.Clock();
function loop() {
  const t = clock.getElapsedTime(); const { k, f } = stageNow();
  mouse.sx += (mouse.x - mouse.sx) * 0.06;
  // targets per stage
  const T = { x: 2.6, y: -0.2, split: 0, fill: 0.78, fan: 0, tilt: 0 };
  if (k === 1) { T.split = Math.min(1, Math.max(0, (f - 0.05) / 0.35)) * (1 - Math.max(0, (f - 0.8) / 0.2)); }
  if (k === 2) { T.fill = Math.min(0.78, Math.max(0.02, (f - 0.1) / 0.6 * 0.78)); }
  if (k === 3) { T.fan = 1; T.x = 2.4; }
  if (k === 4) { T.x = -2.8; T.tilt = 0.35; }
  for (const key of ['x', 'y', 'split', 'fill', 'fan', 'tilt']) S[key] += (T[key] - S[key]) * 0.07;
  // background colour
  const want = k === 3 ? FLAV[flavour].bg : BG[k];
  bgC.copy(scene.background); tmpC.set(want); bgC.lerp(tmpC, 0.06); scene.background.copy(bgC);
  document.body.style.backgroundColor = '#' + bgC.getHexString();
  // main bottle
  main.position.set(S.x, S.y, 0); main.rotation.z = -S.tilt;
  main.rotation.y = t * 0.25 + mouse.sx * 2.2 + S.fan * 0.4;
  bands.forEach(({ b, lo, hi, i }) => {
    const dy = (i - 1) * S.split * 1.1; b.position.y = dy;
    lo.constant = -(CUTS[i] + dy + S.y); hi.constant = CUTS[i + 1] + dy + S.y;
    if (S.tilt > 0.01) { lo.constant -= 5; hi.constant += 5; } // no clipping when tilted
    b.userData.liquid.scale.y = Math.max(0.01, S.fill * 2.76);
    b.userData.liquid.material.color.set(k === 3 ? FLAV[flavour].tint : FLAV[0].tint);
  });
  // fan
  extra.forEach((b, j) => {
    b.visible = S.fan > 0.02; const side = j === 0 ? 1 : -1;
    b.position.set(S.x + side * 1.55 * S.fan, S.y - 0.15 * S.fan, -1.1 * S.fan); b.rotation.set(0, t * 0.25 + j * 2, -side * 0.08 * S.fan);
    b.scale.setScalar(0.9 * Math.max(0.001, S.fan));
  });
  // droplets during fill
  const dOn = k === 2 ? 1 : 0; drops.material.opacity += (dOn * 0.9 - drops.material.opacity) * 0.1;
  for (let i = 0; i < DN; i++) { dp[i * 3 + 1] -= dv[i]; if (dp[i * 3 + 1] < S.fill * 2.76) dp[i * 3 + 1] = 4.6 + Math.random() * 3; }
  dg.attributes.position.needsUpdate = true;
  if (k === 2) abv.textContent = (S.fill / 0.78 * 25).toFixed(1);
  word.position.x += (S.x - word.position.x) * 0.06; word.material.opacity += ((k === 0 ? 0.92 : 0.07) - word.material.opacity) * 0.06;
  camera.position.x = mouse.sx * 0.6; camera.lookAt(S.x * 0.15, 1.9, 0);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
loop();

gsap.from('h1', { yPercent: 30, opacity: 0, duration: 1.6, ease: 'expo.out', delay: 0.2 });
gsap.from(['.tag', '.h-r', '.nav'], { opacity: 0, y: 16, duration: 1.2, stagger: 0.1, delay: 0.5 });
