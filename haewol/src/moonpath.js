// "Moon Path" — scroll drives one night, 18:30 → 05:50. Sky, moon arc and a shader ocean, all live in Three.js.
import * as THREE from 'three';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const vert = /* glsl */`
  varying vec3 vW; varying vec2 vUv;
  uniform float uTime;
  float h(vec2 p){ return sin(p.x*0.9+uTime*0.7)*0.18 + sin(p.y*1.3-uTime*0.9)*0.12 + sin((p.x+p.y)*2.1+uTime*1.4)*0.05; }
  void main(){ vUv=uv; vec3 p=position; p.z+=h(p.xy); vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const frag = /* glsl */`
  varying vec3 vW; varying vec2 vUv;
  uniform vec3 uMoon; uniform vec3 uSkyLo; uniform vec3 uSkyHi; uniform float uMoonI; uniform float uTime; uniform vec3 uCam;
  float n(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  float sn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(n(i),n(i+vec2(1,0)),f.x),mix(n(i+vec2(0,1)),n(i+vec2(1,1)),f.x),f.y); }
  void main(){
    vec3 V=normalize(uCam-vW);
    vec2 q=vW.xz*0.6; float t=uTime*0.25;
    vec3 N=normalize(vec3((sn(q*3.+t)-.5)*.5+(sn(q*9.-t)-.5)*.25, 1., (sn(q*3.7-t)-.5)*.5+(sn(q*11.+t)-.5)*.25));
    vec3 L=normalize(uMoon-vW);
    vec3 R=reflect(-L,N);
    float spec=pow(max(dot(R,V),0.),90.)*uMoonI*2.6;
    float glit=step(0.985, sn(q*40.+uTime*3.))*pow(max(dot(R,V),0.),12.)*uMoonI*1.4;
    float fres=pow(1.-max(dot(N,V),0.),3.);
    vec3 col=mix(vec3(0.004,0.01,0.025), uSkyLo*0.55, fres);
    col+=vec3(1.,.93,.78)*(spec+glit);
    float fog=smoothstep(10.,60.,length(vW.xz-uCam.xz));
    col=mix(col,uSkyLo,fog);
    gl_FragColor=vec4(col,1.);
  }`;
const skyFrag = /* glsl */`
  varying vec3 vP; uniform vec3 uSkyLo; uniform vec3 uSkyHi; uniform vec3 uGlow; uniform float uGlowI;
  void main(){ float y=normalize(vP).y; float t=smoothstep(-0.02,0.55,y);
    vec3 c=mix(uSkyLo,uSkyHi,t); c+=uGlow*uGlowI*pow(1.-clamp(y*3.,0.,1.),3.)*smoothstep(-0.2,0.,normalize(vP).x*-1.+0.2);
    gl_FragColor=vec4(c,1.); }`;

// colour stops across the night (t: 0 dusk → 1 dawn)
const STOPS = [
  { t: 0.00, lo: [0.62, 0.34, 0.30], hi: [0.10, 0.12, 0.30], glow: [1.0, 0.45, 0.20], gi: 0.9 },
  { t: 0.18, lo: [0.10, 0.10, 0.22], hi: [0.02, 0.03, 0.10], glow: [0.6, 0.3, 0.4], gi: 0.25 },
  { t: 0.50, lo: [0.04, 0.06, 0.13], hi: [0.005, 0.01, 0.04], glow: [0.2, 0.3, 0.6], gi: 0.05 },
  { t: 0.82, lo: [0.10, 0.12, 0.24], hi: [0.02, 0.04, 0.12], glow: [0.5, 0.4, 0.6], gi: 0.2 },
  { t: 1.00, lo: [0.95, 0.62, 0.40], hi: [0.30, 0.45, 0.70], glow: [1.0, 0.70, 0.35], gi: 1.0 },
];
function sample(t, key) {
  for (let i = 0; i < STOPS.length - 1; i++) {
    const a = STOPS[i], b = STOPS[i + 1];
    if (t <= b.t) { const k = (t - a.t) / (b.t - a.t); return Array.isArray(a[key]) ? a[key].map((v, j) => v + (b[key][j] - v) * k) : a[key] + (b[key] - a[key]) * k; }
  }
  return STOPS.at(-1)[key];
}
const EVENTS = [
  [0.00, '해가 진다', 'The sun leaves the bay.'],
  [0.22, '달이 떠오른다', 'The moon rises over the headland.'],
  [0.48, '바다에 길이 난다', 'A silver road opens on the water.'],
  [0.78, '가장 고요한 시간', 'The quietest hour of the house.'],
  [0.96, '첫 빛', 'First light, from the 60th floor.'],
];

export function initMoonPath(canvas, ui) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);
  camera.position.set(0, 1.6, 9);

  const U = { uTime: { value: 0 }, uMoon: { value: new THREE.Vector3() }, uSkyLo: { value: new THREE.Color() }, uSkyHi: { value: new THREE.Color() }, uMoonI: { value: 1 }, uCam: { value: camera.position }, uGlow: { value: new THREE.Color() }, uGlowI: { value: 0 } };
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(160, 160, 220, 220), new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: U }));
  sea.rotation.x = -Math.PI / 2; scene.add(sea);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(180, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: U,
    vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: skyFrag }));
  scene.add(sky);

  // stars
  const sp = []; for (let i = 0; i < 1600; i++) { const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2 + 0.05, r = 170; sp.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.7, sizeAttenuation: true, transparent: true, depthWrite: false }));
  scene.add(stars);

  // moon + halo
  const moon = new THREE.Mesh(new THREE.SphereGeometry(3.2, 32, 16), new THREE.MeshBasicMaterial({ color: 0xfff3dc }));
  scene.add(moon);
  const hc = document.createElement('canvas'); hc.width = hc.height = 128; const hg = hc.getContext('2d');
  const gr = hg.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,245,225,.8)'); gr.addColorStop(.25, 'rgba(255,240,210,.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  hg.fillStyle = gr; hg.fillRect(0, 0, 128, 128);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(hc), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  halo.scale.set(40, 40, 1); scene.add(halo);

  // far coastline: tower silhouette + city lights
  const city = new THREE.Group(); scene.add(city);
  const silMat = new THREE.MeshBasicMaterial({ color: 0x02040a });
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.95, 26, 24), silMat); tower.position.set(-24, 13, -70); city.add(tower);
  // low headland: a soft noisy ridge instead of a block
  const ridge = []; for (let i = 0; i <= 80; i++) { const x = -70 + i * 0.9; const y = 0.2 + Math.max(0, 2.6 - Math.abs(x + 24) * 0.12) + Math.sin(i * 0.9) * 0.18 + Math.sin(i * 0.31) * 0.35; ridge.push(new THREE.Vector2(x, Math.max(0, y))); }
  ridge.push(new THREE.Vector2(2, -1), new THREE.Vector2(-70, -1));
  const head = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(ridge)), silMat); head.position.set(0, 0, -71); city.add(head);
  const winG = new THREE.BufferGeometry(); const wp = [];
  for (let f = 0; f < 52; f++) for (let k = 0; k < 6; k++) if (Math.random() > 0.35) { const a = (k / 6 - 0.5) * 1.4; wp.push(-24 + Math.sin(a) * 0.95, 0.6 + f * 0.48, -70 + Math.cos(a) * 0.95 + 0.2); }
  for (let i = 0; i < 260; i++) wp.push(-90 + Math.random() * 80, 0.4 + Math.random() * 1.6, -75 - Math.random() * 6);
  winG.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
  const wins = new THREE.Points(winG, new THREE.PointsMaterial({ color: 0xffb46a, size: 0.38, transparent: true, depthWrite: false }));
  city.add(wins);

  function resize() { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();

  let p = 0, sp2 = 0, visible = false;
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; }, { rootMargin: '200px' }).observe(canvas);
  ScrollTrigger.create({ trigger: '#moonpath', start: 'top top', end: 'bottom bottom', onUpdate: (s) => { p = s.progress; } });

  let lastEv = -1; const clock = new THREE.Clock();
  (function loop() {
    requestAnimationFrame(loop); if (!visible) return;
    const t = clock.getElapsedTime(); sp2 += (p - sp2) * 0.08;
    U.uTime.value = t;
    // moon arc: rises right-low, peaks centre, sets left (dawn)
    const a = THREE.MathUtils.lerp(-0.15, Math.PI + 0.15, THREE.MathUtils.clamp((sp2 - 0.12) / 0.8, 0, 1));
    U.uMoon.value.set(Math.cos(a) * 60, Math.max(-6, Math.sin(a) * 42), -110);
    moon.position.copy(U.uMoon.value); halo.position.copy(moon.position);
    const mI = THREE.MathUtils.smoothstep(sp2, 0.12, 0.26) * (1 - THREE.MathUtils.smoothstep(sp2, 0.86, 0.98));
    U.uMoonI.value = mI; moon.material.opacity = mI; moon.material.transparent = true; halo.material.opacity = mI * 0.9;
    U.uSkyLo.value.setRGB(...sample(sp2, 'lo')); U.uSkyHi.value.setRGB(...sample(sp2, 'hi'));
    U.uGlow.value.setRGB(...sample(sp2, 'glow')); U.uGlowI.value = sample(sp2, 'gi');
    stars.material.opacity = THREE.MathUtils.smoothstep(sp2, 0.1, 0.3) * (1 - THREE.MathUtils.smoothstep(sp2, 0.8, 0.95));
    wins.material.opacity = 0.35 + 0.65 * (1 - Math.abs(sp2 - 0.45) * 1.6);
    camera.position.y = 1.6 + Math.sin(t * 0.4) * 0.05; camera.lookAt(0, 4 + sp2 * 2, -60);
    renderer.render(scene, camera);
    // clock 18:30 → 05:50 (11h20m)
    const mins = 18 * 60 + 30 + Math.round(sp2 * 680); const hh = Math.floor(mins / 60) % 24, mm = mins % 60;
    ui.clock.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    let ev = 0; EVENTS.forEach((e, i) => { if (sp2 >= e[0]) ev = i; });
    if (ev !== lastEv) { lastEv = ev; ui.kr.textContent = EVENTS[ev][1]; ui.en.textContent = EVENTS[ev][2]; ui.box.classList.remove('flash'); void ui.box.offsetWidth; ui.box.classList.add('flash'); }
  })();
}
