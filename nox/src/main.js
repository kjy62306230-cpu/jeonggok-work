// ORVANE NOX — scroll-driven frame sequences (Higgsfield video → webp frames), X-ray wipe, Blender chassis in Three.js.
import './style.css';
import Lenis from 'lenis';

const BASE = import.meta.env.BASE_URL;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DPR = Math.min(devicePixelRatio || 1, 1.5);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/* ---------- frames ---------- */
const COUNTS = { c01: 61, c03: 60, c04: 60, c05: 61, c07: 60, c08: 61, c09: 60, c10: 61, c10b: 61, c11: 60, c12: 61, c16: 60 };
const ORDER = ['c01', 'c03', 'c04', 'c05', 'c07', 'c08', 'c09', 'c10', 'c10b', 'c11', 'c12', 'c16'];
const clips = {};
for (const k of ORDER) clips[k] = { n: COUNTS[k], img: new Array(COUNTS[k]).fill(null) };
const frameUrl = (k, i) => `${BASE}frames/${k}/${String(i + 1).padStart(3, '0')}.webp`;

function loadImage(url) {
  return new Promise((res) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
}
async function loadClip(k, onEach) {
  const c = clips[k]; const idx = [...Array(c.n).keys()];
  // coarse-to-fine: every 8th frame first so scrubbing works early
  idx.sort((a, b) => (a % 8 === 0 ? 0 : 1) - (b % 8 === 0 ? 0 : 1));
  let p = 0;
  const worker = async () => { while (p < idx.length) { const i = idx[p++]; const im = await loadImage(frameUrl(k, i)); if (im) { c.img[i] = im; im.decode?.().catch(() => {}); } onEach?.(); } };
  await Promise.all([worker(), worker(), worker(), worker()]);
}
function nearest(k, f) {
  const c = clips[k]; const i = Math.round(clamp(f, 0, c.n - 1));
  if (c.img[i]) return c.img[i];
  for (let d = 1; d < c.n; d++) { if (c.img[i - d]) return c.img[i - d]; if (c.img[i + d]) return c.img[i + d]; }
  return null;
}

/* ---------- canvas helpers ---------- */
function fitCanvas(cv) {
  const w = Math.round(cv.clientWidth * DPR), h = Math.round(cv.clientHeight * DPR);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; return true; }
  return false;
}
function drawCover(ctx, im, alpha = 1) {
  if (!im) return;
  const cw = ctx.canvas.width, ch = ctx.canvas.height;
  // portrait screens: don't crop the car to a sliver — cap the zoom, let black fill above/below
  const cover = Math.max(cw / im.naturalWidth, ch / im.naturalHeight);
  const s = cw < ch ? Math.min(cover, (cw / im.naturalWidth) * 1.32) : cover;
  const w = im.naturalWidth * s, h = im.naturalHeight * s;
  ctx.globalAlpha = alpha; ctx.drawImage(im, (cw - w) / 2, (ch - h) / 2, w, h); ctx.globalAlpha = 1;
}

/* ---------- scenes ---------- */
// each segment: frames move during the first 70% (MOVE), then the shot holds while its caption shows
const MOVE = 0.7;
// stills that light up during a shot's hold (e.g. rear lettering on the last frame of c04)
const HOLD = {};
function holdStill(key, file) { const im = new Image(); im.src = `${BASE}stills/${file}`; HOLD[key] = im; }
holdStill('c04', 'rearlogo.webp');
function segmentScene(el, keys) {
  const cv = el.querySelector('canvas.seq'); const ctx = cv.getContext('2d');
  const caps = [...el.querySelectorAll('[data-seg]')];
  const st = { cur: 0, tgt: 0, seg: 0, local: 0 };
  return {
    el, keys,
    update(p) {
      const n = keys.length; const x = clamp(p) * n; const seg = Math.min(n - 1, Math.floor(x)); const t = x - seg;
      st.seg = seg; st.local = t; st.tgt = seg + clamp(t / MOVE);
      caps.forEach((c) => c.classList.toggle('is-in', +c.dataset.seg === seg && t > 0.56 && t < 0.985));
      return st;
    },
    draw(dt, force) {
      const k = REDUCED ? 1 : 1 - Math.exp(-dt * 16);
      const prev = st.cur; st.cur += (st.tgt - st.cur) * k;
      if (!force && Math.abs(st.cur - prev) < 1e-4 && !fitCanvas(cv)) return;
      fitCanvas(cv);
      const seg = Math.min(keys.length - 1, Math.floor(st.cur)); const f = st.cur - seg;
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height);
      const a = keys[seg]; drawCover(ctx, nearest(a, f * (clips[a].n - 1)));
      const hs = HOLD[a]; if (hs && hs.complete && hs.naturalWidth && st.seg === seg) { const k2 = smooth(0.74, 0.86, st.local); if (k2 > 0) drawCover(ctx, hs, k2); }
      // hand-over to the next shot inside the hold: short dissolve so cuts never pop
      const nx = keys[seg + 1];
      if (nx) { const t = st.seg === seg ? st.local : 1; const mix = smooth(0.9, 1, t); if (mix > 0) drawCover(ctx, nearest(nx, 0), mix); }
    },
    st,
  };
}

/* ---------- boot ---------- */
const sceneEls = [...document.querySelectorAll('.scene')];
sceneEls.forEach((s) => { s.style.height = `${s.dataset.h}vh`; });
const S = {
  hero: segmentScene(document.getElementById('hero'), ['c01']),
  design: segmentScene(document.getElementById('design'), ['c03', 'c04', 'c05']),
  cabin: segmentScene(document.getElementById('cabin'), ['c08', 'c09']),
  drive: segmentScene(document.getElementById('drive'), ['c10', 'c10b', 'c11', 'c12']),
  end: segmentScene(document.getElementById('end'), ['c16']),
};

const lenis = REDUCED ? null : new Lenis({ lerp: 0.085, wheelMultiplier: 0.9 });
const scrollY = () => (lenis ? lenis.scroll : window.scrollY);
document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const t = document.querySelector(a.getAttribute('href')); if (!t) return; e.preventDefault();
  lenis ? lenis.scrollTo(t, { duration: 2.2 }) : t.scrollIntoView();
}));

function progressOf(el) {
  const top = el.offsetTop, h = el.offsetHeight - innerHeight;
  return clamp((scrollY() - top) / Math.max(1, h), -0.2, 1.2);
}
function visible(el) { const y = scrollY(); return y + innerHeight > el.offsetTop && y < el.offsetTop + el.offsetHeight; }

/* counters: run once each time their block comes in */
function runCount(el) {
  const to = +el.dataset.count, dec = +(el.dataset.dec || 0);
  if (REDUCED) { el.textContent = to.toFixed(dec); return; }
  const t0 = performance.now(), dur = 1100;
  const tick = (now) => { const t = clamp((now - t0) / dur); const e = 1 - Math.pow(1 - t, 4); el.textContent = (to * e).toFixed(dec); if (t < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
const counted = new WeakSet();
function watchCounts(root) {
  root.querySelectorAll('[data-count]').forEach((b) => {
    const box = b.closest('[data-seg],[data-at],[data-show]');
    const on = box?.classList.contains('is-in');
    if (on && !counted.has(b)) { counted.add(b); runCount(b); }
    if (!on && counted.has(b)) { counted.delete(b); b.textContent = '0'; }
  });
}

/* ---------- X-ray scene ---------- */
const X = (() => {
  const el = document.getElementById('xray');
  const cv = document.getElementById('wipe'); const ctx = cv.getContext('2d');
  const ch = document.getElementById('chassis');
  const side = new Image(); side.src = `${BASE}stills/side.webp`;
  const xr = new Image(); xr.src = `${BASE}stills/xray.webp`;
  const st = { p: 0, cur: 0 };
  let three = null, loading = false;
  async function ensure3D() {
    if (three || loading) return; loading = true;
    const m = await import('./chassis.js'); three = await m.createChassis(ch, `${BASE}models/chassis.glb`, REDUCED);
  }
  return {
    el, prewarm: ensure3D,
    update(p) {
      st.p = p;
      el.querySelectorAll('[data-at]').forEach((c) => { const [a, b] = c.dataset.at.split(',').map(Number); c.classList.toggle('is-in', p > a && p < b); });
      if (p > -0.1) ensure3D();
    },
    draw(dt) {
      const k = REDUCED ? 1 : 1 - Math.exp(-dt * 14); st.cur += (st.p - st.cur) * k; const p = st.cur;
      fitCanvas(cv); const W = cv.width, H = cv.height;
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      const wipeT = smooth(0.04, 0.42, p);               // scan line left → right
      const toVid = smooth(0.42, 0.5, p);                // x-ray still → top-down drone clip
      const vidF = clamp((p - 0.5) / 0.2);               // clip frames
      const to3D = smooth(0.7, 0.78, p);                 // clip → live 3D
      if (toVid < 1) {
        drawCover(ctx, side, 1 - toVid);
        if (wipeT > 0 && xr.complete) {
          // reveal from the FRONT of the car (left) towards the rear
          const sx = W * wipeT;
          ctx.save(); ctx.beginPath(); ctx.rect(0, 0, sx, H); ctx.clip(); drawCover(ctx, xr, 1 - toVid); ctx.restore();
          if (wipeT < 1) {
            const g = ctx.createLinearGradient(sx - 60 * DPR, 0, sx + 6 * DPR, 0);
            g.addColorStop(0, 'rgba(143,233,255,0)'); g.addColorStop(.85, 'rgba(143,233,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,.95)');
            ctx.fillStyle = g; ctx.fillRect(sx - 60 * DPR, 0, 66 * DPR, H);
          }
        }
      }
      if (toVid > 0) drawCover(ctx, nearest('c07', vidF * (clips.c07.n - 1)), toVid * (1 - to3D));
      ch.style.opacity = to3D.toFixed(3);
      ch.style.pointerEvents = to3D > 0.5 ? 'auto' : 'none';
      if (three) three.render(dt, clamp((p - 0.7) / 0.3), to3D > 0.001 && visible(el));
    },
  };
})();

/* ---------- cabin dashboard ---------- */
const spd = document.getElementById('spd'), rng = document.getElementById('rng');
function dash() {
  const s = S.cabin.st; const t = s.seg === 1 ? clamp(s.local / MOVE) : 0;
  spd.textContent = Math.round(142 * (1 - Math.pow(1 - t, 2)));
  rng.textContent = 612 - Math.round(t * 3);
}

/* ---------- colors ---------- */
(() => {
  const btns = [...document.querySelectorAll('.swatches button')];
  const imgs = [...document.querySelectorAll('#paint img')];
  const pick = (b) => {
    btns.forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    imgs.forEach((im) => im.classList.toggle('on', im.dataset.c === b.dataset.c));
  };
  btns.forEach((b, i) => {
    b.addEventListener('click', () => pick(b));
    b.addEventListener('keydown', (e) => {
      if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return; e.preventDefault();
      const n = btns[(i + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]; n.focus(); pick(n);
    });
  });
})();

/* ---------- loop ---------- */
const pbar = document.getElementById('pbar'); const hint = document.getElementById('hint');
const showEls = [...document.querySelectorAll('[data-show]')];
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  lenis?.raf(now);
  const doc = document.documentElement.scrollHeight - innerHeight;
  pbar.style.transform = `scaleX(${clamp(scrollY() / Math.max(1, doc)).toFixed(4)})`;
  for (const k in S) { const sc = S[k]; if (!visible(sc.el)) continue; sc.update(progressOf(sc.el)); sc.draw(dt); }
  if (visible(X.el)) { X.update(progressOf(X.el)); X.draw(dt); }
  showEls.forEach((e) => { const sc = e.closest('.scene'); e.classList.toggle('is-in', progressOf(sc) >= +e.dataset.show); });
  hint.style.opacity = progressOf(S.hero.el) > 0.02 ? 0 : 1;
  dash(); watchCounts(document);
  requestAnimationFrame(frame);
}

/* ---------- loader: hero clip first, the rest streams in behind ---------- */
(async () => {
  document.body.classList.add('loading'); lenis?.stop();
  const bar = document.querySelector('.ld-bar i'); const num = document.getElementById('ldn');
  let got = 0; const need = clips.c01.n;
  await Promise.all([document.fonts.ready, loadClip('c01', () => { got++; const r = got / need; bar.style.transform = `scaleX(${r})`; num.textContent = Math.round(r * 100); })]);
  document.getElementById('loader').classList.add('done'); document.body.classList.remove('loading'); lenis?.start();
  S.hero.draw(0.016, true);
  requestAnimationFrame(frame);
  // build the 3D chassis (GLB parse + shader compile) while the visitor is still on the hero, not mid-scroll
  (window.requestIdleCallback || ((f) => setTimeout(f, 1200)))(() => X.prewarm(), { timeout: 2500 });
  for (const k of ORDER.slice(1)) await loadClip(k);
})();
addEventListener('resize', () => { for (const k in S) S[k].draw(0.016, true); });
