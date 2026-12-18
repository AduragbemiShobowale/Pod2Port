import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { q, rpc, supabase, useData, kg, BAG_KG } from '../lib.js';
import { Btn, Card, ErrorBox, Field, Icon, Loading, Page, Steps, useToast } from '../ui.jsx';

export default function Receive() {
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [group, setGroup] = useState(null);
  const [amounts, setAmounts] = useState({});
  const [bags, setBags] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const groups = useData(() => q(supabase.from('farmer_groups').select('id, name, lga, clients(name, status)').order('name')), []);
  const farmers = useData(async () => {
    if (!group) return [];
    return q(supabase.from('farmers').select('id, full_name, phone, status, plots(forest_check)').eq('group_id', group.id).order('full_name'));
  }, [group?.id]);

  const total = useMemo(() => Object.values(amounts).reduce((s, v) => s + (Number(v) || 0), 0), [amounts]);
  const suggested = Math.max(1, Math.round(total / BAG_KG));

  function eligible(f) {
    if (f.status !== 'active') return f.status === 'pending' ? 'Not activated yet' : 'Suspended';
    if (!f.plots?.some((p) => p.forest_check === 'clear')) return 'No cleared plot. No plot data, no receipt.';
    return null;
  }

  async function save() {
    const items = Object.entries(amounts).filter(([, v]) => Number(v) > 0).map(([farmer_id, v]) => ({ farmer_id, kg: Number(v) }));
    setBusy(true);
    try {
      const r = await rpc('receive_lot', { p_group: group.id, p_bags: Number(bags || suggested), p_items: items });
      setResult(r); setStep(3);
      toast(`Lot ${r.code} saved`);
    } catch (e) { toast(e.message, 'bad'); }
    setBusy(false);
  }
  function reset() { setStep(0); setGroup(null); setAmounts({}); setBags(''); setResult(null); }

  return (
    <Page title="Receive cocoa" sub="Three steps: pick the group, weigh each farmer's cocoa, save.">
      <Steps step={step} labels={['Farmer group', 'Weigh', 'Check & save']} />

      {step === 0 && (
        groups.loading ? <Loading /> : groups.error ? <ErrorBox error={groups.error} /> : (
          <div className="choice-grid">
            {groups.data.map((g) => {
              const ok = g.clients?.status === 'approved';
              return (
                <button key={g.id} className="choice" disabled={!ok} onClick={() => { setGroup(g); setAmounts({}); setStep(1); }}>
                  <Icon name="users" size={24} />
                  <b>{g.name}</b>
                  <small>{g.lga} · sells to {g.clients?.name || '—'}</small>
                  {!ok && <small className="bad-text">Exporter not approved yet</small>}
                </button>
              );
            })}
          </div>
        )
      )}

      {step === 1 && (
        <Card>
          <div className="section-head"><h2>{group.name}</h2><button className="link" onClick={() => setStep(0)}>Change group</button></div>
          <p className="muted small">Type the weight for each farmer who brought cocoa today. Leave the rest empty.</p>
          {farmers.loading ? <Loading /> : (
            <div className="weigh">
              {farmers.data.map((f) => {
                const why = eligible(f);
                return (
                  <div key={f.id} className={'weigh-row' + (why ? ' off' : '')}>
                    <span><b>{f.full_name}</b><small>{why || 'Ready'}</small></span>
                    <div className="kg-input">
                      <input type="number" inputMode="decimal" min="0" step="0.5" placeholder="0" disabled={!!why}
                        value={amounts[f.id] || ''} onChange={(e) => setAmounts({ ...amounts, [f.id]: e.target.value })} aria-label={`Kilograms from ${f.full_name}`} />
                      <span>kg</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="sticky-foot">
            <span>Total <b>{kg(total)}</b></span>
            <Btn disabled={total <= 0} onClick={() => { setBags(String(suggested)); setStep(2); }} icon="arrow">Next</Btn>
          </div>
        </Card>
      )}

      {step === 2 && (
        <Card>
          <h2>Check before saving</h2>
          <div className="summary">
            <div><small>Group</small><b>{group.name}</b></div>
            <div><small>Exporter</small><b>{group.clients?.name}</b></div>
            <div><small>Net weight</small><b>{kg(total)}</b></div>
          </div>
          <div className="rows compact">
            {farmers.data.filter((f) => Number(amounts[f.id]) > 0).map((f) => (
              <div key={f.id} className="row"><span className="row-main"><b>{f.full_name}</b></span><span className="row-side"><b>{kg(amounts[f.id])}</b></span></div>
            ))}
          </div>
          <Field label="Number of bags" hint={`A full bag is ${BAG_KG} kg, so about ${suggested} bags.`}>
            <input type="number" min="1" value={bags} onChange={(e) => setBags(e.target.value)} />
          </Field>
          <div className="btn-row">
            <Btn kind="ghost" onClick={() => setStep(1)} icon="back">Back</Btn>
            <Btn busy={busy} onClick={save} icon="check">Save lot</Btn>
          </div>
        </Card>
      )}

      {step === 3 && result && (
        <Card className="done-card">
          <span className="done-ic"><Icon name="check" size={34} /></span>
          <h2>Lot saved</h2>
          <div className="codes">
            <div><small>Lot code</small><b>{result.code}</b></div>
            <div className="hl"><small>Sample code</small><b>{result.sample_code}</b></div>
          </div>
          <p>Split the sample into two bags, marked <b>{result.sample_code} A</b> and <b>{result.sample_code} B</b>, and pass them to two different graders. Do not write the farmer's name on either bag.</p>
          <div className="btn-row center">
            <Btn onClick={reset} icon="plus">Receive another</Btn>
            <Link to="/" className="btn ghost">Done</Link>
          </div>
        </Card>
      )}
    </Page>
  );
}
