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
    q(supabase.from('containers').select('id, code, status, driver_id, waybill, destination, dispatched_at, delivered_at, received_name, received_position, clients(name)').not('driver_id', 'is', null).order('dispatched_at', { ascending: false })),
  ]), []);
  const [drivers, trips] = list.data || [[], []];
  const open = drivers.find((d) => d.id === openId);

  return (
    <Page title="Drivers" sub="Truck drivers who take sealed containers from the hub to the exporter. They sign in with phone and PIN."
      actions={<Btn icon="plus" onClick={() => setAdding(true)}>Add a driver</Btn>}>
      {list.loading ? <Loading /> : list.error ? <ErrorBox error={list.error} retry={list.reload} /> : drivers.length === 0 ? <Empty icon="steer" title="No drivers yet" text="Add a driver before you dispatch a container." /> : (
        <div className="rows">
          {drivers.map((d) => {
            const onTrip = trips.find((t) => t.driver_id === d.id && t.status === 'dispatched');
            return (
              <button key={d.id} className="row" onClick={() => setOpenId(d.id)}>
                <span className="row-main"><b>{d.full_name}</b><small>{prettyPhone(d.phone)} · {d.plate}</small></span>
                <span className="row-side">
                  {d.status === 'suspended' ? <Chip status="suspended" /> : onTrip ? <Chip tone="info">On the road · {onTrip.code}</Chip> : <Chip status="active">Free</Chip>}
                  {!d.user_id && <small className="warn-text">Needs PIN</small>}
                </span>
              </button>
            );
          })}
        </div>
      )}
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
      {trips.find((t) => t.status === 'dispatched') && (() => { const t = trips.find((x) => x.status === 'dispatched'); return (
        <div className="card soft"><h3>On the road now</h3><p className="small"><b>{t.waybill}</b> · {t.code} · to {t.destination} · left {when(t.dispatched_at)}</p></div>
      ); })()}
      <TripHistory title="Finished trips" trips={trips.filter((t) => t.status === 'delivered').map((t) => ({ ...t, exporter: t.clients?.name }))} />
    </div>
  );
}
