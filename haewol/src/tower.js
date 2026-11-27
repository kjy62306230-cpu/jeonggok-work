// Residences section — tower modelled in Blender (bpy), rendered live with Three.js
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const TYPES = ['Garden Residence', 'Bay Residence', 'Sky Residence', 'Moon Penthouse'];
const VIEWS = ['Bay · City Lights', 'Moon Path · Bay', 'Open Horizon', 'Horizon · Sky Pool'];

export async function initTower(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x070c18, 1); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.22;
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  const rig = new THREE.Group(); scene.add(rig);

  // moonlight + warm fill
  const moon = new THREE.DirectionalLight(0xbfd2ff, 0.9); moon.position.set(-6, 9, 4); scene.add(moon);
  scene.add(new THREE.AmbientLight(0x1a2440, 0.6));
  const warm = new THREE.PointLight(0xffb066, 6, 14); warm.position.set(2.5, 2, 3); scene.add(warm);

  // stars
  const sg = new THREE.BufferGeometry(); const sp = [];
  for (let i = 0; i < 900; i++) { const r = 40 + Math.random() * 40, a = Math.random() * Math.PI * 2, y = Math.random() * 30 - 4; sp.push(Math.cos(a) * r, y, Math.sin(a) * r); }
  sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xf3ece1, size: 0.12, transparent: true, opacity: 0.7, depthWrite: false })));

  // water plane with moon glint
  const water = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshStandardMaterial({ color: 0x03070f, roughness: 0.35, metalness: 0.8, envMapIntensity: 0.25 }));
  water.rotation.x = -Math.PI / 2; water.position.y = -0.3; water.visible = false;
  // soft warm pool of light under the tower + moon
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const r = g.createRadialGradient(128, 128, 0, 128, 128, 128); r.addColorStop(0, 'rgba(255,190,120,0.55)'); r.addColorStop(0.4, 'rgba(255,160,80,0.12)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c); })();
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2; pool.position.y = -0.29; scene.add(pool);
  const moonS = new THREE.Mesh(new THREE.SphereGeometry(0.9, 32, 16), new THREE.MeshBasicMaterial({ color: 0xfff1d6, fog: false }));
  moonS.position.set(9, 12, -30); scene.add(moonS);
  const halo2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xcfe0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  halo2.scale.set(9, 9, 1); halo2.position.copy(moonS.position); scene.add(halo2);
  scene.fog = new THREE.FogExp2(0x060a14, 0.018);

  const gltf = await new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'models/tower.glb');
  const tower = gltf.scene; rig.add(tower);
  const floors = [];
  tower.traverse((o) => {
    if (!o.isMesh) return;
    if (o.name.startsWith('floor_')) {
      o.material = new THREE.MeshStandardMaterial({ color: 0xd9ccb6, emissive: new THREE.Color(0xffa24a), emissiveIntensity: 0.2, roughness: 0.6, color: 0x2a2016 });
      floors.push(o);
    } else if (o.name === 'glass') {
      o.material = new THREE.MeshPhysicalMaterial({ color: 0x07101e, metalness: 0.4, roughness: 0.08, transparent: true, opacity: 0.78, envMapIntensity: 0.9, clearcoat: 1 });
    } else if (o.name.startsWith('fins')) {
      o.material = new THREE.MeshStandardMaterial({ color: 0x8a6c45, metalness: 0.9, roughness: 0.35, envMapIntensity: 0.8, side: THREE.DoubleSide });
    } else if (o.name === 'podium') {
      o.material = new THREE.MeshStandardMaterial({ color: 0x2a2621, roughness: 0.8 });
    }
  });
  floors.sort((a, b) => a.name.localeCompare(b.name));
  const N = floors.length;
  // warm window glow inside the glass: one emissive column per floor
  floors.forEach((f) => { f.userData.base = 0.5 + Math.random() * 0.5; f.geometry.computeBoundingBox(); });

  // glowing selection band, one floor tall
  const bandGeo = new THREE.CylinderGeometry(1, 1, 0.13, 72, 1, true);
  const band = new THREE.Mesh(bandGeo, new THREE.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  rig.add(band);
  const halo = band.clone(); halo.material = band.material.clone(); halo.material.opacity = 0.18; halo.scale.set(1.12, 3, 1.12); rig.add(halo);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.75, 0.5, 0.62); composer.addPass(bloom);
  composer.addPass(new OutputPass());

  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  const ui = { fl: document.getElementById('tfl'), type: document.getElementById('ttype'), area: document.getElementById('tarea'), bed: document.getElementById('tbed'), view: document.getElementById('tview') };
  let sel = 41, shown = -1, zoom = 0, rot = 0, mouseY = 0.5, hover = false;
  const cam = { z: 15.5, y: 3.9, look: 3.4 };
  function setInfo(i) {
    if (i === shown) return; shown = i; const fl = i + 1;
    const tier = fl > 54 ? 3 : fl > 36 ? 2 : fl > 14 ? 1 : 0;
    ui.fl.textContent = String(fl).padStart(2, '0');
    ui.type.textContent = TYPES[tier]; ui.view.textContent = VIEWS[tier];
    ui.area.textContent = `${Math.round(128 + tier * 46 + (fl % 5) * 7)} m²`;
    ui.bed.textContent = tier === 3 ? '4 + Study' : String(2 + Math.min(tier, 2));
    gsap.fromTo(ui.fl, { opacity: 0.2, y: 8 }, { opacity: 1, y: 0, duration: 0.35 });
  }
  const box = new THREE.Box3(), v = new THREE.Vector3();
  canvas.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); mouseY = (e.clientY - r.top) / r.height; hover = true; });
  canvas.addEventListener('pointerleave', () => { hover = false; });
  canvas.addEventListener('click', () => {
    zoom = zoom ? 0 : 1;
    gsap.to(cam, { z: zoom ? 5.2 : 15.5, duration: 1.6, ease: 'expo.inOut' });
  });

  // scroll inside the section: tower turns, camera rises slightly
  const sc = { p: 0 };
  ScrollTrigger.create({ trigger: '#tower', start: 'top bottom', end: 'bottom top', onUpdate: (s) => { sc.p = s.progress; } });

  let visible = false;
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; }, { rootMargin: '200px' }).observe(canvas);
  const clock = new THREE.Clock();
  (function loop() {
    requestAnimationFrame(loop);
    if (!visible) return;
    const t = clock.getElapsedTime();
    // floor under the mouse: project tower bottom/top to screen
    const top = v.set(0, 7.2, 0).applyMatrix4(rig.matrixWorld).project(camera).y;
    const bot = v.set(0, 0, 0).applyMatrix4(rig.matrixWorld).project(camera).y;
    const ny = 1 - mouseY * 2; // NDC
    if (hover && !zoom) sel = Math.max(0, Math.min(N - 1, Math.round(((ny - bot) / (top - bot)) * (N - 1))));
    else if (!hover && !zoom) sel = Math.round((Math.sin(t * 0.35) * 0.5 + 0.5) * (N - 12)) + 8;
    setInfo(sel);
    const bb = floors[sel].geometry.boundingBox;
    const sx = bb.max.x, sz = bb.max.z;
    const y = bb.min.y + 0.065;
    band.position.y += (y - band.position.y) * 0.25; halo.position.y = band.position.y;
    band.scale.x += (Math.max(sx, 0.2) * 1.06 - band.scale.x) * 0.3; band.scale.z += (Math.max(sz, 0.15) * 1.1 - band.scale.z) * 0.3;
    halo.scale.x = band.scale.x * 1.12; halo.scale.z = band.scale.z * 1.18;
    floors.forEach((fl, i) => {
      const d = Math.abs(i - sel); const k = d === 0 ? 6 : d < 3 ? 2 : fl.userData.base + Math.sin(t * 0.6 + i) * 0.1;
      fl.material.emissiveIntensity += (k - fl.material.emissiveIntensity) * 0.15;
    });
    rot += ((zoom ? 0 : t * 0.08) + sc.p * Math.PI * 1.3 - rot) * 0.05;
    rig.rotation.y = rot;
    const fy = band.position.y;
    camera.position.set(Math.sin(t * 0.1) * 0.6, zoom ? fy + 0.4 : cam.y + (sc.p - 0.5) * 1.2, cam.z);
    camera.lookAt(0, zoom ? fy : cam.look, 0);
    composer.render();
  })();
  composer.render();
  return { renderer };
}
