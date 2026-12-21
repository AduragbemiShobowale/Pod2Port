import React, { useState } from 'react';
import { useAuth } from '../auth.jsx';
import { q, rpc, supabase, useData, kg, naira, when, BUYER_WORDS } from '../lib.js';
import { Btn, Empty, ErrorBox, Field, GradeChip, Icon, Loading, Page, Sheet, useToast } from '../ui.jsx';

/* Sub-grade is not an export grade. An exporter sells such lots on to a processor or buying agent;
   the hub records the deal, the buyer pays the exporter directly. */

const STATUS = { offered: ['Waiting for answer', 'warn'], accepted: ['Sold', 'ok'], declined: ['Declined', 'bad'], withdrawn: ['Withdrawn', ''], expired: ['Expired', ''] };
/* offers stay open 72 hours */
const left = (t) => { const h = (new Date(t) - Date.now()) / 36e5; return h <= 0 ? 'expiring now' : h < 1 ? `${Math.max(1, Math.round(h * 60))} min left` : `${Math.floor(h)} h left`; };
const xfers = () => rpc('lot_offers');

export default function Subgrade() {
  const { profile } = useAuth();
  const kind = profile.role === 'client' ? profile.clients?.kind || 'exporter' : null;
  return (
    <Page title="Sub-grade sales"
      sub={kind === 'exporter'
        ? 'Sub-grade is not an export grade, so it cannot go in your containers. Offer these lots to a processor or licensed buying agent. They pay you directly; you still pay your farmers as usual.'
        : kind ? 'Exporters offer you Sub-grade lots they cannot ship. Accept one within 72 hours and it becomes yours to pack into a Sub-grade container. You pay the exporter directly.'
          : 'Sub-grade lots exporters cannot ship, and who they were sold on to. The hub records each sale but does not hold the money.'}>
      {kind === 'exporter' ? <Seller /> : kind ? <Buyer /> : <Hub />}
    </Page>
  );
}

function Seller() {
  const { profile } = useAuth();
  const toast = useToast();
  // filter on owner: an exporter can still read lots it has sold on
  const lots = useData(() => q(supabase.from('lots').select('id, code, bags, net_kg, received_at, due_out_at, farmer_groups(name)').eq('client_id', profile.client_id).eq('status', 'graded').eq('grade', 'Sub-grade').order('received_at')), []);
  const list = useData(xfers, []);
  const [offering, setOffering] = useState(null);
  const [busy, setBusy] = useState(null);
  if (lots.loading || list.loading) return <Loading />;
  if (lots.error || list.error) return <ErrorBox error={lots.error || list.error} retry={() => { lots.reload(); list.reload(); }} />;
  const open = list.data.filter((x) => x.status === 'offered');
  const onOffer = new Set(open.map((x) => x.lot_id));
  const free = lots.data.filter((l) => !onOffer.has(l.id));
  async function withdraw(x) {
    setBusy(x.id);
    try { await rpc('withdraw_offer', { p_transfer: x.id }); toast(`Offer for ${x.lot_code} withdrawn`); await list.reload(); } catch (e) { toast(e.message, 'bad'); }
    setBusy(null);
  }
  return (
    <>
      <section className="section">
        <div className="section-head"><h2>Not yet offered <small className="muted">· {free.length}</small></h2></div>
        {free.length === 0 ? <p className="muted">No Sub-grade lots waiting. Good.</p> : (
          <div className="rows">
            {free.map((l) => (
              <div className="row" key={l.id}>
                <span className="row-main"><b>{l.code} <GradeChip grade="Sub-grade" /></b><small>{l.farmer_groups?.name} · {l.bags} bags · {kg(l.net_kg)}{l.due_out_at && new Date(l.due_out_at) < new Date() ? ' · past its free storage days' : ''}</small></span>
                <span className="row-side"><Btn kind="ghost" icon="arrow" onClick={() => setOffering(l)}>Offer to a buyer</Btn></span>
              </div>
            ))}
          </div>
        )}
      </section>
      <section className="section">
        <div className="section-head"><h2>Offers</h2></div>
        <Offers rows={list.data} side="seller" act={(x) => x.status === 'offered' && <Btn kind="ghost" busy={busy === x.id} onClick={() => withdraw(x)}>Withdraw</Btn>} />
      </section>
      <Sheet open={!!offering} onClose={() => setOffering(null)} title={offering ? `Offer ${offering.code}` : ''}>
        {offering && <OfferForm lot={offering} toast={toast} onDone={() => { setOffering(null); lots.reload(); list.reload(); }} />}
      </Sheet>
    </>
  );
}

function OfferForm({ lot, toast, onDone }) {
  const buyers = useData(() => rpc('subgrade_buyers'), []);
  const [f, setF] = useState({ to: '', price: '', note: '' });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const amount = Number(f.price || 0) * Number(lot.net_kg || 0);
  async function go(e) {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await rpc('offer_lot', { p_lot: lot.id, p_to: f.to, p_price: Number(f.price), p_note: f.note }); toast(`${lot.code} offered`); onDone(); }
    catch (x) { setErr(x.message); }
    setBusy(false);
  }
  if (buyers.loading) return <Loading />;
  if (buyers.error) return <ErrorBox error={buyers.error} />;
  return (
    <form className="stack" onSubmit={go}>
      <p className="muted small">{lot.bags} bags · {kg(lot.net_kg)} from {lot.farmer_groups?.name}. Agree the price with the buyer first; this records the offer so they can accept it here. They have 72 hours to answer, then it expires and you can offer the lot again.</p>
      <Field label="Buyer">
        <select value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} required>
          <option value="">Choose a processor or buying agent</option>
          {buyers.data.map((b) => <option key={b.id} value={b.id}>{b.name} · {BUYER_WORDS[b.kind]}</option>)}
        </select>
      </Field>
      <Field label="Price per kg (₦)" hint={f.price ? `${naira(amount)} for ${kg(lot.net_kg)}` : 'What the buyer pays you'}>
        <input type="number" min="1" step="any" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} required />
      </Field>
      <Field label="Note (optional)"><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="e.g. pay within 7 days" /></Field>
      {err && <p className="alert bad slim"><Icon name="alert" size={16} /> {err}</p>}
      <Btn busy={busy} icon="arrow" disabled={!f.to || !f.price}>Send offer</Btn>
    </form>
  );
}

function Buyer() {
  const toast = useToast();
  const list = useData(xfers, []);
  const [declining, setDeclining] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(null);
  async function answer(x, accept, why) {
    setBusy(x.id);
    try {
      await rpc('answer_offer', { p_transfer: x.id, p_accept: accept, p_reason: why || null });
      toast(accept ? `${x.lot_code} is now yours. Pay ${x.seller} ${naira(x.amount)}.` : 'Offer declined');
      setDeclining(null); setReason(''); await list.reload();
    } catch (e) { toast(e.message, 'bad'); }
    setBusy(null);
  }
  if (list.loading) return <Loading />;
  if (list.error) return <ErrorBox error={list.error} retry={list.reload} />;
  return (
    <>
      <Offers rows={list.data} side="buyer" act={(x) => x.status === 'offered' && (
        <span className="btn-row">
          <Btn icon="check" className="small" busy={busy === x.id} onClick={() => answer(x, true)}>Accept</Btn>
          <Btn kind="ghost" className="small" onClick={() => setDeclining(x)}>Decline</Btn>
        </span>
      )} />
      <Sheet open={!!declining} onClose={() => setDeclining(null)} title={declining ? `Decline ${declining.lot_code}?` : ''} center>
        <div className="stack">
          <Field label="Reason (optional)"><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. price too high" /></Field>
          <Btn kind="danger" busy={busy === declining?.id} onClick={() => answer(declining, false, reason)}>Decline offer</Btn>
        </div>
      </Sheet>
    </>
  );
}

function Hub() {
  const list = useData(xfers, []);
  const o = useData(() => rpc('overview'), []);
  if (list.loading) return <Loading />;
  if (list.error) return <ErrorBox error={list.error} retry={list.reload} />;
  return (
    <>
      {o.data?.subgrade_unsold > 0 && (
        <p className="alert warn"><Icon name="sack" /> <span><b>{o.data.subgrade_unsold} Sub-grade lot{o.data.subgrade_unsold > 1 ? 's' : ''} held for exporters and not offered to anyone.</b> They cannot ship in an export container. Remind the exporter, or they will run past their storage days.</span></p>
      )}
      <Offers rows={list.data} side="hub" />
    </>
  );
}

function Offers({ rows, side, act = () => null }) {
  if (!rows.length) return <Empty icon="sack" title="No offers yet" text={side === 'buyer' ? 'Offers from exporters show here.' : 'Offers show here once an exporter makes one.'} />;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead><tr><th>Lot</th>{side !== 'seller' && <th>From</th>}{side !== 'buyer' && <th>To</th>}<th className="num">Weight</th><th className="num">₦/kg</th><th className="num">Amount</th><th>Status</th><th>When</th>{side !== 'hub' && <th />}</tr></thead>
        <tbody>
          {rows.map((x) => {
            const [word, tone] = STATUS[x.status];
            return (
              <tr key={x.id}>
                <td><b>{x.lot_code}</b><small className="muted"> · {x.group_name} · {x.bags} bags</small>{x.note && <><br /><small className="muted">“{x.note}”</small></>}</td>
                {side !== 'seller' && <td>{x.seller}</td>}
                {side !== 'buyer' && <td>{x.buyer}</td>}
                <td className="num">{kg(x.kg)}</td>
                <td className="num">{naira(x.price_per_kg)}</td>
                <td className="num"><b>{naira(x.amount)}</b></td>
                <td><span className={'chip ' + tone}>{word}</span>{x.status === 'offered' && <><br /><small className="muted">{left(x.expires_at)}</small></>}{x.reason && <><br /><small className="muted">{x.reason}</small></>}</td>
                <td className="muted">{when(x.answered_at || x.offered_at)}</td>
                {side !== 'hub' && <td>{act(x)}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
