import React, { useEffect, useRef } from 'react';

/* Drifting cocoa beans behind the sign-in art. They lean away from the cursor,
   drift with depth parallax, and a warm glow follows the pointer. */
const COLS = ['#7a4a32', '#a65e32', '#5e3622', '#c6a15b', '#8c5537'];

export default function BeanField() {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current; const host = cv.parentElement;
    const ctx = cv.getContext('2d');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0, h = 0, dpr = 1, raf = 0;
    const mouse = { x: -999, y: -999, tx: -999, ty: -999, on: false };
    let beans = [];
    function size() {
      const r = host.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2);
      w = r.width; h = r.height; cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px';
      const n = Math.round(Math.min(46, (w * h) / 16000));
      beans = Array.from({ length: n }, () => {
        const z = 0.35 + Math.random() * 0.9; // depth
        return { x: Math.random() * w, y: Math.random() * h, z, ox: 0, oy: 0, r: (9 + Math.random() * 9) * z, a: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.006, vy: -(0.08 + Math.random() * 0.18) * z, vx: (Math.random() - 0.5) * 0.12, c: COLS[(Math.random() * COLS.length) | 0], ph: Math.random() * 6.28 };
      }).sort((a, b) => a.z - b.z);
    }
    function bean(b, t) {
      const x = b.x + b.ox, y = b.y + b.oy + Math.sin(t * 0.0012 + b.ph) * 4 * b.z;
      ctx.save(); ctx.translate(x, y); ctx.rotate(b.a);
      ctx.globalAlpha = 0.25 + b.z * 0.55;
      ctx.fillStyle = b.c; ctx.beginPath(); ctx.ellipse(0, 0, b.r, b.r * 0.62, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(30,17,10,.45)'; ctx.lineWidth = Math.max(1, b.r * 0.09);
      ctx.beginPath(); ctx.moveTo(-b.r * 0.78, 0); ctx.quadraticCurveTo(0, b.r * 0.16, b.r * 0.78, 0); ctx.stroke();
      ctx.fillStyle = 'rgba(255,240,220,.18)'; ctx.beginPath(); ctx.ellipse(-b.r * 0.25, -b.r * 0.25, b.r * 0.35, b.r * 0.14, -0.3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    function frame(t) {
      mouse.x += (mouse.tx - mouse.x) * 0.12; mouse.y += (mouse.ty - mouse.y) * 0.12;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      if (mouse.on) {
        const g = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 220);
        g.addColorStop(0, 'rgba(198,161,91,.28)'); g.addColorStop(1, 'rgba(198,161,91,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      }
      const px = mouse.on ? (mouse.x / w - 0.5) : 0, py = mouse.on ? (mouse.y / h - 0.5) : 0;
      for (const b of beans) {
        if (!still) {
          b.x += b.vx; b.y += b.vy; b.a += b.spin;
          if (b.y < -30) { b.y = h + 30; b.x = Math.random() * w; } if (b.x < -30) b.x = w + 30; if (b.x > w + 30) b.x = -30;
        }
        // parallax + push away from the cursor
        let tx = -px * 40 * b.z, ty = -py * 40 * b.z;
        if (mouse.on) {
          const dx = b.x - mouse.x, dy = b.y - mouse.y, d = Math.hypot(dx, dy);
          if (d < 140) { const f = (1 - d / 140) * 46 * b.z; tx += (dx / (d || 1)) * f; ty += (dy / (d || 1)) * f; }
        }
        b.ox += (tx - b.ox) * 0.08; b.oy += (ty - b.oy) * 0.08;
        bean(b, still ? 0 : t);
      }
      raf = requestAnimationFrame(frame);
    }
    const move = (e) => { const r = host.getBoundingClientRect(); mouse.tx = e.clientX - r.left; mouse.ty = e.clientY - r.top; if (!mouse.on) { mouse.x = mouse.tx; mouse.y = mouse.ty; } mouse.on = true; };
    const leave = () => { mouse.on = false; };
    size(); raf = requestAnimationFrame(frame);
    const ro = new ResizeObserver(size); ro.observe(host);
    host.addEventListener('pointermove', move); host.addEventListener('pointerleave', leave);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); host.removeEventListener('pointermove', move); host.removeEventListener('pointerleave', leave); };
  }, []);
  return <canvas ref={ref} className="bean-field" aria-hidden="true" />;
}
