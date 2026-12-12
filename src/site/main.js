import Lenis from 'lenis';
import { hideSplash } from '../brand/loader.js';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { mountSeason } from './season.js';
import { mountContact } from './contact.js';

gsap.registerPlugin(ScrollTrigger);
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- smooth scroll ---------- */
let lenis = null;
if (!reduce) {
  lenis = new Lenis({ lerp: 0.09, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  // hold the page still while the splash is up, so the story starts at the top
  if (document.getElementById('p2p-boot')) { lenis.stop(); addEventListener('p2p:ready', () => lenis.start(), { once: true }); }
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
document.querySelectorAll('a[href^="#"]').forEach((a) => {
  a.addEventListener('click', (e) => {
    const el = document.querySelector(a.getAttribute('href'));
    if (!el) return;
    e.preventDefault();
    if (lenis) lenis.scrollTo(el, { duration: 1.6 }); else el.scrollIntoView();
  });
});

/* ---------- nav + progress ---------- */
const nav = document.querySelector('.nav');
const bar = document.querySelector('.progress span');
function onScroll() {
  const y = window.scrollY;
  nav.classList.toggle('solid', y > 40);
  const max = document.documentElement.scrollHeight - innerHeight;
  bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
}
addEventListener('scroll', onScroll, { passive: true });
onScroll();

mountSeason();
mountContact();

/* ---------- reveals ---------- */
if (!reduce) {
  gsap.from('.hero .copy > *', { y: 40, opacity: 0, duration: 1.1, stagger: 0.12, ease: 'power3.out', delay: 0.2 });
  gsap.utils.toArray('.card, .tile, .who-card, .season-panel, .svc-card, .for-card, .qa li, .about-main, .about-side > div, .faq details, .contact-side, .contact-form, .wide h2, .wide .lead, .wide .eyebrow').forEach((el, i) => {
    gsap.from(el, {
      y: 60, opacity: 0, duration: 1, ease: 'power3.out', delay: el.classList.contains('tile') || el.classList.contains('who-card') ? (i % 4) * 0.08 : 0,
      scrollTrigger: { trigger: el, start: 'top 85%', toggleActions: 'play none none reverse' },
    });
  });
}
document.querySelectorAll('[data-count]').forEach((el) => {
  const target = parseFloat(el.dataset.count);
  const dec = el.dataset.count.includes('.') ? 1 : 0;
  ScrollTrigger.create({
    trigger: el, start: 'top 85%', once: true,
    onEnter: () => {
      const o = { v: 0 };
      gsap.to(o, { v: target, duration: reduce ? 0 : 1.6, ease: 'power2.out', onUpdate: () => { el.textContent = o.v.toFixed(dec); } });
    },
  });
});

/* ---------- 3D ---------- */
function hasWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

const BASE = { podX: 1.6, podY: 0, podS: 1, tilt: -0.5, split: 0, podFade: 0, grid: 0, brown: 0, reject: 0, gridX: -1.6, cont: 0, contX: 1.6, map: 0, mapX: -1.9, route: 0, final: 0, mY: 1.55, mS: 0.46, orbit: 0, dim: 0 };
const KEYS = [
  ['#top', 0.5, {}],
  ['#pod', 0.5, { podX: -1.7, tilt: -0.12, podS: 1.12, mY: 1.3, mS: 0.6 }],
  ['#open', 0.5, { podX: 1.5, tilt: 0, split: 1, podS: 1.05 }],
  ['#grade', 0.3, { podX: -1.6, tilt: 0, split: 1, podS: 1.05, podFade: 1, grid: 1, brown: 1 }],
  ['#grade', 0.72, { reject: 1 }],
  ['#container', 0.5, { cont: 1 }],
  ['#port', 0.3, { map: 1 }],
  ['#port', 0.72, { route: 1 }],
  ['#model', 0.15, { final: 1 }],
  // act two: the pod grows back and the beans circle it. It holds in the margin of each section and
  // only crosses sides in the gap between sections, so it never sweeps behind the text.
  ['#services', 0.05, { podFade: 0, split: 0, podX: -3.0, podY: 0.1, podS: 0.72, tilt: -0.45, orbit: 1, dim: 1, mY: 0.2, mS: 0.55 }],
  ['#services', 0.85, { podY: -0.15 }],
  ['#for', 0.12, { podX: 3.05, podY: 0.1, tilt: 0.35 }],
  ['#for', 0.85, { podY: -0.15 }],
  ['#quality', 0.12, { podX: -3.05, podY: 0.15, podS: 0.66, tilt: -0.2 }],
  ['#quality', 0.85, { podY: -0.15 }],
  ['#season', 0.12, { podX: 3.0, podY: 0.1, podS: 0.75, tilt: 0.25 }],
  ['#season', 0.85, { podY: -0.15 }],
  ['#about', 0.12, { podX: -3.0, podY: 0.1, podS: 0.7, tilt: -0.4 }],
  ['#about', 0.85, { podY: -0.15 }],
  ['#faq', 0.12, { podX: 3.05, podY: 0.1, podS: 0.66, tilt: 0.3 }],
  ['#faq', 0.85, { podY: -0.15 }],
  ['#contact', 0.12, { podX: -3.0, podY: 0.1, podS: 0.7, tilt: -0.3 }],
  ['#contact', 0.85, { podY: -0.1 }],
  ['#who', 0.3, { podX: 3.0, podY: 0.2, podS: 0.75, tilt: 0.2 }],
];

async function start() {
  const canvas = document.getElementById('stage');
  // never leave anyone stuck behind the splash
  setTimeout(() => hideSplash(0), 9000);
  if (!hasWebGL()) { document.body.classList.add('no-webgl'); hideSplash(); return; }
  let stage;
  try {
    const { createScene } = await import('./scene.js');
    stage = createScene(canvas);
  } catch (e) { console.error(e); document.body.classList.add('no-webgl'); hideSplash(); return; }
  // reveal once the pod has been drawn and the fonts are in
  Promise.all([document.fonts?.ready, new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))]).then(() => hideSplash(1400));

  // cumulative keyframes
  const frames = [];
  let acc = { ...BASE };
  for (const [sel, f, v] of KEYS) { acc = { ...acc, ...v }; frames.push({ el: document.querySelector(sel), f, v: acc, at: 0 }); }
  function measure() {
    const vh = innerHeight;
    for (const k of frames) {
      const top = k.el.getBoundingClientRect().top + window.scrollY;
      k.at = Math.max(0, top + k.f * k.el.offsetHeight - vh / 2);
    }
    frames[0].at = 0;
    for (let i = 1; i < frames.length; i++) frames[i].at = Math.max(frames[i].at, frames[i - 1].at + 1);
  }
  measure();
  addEventListener('resize', () => { stage.resize(); measure(); });
  document.fonts?.ready.then(measure);
  addEventListener('load', measure);

  const target = { ...BASE }, cur = { ...BASE };
  const ease = (t) => t * t * (3 - 2 * t);
  function sample(y) {
    if (y <= frames[0].at) return frames[0].v;
    for (let i = 0; i < frames.length - 1; i++) {
      const a = frames[i], b = frames[i + 1];
      if (y < b.at) {
        const t = ease((y - a.at) / (b.at - a.at));
        for (const k in BASE) target[k] = a.v[k] + (b.v[k] - a.v[k]) * t;
        return target;
      }
    }
    return frames[frames.length - 1].v;
  }

  let last = performance.now();
  let first = true;
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const s = sample(window.scrollY);
    const k = first ? 1 : 1 - Math.exp(-dt * 7);
    for (const key in BASE) cur[key] += (s[key] - cur[key]) * k;
    first = false;
    stage.update(cur, reduce ? 0 : now / 1000, dt);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  canvas.style.opacity = 0;
  gsap.to(canvas, { opacity: 1, duration: 1.6, ease: 'power2.out' });
}
start();
