import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { q, rpc, supabase, useData, normalisePhone, prettyPhone, when, friendly } from '../lib.js';
import { Btn, Chip, Empty, ErrorBox, Field, Icon, Loading, Page, Search, Sheet, useToast } from '../ui.jsx';

export default function Farmers() {
  const { profile } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [term, setTerm] = useState('');
  const [filter, setFilter] = useState('all');
  const canRegister = ['field_officer', 'hub_manager'].includes(profile.role);
  const [adding, setAdding] = useState(canRegister && params.get('new') === '1');
  const [openId, setOpenId] = useState(null);
  const list = useData(() => q(supabase.from('farmers').select('id, full_name, phone, status, status_reason, status_at, consent, user_id, registered_by, bank_name, account_no, created_at, farmer_groups(name), plots(id, hectares, lat, lng, forest_check, boundary)').order('created_at', { ascending: false })), []);
  useEffect(() => { if (canRegister && params.get('new') === '1') setAdding(true); }, [params, canRegister]);
  const open = list.data?.find((f) => f.id === openId);

  const rows = (list.data || []).filter((f) =>
    (filter === 'all' || f.status === filter || (filter === 'nopin' && f.status === 'active' && !f.user_id)) &&
    (!term || (f.full_name + ' ' + f.phone + ' ' + f.farmer_groups?.name).toLowerCase().includes(term.toLowerCase())));

  return (
    <Page title="Farmers" sub="Register farmers, check their plots and give them a PIN to sign in."
      actions={['field_officer', 'hub_manager'].includes(profile.role) && <Btn icon="plus" onClick={() => setAdding(true)}>Register a farmer</Btn>}>
      <div className="toolbar">
        <Search value={term} onChange={setTerm} placeholder="Search name, phone or group" />
        <div className="filters">
          {[['all', 'All'], ['pending', 'Waiting for checks'], ['active', 'Active'], ['nopin', 'Needs PIN'], ['suspended', 'Suspended']].map(([k, l]) =>
            <button key={k} className={'pill' + (filter === k ? ' on' : '')} onClick={() => setFilter(k)}>{l}</button>)}
        </div>
      </div>
      {list.loading ? <Loading /> : list.error ? <ErrorBox error={list.error} /> : rows.length === 0 ? <Empty icon="users" title="No farmers match" /> : (
        <div className="rows">
          {rows.map((f) => {
            const plot = f.plots?.[0];
            return (
              <button key={f.id} className="row" onClick={() => setOpenId(f.id)}>
                <span className="row-main"><b>{f.full_name}</b><small>{prettyPhone(f.phone)} · {f.farmer_groups?.name} · {plot ? `${plot.hectares} ha` : 'no plot'}</small></span>
                <span className="row-side">
                  <Chip status={f.status} />
                  {plot && f.status === 'pending' && <small className={plot.forest_check === 'clear' ? 'ok-text' : plot.forest_check === 'flagged' ? 'bad-text' : 'warn-text'}>Plot: {plot.forest_check}</small>}
                  {f.status === 'active' && !f.user_id && <small className="warn-text">Needs PIN</small>}
                </span>
              </button>
            );
          })}
        </div>
      )}
      <Sheet open={adding} onClose={() => { setAdding(false); if (params.get('new')) setParams({}); }} title="Register a farmer">
        <Register onDone={() => { setAdding(false); setParams({}); list.reload(); }} toast={toast} />
      </Sheet>
      <Sheet open={!!open} onClose={() => setOpenId(null)} title={open?.full_name || ''}>
        {open && <FarmerDetail f={open} me={profile} reload={list.reload} toast={toast} />}
      </Sheet>
    </Page>
  );
}

function Register({ onDone, toast }) {
  const groups = useData(() => q(supabase.from('farmer_groups').select('id, name').order('name')), []);
  const [f, setF] = useState({ group: '', name: '', phone: '', consent: false, ha: '', lat: '', lng: '', boundary: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const big = Number(f.ha) > 4;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  function gps() {
    if (!navigator.geolocation) return toast('This phone cannot share its location.', 'bad');
    navigator.geolocation.getCurrentPosition(
      (p) => setF((x) => ({ ...x, lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6) })),
      () => toast('Could not get the location. Type it in instead.', 'bad'), { enableHighAccuracy: true, timeout: 15000 });
  }
  async function submit(e) {
    e.preventDefault(); setErr('');
    const phone = normalisePhone(f.phone);
    if (!phone) return setErr('Check the phone number. Use 11 digits, like 0803 000 0001.');
    if (!f.consent) return setErr('The farmer must agree before you can register them.');
    let boundary = null;
    if (big) {
      try { boundary = JSON.parse(f.boundary); } catch { return setErr('Farms above 4 hectares need the boundary. Paste it as GeoJSON from your mapping app.'); }
    }
    setBusy(true);
    try {
      await rpc('register_farmer', { p_group: f.group, p_name: f.name.trim(), p_phone: phone, p_consent: f.consent, p_hectares: Number(f.ha), p_lat: Number(f.lat), p_lng: Number(f.lng), p_boundary: boundary });
      toast(`${f.name} registered. A hub manager will check the plot and activate them.`);
      onDone();
    } catch (e2) { setErr(e2.message); }
    setBusy(false);
  }
  return (
    <form className="stack" onSubmit={submit}>
      {err && <div className="error-box"><Icon name="alert" /><span>{err}</span></div>}
      <Field label="Farmer group">
        <select value={f.group} onChange={set('group')} required><option value="">Choose…</option>{groups.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
      </Field>
      <Field label="Full name" hint="As it appears on their bank account"><input value={f.name} onChange={set('name')} required /></Field>
      <Field label="Phone number" hint="They will sign in with this"><input inputMode="tel" value={f.phone} onChange={set('phone')} placeholder="0803 000 0001" required /></Field>
      <Field label="Farm size" hint={big ? 'Above 4 ha: the boundary is required' : 'Up to 4 ha: one GPS point is enough'}>
        <div className="unit-input"><input type="number" step="0.1" min="0.1" value={f.ha} onChange={set('ha')} required /><span>hectares</span></div>
      </Field>
      <div className="grid2">
        <Field label="Latitude"><input inputMode="decimal" value={f.lat} onChange={set('lat')} placeholder="7.2526" required /></Field>
        <Field label="Longitude"><input inputMode="decimal" value={f.lng} onChange={set('lng')} placeholder="5.1931" required /></Field>
      </div>
      <Btn type="button" kind="ghost" icon="pin" onClick={gps}>Use my location (stand on the farm)</Btn>
      {big && <Field label="Farm boundary (GeoJSON)"><textarea rows={4} value={f.boundary} onChange={set('boundary')} placeholder='{"type":"Polygon","coordinates":[[[5.19,7.25],…]]}' /></Field>}
      <label className="check consent">
        <input type="checkbox" checked={f.consent} onChange={set('consent')} />
        <span>I read the consent notice to the farmer and they agreed that Pod2Port can keep their name, phone number and farm location, and share them with the exporter buying their cocoa.</span>
      </label>
      <Btn busy={busy} className="block big" icon="check">Register farmer</Btn>
    </form>
  );
}

function FarmerDetail({ f, me, reload, toast }) {
  const [busy, setBusy] = useState(null);
  const [pin, setPin] = useState('');
  const plot = f.plots?.[0];
  const isManager = me.role === 'hub_manager';
  async function act(tag, fn, msg) {
    setBusy(tag);
    try { await fn(); toast(msg); await reload(); } catch (e) { toast(e.message, 'bad'); }
    setBusy(null);
  }
  async function givePin() {
    setBusy('pin');
    try {
      const { data, error } = await supabase.functions.invoke('farmer-login', { body: { farmer_id: f.id, pin } });
      if (error) {
        let msg = error.message;
        try { const body = await error.context.json(); msg = body.error || msg; } catch { /* keep default */ }
        throw new Error(msg);
      }
      if (data?.error) throw new Error(data.error);
      toast(`Done. ${f.full_name.split(' ')[0]} can now sign in with ${prettyPhone(f.phone)} and the PIN.`);
      setPin(''); await reload();
    } catch (e) { toast(friendly(e.message), 'bad'); }
    setBusy(null);
  }
  return (
    <div className="stack">
      <div className="summary">
        <div><small>Phone</small><b>{prettyPhone(f.phone)}</b></div>
        <div><small>Group</small><b>{f.farmer_groups?.name}</b></div>
        <div><small>Status</small><b><Chip status={f.status} /></b></div>
        <div><small>Registered</small><b>{when(f.created_at)}</b></div>
        <div><small>Bank account</small><b>{f.account_no ? `${f.bank_name} ····${f.account_no.slice(-4)}` : 'Not added'}</b></div>
        <div><small>Can sign in</small><b>{f.user_id ? 'Yes' : 'No'}</b></div>
      </div>
      {plot && (
        <div className="plot">
          <Icon name="map" />
          <div>
            <b>{plot.hectares} ha · {Number(plot.lat).toFixed(4)}, {Number(plot.lng).toFixed(4)}</b>
            <small>{plot.boundary ? 'Boundary mapped' : 'GPS point'} · Forest check: <Chip status={plot.forest_check}>{plot.forest_check}</Chip></small>
          </div>
          <a className="link" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${plot.lat}&mlon=${plot.lng}#map=15/${plot.lat}/${plot.lng}`}>Map ↗</a>
        </div>
      )}
      {isManager && plot && plot.forest_check === 'pending' && (
        <div className="btn-row">
          <Btn icon="check" busy={busy === 'clear'} onClick={() => act('clear', () => rpc('set_forest_check', { p_plot: plot.id, p_result: 'clear' }), 'Plot marked clear')}>Plot is clear of forest</Btn>
          <Btn kind="danger" icon="alert" busy={busy === 'flag'} onClick={() => act('flag', () => rpc('set_forest_check', { p_plot: plot.id, p_result: 'flagged' }), 'Plot flagged')}>Flag plot</Btn>
        </div>
      )}
      {isManager && f.status === 'pending' && (
        f.registered_by === me.id
          ? <p className="muted small">You registered this farmer, so someone else must activate them.</p>
          : <Btn icon="check" className="block" busy={busy === 'act'} disabled={plot?.forest_check !== 'clear'} onClick={() => act('act', () => rpc('activate_farmer', { p_farmer: f.id }), `${f.full_name} is active`)}>
            {plot?.forest_check === 'clear' ? 'Activate farmer' : 'Clear the plot first, then activate'}
          </Btn>
      )}
      {['hub_manager', 'director'].includes(me.role) && f.status !== 'pending' && (
        <SuspendBox who={f.full_name} status={f.status} reason={f.status_reason} since={f.status_at}
          onSet={(suspend, reason) => rpc('set_farmer_status', { p_farmer: f.id, p_suspend: suspend, p_reason: reason })}
          note="A suspended farmer cannot deliver cocoa. They can still sign in and must still be paid for cocoa already delivered."
          reload={reload} toast={toast} />
      )}
      {me.role === 'field_officer' && f.status === 'suspended' && <p className="alert bad slim">Suspended: {f.status_reason}. Only the hub manager or director can restore this farmer.</p>}
      {f.status === 'active' && !f.user_id && ['field_officer', 'hub_manager'].includes(me.role) && (
        <div className="card soft">
          <h3>Give {f.full_name.split(' ')[0]} a PIN</h3>
          <p className="muted small">Let the farmer choose 4 numbers. Do not write it down for them.</p>
          <div className="inline-form">
            <input className="pin" inputMode="numeric" maxLength={4} type="password" placeholder="••••" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} aria-label="4-digit PIN" />
            <Btn icon="key" busy={busy === 'pin'} disabled={pin.length !== 4} onClick={givePin}>Set PIN</Btn>
          </div>
        </div>
      )}
    </div>
  );
}

/* suspend / restore with a reason; shared by farmers and drivers */
export function SuspendBox({ who, status, reason, since, onSet, note, reload, toast }) {
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const first = (who || '').split(' ')[0];
  async function go(suspend) {
    setBusy(true);
    try { await onSet(suspend, why); toast(suspend ? `${first} is suspended` : `${first} is restored`); setOpen(false); setWhy(''); await reload(); }
    catch (e) { toast(e.message, 'bad'); }
    setBusy(false);
  }
  if (status === 'suspended') {
    return (
      <div className="card soft">
        <h3>Suspended</h3>
        <p className="small">{reason || 'No reason recorded'}{since ? ` · since ${when(since)}` : ''}</p>
        <div className="btn-row"><Btn icon="check" busy={busy} onClick={() => go(false)}>Restore {first}</Btn></div>
      </div>
    );
  }
  return (
    <>
      <div className="btn-row"><Btn kind="ghost" icon="ban" onClick={() => setOpen(true)}>Suspend {first}</Btn></div>
      <Sheet open={open} onClose={() => setOpen(false)} title={`Suspend ${who}?`} center>
        <div className="stack">
          <p className="muted small">{note}</p>
          <Field label="Reason" hint="Saved in the activity log."><textarea rows={3} value={why} onChange={(e) => setWhy(e.target.value)} autoFocus /></Field>
          <div className="btn-row end">
            <Btn kind="ghost" onClick={() => setOpen(false)}>Keep active</Btn>
            <Btn kind="danger" icon="ban" busy={busy} disabled={!why.trim()} onClick={() => go(true)}>Suspend</Btn>
          </div>
        </div>
      </Sheet>
    </>
  );
}
