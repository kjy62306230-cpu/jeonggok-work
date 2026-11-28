// Live X-ray chassis: Blender-modelled skateboard platform (chassis.glb) rendered as glowing x-ray in Three.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const xrayMat = (color, base = 0.04, rim = 1.0, power = 2.2) => new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color(color) }, uBase: { value: base }, uRim: { value: rim }, uPow: { value: power } },
  vertexShader: `varying vec3 vN; varying vec3 vV;
    void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform vec3 uColor; uniform float uBase, uRim, uPow; varying vec3 vN; varying vec3 vV;
    void main(){ float f = pow(1. - abs(dot(normalize(vN), normalize(vV))), uPow); gl_FragColor = vec4(uColor * (uBase + f * uRim), 1.); }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
});

export async function createChassis(canvas, url, reduced) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0x000000, 1);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x000000, 7, 14);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);

  const gltf = await new GLTFLoader().loadAsync(url);
  const root = gltf.scene;
  const box = new THREE.Box3().setFromObject(root); const c = box.getCenter(new THREE.Vector3());
  root.position.sub(c); root.position.y += (box.max.y - box.min.y) / 2 - 0.0;
  scene.add(root);

  const CY = 0x8fe9ff;
  const M = {
    tray: xrayMat(CY, 0.02, 0.45), module: xrayMat(CY, 0.008, 0.18), arm: xrayMat(0xa9c7d1, 0.02, 0.5),
    motor: xrayMat(0xdff6ff, 0.04, 0.8, 1.8), rim: xrayMat(0xcfe6ee, 0.015, 0.7), tire: xrayMat(0x6f8a94, 0.01, 0.55, 3.0),
    disc: xrayMat(0xcfe6ee, 0.02, 0.6), caliper: new THREE.MeshBasicMaterial({ color: 0xc0643a }), cable: new THREE.MeshBasicMaterial({ color: 0xff7a2e }),
  };
  const edgeMat = new THREE.LineBasicMaterial({ color: CY, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false });
  const modules = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const name = (o.material?.name || '').toLowerCase();
    const key = Object.keys(M).find((k) => name.startsWith(k)) || 'arm';
    o.material = M[key];
    if (key === 'module') modules.push(o);
    if (key === 'tray' || key === 'module') o.add(new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 25), edgeMat));
  });
  root.updateMatrixWorld(true);

  // battery cells as one InstancedMesh sitting on the modules
  const cellGeo = new THREE.CylinderGeometry(0.021, 0.021, 0.06, 10);
  const pts = [];
  for (const m of modules) {
    const b = new THREE.Box3().setFromObject(m);
    const nx = 5, nz = 11;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      pts.push(new THREE.Vector3(
        THREE.MathUtils.lerp(b.min.x + 0.05, b.max.x - 0.05, (i + 0.5) / nx),
        b.max.y + 0.035,
        THREE.MathUtils.lerp(b.min.z + 0.05, b.max.z - 0.05, (j + 0.5) / nz)));
    }
  }
  const cells = new THREE.InstancedMesh(cellGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }), pts.length);
  const mtx = new THREE.Matrix4();
  pts.forEach((p, i) => { mtx.makeTranslation(p.x, p.y, p.z); cells.setMatrixAt(i, mtx); cells.setColorAt(i, new THREE.Color(0x0b2a33)); });
  scene.add(cells);
  const xs = pts.map((p) => p.x); const xMin = Math.min(...xs), xMax = Math.max(...xs);

  // floor: faint grid + glow under the car
  const grid = new THREE.GridHelper(14, 56, 0x0e3640, 0x0a2128); grid.position.y = -0.01; grid.material.transparent = true; grid.material.opacity = 0.5;
  scene.add(grid);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 vUv; void main(){ vec2 q=(vUv-.5)*vec2(1.,2.); float d=1.-smoothstep(0.,.5,length(q)); gl_FragColor=vec4(vec3(.25,.7,.85)*d*.35,1.); }',
  }));
  glow.rotation.x = -Math.PI / 2; scene.add(glow);

  // drag to rotate (inertia), scroll adds a slow orbit
  let drag = 0, vel = 0, down = false, lx = 0;
  canvas.addEventListener('pointerdown', (e) => { down = true; lx = e.clientX; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; });
  canvas.addEventListener('pointermove', (e) => { if (!down) return; const d = (e.clientX - lx) / innerWidth * 4; lx = e.clientX; drag += d; vel = d; });
  const up = () => { down = false; canvas.style.cursor = 'grab'; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.style.cursor = 'grab'; canvas.style.touchAction = 'pan-y';

  const col = new THREE.Color(); const dim = new THREE.Color(0x041318), hot = new THREE.Color(0x2fb4d0), white = new THREE.Color(0xc8f6ff);
  let t = 0;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  }
  resize(); renderer.compile(scene, camera); renderer.render(scene, camera);
  return {
    render(dt, p, active) {
      if (!active) return;
      resize(); t += dt;
      if (!down) { vel *= Math.pow(0.04, dt); drag += vel; }
      const yaw = -0.2 + p * 1.2 + drag; const el = 0.4 - p * 0.12; const r = (6.9 - p * 0.8) * (camera.aspect < 1 ? 2.4 : 1);
      camera.position.set(Math.cos(yaw) * Math.cos(el) * r, Math.sin(el) * r, Math.sin(yaw) * Math.cos(el) * r);
      camera.lookAt(0, 0.45, 0);
      // charge wave runs front (+x) → rear, then the pack stays lit
      const front = reduced ? 1.5 : ((t * 0.45) % 1.6);
      for (let i = 0; i < pts.length; i++) {
        const u = (xMax - pts[i].x) / (xMax - xMin);            // 0 at front axle side
        const lit = reduced ? 1 : THREE.MathUtils.smoothstep(front - u, 0, 0.12);
        const crest = reduced ? 0 : Math.max(0, 1 - Math.abs(front - u) / 0.06);
        col.copy(dim).lerp(hot, lit).lerp(white, crest * 0.7); cells.setColorAt(i, col);
      }
      cells.instanceColor.needsUpdate = true;
      M.motor.uniforms.uRim.value = 0.75 + Math.sin(t * 3) * 0.15;
      renderer.render(scene, camera);
    },
  };
}
