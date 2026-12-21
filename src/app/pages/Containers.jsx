import React, { useState } from 'react';
import { BUYER_WORDS, prettyPhone, POSITIONS } from '../lib.js';
import { useAuth } from '../auth.jsx';
import { q, rpc, supabase, useData, kg, when, BAG_KG, tonnes } from '../lib.js';
import { Btn, Card, Chip, Empty, ErrorBox, Field, GradeChip, Icon, Loading, Page, Progress, Sheet, useToast } from '../ui.jsx';


export default function Containers() {
  const { profile } = useAuth();
  const canEdit = profile.role === 'hub_manager';
  const role = profile.role;
  const toast = useToast();
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  const list = useData(() => q(supabase.from('containers').select('id, code, grade, status, fpis, naqs, fpis_cert, fpis_inspector, fpis_date, naqs_cert, naqs_inspector, naqs_date, seal_no, sealed_at, dispatched_at, delivered_at, destination, waybill, code_attempts, received_name, received_position, created_at, capacity_bags, clients(id, name, kind), orders(code, needed_by, containers), container_lots(lots(bags, net_kg))').order('created_at', { ascending: false })), []);
  const open = list.data?.find((c) => c.id === openId);

  return (
    <Page title="Containers" sub="A container is sealed only when it holds exactly its set number of bags and every farmer is paid, and export containers also need FPIS and NAQS certificates. Then a driver takes it to the buyer."
      actions={canEdit && <Btn icon="plus" onClick={() => setCreating(true)}>Open a container</Btn>}>
      {['director', 'hub_manager'].includes(role) && <ContainerSize canChange={role === 'director'} toast={toast} />}
      {list.loading ? <Loading /> : list.error ? <ErrorBox error={list.error} retry={list.reload} /> : list.data.length === 0 ? <Empty icon="box" title="No containers yet" /> : (
        <div className="cont-grid">
          {list.data.map((c) => {
            const bags = c.container_lots.reduce((s, x) => s + (x.lots?.bags || 0), 0);
            const FULL = c.capacity_bags;
            return (
              <button key={c.id} className="cont-card" onClick={() => setOpenId(c.id)}>
                <div className="cont-top"><b>{c.code}</b><Chip status={c.status} /></div>
                <small className="muted">{c.clients?.name} · <GradeChip grade={c.grade} />{c.orders?.code ? ` · ${c.orders.code}` : ''}</small>
                {c.destination && <small className="muted"><Icon name="pin" size={13} /> {c.destination}</small>}
                <div className="cont-bags"><b>{bags}</b><span>/ {FULL} bags</span></div>
                <Progress value={bags} max={FULL} tone={bags === FULL ? 'ok' : ''} />
                <div className="checks">
                  {(c.clients?.kind || 'exporter') === 'exporter' ? (<>
                    <span className={c.fpis ? 'on' : ''}><Icon name={c.fpis ? 'check' : 'clock'} size={14} /> FPIS</span>
                    <span className={c.naqs ? 'on' : ''}><Icon name={c.naqs ? 'check' : 'clock'} size={14} /> NAQS</span>
                  </>) : <span className="on">Local · no export checks</span>}
                  {c.seal_no && <span className="on"><Icon name="seal" size={14} /> {c.seal_no}</span>}
                  {c.waybill && <span className={c.status === 'delivered' ? 'on' : ''}><Icon name="truck" size={14} /> {c.waybill}</span>}
                </div>
              </button>
            );
          })}
        </div>
      )}
      <Sheet open={!!open} onClose={() => setOpenId(null)} title={open ? `Container ${open.code}` : ''} wide>
        {open && <ContainerDetail key={open.id} c={open} canEdit={canEdit} role={role} onChange={list.reload} onRemoved={() => { setOpenId(null); list.reload(); }} toast={toast} />}
      </Sheet>
      <Sheet open={creating} onClose={() => setCreating(false)} title="Open a container for an order">
        <NewContainer onDone={(id) => { setCreating(false); list.reload().then(() => setOpenId(id)); }} toast={toast} />
      </Sheet>
    </Page>
  );
}

function ContainerSize({ canChange, toast }) {
  const s = useData(() => rpc('hub_settings'), []);
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState({ bags: '', note: '' });
  const [busy, setBusy] = useState(false);
  if (s.loading || s.error) return null;
  const n = s.data.container_bags;
  async function save(e) {
    e.preventDefault(); setBusy(true);
    try {
      await rpc('set_container_bags', { p_bags: Number(f.bags), p_note: f.note });
      toast(`Bags per container is now ${f.bags}. New orders use it.`); setEditing(false); await s.reload();
    } catch (x) { toast(x.message, 'bad'); }
    setBusy(false);
  }
  return (
    <Card className="soft size-card">
      <div className="size-top">
        <div><small className="muted">Bags per container</small><b>{n} bags</b><small className="muted"> · about {tonnes(n * BAG_KG / 1000)} at {BAG_KG} kg a bag</small></div>
        {canChange && !editing && <Btn kind="ghost" className="small" onClick={() => { setF({ bags: String(n), note: '' }); setEditing(true); }}>Change</Btn>}
      </div>
      <small className="muted">Each order keeps the size it was placed with, and each container keeps the size it was opened with. A change only affects orders placed after it.{s.data.updated_by_name ? ` Last changed by ${s.data.updated_by_name}, ${when(s.data.updated_at)}.` : ''}</small>
      {editing && (
        <form className="inline-form" onSubmit={save}>
          <input type="number" min="20" max="600" value={f.bags} onChange={(e) => setF({ ...f, bags: e.target.value })} aria-label="Bags per container" required />
          <input placeholder="Why (optional), e.g. new shipping line" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} aria-label="Reason" />
          <Btn busy={busy} disabled={!f.bags || Number(f.bags) === n}>Save</Btn>
          <Btn kind="ghost" type="button" onClick={() => setEditing(false)}>Cancel</Btn>
        </form>
      )}
    </Card>
  );
}

function NewContainer({ onDone, toast }) {
  const orders = useData(() => q(supabase.from('orders').select('id, code, grade, containers, destination, needed_by, clients(name), boxes:containers(id)').eq('status', 'accepted').order('needed_by')), []);
  const [busy, setBusy] = useState(null);
  async function go(o) {
    setBusy(o.id);
    try { const id = await rpc('open_container_for_order', { p_order: o.id }); toast('Container opened'); onDone(id); }
    catch (e) { toast(e.message, 'bad'); }
    setBusy(null);
  }
  if (orders.loading) return <Loading />;
  const open = (orders.data || []).filter((o) => o.boxes.length < o.containers);
  return (
    <div className="stack">
      <p className="muted small">Every container belongs to an exporter's order, so the exporter, grade and delivery place are filled in for you. Accepting an order opens all its containers already; use this only if one was removed by mistake.</p>
      {open.length === 0 ? <Empty icon="cart" title="No order is short of containers" text="Accept an order on the Orders page and its containers open automatically." /> : (
        <div className="rows compact">
          {open.map((o) => (
            <div className="row" key={o.id}>
              <span className="row-main"><b>{o.code} · {o.clients?.name}</b><small>{o.grade} · to {o.destination} · needed by {o.needed_by} · {o.boxes.length} of {o.containers} open</small></span>
              <span className="row-side"><Btn kind="ghost" icon="plus" busy={busy === o.id} onClick={() => go(o)}>Open one</Btn></span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ContainerDetail({ c, canEdit, role, onChange, onRemoved, toast }) {
  const [busy, setBusy] = useState(null);
  const [seal, setSeal] = useState('');
  const [askRemove, setAskRemove] = useState(false);
  const d = useData(() => Promise.all([
    q(supabase.from('container_lots').select('lot_id, lots(id, code, bags, net_kg, grade, farmer_groups(name))').eq('container_id', c.id)),
    canEdit && c.status === 'building'
      ? q(supabase.from('lots').select('id, code, bags, net_kg, farmer_groups(name)').eq('status', 'graded').eq('client_id', c.clients.id).eq('grade', c.grade).order('code'))
      : Promise.resolve([]),
  ]), [c.id]); // refreshed in place after each action (see act), never wiped

  async function act(tag, fn, okMsg) {
    setBusy(tag);
    try { await fn(); toast(okMsg); await onChange(); d.reload(); }
    catch (e) { toast(e.message, 'bad'); }
    setBusy(null);
  }
  if (d.loading) return <Loading />;
  if (d.error) return <ErrorBox error={d.error} />;
  const [inside, eligible] = d.data;
  const bags = inside.reduce((s, x) => s + (x.lots?.bags || 0), 0);
  const FULL = c.capacity_bags;
  const left = FULL - bags;
  const exportBox = (c.clients?.kind || 'exporter') === 'exporter';
  const steps = [
    { done: bags === FULL, label: `Fill to ${FULL} bags`, detail: `${bags} of ${FULL}` },
    ...(!exportBox ? [] : [{ done: c.fpis, label: 'FPIS quality certificate', detail: c.fpis ? `${c.fpis_cert} · ${c.fpis_inspector} · ${c.fpis_date}` : 'Issued by the FPIS inspector' },
    { done: c.naqs, label: 'NAQS phytosanitary certificate', detail: c.naqs ? `${c.naqs_cert} · ${c.naqs_inspector} · ${c.naqs_date}` : 'Issued by the NAQS inspector' }]),
    { done: c.status !== 'building', label: 'Sealed', detail: c.seal_no ? `Seal ${c.seal_no} · ${when(c.sealed_at)}` : '' },
    { done: ['dispatched', 'delivered'].includes(c.status), label: 'Left the hub with a driver', detail: c.dispatched_at ? `${c.waybill} · ${when(c.dispatched_at)}` : '' },
    { done: c.status === 'delivered', label: `Delivered${c.destination ? ' to ' + c.destination : ''}`, detail: c.delivered_at ? `${when(c.delivered_at)}${c.received_name ? ` · received by ${c.received_name} (${c.received_position})` : ''}` : '' },
  ];

  return (
    <div className="stack">
      <div className="summary">
        <div><small>{BUYER_WORDS[c.clients?.kind] || 'Buyer'}</small><b>{c.clients?.name}</b></div>
        <div><small>Grade</small><b><GradeChip grade={c.grade} /></b></div>
        <div><small>Status</small><b><Chip status={c.status} /></b></div>
        {c.orders?.code && <div><small>Order</small><b>{c.orders.code}</b></div>}
        {c.destination && <div><small>Deliver to</small><b>{c.destination}</b></div>}
        {c.orders?.needed_by && <div><small>Needed by</small><b>{c.orders.needed_by}</b></div>}
      </div>
      <ol className="checklist">
        {steps.map((s) => <li key={s.label} className={s.done ? 'done' : ''}><span>{s.done ? <Icon name="check" size={14} /> : ''}</span><div><b>{s.label}</b>{s.detail && <small>{s.detail}</small>}</div></li>)}
      </ol>

      <h3>Inside ({inside.length} lots · {bags} bags)</h3>
      <div className="rows compact">
        {inside.map((x) => (
          <div className="row" key={x.lot_id}>
            <span className="row-main"><b>{x.lots.code}</b><small>{x.lots.farmer_groups?.name} · {kg(x.lots.net_kg)}</small></span>
            <span className="row-side"><b>{x.lots.bags} bags</b>
              {canEdit && c.status === 'building' && <button className="link bad-text" disabled={!!busy} onClick={() => act('rm' + x.lot_id, () => rpc('remove_lot_from_container', { p_container: c.id, p_lot: x.lot_id }), 'Lot taken out')}>Remove</button>}
            </span>
          </div>
        ))}
        {inside.length === 0 && <p className="muted">Empty. Add graded lots below.</p>}
      </div>

      {canEdit && c.status === 'building' && (
        <>
          <h3>Add a lot <small className="muted">· {left} bags of space</small></h3>
          <p className="muted small">Only graded {c.grade} lots received for {c.clients?.name} show here. Those come from the farmer groups that sell to {c.clients?.name} this season (set on the Groups page), and are not already in another container.</p>
          <div className="rows compact">
            {eligible.map((l) => (
              <div className="row" key={l.id}>
                <span className="row-main"><b>{l.code}</b><small>{l.farmer_groups?.name} · {l.bags} bags</small></span>
                <span className="row-side">
                  {l.bags > left ? <small className="muted">Too big ({l.bags} &gt; {left})</small> : <Btn kind="ghost" icon="plus" busy={busy === 'add' + l.id} onClick={() => act('add' + l.id, () => rpc('add_lot_to_container', { p_container: c.id, p_lot: l.id }), `${l.code} added`)}>Add</Btn>}
                </span>
              </div>
            ))}
            {eligible.length === 0 && <p className="muted">No graded {c.grade} lots for this exporter right now.</p>}
          </div>

          <Card className="soft">
            {exportBox ? (<>
              <h3>Inspection certificates</h3>
              <p className="muted small">The FPIS and NAQS inspectors issue these at the hub. Copy the details from the paper certificate.</p>
              <Inspection c={c} kind="fpis" label="FPIS quality" toast={toast} onChange={async () => { await onChange(); d.reload(); }} />
              <Inspection c={c} kind="naqs" label="NAQS phytosanitary" toast={toast} onChange={async () => { await onChange(); d.reload(); }} />
            </>) : (
              <p className="muted small"><b>No export certificates needed.</b> {c.clients?.name} is a {(BUYER_WORDS[c.clients?.kind] || '').toLowerCase()}, so this container stays in Nigeria. FPIS and NAQS only inspect cocoa going abroad.</p>
            )}
            <h3>Seal</h3>
            <div className="inline-form">
              <input placeholder="Seal number, e.g. P2P-004418" value={seal} onChange={(e) => setSeal(e.target.value)} aria-label="Seal number" />
              <Btn icon="seal" busy={busy === 'seal'} disabled={!seal.trim()} onClick={() => act('seal', () => rpc('seal_container', { p_container: c.id, p_seal: seal.trim() }), 'Container sealed')}>Seal</Btn>
            </div>
            <small className="muted">The system will refuse to seal if bags are not exactly {FULL}, checks are missing, or a farmer has been waiting more than 72 hours for payment.</small>
          </Card>
        </>
      )}
      {canEdit && c.status === 'building' && inside.length === 0 && (
        <div className="btn-row"><Btn kind="danger" icon="x" onClick={() => setAskRemove(true)}>Remove this empty container</Btn></div>
      )}
      <Sheet open={askRemove} onClose={() => setAskRemove(false)} title={`Remove ${c.code}?`} center>
        <div className="stack">
          <p className="muted small">It is empty, so nothing is lost.{c.orders?.code ? ` ${c.orders.code} will then be one container short; you can open it again from "Open a container".` : ''}</p>
          <div className="btn-row end">
            <Btn kind="ghost" onClick={() => setAskRemove(false)}>Keep it</Btn>
            <Btn kind="danger" busy={busy === 'del'} onClick={async () => {
              setBusy('del'); try { await rpc('delete_container', { p_container: c.id }); toast(`${c.code} removed`); onRemoved(); } catch (e) { toast(e.message, 'bad'); setBusy(null); }
            }}>Remove</Btn>
          </div>
        </div>
      </Sheet>
      {canEdit && c.status === 'sealed' && <Dispatch c={c} toast={toast} onChange={onChange} />}
      {['dispatched', 'delivered'].includes(c.status) && <Trip c={c} role={role} toast={toast} onChange={onChange} />}
    </div>
  );
}

function Inspection({ c, kind, label, toast, onChange }) {
  const has = c[kind];
  const [f, setF] = useState({ cert: '', who: '', date: new Date().toISOString().slice(0, 10) });
  const [busy, setBusy] = useState(false);
  async function run(fn, msg) {
    setBusy(true);
    try { await fn(); toast(msg); await onChange(); } catch (e) { toast(e.message, 'bad'); }
    setBusy(false);
  }
  if (has) {
    return (
      <div className="cert on">
        <Icon name="doc" /><div><b>{label}: {c[kind + '_cert']}</b><small>{c[kind + '_inspector']} · {c[kind + '_date']}</small></div>
        <button className="link bad-text" disabled={busy} onClick={() => run(() => rpc('clear_inspection', { p_container: c.id, p_kind: kind }), `${label} certificate removed`)}>Remove</button>
      </div>
    );
  }
  return (
    <div className="cert">
      <b className="small">{label} certificate</b>
      <div className="cert-form">
        <input placeholder="Certificate number" value={f.cert} onChange={(e) => setF({ ...f, cert: e.target.value })} aria-label={`${label} certificate number`} />
        <input placeholder="Inspector's name" value={f.who} onChange={(e) => setF({ ...f, who: e.target.value })} aria-label={`${label} inspector`} />
        <input type="date" max={new Date().toISOString().slice(0, 10)} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} aria-label={`${label} date`} />
        <Btn kind="ghost" icon="check" busy={busy} disabled={!f.cert.trim() || !f.who.trim()} onClick={() => run(() => rpc('record_inspection', { p_container: c.id, p_kind: kind, p_cert: f.cert, p_inspector: f.who, p_date: f.date }), `${label} certificate recorded`)}>Record</Btn>
      </div>
    </div>
  );
}

function Dispatch({ c, toast, onChange }) {
  const drivers = useData(() => Promise.all([
    q(supabase.from('drivers').select('id, full_name, plate, status, user_id').eq('status', 'active').order('full_name')),
    q(supabase.from('containers').select('driver_id').eq('status', 'dispatched')),
  ]), []);
  const [driver, setDriver] = useState('');
  const [plate, setPlate] = useState('');
  const [dest, setDest] = useState(c.destination || '');
  const [busy, setBusy] = useState(false);
  if (drivers.loading) return <Loading />;
  const [list, busyDrivers] = drivers.data || [[], []];
  const away = new Set(busyDrivers.map((x) => x.driver_id));
  const ready = list.filter((d) => d.user_id && !away.has(d.id));
  async function go() {
    setBusy(true);
    try { const wb = await rpc('dispatch_container', { p_container: c.id, p_driver: driver, p_plate: plate, p_destination: dest }); toast(`On its way. Waybill ${wb}.`); await onChange(); }
    catch (e) { toast(e.message, 'bad'); }
    setBusy(false);
  }
  return (
    <Card className="soft">
      <h3>Send it out</h3>
      <p className="muted small">The system gives the trip a waybill number and a secret 6-digit delivery code. Only {c.clients?.name} sees the code. The driver must get it from them at the gate to finish the trip.</p>
      <div className="stack">
        <Field label="Driver" hint={ready.length === 0 ? 'No free driver with a PIN. Add one on the Drivers page.' : 'Only active drivers with a PIN who are not on another trip.'}>
          <select value={driver} onChange={(e) => { setDriver(e.target.value); setPlate(list.find((d) => d.id === e.target.value)?.plate || ''); }}>
            <option value="">Choose…</option>
            {ready.map((d) => <option key={d.id} value={d.id}>{d.full_name} · {d.plate}</option>)}
          </select>
        </Field>
        <Field label="Truck plate"><input value={plate} onChange={(e) => setPlate(e.target.value)} placeholder="Taken from the driver, change if different" /></Field>
        <Field label="Deliver to"><input value={dest} onChange={(e) => setDest(e.target.value)} placeholder="e.g. Apapa Port, Lagos" /></Field>
        <Btn icon="truck" busy={busy} disabled={!driver || !dest.trim()} className="block big" onClick={go}>Dispatch</Btn>
      </div>
    </Card>
  );
}

function Trip({ c, role, toast, onChange }) {
  const t = useData(() => rpc('trip_info', { p_container: c.id }), [c.id]);
  const [busy, setBusy] = useState(null);
  const [sure, setSure] = useState(false);
  const [rcv, setRcv] = useState({ name: '', position: '' });
  const [sealIn, setSealIn] = useState('');
  async function act(tag, fn, msg) {
    setBusy(tag);
    try { await fn(); toast(msg); await onChange(); t.reload(); setSure(false); } catch (e) { toast(e.message, 'bad'); }
    setBusy(null);
  }
  if (t.loading) return <Loading />;
  if (t.error) return <ErrorBox error={t.error} />;
  const v = t.data;
  return (
    <Card className="soft">
      <h3>{c.status === 'delivered' ? 'Delivered' : 'On the road'}</h3>
      <div className="summary">
        <div><small>Waybill</small><b>{v.waybill}</b></div>
        <div><small>Driver</small><b>{v.driver}</b></div>
        <div><small>Driver phone</small><b><a className="link" href={`tel:+${v.phone}`}>{prettyPhone(v.phone)}</a></b></div>
        <div><small>Truck</small><b>{v.plate}</b></div>
        <div><small>Left the hub</small><b>{when(v.dispatched_at)}</b></div>
        <div><small>{v.delivered_at ? 'Delivered' : 'Going to'}</small><b>{v.delivered_at ? when(v.delivered_at) : v.destination}</b></div>
      </div>
      {v.received_name && (
        <div className="received">
          <Icon name="check" />
          <div><b>Received by {v.received_name}, {v.received_position}</b>
            <small>{when(v.delivered_at)}{v.received_phone ? ` · ${prettyPhone(v.received_phone)}` : ''} · {v.received_via === 'exporter' ? 'confirmed by the exporter in the app' : 'recorded by the driver with the delivery code'}</small>
            {role === 'client' && v.received_via === 'driver_code' && <small>Not someone from your company? Call the hub manager straight away.</small>}
          </div>
        </div>
      )}
      {role === 'client' && c.status === 'dispatched' && (v.code ? (
        <div className="code-box">
          <small>Delivery code</small>
          <b>{v.code.slice(0, 3)} {v.code.slice(3)}</b>
          <span>Seal {c.seal_no} matched. Tell the driver this code now, and only this driver.</span>
        </div>
      ) : (
        <div className="stack">
          {v.seal_mismatch_at && <div className="alert bad slim"><Icon name="alert" size={16} /><div><b>Seal mismatch reported.</b><span>You entered {v.seal_reported}. Do not accept this container. The hub manager has been alerted.</span></div></div>}
          <Field label="When the truck arrives, type the number on its seal" hint="The delivery code appears only if it matches the seal recorded at the hub.">
            <input value={sealIn} onChange={(e) => setSealIn(e.target.value)} placeholder="e.g. P2P-004418" />
          </Field>
          <Btn icon="seal" busy={busy === 'seal'} disabled={!sealIn.trim()} onClick={async () => {
            setBusy('seal');
            try { const r = await rpc('check_seal', { p_container: c.id, p_seal: sealIn }); if (r.ok) toast('Seal matches. Give the driver the code.'); else toast(r.message, 'bad'); t.reload(); await onChange(); }
            catch (e) { toast(e.message, 'bad'); }
            setBusy(null);
          }}>Check seal</Btn>
        </div>
      ))}
      {role === 'client' && c.status === 'dispatched' && (
        sure ? (
          <div className="stack">
            <span className="small">Type the number on the seal, and who received the container.</span>
            <Field label="Seal number on the container"><input value={rcv.seal || ''} onChange={(e) => setRcv({ ...rcv, seal: e.target.value })} placeholder="As printed on the seal" /></Field>
            <div className="recv two">
              <Field label="Name"><input value={rcv.name} onChange={(e) => setRcv({ ...rcv, name: e.target.value })} placeholder="Full name" /></Field>
              <Field label="Position"><input list="positions-c" value={rcv.position} onChange={(e) => setRcv({ ...rcv, position: e.target.value })} placeholder="e.g. Warehouse manager" /></Field>
              <datalist id="positions-c">{POSITIONS.map((x) => <option key={x} value={x} />)}</datalist>
            </div>
            <div className="btn-row">
              <Btn icon="check" busy={busy === 'rcv'} disabled={rcv.name.trim().length < 3 || !rcv.position.trim() || !(rcv.seal || '').trim()} onClick={() => act('rcv', () => rpc('confirm_received', { p_container: c.id, p_name: rcv.name, p_position: rcv.position, p_seal: rcv.seal }), 'Delivery confirmed')}>Yes, received</Btn>
              <Btn kind="ghost" onClick={() => setSure(false)}>Cancel</Btn>
            </div>
          </div>
        ) : <button className="link" onClick={() => setSure(true)}>Driver’s phone not working? Confirm the delivery yourself</button>
      )}
      {role !== 'client' && c.status === 'dispatched' && (
        v.tries_left === 0 ? (
          <div className="alert bad slim"><Icon name="alert" size={16} />
            <div><b>Locked: 5 wrong delivery codes.</b><span>Call the driver and the exporter before issuing a new code.</span>
              <div className="btn-row"><Btn kind="ghost" busy={busy === 'new'} onClick={() => act('new', () => rpc('reset_delivery_code', { p_container: c.id }), 'New code sent to the exporter')}>Issue a new code</Btn></div>
            </div>
          </div>
        ) : <p className="muted small">{v.seal_mismatch_at ? <b className="bad-text">Seal mismatch: the buyer found {v.seal_reported}, not {c.seal_no}. </b> : v.seal_checked_at ? 'The buyer checked the seal and has the delivery code. ' : 'The buyer gets the delivery code only after typing a matching seal number. '}{v.tries_left < 5 ? `${5 - v.tries_left} wrong code(s) entered so far.` : ''}</p>
      )}
    </Card>
  );
}
