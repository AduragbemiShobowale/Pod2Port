import React, { useState } from 'react';

/* Typical Nigerian cocoa calendar (south-west belt, Ondo/Osun/Ekiti).
   Volumes are an illustrative share of the year's biggest month, not hub records. */
const PHASES = {
  main: { label: 'Main crop', color: '#9A4F24' },
  light: { label: 'Light crop', color: '#4A78B0' },
  low: { label: 'Tapering / lean', color: '#B98A2E' },
};
const MONTHS = [
  ['Jan', 85, 'main', 'Main crop still strong. Harmattan dries beans fast.'],
  ['Feb', 55, 'low', 'Main crop tapering. Fewer pods each week.'],
  ['Mar', 35, 'low', 'Main crop ending. Last of the dry-season beans.'],
  ['Apr', 25, 'low', 'Lean month. Rains start, little to harvest.'],
  ['May', 35, 'light', 'Light crop begins. Wet weather, drying is slow.'],
  ['Jun', 40, 'light', 'Light crop peak. Smaller beans, watch moisture.'],
  ['Jul', 35, 'light', 'Light crop continues in heavy rains.'],
  ['Aug', 15, 'low', 'Lean. The "August break" — almost nothing in.'],
  ['Sep', 20, 'low', 'Lean. Farms gearing up for the main crop.'],
  ['Oct', 70, 'main', 'Main crop opens. Volumes climb fast.'],
  ['Nov', 100, 'main', 'Main crop peak. The busiest weeks of the year.'],
  ['Dec', 100, 'main', 'Main crop peak. Best beans of the year.'],
];
const START = { main: 9, light: 4 }; // month index where each crop opens

function headline(m) {
  const [, , phase] = MONTHS[m];
  if (phase === 'main' && m !== 9 && m !== 0) return ['In season: main crop at its peak', 'The main crop runs October to March. Volumes start falling from February.'];
  if (m === 9) return ['In season: the main crop has just opened', 'Volumes climb through October and peak in November and December.'];
  if (m === 0) return ['In season: main crop, past its peak', 'Still strong this month. Expect it to taper from February.'];
  if (m === 1 || m === 2) return ['Almost out of season: main crop tapering', 'The main crop ends in March. The smaller light crop starts around May.'];
  if (m === 3) return ['Out of season: lean month', 'Little cocoa until the light crop starts in May.'];
  if (phase === 'light') return ['In season: light crop', 'The light (mid) crop runs May to July. Smaller volumes and smaller beans than the main crop.'];
  return ['Almost out of season: lean months', 'Very little cocoa until the main crop opens in October.'];
}

function next(m) {
  const cands = [[START.main, 'Main crop opens'], [START.light, 'Light crop opens'], [1, 'Main crop starts tapering'], [7, 'Lean months start']];
  let best = null;
  for (const [i, what] of cands) { const d = (i - m + 12) % 12 || 12; if (!best || d < best[0]) best = [d, what, i]; }
  return `${best[1]} in ${MONTHS[best[2]][0]}${best[0] === 1 ? ' (next month)' : ` (in about ${best[0]} months)`}`;
}

const TIPS = {
  farmer: (p) => p === 'main' ? 'Dry beans for 6–7 sunny days and bring them in under 8% moisture. Harmattan helps; keep them off bare ground.'
    : p === 'light' ? 'Rainy weeks make drying slow. Use raised mats and cover beans at night so they don’t mould.'
      : 'Little to harvest now. A good time to prune, clear weeds and treat for black pod before the next crop.',
  client: (p) => p === 'main' ? 'Most cocoa is available now. Place orders early so containers fill fast.'
    : p === 'light' ? 'Light-crop beans are smaller. Orders fill more slowly; allow extra weeks.'
      : 'Supply is thin. Large orders may wait for the next crop — plan around October.',
  hub: (p) => p === 'main' ? 'Peak intake. Expect long queues at receiving and keep enough graders on shift.'
    : p === 'light' ? 'Wet season: test moisture on every lot and expect more holds.'
      : 'Quiet weeks. Good time for scale calibration, store cleaning and fumigation.',
  driver: (p) => p === 'main' ? 'Busiest trucking season. Expect more trips.'
    : p === 'light' ? 'Rainy season: roads are slower, check tarpaulins on every trip.'
      : 'Fewer trips until the next crop.',
};
const tipFor = (role) => role === 'farmer' ? TIPS.farmer : role === 'client' ? TIPS.client : role === 'driver' ? TIPS.driver : role === 'field_officer' ? TIPS.farmer : TIPS.hub;

export default function SeasonCard({ role }) {
  const m = new Date().getMonth();
  const [hover, setHover] = useState(null);
  const [title, sub] = headline(m);
  const phase = MONTHS[m][2];
  const shown = hover ?? m;
  return (
    <section className="card season" aria-labelledby="season-h">
      <div className="season-top">
        <div>
          <p className="eyebrow">Cocoa season · {MONTHS[m][0]} {new Date().getFullYear()}</p>
          <h2 id="season-h"><span className="season-dot" style={{ background: PHASES[phase].color }} />{title}</h2>
          <p className="small muted">{sub} <b className="season-next">{next(m)}.</b></p>
        </div>
      </div>
      <div className="season-chart" role="img" aria-label={`Typical cocoa supply by month in Nigeria. Main crop October to January, tapering February to April, light crop May to July, lean August and September. Now: ${MONTHS[m][0]}.`}>
        {MONTHS.map(([name, v, p, note], i) => (
          <button type="button" key={name} className={'sbar' + (i === m ? ' now' : '') + (i === hover ? ' hov' : '')}
            onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
            aria-label={`${name}: ${PHASES[p].label}, about ${v}% of the peak month. ${note}`}>
            <span className="sbar-track"><span className="sbar-fill" style={{ height: `${v}%`, background: PHASES[p].color }} /></span>
            <span className="sbar-m">{name}</span>
            {i === m && <span className="sbar-now">Now</span>}
          </button>
        ))}
        {hover != null && (
          <div className="season-tip" style={{ left: `${((hover + 0.5) / 12) * 100}%` }}>
            <b>{MONTHS[hover][0]} · {PHASES[MONTHS[hover][2]].label}</b>
            <span>About {MONTHS[hover][1]}% of the busiest month</span>
            <span>{MONTHS[hover][3]}</span>
          </div>
        )}
      </div>
      <div className="season-foot">
        <div className="season-legend">
          {Object.entries(PHASES).map(([k, x]) => <span key={k}><i style={{ background: x.color }} />{x.label}</span>)}
        </div>
        <span className="small muted">Typical yearly pattern for south-west Nigeria, not this hub’s records. Weather can shift it by weeks.</span>
      </div>
      <p className="season-advice"><b>{MONTHS[shown][0] === MONTHS[m][0] ? 'This month' : MONTHS[shown][0]}:</b> {tipFor(role)(MONTHS[shown][2])}</p>
    </section>
  );
}
