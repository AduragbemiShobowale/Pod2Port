import React, { useState } from 'react';

import { PHASES, MONTHS, headline, nextChange as next, tipFor } from '../brand/season-data.js';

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
            {i === m && <span className={'sbar-now' + (i >= 10 ? ' end' : i <= 1 ? ' start' : '')}>Now</span>}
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
