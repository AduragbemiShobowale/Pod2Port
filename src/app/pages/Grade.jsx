import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { q, rpc, supabase, useData, gradeOf, gradeTone, ago } from '../lib.js';
import { Btn, Card, Field, GradeChip, Icon, Loading, Page, useToast } from '../ui.jsx';

const FIELDS = [
  ['moisture', 'Moisture', '%', 'Must be 7.5% or less', 0.1],
  ['fm', 'Foreign matter', '%', 'Stones, husks, dirt: 2% or less', 0.1],
  ['mouldy', 'Mouldy beans', '%', 'Grade I ≤ 3% · above 4% is rejected', 0.5],
  ['slaty', 'Slaty beans', '%', 'Grade I ≤ 3% · Grade II ≤ 8%', 0.5],
  ['defective', 'Insect-damaged, germinated or flat', '%', 'Grade I ≤ 3% · above 6% is rejected', 0.5],
  ['beanCount', 'Bean count', 'per 100 g', 'Above 100 means small beans', 1],
];
const EMPTY = { moisture: '', fm: '', mouldy: '', slaty: '', defective: '', beanCount: '', placenta: false };

export default function Grade() {
  const [params] = useSearchParams();
  const toast = useToast();
  const [sample, setSample] = useState(params.get('s') || '');
  const [v, setV] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const waiting = useData(() => q(supabase.from('lots').select('id, sample_code, status, received_at').in('status', ['received', 'hold']).order('received_at')), []);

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
      toast(`${sample.toUpperCase()}: ${r.grade}`);
      waiting.reload();
    } catch (err) { toast(err.message, 'bad'); }
    setBusy(false);
  }
  function next() { setDone(null); setV(EMPTY); setSample(''); }

  if (done) {
    return (
      <Page title="Grade a sample">
        <Card className="done-card">
          <span className={'done-ic ' + gradeTone(done.grade)}><Icon name={done.grade?.startsWith('Grade') || done.grade === 'Sub-grade' ? 'check' : 'alert'} size={34} /></span>
          <p className="muted">Sample {done.sample}</p>
          <h2 className="big-grade"><GradeChip grade={done.grade} /></h2>
          {done.reason && <p>{done.reason}</p>}
          {['Grade I', 'Grade II', 'Sub-grade'].includes(done.grade)
            ? <p className="muted">The farmers can now see their grade and what they are owed. The exporter has 48 hours to pay them.</p>
            : done.grade?.startsWith('Hold') ? <p className="muted">The lot is on hold. When the cocoa comes back, grade the same sample code again.</p>
              : <p className="muted">This lot is rejected and will not be paid for or shipped.</p>}
          <Btn onClick={next} icon="flask">Grade the next sample</Btn>
        </Card>
      </Page>
    );
  }

  return (
    <Page title="Grade a sample" sub="You only see the sample code, never the farmer. The grade is worked out for you.">
      <div className="grade-layout">
        <form onSubmit={submit} className="card stack">
          <Field label="Sample code" hint="Written on the sample bag, like S-48213">
            <input className="code-input" value={sample} onChange={(e) => setSample(e.target.value.toUpperCase())} placeholder="S-00000" required />
          </Field>
          {waiting.data?.length > 0 && (
            <div className="pick">
              <small className="muted">Waiting:</small>
              {waiting.data.map((l) => (
                <button type="button" key={l.id} className={'pill' + (sample === l.sample_code ? ' on' : '')} onClick={() => setSample(l.sample_code)} title={`Received ${ago(l.received_at)}`}>
                  {l.sample_code}{l.status === 'hold' ? ' ↺' : ''}
                </button>
              ))}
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
          <Btn busy={busy} className="block big" icon="check" disabled={!filled || !sample}>Save grade</Btn>
        </form>

        <aside className={'card preview ' + (preview ? gradeTone(preview.grade) : '')}>
          <small className="muted">This sample will be</small>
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
        </aside>
      </div>
    </Page>
  );
}
