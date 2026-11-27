// "Materials" — four specimens (travertine, walnut, bronze, glass) floating in a dark room.
// Textures are painted procedurally on canvas: no image downloads, no credits.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

function tex(draw, size = 1024) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const rnd = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const travertine = () => tex((g, S) => {
  const r = rnd(7); g.fillStyle = '#d9cbb3'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 70; i++) { const y = r() * S, h = 2 + r() * 14; g.fillStyle = `rgba(${150 + r() * 40},${130 + r() * 30},${100 + r() * 30},${0.15 + r() * 0.25})`; g.fillRect(0, y, S, h); }
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(110,90,60,${r() * 0.35})`; g.beginPath(); g.ellipse(r() * S, r() * S, 1 + r() * 7, 0.6 + r() * 1.6, 0, 0, 7); g.fill(); }
});
const walnut = () => tex((g, S) => {
  const r = rnd(11); const gr = g.createLinearGradient(0, 0, S, 0); gr.addColorStop(0, '#4a3020'); gr.addColorStop(1, '#5b3b26'); g.fillStyle = gr; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 240; i++) { const x0 = r() * S; g.strokeStyle = `rgba(${30 + r() * 30},${18 + r() * 14},${10},${0.25 + r() * 0.4})`; g.lineWidth = 0.6 + r() * 2.4; g.beginPath();
    for (let y = 0; y <= S; y += 16) g.lineTo(x0 + Math.sin(y * 0.01 + i) * (6 + r() * 4) + Math.sin(y * 0.002) * 30, y); g.stroke(); }
});
const brushed = () => tex((g, S) => {
  const r = rnd(3); g.fillStyle = '#8a6a44'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 3000; i++) { const y = r() * S; g.strokeStyle = `rgba(${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 220 : 0},${150},${r() * 0.06})`; g.beginPath(); g.moveTo(0, y); g.lineTo(S, y + (r() - 0.5) * 6); g.stroke(); }
});

const SPEC = [
  { kr: '트래버틴', en: 'Roman travertine — lobby & baths', mat: () => new THREE.MeshStandardMaterial({ map: travertine(), roughness: 0.62 }) },
  { kr: '월넛', en: 'Oiled walnut — doors & joinery', mat: () => new THREE.MeshStandardMaterial({ map: walnut(), roughness: 0.5 }) },
  { kr: '청동', en: 'Brushed bronze — hardware & fins', mat: () => new THREE.MeshStandardMaterial({ map: brushed(), metalness: 1, roughness: 0.32 }) },
  { kr: '로우 아이언 유리', en: 'Low-iron glass — the ocean wall', mat: () => new THREE.MeshPhysicalMaterial({ color: 0xdff3ff, transmission: 1, thickness: 0.6, roughness: 0.03, ior: 1.5, metalness: 0, clearcoat: 1 }) },
];

export function initMaterials(canvas, capsEl) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100); camera.position.set(0, 1.5, 15); camera.lookAt(0, 1.5, 0);
  const key = new THREE.SpotLight(0xffe0b8, 120, 40, 0.5, 0.7); key.position.set(-6, 8, 8); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9ec2ff, 1.4); rim.position.set(6, 2, -6); scene.add(rim);

  // a backdrop strip of light so the glass has something to bend
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(40, 0.08), new THREE.MeshBasicMaterial({ color: 0xffb36b }));
  strip.position.set(0, -0.2, -4); scene.add(strip);
  const strip2 = strip.clone(); strip2.position.y = 1.8; strip2.material = new THREE.MeshBasicMaterial({ color: 0x6f8fd8 }); scene.add(strip2);

  const geo = new RoundedBoxGeometry(2.2, 3.2, 0.42, 6, 0.12);
  const items = SPEC.map((s, i) => {
    const m = new THREE.Mesh(geo, s.mat()); scene.add(m);
    const cap = document.createElement('div'); cap.className = 'mc'; cap.innerHTML = `<b>${s.kr}</b><span>${s.en}</span>`; capsEl.appendChild(cap);
    return { m, cap, i };
  });

  function resize() { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();

  const mouse = { x: 0, y: 0 };
  canvas.parentElement.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); mouse.x = (e.clientX - r.left) / r.width - 0.5; mouse.y = (e.clientY - r.top) / r.height - 0.5; });
  let p = 0, sp = 0, visible = false;
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; }, { rootMargin: '200px' }).observe(canvas);
  ScrollTrigger.create({ trigger: '#materials', start: 'top bottom', end: 'bottom top', onUpdate: (s) => { p = s.progress; } });
  const v = new THREE.Vector3(); const clock = new THREE.Clock();
  (function loop() {
    requestAnimationFrame(loop); if (!visible) return;
    const t = clock.getElapsedTime(); sp += (p - sp) * 0.08;
    const spread = THREE.MathUtils.smoothstep(sp, 0.15, 0.5);
    items.forEach(({ m, cap, i }) => {
      const k = i - 1.5;
      m.position.set(k * (0.6 + spread * 2.4), -0.2 + Math.sin(t * 0.8 + i) * 0.12 + (1 - spread) * (i % 2 ? -0.4 : 0.4), (1 - spread) * -i * 0.6);
      m.rotation.y = (1 - spread) * (0.9 + i * 0.25) + mouse.x * 0.6 + Math.sin(t * 0.5 + i) * 0.12 + (sp - 0.5) * 1.2;
      m.rotation.x = mouse.y * 0.3; m.rotation.z = (1 - spread) * (i - 1.5) * 0.12;
      v.set(m.position.x, -1.85, 0).project(camera);
      cap.style.transform = `translate(${(v.x * 0.5 + 0.5) * canvas.clientWidth}px, ${(-v.y * 0.5 + 0.5) * canvas.clientHeight}px) translate(-50%, 0)`;
      cap.style.opacity = spread;
    });
    renderer.render(scene, camera);
  })();
}
