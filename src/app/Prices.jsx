import React, { useState } from 'react';
import { q, rpc, supabase, useData, naira, when } from './lib.js';
import { Btn, Card, Field, Sheet, useToast } from './ui.jsx';

/* A buyer's prices per grade (naira per kg, paid to farmers) and the hub fee (naira per graded tonne, paid to the hub).
   The buyer sets its own prices; the director can set them for anyone and is the only one who sets the hub fee. */
export function PricesCard({ client, canEdit, canFee, onSaved, compact }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const hist = useData(() => q(supabase.from('price_changes').select('*').eq('client_id', client.id).order('changed_at', { ascending: false }).limit(12)), [client.id]);
  return (
    <Card className="prices">
      <div className="prices-head">
        <div><h3>{canFee ? `${client.name}’s prices` : 'Your prices to farmers'}</h3>
          <p className="muted small">Naira per kilogram, by grade. A farmer’s payment = their kg × the price for the lot’s grade.</p></div>
        {canEdit && <Btn kind="ghost" onClick={() => setOpen(true)}>Change prices</Btn>}
      </div>
      <div className="price-grid">
        <div><small>Grade I</small><b>{naira(client.price_grade1)}<i>/kg</i></b></div>
        <div><small>Grade II</small><b>{naira(client.price_grade2)}<i>/kg</i></b></div>
        <div><small>Sub-grade</small><b>{naira(client.price_sub)}<i>/kg</i></b></div>
        <div className="fee"><small>Hub fee</small><b>{naira(client.fee_per_t)}<i>/t graded</i></b></div>
      </div>
      <p className="small muted">A new price applies to cocoa <b>received after</b> the change. Cocoa already at the hub keeps the price it was received at, so nobody’s pay changes after they deliver.</p>
      {!compact && hist.data?.length > 0 && (
        <details className="price-hist">
          <summary>Price history ({hist.data.length})</summary>
          <ol>
            {hist.data.map((h) => (
              <li key={h.id}><b>I {naira(h.price_grade1)} · II {naira(h.price_grade2)} · Sub {naira(h.price_sub)}</b>
                <small className="muted">{h.fee_per_t != null ? `fee ${naira(h.fee_per_t)}/t · ` : ''}{h.changed_by_name || 'System'} · {when(h.changed_at)}{h.note ? ` · “${h.note}”` : ''}</small></li>
            ))}
          </ol>
        </details>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title="Change prices" center>
        {open && <PriceForm client={client} canFee={canFee} onDone={async () => { setOpen(false); toast('Prices saved'); await hist.reload(); onSaved?.(); }} />}
      </Sheet>
    </Card>
  );
}

function PriceForm({ client, canFee, onDone }) {
  const [f, setF] = useState({ g1: client.price_grade1, g2: client.price_grade2, sub: client.price_sub, fee: client.fee_per_t, note: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value.replace(/[^\d.]/g, '') });
  async function save(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      await rpc('set_prices', { p_client: client.id, p_g1: Number(f.g1), p_g2: Number(f.g2), p_sub: Number(f.sub), p_fee: canFee ? Number(f.fee) : null, p_note: f.note });
      await onDone();
    } catch (x) { setErr(x.message); }
    setBusy(false);
  }
  return (
    <form className="stack" onSubmit={save}>
      <p className="muted small">The farmers in {client.name}’s groups see these prices before they deliver. Changes are logged with your name.</p>
      <div className="price-inputs">
        <Field label="Grade I (₦/kg)"><input inputMode="decimal" value={f.g1} onChange={set('g1')} /></Field>
        <Field label="Grade II (₦/kg)"><input inputMode="decimal" value={f.g2} onChange={set('g2')} /></Field>
        <Field label="Sub-grade (₦/kg)"><input inputMode="decimal" value={f.sub} onChange={set('sub')} /></Field>
      </div>
      {canFee && <Field label="Hub fee (₦ per graded tonne)" hint="What this buyer pays the hub for receiving, grading, tracing and shipping."><input inputMode="decimal" value={f.fee} onChange={set('fee')} /></Field>}
      <Field label="Note (optional)" hint="e.g. New season contract, market price fell"><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={160} /></Field>
      {err && <p className="bad-text small">{err}</p>}
      <div className="btn-row end"><Btn busy={busy}>Save prices</Btn></div>
    </form>
  );
}

/* the sum on a payment: kg × price */
export const payMath = (p) => (Number(p.kg) > 0 ? `${Number(p.kg).toLocaleString('en-NG')} kg × ${naira(Number(p.amount) / Number(p.kg))}/kg` : '');
