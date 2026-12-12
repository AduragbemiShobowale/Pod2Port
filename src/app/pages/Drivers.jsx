import React, { useState } from 'react';
import { q, rpc, supabase, useData, normalisePhone, prettyPhone, when, friendly } from '../lib.js';
import { Btn, Chip, Empty, ErrorBox, Field, Loading, Page, Sheet, useToast } from '../ui.jsx';
import { SuspendBox } from './Farmers.jsx';
import { TripHistory } from './Home.jsx';

export default function Drivers() {
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState(null);
  const list = useData(() => Promise.all([
    q(supabase.from('drivers').select('*').order('created_at', { ascending: false })),
    q(supabase.from('containers').select('id, code, status, driver_id, waybill, destination, truck_plate, dispatched_at, delivered_at, received_name, received_position, clients(name)').not('driver_id', 'is', null).order('dispatched_at', { ascending: false })),
  ]), []);
  const [drivers, trips] = list.data || [[], []];
  const open = drivers.find((d) => d.id === openId);
  const [show, setShow] = useState('all');
  const [suspending, setSuspending] = useState(null);
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(null);
  async function activate(d) {
    setBusy(d.id);
    try { await rpc('set_driver_status', { p_driver: d.id, p_suspend: false }); toast(`${d.full_name.split(' ')[0]} is active again and can be given trips`); await list.reload(); }
    catch (e) { toast(e.message, 'bad'); }
    setBusy(null);
  }
  async function suspend() {
    setBusy('s');
    try { await rpc('set_driver_status', { p_driver: suspending.id, p_suspend: true, p_reason: why }); toast(`${suspending.full_name.split(' ')[0]} is suspended`); setSuspending(null); await list.reload(); }
    catch (e) { toast(e.message, 'bad'); }
    setBusy(null);
  }
  const suspTrip = suspending && trips.find((t) => t.driver_id === suspending.id && t.status === 'dispatched');

  return (
    <Page title="Drivers" sub="Truck drivers who take sealed containers from the hub to the exporter. They sign in with phone and PIN."
      actions={<Btn icon="plus" onClick={() => setAdding(true)}>Add a driver</Btn>}>
      {list.loading ? <Loading /> : list.error ? <ErrorBox error={list.error} retry={list.reload} /> : drivers.length === 0 ? <Empty icon="steer" title="No drivers yet" text="Add a driver before you dispatch a container." /> : (
        <>
          <div className="seg small-seg">
            {[['all', 'All'], ['active', 'Active'], ['suspended', 'Suspended']].map(([k, label]) => (
              <button key={k} className={show === k ? 'on' : ''} onClick={() => setShow(k)}>{label} ({drivers.filter((d) => k === 'all' || d.status === k).length})</button>
            ))}
          </div>
          <div className="rows">
            {drivers.filter((d) => show === 'all' || d.status === show).map((d) => {
              const onTrip = trips.find((t) => t.driver_id === d.id && t.status === 'dispatched');
              return (
                <div key={d.id} className="row driver-row">
                  <button className="row-open" onClick={() => setOpenId(d.id)}>
                    <span className="row-main"><b>{d.full_name}</b><small>{prettyPhone(d.phone)} · {d.plate} · {((n) => `${n} trip${n === 1 ? '' : 's'}`)(trips.filter((t) => t.driver_id === d.id).length)}, {trips.filter((t) => t.driver_id === d.id && t.status === 'delivered').length} delivered</small>
                      {d.status === 'suspended' && d.status_reason && <small className="bad-text">Suspended: {d.status_reason}</small>}</span>
                  </button>
                  <span className="row-side">
                    {d.status === 'suspended' ? <Chip status="suspended" /> : onTrip ? <Chip tone="info">On the road · {onTrip.code}</Chip> : <Chip status="active">Free</Chip>}
                    {!d.user_id && <small className="warn-text">Needs PIN</small>}
                    {d.status === 'suspended'
                      ? <Btn kind="ghost" icon="check" busy={busy === d.id} onClick={() => activate(d)}>Activate</Btn>
                      : <Btn kind="ghost" icon="ban" onClick={() => { setWhy(''); setSuspending(d); }}>Suspend</Btn>}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}
      <Sheet open={!!suspending} onClose={() => setSuspending(null)} title={suspending ? `Suspend ${suspending.full_name}?` : ''} center>
        {suspending && (
          <div className="stack">
            <p className="muted small">They will not be given new trips until you activate them again.{suspTrip ? ` They are on the road now with ${suspTrip.code} (${suspTrip.waybill}). That trip carries on: they can still hand it over with the delivery code, or ${suspTrip.clients?.name || 'the buyer'} can confirm receipt themselves.` : ''}</p>
            <Field label="Reason" hint="Saved in the activity log and shown on the driver list."><textarea rows={3} value={why} onChange={(e) => setWhy(e.target.value)} autoFocus /></Field>
            <div className="btn-row end">
              <Btn kind="ghost" onClick={() => setSuspending(null)}>Keep active</Btn>
              <Btn kind="danger" icon="ban" busy={busy === 's'} disabled={!why.trim()} onClick={suspend}>Suspend</Btn>
            </div>
          </div>
        )}
      </Sheet>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a driver">
        <NewDriver onDone={(id) => { setAdding(false); list.reload().then(() => setOpenId(id)); }} toast={toast} />
      </Sheet>
      <Sheet open={!!open} onClose={() => setOpenId(null)} title={open?.full_name || ''}>
        {open && <DriverDetail d={open} trips={trips.filter((t) => t.driver_id === open.id)} reload={list.reload} toast={toast} />}
      </Sheet>
    </Page>
  );
}

function NewDriver({ onDone, toast }) {
  const [f, setF] = useState({ name: '', phone: '', plate: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function go(e) {
    e.preventDefault(); setErr('');
    const p = normalisePhone(f.phone);
    if (!p) return setErr('Enter a Nigerian phone number, e.g. 0803 123 4567.');
    setBusy(true);
    try { const id = await rpc('register_driver', { p_name: f.name, p_phone: p, p_plate: f.plate }); toast(`${f.name} added. Now give them a PIN.`); onDone(id); }
    catch (x) { setErr(x.message); }
    setBusy(false);
  }
  return (
    <form className="stack" onSubmit={go}>
      <Field label="Full name"><input value={f.name} onChange={set('name')} required /></Field>
      <Field label="Phone number" hint="They sign in with this and a PIN."><input inputMode="tel" value={f.phone} onChange={set('phone')} placeholder="0803 123 4567" required /></Field>
      <Field label="Truck plate number"><input value={f.plate} onChange={set('plate')} placeholder="e.g. AKR-482-XA" required /></Field>
      {err && <ErrorBox error={err} />}
      <Btn busy={busy} className="block big" icon="check">Add driver</Btn>
    </form>
  );
}

function DriverDetail({ d, trips, reload, toast }) {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  async function givePin() {
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('farmer-login', { body: { driver_id: d.id, pin } });
      if (error) {
        let msg = error.message;
        try { const body = await error.context.json(); msg = body.error || msg; } catch { /* keep default */ }
        throw new Error(msg);
      }
      if (data?.error) throw new Error(data.error);
      toast(`Done. ${d.full_name.split(' ')[0]} can sign in with ${prettyPhone(d.phone)} and the PIN.`);
      setPin(''); await reload();
    } catch (e) { toast(friendly(e.message), 'bad'); }
    setBusy(false);
  }
  return (
    <div className="stack">
      <div className="summary">
        <div><small>Phone</small><b>{prettyPhone(d.phone)}</b></div>
        <div><small>Truck</small><b>{d.plate}</b></div>
        <div><small>Status</small><b><Chip status={d.status} /></b></div>
        <div><small>Can sign in</small><b>{d.user_id ? 'Yes' : 'No'}</b></div>
      </div>
      {!d.user_id && (
        <div className="card soft">
          <h3>Give {d.full_name.split(' ')[0]} a PIN</h3>
          <p className="muted small">Let the driver choose 4 numbers. They need it to confirm deliveries.</p>
          <div className="inline-form">
            <input className="pin" inputMode="numeric" maxLength={4} type="password" placeholder="••••" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} aria-label="4-digit PIN" />
            <Btn icon="key" busy={busy} disabled={pin.length !== 4} onClick={givePin}>Set PIN</Btn>
          </div>
        </div>
      )}
      <SuspendBox who={d.full_name} status={d.status} reason={d.status_reason} since={d.status_at}
        onSet={(suspend, reason) => rpc('set_driver_status', { p_driver: d.id, p_suspend: suspend, p_reason: reason })}
        note="A suspended driver cannot be given a new trip." reload={reload} toast={toast} />
      <TripHistory trips={trips.map((t) => ({ ...t, exporter: t.clients?.name }))} />
    </div>
  );
}
