// 윤슬 YUNSEUL — walk through a glass pavilion on the sea. Camera rides a spline; five works hang inside.
import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);
const BASE = import.meta.env.BASE_URL;
const lenis = new Lenis({ lerp: 0.07 });
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((t) => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0);
document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); lenis.scrollTo(a.getAttribute('href'), { duration: 2.5 }); }));

const WORKS = [
  { t: 'Tide', m: 'Oil on canvas · 180 × 240 cm', d: '밀려오는 물의 층을 칼로 쌓았다. Layers of water, laid with a knife.' },
  { t: 'Salt', m: 'Plaster, sea salt · 120 × 160 cm', d: '바닷물이 마르고 남은 것. What the sea leaves when it dries.' },
  { t: 'Nocturne', m: 'Ink on hanji · 90 × 120 cm', d: '먹이 번지는 속도로 떠오르는 달. A moon rising at the speed of ink.' },
  { t: 'Ember', m: 'Pigment on linen · 200 × 260 cm', d: '해가 지기 직전, 수면의 온도. The water’s temperature just before dusk.' },
  { t: 'Kelp', m: 'Archival pigment print · 150 × 200 cm', d: '빛이 닿는 가장 깊은 곳. The deepest place light still reaches.' },
];

const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x2a3140, 40, 160);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);

/* sky: dusk gradient dome */
const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 v; void main(){ vec3 d=normalize(v); float y=d.y;
    vec3 hi=vec3(.07,.09,.17), mid=vec3(.42,.36,.44), lo=vec3(1.,.58,.36);
    vec3 c=mix(lo,mid,smoothstep(-.02,.12,y)); c=mix(c,hi,smoothstep(.12,.6,y));
    float sun=pow(max(dot(d,normalize(vec3(.3,.04,-1.))),0.),220.); c+=vec3(1.,.75,.45)*sun*2.;
    gl_FragColor=vec4(c,1.); }` }));
scene.add(sky);

/* sea with glitter (윤슬) */
const seaU = { uT: { value: 0 } };
const sea = new THREE.Mesh(new THREE.PlaneGeometry(600, 600, 1, 1), new THREE.ShaderMaterial({ uniforms: seaU, fog: false,
  vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
  fragmentShader: `varying vec3 w; uniform float uT;
    float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); }
    float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    void main(){ vec2 q=w.xz*.35; float t=uT*.4;
      float wv=n(q*2.+t)*.6+n(q*5.-t*1.3)*.4;
      vec3 base=mix(vec3(.05,.07,.12),vec3(.32,.26,.3),smoothstep(-80.,-260.,w.z));
      float path=exp(-pow((w.x-w.z*-.3)*.06,2.)) * smoothstep(0.,-200.,w.z);
      float glit=step(.82,n(q*14.+uT*1.7))*step(.5,wv)*(.25+path*1.4);
      vec3 c=base+vec3(1.,.72,.45)*(glit+path*.25*wv);
      float d=length(w.xz-cameraPosition.xz); c=mix(c,vec3(.42,.36,.44),smoothstep(60.,240.,d));
      gl_FragColor=vec4(c,1.); }` }));
sea.rotation.x = -Math.PI / 2; sea.position.y = -1.4; scene.add(sea);

/* pavilion */
const L = 64, Wd = 9, Ht = 5.2;
const pav = new THREE.Group(); scene.add(pav);
const white = new THREE.MeshStandardMaterial({ color: 0xf3f1ec, roughness: 0.6 });
const floor = new THREE.Mesh(new THREE.BoxGeometry(Wd + 1.2, 0.4, L + 2), new THREE.MeshStandardMaterial({ color: 0x24272b, roughness: 0.22, metalness: 0.1 }));
floor.position.set(0, -0.2, -L / 2); floor.receiveShadow = true; pav.add(floor);
const roof = new THREE.Mesh(new THREE.BoxGeometry(Wd + 1.6, 0.3, L + 2.4), white); roof.position.set(0, Ht + 0.15, -L / 2); pav.add(roof);
for (let z = 0; z >= -L; z -= 2) for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, Ht, 0.08), white); m.position.set(s * Wd / 2, Ht / 2, z); pav.add(m); }
const glassM = new THREE.MeshPhysicalMaterial({ color: 0xbfd8ff, transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false });
for (const s of [-1, 1]) { const g = new THREE.Mesh(new THREE.PlaneGeometry(L, Ht), glassM); g.rotation.y = Math.PI / 2; g.position.set(s * Wd / 2, Ht / 2, -L / 2); pav.add(g); }
// light strips in the ceiling
for (const x of [-2.4, 0, 2.4]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, L), new THREE.MeshBasicMaterial({ color: 0xfff1dc })); s.position.set(x, Ht - 0.02, -L / 2); pav.add(s); }
// stilts
for (let z = 0; z >= -L; z -= 8) for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 3), new THREE.MeshStandardMaterial({ color: 0x15181c })); c.position.set(s * (Wd / 2 - 0.4), -1.6, z); pav.add(c); }
scene.add(new THREE.HemisphereLight(0xffd6b0, 0x1a2030, 0.9));
const sun = new THREE.DirectionalLight(0xffb27a, 1.8); sun.position.set(20, 6, -80); scene.add(sun);

/* artworks on freestanding walls */
const loader = new THREE.TextureLoader();
const arts = WORKS.map((w, i) => {
  const side = i % 2 ? 1 : -1, z = -10 - i * 11;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 4.2, 5.2), white); wall.position.set(side * 2.6, 2.1, z); wall.castShadow = true; pav.add(wall);
  const tex = loader.load(`${BASE}art/a${i + 1}.webp`); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const art = new THREE.Mesh(new THREE.PlaneGeometry(2.25, 3.0), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }));
  art.position.set(side * 2.46, 2.15, z); art.rotation.y = -side * Math.PI / 2; art.userData.i = i; pav.add(art);
  const spot = new THREE.SpotLight(0xfff0dc, 40, 9, 0.42, 0.5); spot.position.set(side * 0.2, Ht - 0.3, z + 0.6); spot.target = art; pav.add(spot, spot.target);
  return { art, side, z };
});

/* camera path: exterior aerial → entrance → each work */
const look = []; const pts = [];
pts.push(new THREE.Vector3(26, 14, 26)); look.push(new THREE.Vector3(0, 1, -30));
pts.push(new THREE.Vector3(0, 1.7, 7)); look.push(new THREE.Vector3(0, 1.7, -30));
arts.forEach(({ side, z }) => { pts.push(new THREE.Vector3(-side * 0.9, 1.65, z + 1.2)); look.push(new THREE.Vector3(side * 2.4, 2.0, z)); });
pts.push(new THREE.Vector3(0, 1.8, -L + 4)); look.push(new THREE.Vector3(0, 1.4, -L - 60));
const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.3);
const N = pts.length - 1; // segments

function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

/* scroll mapping: intro section + walk section → u in [0, N] with 70% travel / 30% hold per segment */
let u = 0, su = 0;
ScrollTrigger.create({ trigger: 'main', start: 'top top', end: () => document.getElementById('walk').offsetTop + document.getElementById('walk').offsetHeight - innerHeight, onUpdate: (s) => {
  const x = s.progress * N; const k = Math.min(N - 1, Math.floor(x)), f = x - k; u = k + Math.min(1, f / 0.7);
} });
const card = document.getElementById('card'), el = { no: document.getElementById('cno'), t: document.getElementById('ctitle'), m: document.getElementById('cmeta'), d: document.getElementById('cdesc') };
let shown = -1, zoom = 0, zoomT = 0;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
addEventListener('click', (e) => {
  if (e.target.closest('a')) return;
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(arts.map((a) => a.art))[0];
  zoomT = hit && !zoomT ? 1 : 0;
});
const mouse = { x: 0, y: 0, sx: 0, sy: 0 }; addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; });
const P = new THREE.Vector3(), Lk = new THREE.Vector3(), tmp = new THREE.Vector3(); const clock = new THREE.Clock();
(function loop() {
  const t = clock.getElapsedTime(); su += (u - su) * 0.08; zoom += (zoomT - zoom) * 0.07;
  mouse.sx += (mouse.x - mouse.sx) * 0.05; mouse.sy += (mouse.y - mouse.sy) * 0.05;
  const uu = Math.min(N - 0.0001, Math.max(0, su));
  curve.getPoint(uu / N, P);
  const k = Math.floor(uu), f = uu - k; const e = f * f * (3 - 2 * f);
  Lk.copy(look[k]).lerp(look[k + 1], e);
  // zoom toward the current work
  const wi = Math.round(uu) - 2;
  if (wi >= 0 && wi < arts.length) { tmp.copy(arts[wi].art.position).add(pav.position); P.lerp(tmp.clone().add(new THREE.Vector3(-arts[wi].side * 1.6, -0.15, 0)), zoom * 0.85); }
  camera.position.copy(P); camera.position.x += mouse.sx * 0.3; camera.position.y -= mouse.sy * 0.2;
  camera.lookAt(Lk);
  seaU.uT.value = t;
  renderer.render(scene, camera);
  // card
  const near = Math.abs(uu - Math.round(uu)) < 0.12 ? Math.round(uu) - 2 : -1;
  if (near !== shown) { shown = near; card.classList.toggle('on', near >= 0 && near < WORKS.length);
    if (near >= 0 && near < WORKS.length) { const w = WORKS[near]; el.no.textContent = `${String(near + 1).padStart(2, '0')} / 05`; el.t.textContent = w.t; el.m.textContent = w.m; el.d.textContent = w.d; } else zoomT = 0; }
  document.getElementById('rail').style.height = (uu / N * 100) + '%';
  requestAnimationFrame(loop);
})();
gsap.from('h1 .k', { yPercent: 30, opacity: 0, duration: 1.8, ease: 'expo.out', delay: 0.2 });
gsap.from(['h1 .e', '.hint', '.nav'], { opacity: 0, y: 14, duration: 1.2, stagger: 0.1, delay: 0.6 });
gsap.to('.intro', { opacity: 0, scrollTrigger: { trigger: '.intro', start: 'top top', end: 'bottom 30%', scrub: true } });
