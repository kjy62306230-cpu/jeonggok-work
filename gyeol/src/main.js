// 결 GYEOL — four hanok photographs on one WebGL plane: ink-bleed transitions, season grading, falling seasons.
import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);
const BASE = import.meta.env.BASE_URL;
const lenis = new Lenis({ lerp: 0.075 });
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((t) => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0);
document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); lenis.scrollTo(a.getAttribute('href'), { duration: 2.4 }); }));

const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10);
const loader = new THREE.TextureLoader();
const tex = [1, 2, 3, 4].map((i) => { const t = loader.load(`${BASE}img/g${i}.webp`); t.colorSpace = THREE.SRGBColorSpace; return t; });

const U = {
  uA: { value: tex[0] }, uB: { value: tex[1] }, uMix: { value: 0 }, uT: { value: 0 },
  uSeason: { value: new THREE.Vector4(1, 0, 0, 0) }, uAspect: { value: 1 }, uMouse: { value: new THREE.Vector2() },
};
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: /* glsl */`
    varying vec2 vUv; uniform sampler2D uA,uB; uniform float uMix,uT,uAspect; uniform vec4 uSeason; uniform vec2 uMouse;
    float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.03; a*=.5; } return s; }
    vec2 cover(vec2 uv){ float img=16./9.; vec2 s=uAspect>img? vec2(1., img/uAspect) : vec2(uAspect/img, 1.); return (uv-.5)*s+.5; }
    vec3 grade(vec3 c, vec2 uv){
      float l=dot(c,vec3(.299,.587,.114));
      float green=smoothstep(.02,.12,c.g-max(c.r,c.b));
      vec3 spring=c*vec3(1.05,.98,1.03)+vec3(.05,.02,.04); spring=mix(spring, spring+vec3(.10,-.02,.04), green*.5);
      vec3 summer=mix(vec3(l),c,1.35); summer=mix(summer, summer*vec3(.85,1.12,.85), green*.6);
      vec3 autumn=mix(c, vec3(l*1.45,l*.78,l*.32), green*.95); autumn*=vec3(1.08,.98,.86);
      vec3 winter=mix(vec3(l),c,.35)*vec3(.92,.98,1.08)+vec3(.04,.05,.08);
      float top=smoothstep(.55,.8,l+fbm(uv*40.)*.25); winter=mix(winter, vec3(.95,.97,1.), top*.35);
      return spring*uSeason.x+summer*uSeason.y+autumn*uSeason.z+winter*uSeason.w;
    }
    void main(){
      vec2 uv=cover(vUv);
      vec4 a0=texture2D(uA,uv); float la=dot(a0.rgb,vec3(.33));
      vec2 par=uMouse*(la-.5)*.012;
      vec3 A=texture2D(uA,uv+par).rgb, B=texture2D(uB,uv+par).rgb;
      float ink=fbm(vUv*vec2(uAspect,1.)*3.+vec2(0.,uT*.03));
      float m=smoothstep(uMix-.08,uMix+.08,ink*1.2-.1+uMix*.0);
      m=1.-smoothstep(-.06,.06,ink-uMix*1.15+.05);
      float edge=smoothstep(.0,.05,abs(ink-uMix*1.15+.05)); // dark ink rim
      vec3 c=mix(A,B,m);
      c=grade(c,vUv);
      c*=mix(.55,1.,edge) ;
      vec2 q=vUv-.5; c*=1.-dot(q,q)*.55; // vignette
      c+= (h(vUv*800.+uT)-.5)*.025; // grain
      gl_FragColor=vec4(c,1.);
    }`,
}));
scene.add(quad);

/* seasonal particles */
const PN = 520;
const pg = new THREE.BufferGeometry();
const pp = new Float32Array(PN * 3), seed = new Float32Array(PN);
for (let i = 0; i < PN; i++) { pp[i * 3] = Math.random() * 2 - 1; pp[i * 3 + 1] = Math.random() * 2 - 1; pp[i * 3 + 2] = 0; seed[i] = Math.random(); }
pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
const PU = { uSeason: U.uSeason, uT: U.uT, uPR: { value: renderer.getPixelRatio() } };
const parts = new THREE.Points(pg, new THREE.ShaderMaterial({
  uniforms: PU, transparent: true, depthWrite: false,
  vertexShader: `attribute float aSeed; uniform vec4 uSeason; uniform float uPR; varying float vS; varying float vRot;
    void main(){ vS=aSeed; vRot=aSeed*6.28; gl_Position=vec4(position.xy,0.,1.);
      float sz=uSeason.x*9.+uSeason.y*6.+uSeason.z*15.+uSeason.w*5.; gl_PointSize=sz*(.6+aSeed*.8)*uPR; }`,
  fragmentShader: `uniform vec4 uSeason; uniform float uT; varying float vS; varying float vRot;
    void main(){ vec2 p=gl_PointCoord-.5; float r=vRot+uT*(vS-.5)*3.; p=mat2(cos(r),-sin(r),sin(r),cos(r))*p;
      float petal=smoothstep(.5,.2,length(p*vec2(1.,1.9)));
      float glow=smoothstep(.5,0.,length(p)); glow*=glow*(.5+.5*sin(uT*3.+vS*40.));
      float leaf=smoothstep(.5,.15,length(p*vec2(1.,1.5)))*smoothstep(0.,.08,abs(p.x));
      float snow=smoothstep(.5,.1,length(p));
      vec3 col=vec3(1.,.82,.88)*uSeason.x+vec3(.85,1.,.45)*uSeason.y+mix(vec3(.95,.35,.12),vec3(.9,.6,.15),vS)*uSeason.z+vec3(1.)*uSeason.w;
      float a=petal*uSeason.x+glow*uSeason.y+leaf*uSeason.z+snow*uSeason.w*.9;
      gl_FragColor=vec4(col,a*.9); }`,
}));
scene.add(parts);

let season = 0; const sv = new THREE.Vector4(1, 0, 0, 0), target = new THREE.Vector4(1, 0, 0, 0);
document.querySelectorAll('#seasons button').forEach((b) => b.addEventListener('click', () => {
  season = +b.dataset.s; target.set(0, 0, 0, 0).setComponent(season, 1);
  document.querySelectorAll('#seasons button').forEach((x) => x.classList.toggle('on', x === b));
}));

function resize() { renderer.setSize(innerWidth, innerHeight, false); U.uAspect.value = innerWidth / innerHeight; }
addEventListener('resize', resize); resize();

/* scroll: scene index with ink-bleed between */
const scs = [...document.querySelectorAll('.sc')];
let sceneF = 0;
ScrollTrigger.create({ trigger: 'main', start: 'top top', end: () => scs[3].offsetTop + scs[3].offsetHeight * 0.6, onUpdate: (s) => { sceneF = s.progress * 3; } });
const mouse = new THREE.Vector2(), ms = new THREE.Vector2();
addEventListener('pointermove', (e) => mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1));
let sf = 0; const clock = new THREE.Clock();
(function loop() {
  const t = clock.getElapsedTime(), dt = Math.min(clock.getDelta() || 0.016, 0.05);
  sf += (sceneF - sf) * 0.08;
  const k = Math.min(2, Math.floor(sf)), f = sf - k;
  U.uA.value = tex[k]; U.uB.value = tex[k + 1];
  U.uMix.value = THREE.MathUtils.smoothstep(f, 0.45, 0.95);
  U.uT.value = t; ms.lerp(mouse, 0.05); U.uMouse.value.copy(ms);
  sv.lerp(target, 0.05); U.uSeason.value.copy(sv);
  // particle motion: falls for petals/leaves/snow, drifts up for fireflies
  const fall = sv.x * 0.0022 + sv.z * 0.003 + sv.w * 0.0014 - sv.y * 0.0008;
  for (let i = 0; i < PN; i++) {
    const s = seed[i];
    pp[i * 3] += Math.sin(t * (0.6 + s) + s * 20) * (0.0009 + sv.z * 0.0015) + sv.x * 0.0006 + sv.y * Math.cos(t + s * 9) * 0.0008;
    pp[i * 3 + 1] -= fall * (0.6 + s);
    if (pp[i * 3 + 1] < -1.1) { pp[i * 3 + 1] = 1.1; pp[i * 3] = Math.random() * 2.2 - 1.1; }
    if (pp[i * 3 + 1] > 1.1) { pp[i * 3 + 1] = -1.1; }
    if (pp[i * 3] > 1.1) pp[i * 3] = -1.1; if (pp[i * 3] < -1.1) pp[i * 3] = 1.1;
  }
  pg.attributes.position.needsUpdate = true;
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
})();
document.querySelectorAll('.t').forEach((el) => gsap.from(el.children, { opacity: 0, y: 40, stagger: 0.08, scrollTrigger: { trigger: el.parentElement, start: 'top 60%', end: 'top 10%', scrub: 1 } }));
