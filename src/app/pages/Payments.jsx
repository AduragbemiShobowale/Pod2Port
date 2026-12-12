import React, { useState } from 'react';
import { useAuth } from '../auth.jsx';
import { q, rpc, supabase, useData, naira, kg, when, dueLabel } from '../lib.js';
import { PricesCard, payMath } from '../Prices.jsx';
import { Btn, Chip, Empty, ErrorBox, Field, Icon, Loading, Page, Sheet, Stat, useToast } from '../ui.jsx';

export default function Payments() {
  const { profile } = useAuth();
  return profile.role === 'farmer' ? <FarmerPayments farmerId={profile.farmer_id} /> : <ClientPayments />;
}

function ClientPayments() {
  const toast = useToast();
  const { profile } = useAuth();
  const me = useData(() => q(supabase.from('clients').select('id, name, price_grade1, price_grade2, price_sub, fee_per_t').eq('id', profile.client_id).single()), []);
  const o = useData(() => rpc('overview'), []);
  const [tab, setTab] = useState('due');
  const [paying, setPaying] = useState(null);
  const [ref, setRef] = useState('');
  const [busy, setBusy] = useState(false);
  const p = useData(() => q(supabase.from('farmer_payments').select('id, amount, kg, due_at, status, transfer_ref, paid_at, lots(code, grade), farmers(full_name, bank_name, account_no, account_name)').order('due_at')), []);
  const all = p.data || [];
  const shown = all.filter((x) => (tab === 'due' ? x.status === 'due' : tab === 'disputed' ? x.status === 'disputed' : ['paid', 'confirmed'].includes(x.status)));
  const dueTotal = all.filter((x) => x.status === 'due').reduce((s, x) => s + Number(x.amount), 0);
  const late = all.filter((x) => x.status === 'due' && new Date(x.due_at) < new Date()).length;

  async function save() {
    setBusy(true);
    try { await rpc('record_payment', { p_payment: paying.id, p_ref: ref.trim() }); toast(`Recorded. ${paying.farmers.full_name.split(' ')[0]} will be asked to confirm.`); setPaying(null); setRef(''); p.reload(); }
    catch (e) { toast(e.message, 'bad'); }
    setBusy(false);
  }

  return (
    <Page title="Pay farmers" sub="Pay each farmer directly, within 48 hours of grading. Then record the transfer here so the farmer can confirm it.">
      {me.data && <PricesCard client={me.data} canEdit onSaved={me.reload} />}
      <div className="stats">
        <Stat icon="money" label="Still to pay" value={naira(dueTotal)} tone={dueTotal ? 'warn' : 'ok'} />
        <Stat icon="alert" label="Late payments" value={late} tone={late ? 'bad' : 'ok'} />
        <Stat icon="check" label="Confirmed by farmers" value={all.filter((x) => x.status === 'confirmed').length} tone="ok" />
        <Stat icon="bank" label={`Hub fees so far (${o.data ? Number(o.data.graded_t).toFixed(1) : '…'} t graded)`} value={o.data ? naira(o.data.fees_ngn) : '…'} />
      </div>
      {late > 0 && <div className="alert bad"><Icon name="alert" /><div><b>Late payments hold your containers.</b><span>A container cannot be sealed while a farmer has waited more than 72 hours.</span></div></div>}
      <div className="seg wide-seg">
        <button className={tab === 'due' ? 'on' : ''} onClick={() => setTab('due')}>To pay ({all.filter((x) => x.status === 'due').length})</button>
        <button className={tab === 'done' ? 'on' : ''} onClick={() => setTab('done')}>Paid</button>
        <button className={tab === 'disputed' ? 'on' : ''} onClick={() => setTab('disputed')}>Disputed ({all.filter((x) => x.status === 'disputed').length})</button>
      </div>
      {p.loading ? <Loading /> : p.error ? <ErrorBox error={p.error} /> : shown.length === 0 ? <Empty icon="check" title={tab === 'due' ? 'Nothing to pay' : 'Nothing here'} /> : (
        <div className="pay-list">
          {shown.map((x) => {
            const d = dueLabel(x.due_at);
            return (
              <div key={x.id} className="pay">
                <div className="pay-main">
                  <b>{x.farmers?.full_name}</b>
                  <small>{x.lots?.code} · {x.lots?.grade} · {kg(x.kg)}</small>
                  <small className="pay-math">{payMath(x)} = {naira(x.amount)}</small>
                  <small className="bank">{x.farmers?.account_no ? <><Icon name="bank" size={14} /> {x.farmers.bank_name} · {x.farmers.account_no} · {x.farmers.account_name}</> : <span className="warn-text">No bank account yet. Ask the hub to help the farmer add it.</span>}</small>
                </div>
                <div className="pay-side">
                  <b className="amount">{naira(x.amount)}</b>
                  {x.status === 'due' ? <span className={'chip ' + d.tone}>{d.text}</span> : <Chip status={x.status} />}
                  {x.status === 'due' && <Btn icon="check" onClick={() => setPaying(x)} disabled={!x.farmers?.account_no}>I have paid</Btn>}
                  {x.transfer_ref && <small className="muted">Ref {x.transfer_ref} · {when(x.paid_at)}</small>}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <Sheet open={!!paying} onClose={() => setPaying(null)} title="Record a payment">
        {paying && (
          <div className="stack">
            <div className="summary">
              <div><small>Farmer</small><b>{paying.farmers.full_name}</b></div>
              <div><small>Amount</small><b>{naira(paying.amount)}</b></div>
              <div><small>Account</small><b>{paying.farmers.bank_name} · {paying.farmers.account_no}</b></div>
            </div>
            <Field label="Bank transfer reference" hint="From your bank's receipt. The farmer will see it."><input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="e.g. 000013241212" /></Field>
            <Btn busy={busy} disabled={ref.trim().length < 4} onClick={save} className="block big" icon="check">Save payment</Btn>
          </div>
        )}
      </Sheet>
    </Page>
  );
}

function FarmerPayments({ farmerId }) {
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const p = useData(() => q(supabase.from('farmer_payments').select('id, amount, kg, due_at, status, transfer_ref, paid_at, lots(code, grade, received_at), clients(name)').eq('farmer_id', farmerId).order('due_at', { ascending: false })), []);
  async function confirm(x, yes) {
    setBusy(x.id + yes);
    try { await rpc('confirm_payment', { p_payment: x.id, p_received: yes }); toast(yes ? 'Thank you. Confirmed.' : 'We have told the hub.', yes ? 'ok' : 'bad'); p.reload(); } catch (e) { toast(e.message, 'bad'); }
    setBusy(null);
  }
  return (
    <Page title="My money" sub="Every payment for your cocoa, and whether it has reached you.">
      {p.loading ? <Loading /> : p.error ? <ErrorBox error={p.error} /> : p.data.length === 0 ? <Empty icon="money" title="No payments yet" text="When your cocoa is graded, what you are owed shows here." /> : (
        <div className="pay-list">
          {p.data.map((x) => {
            const d = dueLabel(x.due_at);
            return (
              <div key={x.id} className="pay">
                <div className="pay-main"><b>{naira(x.amount)}</b><small>{x.clients?.name} · lot {x.lots?.code} · {x.lots?.grade} · {kg(x.kg)}</small>
                  <small className="pay-math">{payMath(x)}</small>
                  {x.status === 'due' && <small>Due by {when(x.due_at)}</small>}
                  {x.transfer_ref && <small>Transfer ref {x.transfer_ref}</small>}
                </div>
                <div className="pay-side">
                  {x.status === 'due' ? <span className={'chip ' + d.tone}>{d.tone === 'bad' ? d.text : 'Coming: ' + d.text}</span> : <Chip status={x.status}>{{ paid: 'Exporter says paid', confirmed: 'You confirmed', disputed: 'You said not received' }[x.status]}</Chip>}
                  {x.status === 'paid' && (
                    <div className="btn-row">
                      <Btn icon="check" busy={busy === x.id + true} onClick={() => confirm(x, true)}>I got it</Btn>
                      <Btn kind="ghost" busy={busy === x.id + false} onClick={() => confirm(x, false)}>Not yet</Btn>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Page>
  );
}
