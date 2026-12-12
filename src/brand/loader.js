/* Pod2Port loading mark: the line-art cocoa pod draws itself, the beans fill in,
   and a gold arc circles it. One source of markup for the website, the app and the
   static HTML shown before any script runs (see vite.config.js). Styles: loader.css */

const OUTER = 'M0 -54 C26 -44 32 -10 30 12 C28 38 14 54 0 58 C-14 54 -28 38 -30 12 C-32 -10 -26 -44 0 -54 Z';
const INNER = 'M0 -40 C15 -32 18 -8 17 10 C16 30 8 42 0 45 C-8 42 -16 30 -17 10 C-18 -8 -15 -32 0 -40 Z';
const STEM = 'M0 -54 C1 -60 4 -63 8 -65';
const BEANS = [-26, -13, 0, 13, 26].flatMap((y) => [[-5.5, y], [5.5, y]]);

function pod() {
  return `<g class="p2p-pod" transform="translate(0 3) rotate(40) scale(1.05)">
    <path class="p2p-outer" pathLength="1" d="${OUTER}"/>
    <path class="p2p-inner" pathLength="1" d="${INNER}"/>
    <path class="p2p-stem" pathLength="1" d="${STEM}"/>
    ${BEANS.map(([x, y], i) => `<ellipse class="p2p-bean p2p-b${i}" cx="${x}" cy="${y}" rx="4.6" ry="5"/>`).join('')}
  </g>`;
}

/** The animated mark. ring: show the circling gold arc (splash only). */
export function podMark({ ring = true, size = 168, label = 'Loading' } = {}) {
  const box = ring ? '-100 -100 200 200' : '-58 -62 116 124';
  return `<svg class="p2p-mark${ring ? '' : ' mini'}" viewBox="${box}" width="${size}" height="${size}" role="img" aria-label="${label}">
    ${ring ? '<circle class="p2p-glow" r="62"/><circle class="p2p-track" r="92"/><circle class="p2p-arc" r="92" pathLength="1"/>' : ''}
    ${pod()}
  </svg>`;
}

/** Full-screen splash: mark, wordmark, tagline and a caption. */
export function splashHTML(caption = 'Loading') {
  const word = [...'Pod2Port'].map((ch, i) => `<span style="--i:${i}"${ch === '2' ? ' class="two"' : ''}>${ch}</span>`).join('');
  return `<div class="p2p-splash" role="status" aria-live="polite">
    <div class="p2p-splash-in">
      ${podMark({ label: 'Pod2Port is loading' })}
      <div class="p2p-word" aria-hidden="true">${word}</div>
      <p class="p2p-tag">From African pods to global markets</p>
      <p class="p2p-cap">${caption}<i>.</i><i>.</i><i>.</i></p>
    </div>
  </div>`;
}

/** Fade out the splash that was written into the HTML. Waits until it has been on screen
    at least minMs since the page started, so it never just flickers. */
export function hideSplash(minMs = 900) {
  const el = typeof document !== 'undefined' && document.getElementById('p2p-boot');
  if (!el || el.dataset.leaving) return;
  el.dataset.leaving = '1';
  setTimeout(() => {
    el.classList.add('out');
    dispatchEvent(new Event('p2p:ready'));
    setTimeout(() => el.remove(), 650);
  }, Math.max(0, minMs - performance.now()));
}
