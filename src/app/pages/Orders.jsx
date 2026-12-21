import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { q, rpc, supabase, useData, when, BAG_KG, tonnes } from '../lib.js';
import { Btn, Card, Chip, Empty, ErrorBox, Field, GradeChip, Icon, Loading, Page, Progress, Sheet, useToast } from '../ui.jsx';

const PLACES = ['Apapa Port, Lagos', 'Tin Can Island Port, Lagos', 'Lekki Deep Sea Port, Lagos', 'Our warehouse, Ikeja, Lagos', 'Our warehouse, Ibadan'];
const day = (d) => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export default function Orders() {
  const { profile } = useAuth();
  const isClient = profile.role === 'client';
  const toast = useToast();
  const [placing, setPlacing] = useState(false);
  const [declining, setDeclining] = useState(null);
  const [filter, setFilter] = useState(isClient ? 'all' : 'requested');
  const [busy, setBusy] = useState(null);
  const size = useData(() => rpc('hub_settings'), []);
  const BAGS = size.data?.container_bags;
  const list = useData(() => q(supabase.from('orders').select('id, code, grade, containers, container_bags, destination, needed_by, note, status, reason, created_at, decided_at, clients(id, name), boxes:containers(id, code, status)').order('created_at', { ascending: false })), []);
  // what is graded and not yet in a container, per exporter and grade (hub view only)
  const free = useData(() => isClient ? Promise.resolve([]) : q(supabase.from('lots').select('client_id, grade, bags').eq('status', 'graded')), []);
  const freeBags = (cid, g) => (free.data || []).filter((l) => l.client_id === cid && l.grade === g).reduce((s, l) => s + l.bags, 0);

  const rows = (list.data || []).filter((o) => filter === 'all' || o.status === filter || (filter === 'open' && ['requested', 'accepted'].includes(o.status)));

  async function act(tag, fn, msg) {
    setBusy(tag);
    try { await fn(); toast(msg); await list.reload(); } catch (e) { toast(e.message, 'bad'); }
    setBusy(null);
  }

  return (
    <Page title={isClient ? 'My orders' : 'Orders'}
      sub={isClient ? `Ask the hub for cocoa by the container. Each container is ${BAGS ? `${BAGS} bags (about ${tonnes(BAGS * BAG_KG / 1000)})` : '…'}.` : 'Exporters ask for cocoa here. Accepting an order opens its containers for you to fill.'}
      actions={isClient && <Btn icon="plus" onClick={() => setPlacing(true)}>New order</Btn>}>
      <div className="toolbar">
        <div className="filters">
          {(isClient ? [['all', 'All'], ['open', 'Open'], ['delivered', 'Delivered']] : [['requested', 'Waiting for you'], ['accepted', 'Being filled'], ['delivered', 'Delivered'], ['all', 'All']]).map(([k, l]) =>
            <button key={k} className={'pill' + (filter === k ? ' on' : '')} onClick={() => setFilter(k)}>{l}</button>)}
        </div>
      </div>
      {list.loading ? <Loading /> : list.error ? <ErrorBox error={list.error} retry={list.reload} /> : rows.length === 0 ? (
        <Empty icon="cart" title={isClient ? 'No orders here' : 'No orders here'} text={isClient ? 'Place an order and the hub will answer it here.' : 'New orders from exporters show here.'}>
          {isClient && <Btn icon="plus" onClick={() => setPlacing(true)}>New order</Btn>}
        </Empty>
      ) : (
        <div className="cards">
          {rows.map((o) => {
            const done = o.boxes.filter((c) => c.status === 'delivered').length;
            const moving = o.boxes.filter((c) => c.status === 'dispatched').length;
            const fb = !isClient && o.status === 'requested' ? freeBags(o.clients.id, o.grade) : 0;
            return (
              <Card key={o.id} className="order">
                <div className="order-top">
                  <div><b>{o.code}</b>{!isClient && <span className="muted"> · {o.clients?.name}</span>}</div>
                  <Chip status={o.status} />
                </div>
                <div className="order-facts">
                  <span><small>Asked for</small><b>{o.containers} × <GradeChip grade={o.grade} /></b></span>
                  <span><small>Amount</small><b>{o.containers * o.container_bags} bags · {tonnes(o.containers * o.container_bags * BAG_KG / 1000)}</b>{BAGS && o.container_bags !== BAGS && <small className="muted">{o.container_bags} a container (set when ordered)</small>}</span>
                  <span><small>Deliver to</small><b>{o.destination}</b></span>
                  <span><small>Needed by</small><b>{day(o.needed_by)}</b></span>
                </div>
                {o.note && <p className="muted small">“{o.note}”</p>}
                {o.status === 'declined' && <p className="alert bad slim"><Icon name="alert" size={16} /> Declined: {o.reason}</p>}
                {['accepted', 'delivered'].includes(o.status) && (
                  <div className="order-progress">
                    <Progress value={done} max={o.containers} tone={done === o.containers ? 'ok' : ''} />
                    <small className="muted">{done} of {o.containers} delivered{moving ? ` · ${moving} on the road` : ''} · <Link className="link" to="/containers">See containers</Link></small>
                  </div>
                )}
                {!isClient && o.status === 'requested' && (
                  <>
                    <p className={'small ' + (fb >= o.containers * o.container_bags ? 'ok-text' : 'warn-text')}>
                      <Icon name="sack" size={14} /> {o.clients?.name} has {fb} bags of graded {o.grade} at the hub that are not in a container yet ({Math.floor(fb / o.container_bags)} of {o.containers} containers’ worth).
                    </p>
                    <div className="btn-row">
                      <Btn icon="check" busy={busy === 'ok' + o.id} onClick={() => act('ok' + o.id, () => rpc('decide_order', { p_order: o.id, p_accept: true }), `${o.code} accepted. ${o.containers} container(s) opened.`)}>Accept and open {o.containers} container{o.containers > 1 ? 's' : ''}</Btn>
                      <Btn kind="ghost" onClick={() => setDeclining(o)}>Decline</Btn>
                    </div>
                  </>
                )}
                {isClient && o.status === 'requested' && (
                  <div className="btn-row"><Btn kind="ghost" busy={busy === 'x' + o.id} onClick={() => act('x' + o.id, () => rpc('cancel_order', { p_order: o.id }), 'Order cancelled')}>Cancel order</Btn></div>
                )}
                <small className="muted">Placed {when(o.created_at)}{o.decided_at ? ` · answered ${when(o.decided_at)}` : ''}</small>
              </Card>
            );
          })}
        </div>
      )}
      <Sheet open={placing} onClose={() => setPlacing(false)} title="New order">
        <NewOrder bags={BAGS} onDone={() => { setPlacing(false); setFilter('all'); list.reload(); }} toast={toast} />
      </Sheet>
      <Sheet open={!!declining} onClose={() => setDeclining(null)} title={declining ? `Decline ${declining.code}?` : ''} center>
        {declining && <Decline o={declining} onDone={() => { setDeclining(null); list.reload(); }} toast={toast} />}
      </Sheet>
    </Page>
  );
}

function NewOrder({ bags: BAGS = 0, onDone, toast }) {
  const { profile } = useAuth();
  const exporter = (profile.clients?.kind || 'exporter') === 'exporter';
  const GRADES = exporter ? ['Grade I', 'Grade II'] : ['Grade I', 'Grade II', 'Sub-grade'];
  const min = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
  const [f, setF] = useState({ grade: 'Grade I', containers: 1, destination: '', needed_by: '', note: '' });
  const [prefilled, setPrefilled] = useState(false);
  // start from the exporter's last order, so the delivery place is not retyped (and mistyped) each time
  useEffect(() => {
    supabase.from('orders').select('grade, containers, destination').order('created_at', { ascending: false }).limit(1).then(({ data }) => {
      if (data?.[0]) { setF((x) => ({ ...x, grade: GRADES.includes(data[0].grade) ? data[0].grade : 'Grade I', containers: data[0].containers, destination: data[0].destination })); setPrefilled(true); }
    });
  }, []);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function go(e) {
    e.preventDefault(); setErr('');
    setBusy(true);
    try {
      const code = await rpc('place_order', { p_grade: f.grade, p_containers: Number(f.containers), p_destination: f.destination, p_needed_by: f.needed_by || null, p_note: f.note });
      toast(`Order ${code} sent to the hub`); onDone();
    } catch (x) { setErr(x.message); }
    setBusy(false);
  }
  const n = Math.max(0, Number(f.containers) || 0);
  return (
    <form className="stack" onSubmit={go}>
      <Field label="Grade">
        <div className="seg">
          {GRADES.map((g) => <button type="button" key={g} className={f.grade === g ? 'on' : ''} onClick={() => setF({ ...f, grade: g })}>{g}</button>)}
        </div>
        {exporter && <small className="muted">Sub-grade is not an export grade, so exporters order Grade I or Grade II.</small>}
      </Field>
      <Field label="How many containers?" hint={`${n * BAGS} bags (${BAGS} a container) · about ${tonnes(n * BAGS * BAG_KG / 1000)}`}>
        <input type="number" min="1" max="20" value={f.containers} onChange={set('containers')} required />
      </Field>
      <Field label="Deliver to" hint={prefilled ? 'Filled in from your last order. Change it if this one goes elsewhere.' : 'Pick one or type your own address.'}>
        <input list="places" value={f.destination} onChange={set('destination')} placeholder="e.g. Apapa Port, Lagos" required />
        <datalist id="places">{PLACES.map((p) => <option key={p} value={p} />)}</datalist>
      </Field>
      <Field label="Needed by" hint="At least 3 days from today.">
        <input type="date" min={min} value={f.needed_by} onChange={set('needed_by')} required />
      </Field>
      <Field label="Note for the hub (optional)">
        <textarea rows={3} value={f.note} onChange={set('note')} placeholder="Anything the hub should know" />
      </Field>
      <p className="muted small">The hub fills your containers from cocoa delivered by your own farmer groups. You still pay each farmer within 48 hours of grading.</p>
      {err && <ErrorBox error={err} />}
      <Btn busy={busy} className="block big" icon="cart">Send order</Btn>
    </form>
  );
}

function Decline({ o, onDone, toast }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try { await rpc('decide_order', { p_order: o.id, p_accept: false, p_reason: reason }); toast(`${o.code} declined`); onDone(); }
    catch (e) { toast(e.message, 'bad'); }
    setBusy(false);
  }
  return (
    <div className="stack">
      <Field label="Reason" hint={`${o.clients?.name} will see this.`}>
        <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Not enough Grade I from your groups before that date" autoFocus />
      </Field>
      <div className="btn-row end">
        <Btn kind="danger" busy={busy} disabled={!reason.trim()} onClick={go}>Decline order</Btn>
      </div>
    </div>
  );
}
