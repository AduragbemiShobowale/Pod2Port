import { PHASES, MONTHS, headline, nextChange, TIPS } from '../brand/season-data.js';

export function mountSeason(root = document.querySelector('[data-season]')) {
  const pill = document.querySelector('[data-season-pill]');
  if (pill) {
    const mm = new Date().getMonth(); const ph = PHASES[MONTHS[mm][2]];
    pill.innerHTML = `<i style="background:${ph.color}"></i><span>${headline(mm)[0]}</span><b>Cocoa calendar →</b>`;
    pill.hidden = false;
  }
  if (!root) return;
  const $ = (k) => root.querySelector(`[data-s="${k}"]`);
  const now = new Date();
  const m = now.getMonth();
  const phase = MONTHS[m][2];
  const [title, sub] = headline(m);
  $('month').textContent = `${MONTHS[m][0]} ${now.getFullYear()} · ${PHASES[phase].label}`;
  $('dot').style.background = PHASES[phase].color;
  $('title').textContent = title;
  $('sub').textContent = sub;
  $('next').textContent = `Next: ${nextChange(m)}.`;

  const chart = $('chart');
  chart.setAttribute('aria-label', `Typical cocoa supply by month. Main crop October to January, tapering February to April, light crop May to July, lean August and September. Now: ${MONTHS[m][0]}.`);
  const tip = document.createElement('div'); tip.className = 'sp-tip'; tip.hidden = true;
  MONTHS.forEach(([name, v, p, note], i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'sp-bar' + (i === m ? ' now' : '');
    b.setAttribute('aria-label', `${name}: ${PHASES[p].label}, about ${v}% of the busiest month. ${note}`);
    b.innerHTML = `${i === m ? '<em>Now</em>' : ''}<span class="sp-track"><span class="sp-fill" style="height:${v}%;background:${PHASES[p].color}"></span></span><small>${name}</small>`;
    const show = () => {
      tip.innerHTML = `<b>${name} · ${PHASES[p].label}</b><span>About ${v}% of the busiest month</span><span>${note}</span>`;
      tip.style.left = `${((i + 0.5) / 12) * 100}%`; tip.hidden = false; b.classList.add('hov');
    };
    const hide = () => { tip.hidden = true; b.classList.remove('hov'); };
    b.addEventListener('mouseenter', show); b.addEventListener('focus', show);
    b.addEventListener('mouseleave', hide); b.addEventListener('blur', hide);
    chart.appendChild(b);
  });
  chart.appendChild(tip);

  $('legend').innerHTML = Object.values(PHASES).map((x) => `<span><i style="background:${x.color}"></i>${x.label}</span>`).join('');
  $('tips').innerHTML = `<p class="sp-tips-h">What this month means</p>` + [['Farmers', TIPS.farmer], ['Exporters', TIPS.client], ['The hub', TIPS.hub]]
    .map(([who, f]) => `<article><b>${who}</b><p>${f(phase)}</p></article>`).join('');
}
