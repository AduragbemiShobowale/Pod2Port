import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { BUYER_WORDS, BUYER_INTRO, POSITIONS, normalisePhone, q, rpc, supabase, useData, greeting, naira, kg, tonnes, ago, dueLabel, when } from '../lib.js';
import SeasonCard from '../season.jsx';
import { payMath } from '../Prices.jsx';
import { Action, Card, Chip, Empty, ErrorBox, Field, GradeChip, Loading, Stat, Btn, Icon, useToast } from '../ui.jsx';

export default function Home() {
  const { profile } = useAuth();
  const first = (profile.full_name || '').split(' ')[0];
  return (
    <div className="page">
      <div className="hello">
        <p className="eyebrow">{greeting()}, {first}</p>
        <h1>{profile.role === 'farmer' ? 'Your cocoa' : profile.role === 'driver' ? 'Your trips' : 'What do you want to do?'}</h1>
      </div>
      {profile.role !== 'driver' && <SeasonCard role={profile.role} />}
      {profile.role === 'farmer' ? <FarmerHome /> : profile.role === 'driver' ? <DriverHome /> : profile.role === 'field_officer' ? <OfficerHome /> : profile.role === 'client' ? <ClientHome /> : <StaffHome role={profile.role} />}
    </div>
  );
}

/* ---------- hub staff + director ---------- */
function StaffHome({ role }) {
  const o = useData(() => rpc('overview'), []);
  const recent = useData(() => q(supabase.from('lots').select('id, code, sample_code, bags, net_kg, status, grade, received_at, farmer_groups(name), clients(name)').order('received_at', { ascending: false }).limit(6)), []);
  const v = o.data || {};
  const actions = {
    director: [
      ['/approvals', 'shield', 'Exporters', 'Approve, suspend or restore companies', v.pending_clients],
      ['/orders', 'cart', 'Orders', 'What exporters have asked for', v.orders_waiting],
      ['/lots', 'sack', 'See all lots', 'Every delivery and its grade'],
      ['/referee', 'scale', 'Referee', 'Disputed samples and how graders compare', v.referee_waiting],
      ['/containers', 'box', 'Containers', 'What is being filled and what has shipped'],
      ['/activity', 'activity', 'What happened today', 'Every action, who did it and when'],
      ['/farmers', 'users', 'Farmers', 'Everyone registered, their plots and status', v.pending_farmers],
      ['/trace', 'map', 'Traceability', 'Every lot back to its farmers and plots'],
      ['/drivers', 'steer', 'Drivers', 'Who drives containers and their trips'],
      ['/groups', 'map', 'Farmer groups', 'Which exporter each group sells to'],
      ['/enquiries', 'mail', 'Website enquiries', 'Messages from the contact form', v.enquiries_new],
    ],
    hub_manager: [
      ['/receive', 'truck', 'Receive cocoa', 'Weigh a delivery and give it a lot code'],
      ['/grade', 'flask', 'Grade a sample', 'Enter the cut-test results', v.awaiting_grade],
      ['/referee', 'scale', 'Referee', 'Settle samples the graders disagree on', v.referee_waiting],
      ['/orders', 'cart', 'Exporter orders', 'Accept or decline what exporters asked for', v.orders_waiting],
      ['/containers', 'box', 'Build a container', 'Fill, certify, seal and dispatch'],
      ['/drivers', 'steer', 'Drivers', 'Add drivers, give PINs, see trips'],
      ['/groups', 'map', 'Farmer groups', 'Which exporter each group sells to'],
      ['/farmers', 'users', 'Farmers', 'Check plots and activate new farmers', v.pending_farmers],
      ['/approvals', 'shield', 'Approve exporters', 'New companies waiting', v.pending_clients],
      ['/lots', 'sack', 'All lots', 'Search every delivery'],
      ['/enquiries', 'mail', 'Website enquiries', 'Messages from the contact form', v.enquiries_new],
    ],
    grader: [
      ['/grade', 'flask', 'Grade a sample', 'Enter the cut-test results', v.awaiting_grade],
    ],
  }[role] || [];
  return (
    <>
      {o.error && <ErrorBox error={o.error} retry={o.reload} />}
      {role !== 'grader' && (
        <div className="stats">
          <Stat icon="sack" label="Received so far" value={o.loading ? '…' : tonnes(v.received_t)} />
          <Stat icon="flask" label="Waiting to be graded" value={o.loading ? '…' : v.awaiting_grade} tone={v.awaiting_grade ? 'warn' : ''} to="/grade" />
          <Stat icon="money" label="Farmer payments late" value={o.loading ? '…' : v.payments_late} tone={v.payments_late ? 'bad' : 'ok'} />
          <Stat icon="box" label="Containers being filled" value={o.loading ? '…' : v.containers_building} to="/containers" />
          <Stat icon="truck" label="On the road" value={o.loading ? '…' : v.in_transit} to="/containers" />
          <Stat icon="clock" label="Lots past due-out" value={o.loading ? '…' : v.past_due_out} tone={v.past_due_out ? 'warn' : 'ok'} to="/lots" />
          {role === 'director' && <Stat icon="bank" label="Hub fees earned (est.)" value={o.loading ? '…' : naira(v.fees_ngn)} tone="gold" />}
        </div>
      )}
      {role !== 'grader' && v.referee_waiting > 0 && (
        <div className="alert warn">
          <Icon name="flask" />
          <div><b>{v.referee_waiting} sample{v.referee_waiting > 1 ? 's need' : ' needs'} a referee.</b>
            <span>The two graders' results did not match. Someone who did neither check must grade a fresh sample. <Link to="/referee" className="link">Open the Referee page</Link></span></div>
        </div>
      )}
      {['director', 'hub_manager'].includes(role) && v.subgrade_unsold > 0 && (
        <Link to="/subgrade" className="alert warn link-alert"><Icon name="sack" /><div><b>{v.subgrade_unsold} Sub-grade lot{v.subgrade_unsold > 1 ? 's' : ''} held for exporters, not offered to a buyer</b><span>They cannot ship in an export container. See Sub-grade sales.</span></div></Link>
      )}
      {role !== 'grader' && v.seal_alerts > 0 && (
        <div className="alert bad">
          <Icon name="alert" />
          <div><b>Seal mismatch on {v.seal_alerts} container{v.seal_alerts > 1 ? 's' : ''} on the road.</b>
            <span>The buyer found a different seal number from the one recorded at sealing. Call the driver and the buyer now; see Activity for details.</span></div>
        </div>
      )}
      {role !== 'grader' && (v.payments_late > 0 || v.disputed > 0) && (
        <div className="alert bad">
          <Icon name="alert" />
          <div><b>{v.payments_late > 0 ? `${v.payments_late} farmer payment${v.payments_late > 1 ? 's are' : ' is'} late.` : ''} {v.disputed > 0 ? `${v.disputed} payment${v.disputed > 1 ? 's' : ''} disputed by farmers.` : ''}</b>
            <span>Containers for that exporter cannot be sealed until farmers are paid.</span></div>
        </div>
      )}
      <div className="actions">
        {actions.map(([to, icon, t, x, b]) => <Action key={to + t} to={to} icon={icon} title={t} text={x} badge={b || null} />)}
      </div>
      {role === 'grader' ? <WaitingSamples /> : (
        <section className="section">
          <div className="section-head"><h2>Latest deliveries</h2><Link to="/lots" className="link">See all</Link></div>
          {recent.loading ? <Loading /> : recent.error ? <ErrorBox error={recent.error} /> : (
            <div className="rows">
              {recent.data.map((l) => (
                <Link to={`/lots?open=${l.code}`} key={l.id} className="row">
                  <span className="row-main"><b>{l.code}</b><small>{l.farmer_groups?.name} · {l.bags} bags · {kg(l.net_kg)}</small></span>
                  <span className="row-side"><GradeChip grade={l.grade} /><small>{ago(l.received_at)}</small></span>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}
    </>
  );
}

export const STAGE_WORDS = { first: 'First check', second: 'Second check', referee: 'Referee check' };

function WaitingSamples() {
  const w = useData(() => rpc('grading_queue'), []);
  return (
    <section className="section">
      <div className="section-head"><h2>Samples waiting</h2><small className="muted">Sample codes only. You never see another grader's results.</small></div>
      {w.loading ? <Loading /> : w.error ? <ErrorBox error={w.error} /> : w.data.length === 0 ? <p className="muted">Nothing waiting. Nice work.</p> : (
        <div className="sample-grid">
          {w.data.map((l) => (
            <Link key={l.sample_code} to={`/grade?s=${l.sample_code}`} className={'sample' + (l.stage === 'referee' ? ' referee' : '')}>
              <b>{l.sample_code}</b><small>{STAGE_WORDS[l.stage]}{l.status === 'hold' ? ' · back from re-drying' : ''}</small>
              <small className="muted">Received {ago(l.received_at)}</small>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

/* ---------- field officer ---------- */
function OfficerHome() {
  const { profile } = useAuth();
  const f = useData(() => q(supabase.from('farmers').select('id, full_name, status, user_id, created_at, farmer_groups(name)').eq('registered_by', profile.id).order('created_at', { ascending: false })), []);
  const list = f.data || [];
  const noPin = list.filter((x) => x.status === 'active' && !x.user_id).length;
  return (
    <>
      <div className="actions">
        <Action to="/farmers?new=1" icon="plus" title="Register a farmer" text="Consent, phone number and plot location" tone="gold" />
        <Action to="/farmers" icon="key" title="Give a farmer their PIN" text="For active farmers who cannot sign in yet" badge={noPin || null} />
      </div>
      <div className="stats">
        <Stat label="Farmers you registered" value={list.length} icon="users" />
        <Stat label="Waiting for checks" value={list.filter((x) => x.status === 'pending').length} icon="clock" tone="warn" />
        <Stat label="Active" value={list.filter((x) => x.status === 'active').length} icon="check" tone="ok" />
      </div>
      <section className="section">
        <div className="section-head"><h2>Recently registered</h2><Link to="/farmers" className="link">See all</Link></div>
        {f.loading ? <Loading /> : (
          <div className="rows">
            {list.slice(0, 6).map((x) => (
              <Link to="/farmers" key={x.id} className="row">
                <span className="row-main"><b>{x.full_name}</b><small>{x.farmer_groups?.name}</small></span>
                <span className="row-side"><Chip status={x.status} />{x.status === 'active' && !x.user_id && <small className="warn-text">Needs PIN</small>}</span>
              </Link>
            ))}
            {list.length === 0 && <p className="muted">No farmers yet. Register your first one.</p>}
          </div>
        )}
      </section>
    </>
  );
}

/* ---------- exporter ---------- */
function ClientHome() {
  const { profile } = useAuth();
  const kind = profile.clients?.kind || 'exporter';
  const o = useData(() => rpc('overview'), []);
  const pays = useData(() => q(supabase.from('farmer_payments').select('id, amount, due_at, status, farmers(full_name), lots(code)').eq('status', 'due').order('due_at').limit(5)), []);
  const v = o.data || {};
  return (
    <>
      <p className="buyer-kind"><span className={'chip ' + (kind === 'exporter' ? 'ok' : 'info')}>{BUYER_WORDS[kind]}</span> {BUYER_INTRO[kind]}</p>
      <div className="stats">
        <Stat icon="money" label="Farmers to pay" value={o.loading ? '…' : v.payments_due} tone={v.payments_due ? 'warn' : 'ok'} to="/payments" />
        <Stat icon="alert" label="Late (blocks dispatch)" value={o.loading ? '…' : v.payments_late} tone={v.payments_late ? 'bad' : 'ok'} to="/payments" />
        <Stat icon="sack" label="Graded cocoa" value={o.loading ? '…' : tonnes(v.graded_t)} />
        <Stat icon="truck" label="On the road to you" value={o.loading ? '…' : v.in_transit} tone={v.in_transit ? 'gold' : ''} to="/containers" />
      </div>
      {v.subgrade_offers_in > 0 && (
        <Link to="/subgrade" className="alert warn link-alert"><Icon name="sack" /><div><b>{v.subgrade_offers_in} Sub-grade lot{v.subgrade_offers_in > 1 ? 's' : ''} offered to you</b><span>An exporter wants to sell you cocoa it cannot ship. Accept or decline.</span></div></Link>
      )}
      {kind === 'exporter' && v.subgrade_unsold > 0 && (
        <Link to="/subgrade" className="alert warn link-alert"><Icon name="sack" /><div><b>{v.subgrade_unsold} Sub-grade lot{v.subgrade_unsold > 1 ? 's' : ''} cannot go in your containers</b><span>Sub-grade is not an export grade. Offer {v.subgrade_unsold > 1 ? 'them' : 'it'} to a processor or buying agent.</span></div></Link>
      )}
      {v.in_transit > 0 && (
        <Link to="/containers" className="alert warn link-alert"><Icon name="truck" /><div><b>{v.in_transit} container{v.in_transit > 1 ? 's are' : ' is'} on the way to you</b><span>Open it to see the driver, the truck and your delivery code.</span></div></Link>
      )}
      <div className="actions">
        <Action to="/orders" icon="cart" title="Order cocoa" text="Ask the hub for containers by grade and date" badge={v.orders_open || null} tone="gold" />
        <Action to="/payments" icon="money" title="Pay farmers" text="Pay within 48 hours of grading" badge={v.payments_due || null} />
        <Action to="/lots" icon="sack" title="My cocoa" text="Every delivery from your farmer groups, and where it is now" />
        <Action to="/containers" icon="box" title="My containers" text="Filling, sealed and on the way" />
        <Action to="/trace" icon="map" title="Traceability" text="Plot locations, ready to download" />
      </div>
      <section className="section">
        <div className="section-head"><h2>Next payments due</h2><Link to="/payments" className="link">See all</Link></div>
        {pays.loading ? <Loading /> : pays.data?.length ? (
          <div className="rows">
            {pays.data.map((p) => {
              const d = dueLabel(p.due_at);
              return (
                <Link to="/payments" key={p.id} className="row">
                  <span className="row-main"><b>{p.farmers?.full_name}</b><small>{p.lots?.code} · {naira(p.amount)}</small></span>
                  <span className="row-side"><span className={'chip ' + d.tone}>{d.text}</span></span>
                </Link>
              );
            })}
          </div>
        ) : <p className="muted">All farmers are paid. Thank you.</p>}
      </section>
    </>
  );
}

/* ---------- farmer ---------- */
function FarmerHome() {
  const { profile } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const me = useData(() => q(supabase.from('farmers').select('full_name, bank_name, account_no, account_name, status, status_reason, farmer_groups(name, clients(name, price_grade1, price_grade2, price_sub))').eq('id', profile.farmer_id).single()), []);
  const lots = useData(() => q(supabase.from('lot_farmers').select('kg, lots(id, code, status, grade, received_at, grades(grade, reason, moisture))').eq('farmer_id', profile.farmer_id)), []);
  const pays = useData(() => q(supabase.from('farmer_payments').select('id, lot_id, amount, kg, due_at, status, transfer_ref, paid_at, clients(name)').eq('farmer_id', profile.farmer_id)), []);

  if (me.loading || lots.loading || pays.loading) return <Loading />;
  if (me.error) return <ErrorBox error={me.error} />;
  const sorted = [...(lots.data || [])].filter((x) => x.lots).sort((a, b) => new Date(b.lots.received_at) - new Date(a.lots.received_at));
  const latest = sorted[0];
  const pay = latest && pays.data.find((p) => p.lot_id === latest.lots.id);
  const toConfirm = pays.data.filter((p) => p.status === 'paid');
  const owed = pays.data.filter((p) => p.status === 'due').reduce((s, p) => s + Number(p.amount), 0);

  async function confirm(p, yes) {
    setBusy(p.id + yes);
    try { await rpc('confirm_payment', { p_payment: p.id, p_received: yes }); toast(yes ? 'Thank you. Payment confirmed.' : 'We have told the hub. They will follow up.', yes ? 'ok' : 'bad'); pays.reload(); }
    catch (e) { toast(e.message, 'bad'); }
    setBusy(null);
  }

  return (
    <>
      {toConfirm.map((p) => (
        <div key={p.id} className="confirm-card">
          <Icon name="money" size={28} />
          <div>
            <b>{p.clients?.name} says they paid you {naira(p.amount)}</b>
            <span>Transfer reference {p.transfer_ref || '—'} · {when(p.paid_at)}. Did the money reach your account?</span>
            <div className="btn-row">
              <Btn icon="check" busy={busy === p.id + true} onClick={() => confirm(p, true)}>Yes, I got it</Btn>
              <Btn kind="ghost" busy={busy === p.id + false} onClick={() => confirm(p, false)}>No, not yet</Btn>
            </div>
          </div>
        </div>
      ))}
      {me.data.status === 'suspended' && (
        <div className="alert bad"><Icon name="ban" /><div><b>Your account is suspended</b><span>The hub cannot take new cocoa from you for now{me.data.status_reason ? `: ${me.data.status_reason}` : ''}. You will still be paid for cocoa already delivered. Talk to the hub manager.</span></div></div>
      )}
      {!me.data.account_no && (
        <Link to="/payout" className="alert warn link-alert"><Icon name="bank" /><div><b>Add your bank account</b><span>Exporters pay you straight into it. Tap here to add it.</span></div></Link>
      )}

      {me.data.farmer_groups?.clients && (() => { const c = me.data.farmer_groups.clients; return (
        <Card className="soft buyer-card">
          <p className="eyebrow">Your buyer this season</p>
          <h3>{c.name} pays</h3>
          <div className="buyer-prices"><span>Grade I <b>{naira(c.price_grade1)}/kg</b></span><span>Grade II <b>{naira(c.price_grade2)}/kg</b></span><span>Sub-grade <b>{naira(c.price_sub)}/kg</b></span></div>
          <p className="small muted">This is the price today. The price on the day you deliver is the one you are paid, even if it changes later. The hub takes nothing from you.</p>
        </Card>); })()}
      {latest ? (
        <Card className="farmer-hero">
          <div className="fh-top">
            <span className="muted small">Latest delivery · {when(latest.lots.received_at)}</span>
            <span className="muted small">Lot {latest.lots.code}</span>
          </div>
          <div className="fh-grid">
            <div><small>Your cocoa</small><b>{kg(latest.kg)}</b></div>
            <div><small>Grade</small><b><GradeChip grade={latest.lots.grade} /></b></div>
            <div><small>{pay?.status === 'confirmed' ? 'You were paid' : 'You are owed'}</small><b className="gold">{pay ? naira(pay.amount) : '—'}</b></div>
          </div>
          {latest.lots.status === 'received' && <p className="fh-note">Your cocoa is waiting to be graded. You will see the grade here.</p>}
          {latest.lots.status === 'referee' && <p className="fh-note">Two graders checked your cocoa and got different results, so a third grader is checking it again. You do not need to do anything.</p>}
          {latest.lots.status === 'hold' && <p className="fh-note warn-text">Your cocoa needs more drying ({latest.lots.grades?.[0]?.reason || 'moisture too high'}). Bring it back when it rattles.</p>}
          {pay && <p className="fh-note small muted">How it was worked out: {payMath(pay)} ({latest.lots.grade} price) = {naira(pay.amount)}</p>}
          {pay && pay.status === 'due' && <p className="fh-note"><Icon name="clock" size={16} /> {pay.clients?.name} must pay you by {when(pay.due_at)} ({dueLabel(pay.due_at).text}).</p>}
          {pay && pay.status === 'confirmed' && <p className="fh-note ok-text"><Icon name="check" size={16} /> Paid and confirmed by you.</p>}
        </Card>
      ) : <Card><p className="muted">No deliveries yet. When you bring cocoa to the hub, it will show here.</p></Card>}

      <div className="stats">
        <Stat icon="money" label="Waiting to be paid" value={naira(owed)} tone={owed ? 'warn' : 'ok'} to="/payments" />
        <Stat icon="sack" label="Deliveries" value={sorted.length} />
        <Stat icon="users" label="Your group" value={me.data.farmer_groups?.name || '—'} text />
      </div>

      <div className="actions">
        <Action to="/payments" icon="money" title="My money" text="Every payment and its status" />
        <Action to="/payout" icon="bank" title="My bank account" text={me.data.account_no ? `${me.data.bank_name} ····${me.data.account_no.slice(-4)}` : 'Not added yet'} />
      </div>
    </>
  );
}

/* ---------- truck driver ---------- */
function DriverHome() {
  const toast = useToast();
  const trips = useData(() => rpc('my_trips'), []);
  const [code, setCode] = useState('');
  const [rcv, setRcv] = useState({ name: '', position: '', phone: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  if (trips.loading) return <Loading />;
  if (trips.error) return <ErrorBox error={trips.error} retry={trips.reload} />;
  const now = trips.data.find((t) => t.status === 'dispatched');
  async function deliver(e) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      const ph = rcv.phone.trim() ? normalisePhone(rcv.phone) : null;
      if (rcv.phone.trim() && !ph) { setMsg('That phone number does not look right. Leave it empty if they will not give one.'); setBusy(false); return; }
      const r = await rpc('confirm_delivery', { p_container: now.id, p_code: code, p_name: rcv.name, p_position: rcv.position, p_phone: ph });
      if (r.ok) { toast('Delivered. Thank you, safe journey back.'); setCode(''); setRcv({ name: '', position: '', phone: '' }); }
      else setMsg(r.message);
      await trips.reload();
    } catch (x) { setMsg(x.message); }
    setBusy(false);
  }
  return (
    <>
      {now ? (
        <Card className="trip-hero">
          <div className="fh-top"><span className="muted small">Left the hub {when(now.dispatched_at)}</span><span className="chip info">On the road</span></div>
          <div className="trip-dest"><Icon name="pin" size={26} /><div><small>Take it to</small><b>{now.destination}</b><span>{now.exporter}</span></div></div>
          <div className="fh-grid">
            <div><small>Waybill</small><b>{now.waybill}</b></div>
            <div><small>Container</small><b>{now.code}</b></div>
            <div><small>Seal number</small><b>{now.seal_no}</b></div>
            <div><small>Load</small><b>{now.bags} bags · {now.grade}</b></div>
            <div><small>Truck</small><b>{now.truck_plate}</b></div>
          </div>
          <form className="deliver" onSubmit={deliver}>
            <div className="deliver-head"><b>At the gate</b><span>Ask {now.exporter}’s staff to check the seal. Then write down who is receiving it and ask them for the 6-digit delivery code.</span></div>
            <div className="recv">
              <Field label="Name of person receiving"><input value={rcv.name} onChange={(e) => setRcv({ ...rcv, name: e.target.value })} placeholder="Full name" disabled={now.tries_left === 0} /></Field>
              <Field label="Their position"><input list="positions" value={rcv.position} onChange={(e) => setRcv({ ...rcv, position: e.target.value })} placeholder="e.g. Warehouse manager" disabled={now.tries_left === 0} /></Field>
              <Field label="Their phone (optional)"><input inputMode="tel" value={rcv.phone} onChange={(e) => setRcv({ ...rcv, phone: e.target.value })} placeholder="0803 123 4567" disabled={now.tries_left === 0} /></Field>
              <datalist id="positions">{POSITIONS.map((x) => <option key={x} value={x} />)}</datalist>
            </div>
            <label htmlFor="dcode" className="small muted">Delivery code from {now.exporter}</label>
            <div className="inline-form">
              <input id="dcode" className="pin wide" inputMode="numeric" maxLength={6} placeholder="••••••" value={code} disabled={now.tries_left === 0} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
              <Btn icon="check" busy={busy} disabled={code.length !== 6 || rcv.name.trim().length < 3 || !rcv.position.trim() || now.tries_left === 0}>Delivered</Btn>
            </div>
            {msg && <p className="bad-text small">{msg}</p>}
            {now.tries_left === 0 && !msg && <p className="bad-text small">Locked after 5 wrong codes. Call the hub manager.</p>}
          </form>
        </Card>
      ) : <Card><Empty icon="truck" title="No trip right now" text="When the hub gives you a container, it will show here with where to take it." /></Card>}
      <TripHistory trips={trips.data} />
    </>
  );
}

const hours = (a, b) => { const h = (new Date(b || Date.now()) - new Date(a)) / 36e5; return h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${h.toFixed(1)} h` : `${Math.round(h / 24)} days`; };

/* every trip a driver has been given, newest first: on the road and delivered */
export function TripHistory({ trips, title = 'Trip history' }) {
  const all = [...trips].sort((x, y) => new Date(y.dispatched_at) - new Date(x.dispatched_at));
  const done = all.filter((t) => t.status === 'delivered');
  const avg = done.length ? done.reduce((a, t) => a + (new Date(t.delivered_at) - new Date(t.dispatched_at)), 0) / done.length / 36e5 : null;
  return (
    <section className="section">
      <div className="section-head"><h2>{title}</h2></div>
      <div className="stats">
        <Stat icon="truck" label="Trips given" value={all.length} />
        <Stat icon="check" label="Delivered" value={done.length} tone="ok" />
        <Stat icon="clock" label="On the road now" value={all.length - done.length} tone={all.length - done.length ? 'warn' : ''} />
        <Stat icon="activity" label="Average trip" value={avg == null ? '—' : avg < 48 ? `${avg.toFixed(1)} h` : `${Math.round(avg / 24)} days`} />
      </div>
      {all.length ? (
        <div className="trips">
          {all.map((t) => {
            const live = t.status !== 'delivered';
            return (
              <div className={'trip' + (live ? ' live' : '')} key={t.id || t.waybill}>
                <div className="trip-top"><b>{t.waybill}</b>{live ? <Chip tone="info">On the road</Chip> : <Chip status="delivered" />}</div>
                <div className="trip-route">
                  <span><small>Left the hub</small><b>{when(t.dispatched_at)}</b></span>
                  <span className="trip-arrow"><Icon name="arrow" size={16} /><small>{live ? `${hours(t.dispatched_at)} so far` : hours(t.dispatched_at, t.delivered_at)}</small></span>
                  <span><small>{live ? 'Going to' : 'Delivered'}</small><b>{live ? t.destination : when(t.delivered_at)}</b></span>
                </div>
                <small className="muted">{t.code}{t.exporter ? ` · ${t.exporter}` : ''}{!live ? ` · ${t.destination}` : ''}{t.truck_plate ? ` · truck ${t.truck_plate}` : ''}</small>
                {t.received_name && <small>Received by <b>{t.received_name}</b>, {t.received_position}</small>}
              </div>
            );
          })}
        </div>
      ) : <p className="muted">No trips yet. Each container you are given is recorded here.</p>}
    </section>
  );
}
