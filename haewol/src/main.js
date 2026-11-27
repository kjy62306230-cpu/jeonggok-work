import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { initTower } from './tower.js';
import { initMoonPath } from './moonpath.js';
import { initPlan } from './plan.js';
import { initMaterials } from './materials.js';
import FR from './frames.json';

gsap.registerPlugin(ScrollTrigger);
const BASE = import.meta.env.BASE_URL;

/* ---------- smooth scroll ---------- */
const lenis = new Lenis({ lerp: 0.075, smoothWheel: true, wheelMultiplier: 0.9 });
window.__lenis = lenis;
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((t) => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);
lenis.stop();
document.querySelectorAll('a[href^="#"]').forEach((a) =>
  a.addEventListener('click', (e) => { e.preventDefault(); lenis.scrollTo(a.getAttribute('href'), { duration: 2.4 }); }));

/* ---------- scenes (one per Higgsfield clip) ---------- */
const SCENES = [
  { t: 'Arrival', en: 'Across the water, into the light.', kr: '바다를 건너, 빛으로 들어서다' },
  { t: 'The Hall', en: 'Travertine, bronze and moonlight.', kr: '트래버틴과 청동, 그리고 달빛' },
  { t: 'Moon Room', en: 'Where the moon stays longest.', kr: '달이 가장 오래 머무는 거실' },
  { t: 'The Edge', en: 'A pool that runs into the horizon.', kr: '수평선과 이어지는 하늘 수영장' },
  { t: 'First Light', en: 'Haewol — the moon over the sea.', kr: '해월, 바다 위의 달' },
];
const jt = document.getElementById('jt');
SCENES.forEach((s) => {
  const d = document.createElement('div'); d.className = 'jt';
  d.innerHTML = `<h3>${s.t}</h3><div class="side"><p>${s.en}</p><small>${s.kr}</small></div>`;
  jt.appendChild(d);
});
const titles = [...jt.children];

/* ---------- preload frames ---------- */
const frames = new Array(FR.count);
let loaded = 0;
const fill = document.getElementById('ldfill'), pct = document.getElementById('ldpct');
const pad = (n) => String(n).padStart(4, '0');
await new Promise((resolve) => {
  const extra = ['img/hero_bg.jpg', 'img/hero_tower.png', 'img/k6.jpg'].map((s) => BASE + s);
  const total = FR.count + extra.length;
  const tick = () => {
    loaded++; const p = Math.round((loaded / total) * 100);
    fill.style.width = p + '%'; pct.textContent = p;
    if (loaded === total) resolve();
  };
  extra.forEach((src) => { const i = new Image(); i.onload = i.onerror = tick; i.src = src; });
  for (let i = 0; i < FR.count; i++) {
    const im = new Image(); im.decoding = 'async';
    im.onload = im.onerror = tick; im.src = `${BASE}frames/f${pad(i + 1)}.webp`; frames[i] = im;
  }
});
await initTower(document.getElementById('tc'));
initMoonPath(document.getElementById('mpc'), { clock: document.getElementById('mpclock'), kr: document.getElementById('mpkr'), en: document.getElementById('mpen'), box: document.getElementById('mpev') });
initPlan(document.getElementById('plc'), document.getElementById('pllabels'));
initMaterials(document.getElementById('mac'), document.getElementById('macaps'));
document.getElementById('loader').classList.add('done');
setTimeout(() => lenis.start(), 600);

/* ---------- hero ---------- */
const bg = document.querySelector('.h-bg'), tower = document.querySelector('.h-tower');
const word = document.querySelector('.h-word'), refl = document.querySelector('.h-reflect');
gsap.from('.h-word span', { yPercent: 40, opacity: 0, duration: 2.2, ease: 'expo.out', delay: 0.5 });
gsap.from('.h-reflect span', { opacity: 0, duration: 2.4, ease: 'power2.out', delay: 1.0 });
gsap.from(['.h-copy', '.h-meta', '.scrollcue', '.nav'], { opacity: 0, y: 20, duration: 1.6, stagger: 0.12, ease: 'power3.out', delay: 1.2 });
gsap.from('.h-stage', { scale: 1.12, duration: 3.2, ease: 'expo.out', delay: 0.3 });

const m = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', (e) => { m.x = e.clientX / innerWidth - 0.5; m.y = e.clientY / innerHeight - 0.5; });
(function par() {
  m.sx += (m.x - m.sx) * 0.05; m.sy += (m.y - m.sy) * 0.05;
  bg.style.transform = `translate(${m.sx * -14}px, ${m.sy * -8}px) scale(1.04)`;
  word.style.transform = `translate(${m.sx * -26}px, ${m.sy * -12}px)`;
  refl.style.transform = `translate(${m.sx * -26}px, ${m.sy * 6}px)`;
  tower.style.transform = `translate(${m.sx * -40}px, ${m.sy * -18}px) scale(1.04)`;
  requestAnimationFrame(par);
})();
// scroll: push into the tower, word rises behind it
gsap.timeline({ scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: true } })
  .to('.h-stage', { scale: 1.35, ease: 'none' }, 0)
  .to('.h-word span', { yPercent: -40, ease: 'none' }, 0)
  .to(['.h-copy', '.h-meta', '.scrollcue'], { opacity: 0, ease: 'none', duration: 0.4 }, 0)
  .to('.h-stage', { opacity: 0, ease: 'none', duration: 0.35 }, 0.65);

/* ---------- journey: scroll scrubs frames, 70% travel / 30% hold ---------- */
const journey = document.getElementById('journey');
const per = FR.perClip;                    // frames per clip
journey.style.height = `${SCENES.length * 190 + 100}vh`;
const jc = document.getElementById('jc'), ctx = jc.getContext('2d');
const jp = document.getElementById('jp'), jn = document.getElementById('jn');
function sizeCanvas() { const r = Math.min(devicePixelRatio, 2); jc.width = innerWidth * r; jc.height = innerHeight * r; draw(cur, true); }
let cur = 0, target = 0, last = -1;
function draw(f, force) {
  const i = Math.max(0, Math.min(FR.count - 1, Math.round(f)));
  if (i === last && !force) return; last = i;
  const im = frames[i]; if (!im || !im.naturalWidth) return;
  const s = Math.max(jc.width / im.naturalWidth, jc.height / im.naturalHeight);
  const w = im.naturalWidth * s, h = im.naturalHeight * s;
  ctx.drawImage(im, (jc.width - w) / 2, (jc.height - h) / 2, w, h);
}
addEventListener('resize', sizeCanvas); sizeCanvas();
ScrollTrigger.create({
  trigger: journey, start: 'top top', end: 'bottom bottom',
  onUpdate: (st) => {
    const p = st.progress * SCENES.length;
    const k = Math.min(SCENES.length - 1, Math.floor(p)), local = p - k;
    const travel = Math.min(1, local / 0.7);
    const ease = travel < 0.5 ? 2 * travel * travel : 1 - Math.pow(-2 * travel + 2, 2) / 2;
    target = k * per + ease * (per - 1);
    titles.forEach((t, i) => t.classList.toggle('on', i === k && local > 0.66));
    jp.style.height = st.progress * 100 + '%';
    jn.textContent = `${String(k + 1).padStart(2, '0')}/${String(SCENES.length).padStart(2, '0')}`;
  },
});
(function loop() { cur += (target - cur) * 0.18; draw(cur); requestAnimationFrame(loop); })();
gsap.fromTo('#jc', { opacity: 0 }, { opacity: 1, ease: 'none', scrollTrigger: { trigger: journey, start: 'top 60%', end: 'top top', scrub: true } });

/* ---------- visit ---------- */
gsap.from('.v-inner > *', { opacity: 0, y: 50, stagger: 0.12, scrollTrigger: { trigger: '#visit', start: 'top 70%', end: 'top 15%', scrub: 1 } });
gsap.fromTo('.v-bg', { scale: 1.18 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: '#visit', start: 'top bottom', end: 'bottom bottom', scrub: true } });

/* ---------- numbers count up ---------- */
document.querySelectorAll('.nb b').forEach((el) => {
  const o = { v: 0 };
  gsap.to(o, { v: +el.dataset.n, duration: 2, ease: 'power3.out', onUpdate: () => { el.textContent = Math.round(o.v); },
    scrollTrigger: { trigger: '#numbers', start: 'top 70%', once: true } });
});
