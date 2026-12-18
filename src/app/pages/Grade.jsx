import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { rpc, useData, gradeOf, gradeTone, ago } from '../lib.js';
import { useAuth } from '../auth.jsx';
import { Btn, Card, Field, GradeChip, Icon, Loading, Page, useToast } from '../ui.jsx';

const FIELDS = [
  ['moisture', 'Moisture', '%', 'Must be 7.5% or less', 0.1],
  ['fm', 'Foreign matter', '%', 'Stones, husks, dirt: 2% or less', 0.1],
  ['mouldy', 'Mouldy beans', '%', 'Grade I ≤ 3% · above 4% is rejected', 0.5],
  ['slaty', 'Slaty beans', '%', 'Grade I ≤ 3% · Grade II ≤ 8%', 0.5],
  ['defective', 'Insect-damaged, germinated or flat', '%', 'Grade I ≤ 3% · above 6% is rejected', 0.5],
  ['beanCount', 'Bean count', 'per 100 g', 'Above 100 means small beans', 1],
];
const STAGE = {
  first: ['First check', 'Grade your half of the sample. A second grader checks the other half; neither of you sees the other\'s results.'],
  second: ['Second check', 'Another grader has checked the other half. The app compares your results with theirs. You will not see their numbers.'],
  referee: ['Referee check', 'The first two checks did not match. Take a fresh sample from the lot and grade it. Your result decides the grade.'],
};
const TOL = 'Checks match when moisture and foreign matter are within 0.5 points, mouldy, slaty and damaged within 1 point, bean count within 5, and both agree on placenta.';
const EMPTY = { moisture: '', fm: '', mouldy: '', slaty: '', defective: '', beanCount: '', placenta: false };

export default function Grade() {
  const [params] = useSearchParams();
  const toast = useToast();
  const [sample, setSample] = useState(params.get('s') || '');
  const [v, setV] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const { profile } = useAuth();
  const waiting = useData(() => rpc('grading_queue'), []);
  const current = waiting.data?.find((l) => l.sample_code === sample.trim().toUpperCase());

  const filled = FIELDS.slice(0, 5).every(([k]) => v[k] !== '');
  const preview = filled ? gradeOf(v) : null;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await rpc('grade_lot', {
        p_sample: sample.trim().toUpperCase(), p_moisture: Number(v.moisture), p_fm: Number(v.fm), p_mouldy: Number(v.mouldy),
        p_slaty: Number(v.slaty), p_defective: Number(v.defective), p_bean_count: Number(v.beanCount || 0), p_placenta: v.placenta,
      });
      setDone({ ...r, sample: sample.toUpperCase() });
      toast(r.stage === 'first' ? `${r.sample}: first check saved` : r.stage === 'referee' ? `${r.sample}: checks differ, referee needed` : `${r.sample}: ${r.grade}`);
      waiting.reload();
    } catch (err) { toast(err.message, 'bad'); }
    setBusy(false);
  }
  function next() { setDone(null); setV(EMPTY); setSample(''); }

  if (done) {
    const final = done.stage === 'final';
    return (
      <Page title="Grade a sample">
        <Card className="done-card">
          <span className={'done-ic ' + (final ? gradeTone(done.grade) : done.stage === 'referee' ? 'hold' : 'g2')}>
            <Icon name={final ? (done.grade?.startsWith('Grade') || done.grade === 'Sub-grade' ? 'check' : 'alert') : done.stage === 'referee' ? 'alert' : 'check'} size={34} />
          </span>
          <p className="muted">Sample {done.sample}</p>
          {done.stage === 'first' && (<>
            <h2>First check saved</h2>
            <p className="muted">No grade yet. A different grader must check the other half of the sample. The grade is set when the two checks match.</p>
          </>)}
          {done.stage === 'referee' && (<>
            <h2>The two checks do not match</h2>
            <ul className="diff-list">{done.differences.map((d) => <li key={d}>{d}</li>)}</ul>
            <p className="muted">The lot is waiting for a referee: someone who did neither check grades a fresh sample. The farmer is told it is being re-checked. Nobody is paid until it is graded.</p>
          </>)}
          {final && (<>
            <h2 className="big-grade"><GradeChip grade={done.grade} /></h2>
            <p className="muted">{done.decided_by === 'agreement' ? 'Both checks matched. The grade uses the average of the two.' : 'Decided by the referee check.'}</p>
            {done.reason && <p>{done.reason}</p>}
            {['Grade I', 'Grade II', 'Sub-grade'].includes(done.grade)
              ? <p className="muted">The lot goes to the exporter's block, ready for packing. The farmers can now see their grade and what they are owed. The exporter has 48 hours to pay them.</p>
              : done.grade?.startsWith('Hold') ? <p className="muted">The lot is on hold. When the cocoa comes back, it needs two fresh checks.</p>
                : <p className="muted">This lot is rejected and will not be paid for or shipped.</p>}
          </>)}
          <Btn onClick={next} icon="flask">Grade the next sample</Btn>
        </Card>
      </Page>
    );
  }

  return (
    <Page title="Grade a sample" sub="Every sample is checked by two graders, blind. If they disagree, a referee decides.">
      <div className="grade-layout">
        <form onSubmit={submit} className="card stack">
          <Field label="Sample code" hint="Written on the sample bag, like S-48213">
            <input className="code-input" value={sample} onChange={(e) => setSample(e.target.value.toUpperCase())} placeholder="S-00000" required />
          </Field>
          {waiting.data?.length > 0 && (
            <div className="pick">
              <small className="muted">Waiting:</small>
              {waiting.data.map((l) => (
                <button type="button" key={l.sample_code} className={'pill' + (sample === l.sample_code ? ' on' : '')} onClick={() => setSample(l.sample_code)} title={`Received ${ago(l.received_at)}`}>
                  {l.sample_code}{l.stage === 'second' ? ' · 2nd' : l.stage === 'referee' ? ' · referee' : ''}{l.status === 'hold' ? ' ↺' : ''}
                </button>
              ))}
            </div>
          )}
          {current && (
            <div className={'stage-note ' + current.stage}>
              <Icon name={current.stage === 'referee' ? 'alert' : 'flask'} size={18} />
              <div><b>{STAGE[current.stage][0]}</b><br />{STAGE[current.stage][1]}</div>
            </div>
          )}
          <div className="grid2">
            {FIELDS.map(([k, label, unit, hint, step]) => (
              <Field key={k} label={label} hint={hint}>
                <div className="unit-input">
                  <input type="number" inputMode="decimal" min="0" step={step} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} required={k !== 'beanCount'} />
                  <span>{unit}</span>
                </div>
              </Field>
            ))}
          </div>
          <label className="check">
            <input type="checkbox" checked={v.placenta} onChange={(e) => setV({ ...v, placenta: e.target.checked })} />
            <span>Placenta found in the sample</span>
          </label>
          <Btn busy={busy} className="block big" icon="check" disabled={!filled || !sample}>Save my check</Btn>
        </form>

        <aside className={'card preview ' + (preview ? gradeTone(preview.grade) : '')}>
          <small className="muted">Your check says</small>
          {preview ? (
            <>
              <div className="preview-grade">{preview.grade}</div>
              <p>{preview.reason || 'Within limits for this grade.'}</p>
            </>
          ) : <div className="preview-grade dim">Fill in the results</div>}
          <ul className="rules">
            <li><span className="dot g1" />Grade I: mouldy, slaty, defective each ≤ 3%</li>
            <li><span className="dot g2" />Grade II: slaty ≤ 8%</li>
            <li><span className="dot sg" />Sub-grade: slaty above 8%</li>
            <li><span className="dot hold" />Hold: moisture &gt; 7.5% or foreign matter &gt; 2%</li>
            <li><span className="dot bad" />Rejected: mouldy &gt; 4%, defective &gt; 6%, or placenta</li>
          </ul>
          <small className="muted">NEPC Table 1.11</small>
          <small className="muted">{TOL}</small>
        </aside>
      </div>
      {profile?.role === 'hub_manager' && <Agreement />}
    </Page>
  );
}

function Agreement() {
  const a = useData(() => rpc('grader_agreement'), []);
  if (a.loading || a.error || !a.data?.length) return null;
  return (
    <section className="section">
      <div className="section-head"><h2>How often the graders agree</h2><small className="muted">A pair that disagrees often needs retraining or a meter check.</small></div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Graders</th><th>Samples compared</th><th>Disagreed</th><th>Share</th><th>Last</th></tr></thead>
          <tbody>
            {a.data.map((r) => (
              <tr key={r.grader_a + r.grader_b}>
                <td>{r.grader_a} &amp; {r.grader_b}</td><td>{r.compared}</td><td>{r.disagreed}</td>
                <td className={Number(r.disagree_pct) > 10 ? 'warn-text' : ''}>{r.disagree_pct}%</td><td>{ago(r.last_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
