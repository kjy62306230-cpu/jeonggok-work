// "The Plan" — a blueprint draws itself, walls rise, furniture lands. Scroll-driven Three.js.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const ROOMS = [
  { id: 'living', x: 0, z: 0, w: 7, d: 6, kr: '거실', en: 'Living · 46 m²' },
  { id: 'kitchen', x: 7, z: 0, w: 4, d: 6, kr: '주방 · 다이닝', en: 'Kitchen · 24 m²' },
  { id: 'master', x: 11, z: 0, w: 5, d: 6, kr: '안방', en: 'Master · 30 m²' },
  { id: 'bed2', x: 0, z: 6, w: 5, d: 4, kr: '침실 2', en: 'Bedroom · 20 m²' },
  { id: 'bath', x: 5, z: 6, w: 3, d: 4, kr: '욕실', en: 'Bath · 12 m²' },
  { id: 'study', x: 8, z: 6, w: 3, d: 4, kr: '서재', en: 'Study · 12 m²' },
  { id: 'dress', x: 11, z: 6, w: 5, d: 4, kr: '드레스룸 · 욕실', en: 'Dressing · 20 m²' },
];
const W = 16, D = 10, H = 2.7, T = 0.16;
const FURN = [ // x, z, w, h, d, color
  [1.0, 3.6, 3.4, 0.75, 1.0, 0xd8d0c2], [1.3, 1.6, 1.6, 0.4, 0.9, 0xb69a78], [4.8, 3.2, 1.1, 0.8, 1.1, 0xd8d0c2],
  [8.0, 3.0, 2.2, 0.75, 1.1, 0x6d5137], [7.3, 0.3, 3.4, 0.95, 0.65, 0xe9e4da],
  [12.0, 1.6, 2.2, 0.5, 2.4, 0xeae2d4], [14.8, 1.3, 0.6, 0.5, 0.6, 0x6d5137],
  [0.6, 7.2, 1.8, 0.5, 2.2, 0xeae2d4], [5.4, 8.2, 1.9, 0.55, 0.9, 0xf4f1ea], [8.6, 8.8, 1.8, 0.75, 0.7, 0x6d5137],
  [11.4, 6.4, 3.8, 2.1, 0.6, 0x8b6e52],
];
const ease = (x) => x * x * (3 - 2 * x);
const seg = (p, a, b) => Math.min(1, Math.max(0, (p - a) / (b - a)));

export function initPlan(canvas, labelsEl) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a1426);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  const root = new THREE.Group(); root.position.set(-W / 2, 0, -D / 2); scene.add(root);

  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x20160c, 1.1));
  const sun = new THREE.DirectionalLight(0xffe2bd, 2.4); sun.position.set(-8, 14, 10); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 }); sun.shadow.bias = -0.0005;
  scene.add(sun);

  // floor: blueprint → oak
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x0e2040, roughness: 0.85 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat); floor.rotation.x = -Math.PI / 2; floor.position.set(W / 2, 0, D / 2); floor.receiveShadow = true; root.add(floor);
  const terrace = new THREE.Mesh(new THREE.PlaneGeometry(W, 2.4), new THREE.MeshStandardMaterial({ color: 0x1a2a44, roughness: 0.9 }));
  terrace.rotation.x = -Math.PI / 2; terrace.position.set(W / 2, -0.01, -1.2); terrace.receiveShadow = true; root.add(terrace);
  const grid = new THREE.GridHelper(40, 80, 0x2b4a7a, 0x16294a); grid.position.set(W / 2, -0.02, D / 2); root.add(grid);

  // blueprint lines (drawn progressively)
  const lp = [];
  ROOMS.forEach((r) => { const c = [[r.x, r.z], [r.x + r.w, r.z], [r.x + r.w, r.z + r.d], [r.x, r.z + r.d]]; for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; lp.push(a[0], 0.02, a[1], b[0], 0.02, b[1]); } });
  for (let x = 0; x <= W; x += 1) lp.push(x, 0.02, -2.4, x, 0.02, -2.25); // terrace ticks
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x9fc4ff, transparent: true }));
  root.add(lines); const lineCount = lp.length / 3;

  // walls (scale.y grows)
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xece7de, roughness: 0.92 });
  const walls = new THREE.Group(); root.add(walls);
  const seen = new Set();
  ROOMS.forEach((r) => {
    [[r.x, r.z, r.w, 0], [r.x, r.z + r.d, r.w, 0], [r.x, r.z, 0, r.d], [r.x + r.w, r.z, 0, r.d]].forEach(([x, z, w, d]) => {
      const key = `${x},${z},${w},${d}`; if (seen.has(key)) return; seen.add(key);
      if (z === 0 && d === 0) return; // ocean side is glass
      const m = new THREE.Mesh(new THREE.BoxGeometry(w || T, 1, d || T), wallMat);
      m.geometry.translate(0, 0.5, 0); m.position.set(x + w / 2, 0, z + d / 2); m.castShadow = m.receiveShadow = true; walls.add(m);
    });
  });
  // glass facade on the ocean side
  const glass = new THREE.Mesh(new THREE.BoxGeometry(W, 1, 0.05), new THREE.MeshPhysicalMaterial({ color: 0x9cc7ff, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.1 }));
  glass.geometry.translate(0, 0.5, 0); glass.position.set(W / 2, 0, 0); root.add(glass);

  // furniture (drops in)
  const furn = FURN.map(([x, z, w, h, d, c], i) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, 0.06), new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));
    m.position.set(x + w / 2, h / 2, z + d / 2); m.userData = { y: h / 2, delay: i / FURN.length }; m.castShadow = m.receiveShadow = true; root.add(m); return m;
  });

  // labels
  const labels = ROOMS.map((r) => { const el = document.createElement('div'); el.className = 'pl'; el.innerHTML = `<b>${r.kr}</b><span>${r.en}</span>`; labelsEl.appendChild(el); return { el, v: new THREE.Vector3(r.x + r.w / 2 - W / 2, 0.1, r.z + r.d / 2 - D / 2) }; });

  function resize() { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();

  let p = 0, sp = 0, visible = false;
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; }, { rootMargin: '200px' }).observe(canvas);
  ScrollTrigger.create({ trigger: '#plan', start: 'top top', end: 'bottom bottom', onUpdate: (s) => { p = s.progress; } });
  const oak = new THREE.Color(0x9a7652), blue = new THREE.Color(0x0e2040), tmp = new THREE.Vector3();
  const clock = new THREE.Clock();
  (function loop() {
    requestAnimationFrame(loop); if (!visible) return;
    const t = clock.getElapsedTime(); sp += (p - sp) * 0.1;
    const draw = ease(seg(sp, 0.02, 0.3)), rise = ease(seg(sp, 0.3, 0.55)), fur = seg(sp, 0.55, 0.8), warm = ease(seg(sp, 0.5, 0.75)), orbit = seg(sp, 0.75, 1);
    lg.setDrawRange(0, Math.floor(lineCount * draw / 2) * 2);
    lines.material.opacity = 1 - warm * 0.85;
    walls.scale.y = Math.max(0.001, rise * H); glass.scale.y = Math.max(0.001, rise * H);
    floorMat.color.copy(blue).lerp(oak, warm); grid.visible = warm < 0.95;
    furn.forEach((m) => { const k = ease(seg(fur, m.userData.delay * 0.7, m.userData.delay * 0.7 + 0.3)); m.scale.setScalar(Math.max(0.001, k)); m.position.y = m.userData.y + (1 - k) * 3; });
    // camera: top-down blueprint → tilted isometric → slow orbit
    const tilt = ease(seg(sp, 0.25, 0.6));
    const ang = -0.6 + orbit * 0.9 + Math.sin(t * 0.15) * 0.04;
    const dist = 24 - tilt * 4;
    camera.position.set(Math.sin(ang) * dist * tilt * 0.9, 26 - tilt * 12, Math.cos(ang) * dist * tilt + 0.01 + (1 - tilt) * 0.5);
    camera.lookAt(0, 0, 0.5);
    renderer.render(scene, camera);
    const lv = warm > 0.4 ? Math.min(1, (warm - 0.4) * 3) : 0;
    labels.forEach(({ el, v }) => { tmp.copy(v).project(camera); el.style.transform = `translate(${(tmp.x * 0.5 + 0.5) * canvas.clientWidth}px, ${(-tmp.y * 0.5 + 0.5) * canvas.clientHeight}px) translate(-50%,-50%)`; el.style.opacity = lv; });
  })();
}
