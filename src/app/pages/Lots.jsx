import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { q, supabase, useData, kg, naira, when, dueLabel } from '../lib.js';
import { Chip, Empty, ErrorBox, GradeChip, Icon, Loading, Page, Search, Sheet, Stat } from '../ui.jsx';

const FILTERS = [['all', 'All'], ['received', 'Waiting'], ['graded', 'Graded'], ['hold', 'On hold'], ['referee', 'Referee check'], ['allocated', 'In container'], ['shipped', 'Shipped']];

export default function Lots() {
  const { profile } = useAuth();
  const [params, setParams] = useSearchParams();
  const [term, setTerm] = useState('');
  const [filter, setFilter] = useState('all');
  const [open, setOpen] = useState(null);
  const lots = useData(() => q(supabase.from('lots').select('id, code, client_id, sample_code, bags, net_kg, status, grade, received_at, store_slot, due_out_at, farmer_groups(name), clients(name), container_lots(containers(code, status, orders(code)))').order('received_at', { ascending: false })), []);
  const groups = useData(() => profile.role === 'client' ? q(supabase.from('farmer_groups').select('name, lga').order('name')) : Promise.resolve([]), []);

  useEffect(() => {
    const c = params.get('open');
    if (c && lots.data) { const l = lots.data.find((x) => x.code === c); if (l) setOpen(l); }
  }, [params, lots.data]);

  const isClient = profile.role === 'client';
  const sold = (l) => isClient && l.client_id !== profile.client_id; // a Sub-grade lot this exporter sold on
  const list = (lots.data || []).filter((l) =>
    (filter === 'all' || (!sold(l) && l.status === filter)) &&
    (!term || [l.code, l.farmer_groups?.name, l.clients?.name, l.grade].join(' ').toLowerCase().includes(term.toLowerCase())));
  const box = (l) => { const x = l.container_lots; return (Array.isArray(x) ? x[0] : x)?.containers; }; // one lot sits in at most one container
  const t = (pred) => (lots.data || []).filter((l) => !sold(l) && pred(l)).reduce((a, l) => a + Number(l.net_kg || 0), 0) / 1000;
  const fmt = (x) => x.toLocaleString('en-NG', { maximumFractionDigits: 1 }) + ' t';

  return (
    <Page title={isClient ? 'My cocoa' : 'Lots'}
      sub={isClient
        ? 'A lot is one delivery of dry beans that one of your farmer groups brought to the hub. It is weighed, graded, then packed into your containers. Tap a lot to see its farmers, cut test and what you owe them.'
        : 'Every delivery to the hub. Tap one to see its farmers, grade and payments.'}>
      {isClient && !lots.loading && (
        <>
          <div className="stats">
            <Stat icon="clock" label="Waiting to be graded" value={fmt(t((l) => ['received', 'hold', 'referee'].includes(l.status)))} tone="warn" />
            <Stat icon="check" label="Graded, ready to pack" value={fmt(t((l) => l.status === 'graded'))} tone="ok" />
            <Stat icon="box" label="In your containers" value={fmt(t((l) => l.status === 'allocated'))} />
            <Stat icon="truck" label="Shipped" value={fmt(t((l) => l.status === 'shipped'))} tone="gold" />
          </div>
          {groups.data?.length > 0 && (
            <p className="muted small groups-line"><Icon name="users" size={15} /> Your farmer groups this season: {groups.data.map((g) => `${g.name} (${g.lga})`).join(' · ')}</p>
          )}
        </>
      )}
      <div className="toolbar">
        <Search value={term} onChange={setTerm} placeholder="Search lot code, group or grade" />
        <div className="filters">
          {FILTERS.map(([k, l]) => <button key={k} className={'pill' + (filter === k ? ' on' : '')} onClick={() => setFilter(k)}>{l}</button>)}
        </div>
      </div>
      {lots.loading ? <Loading /> : lots.error ? <ErrorBox error={lots.error} retry={lots.reload} /> : list.length === 0 ? <Empty icon="sack" title="No lots match" text="Try another search or filter." /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Lot</th><th>Group</th>{!isClient && <th>Exporter</th>}<th className="num">Bags</th><th className="num">Weight</th><th>Grade</th><th>Status</th><th>Container · order</th><th>Store</th><th>Received</th></tr></thead>
            <tbody>
              {list.map((l) => (
                <tr key={l.id} onClick={() => setOpen(l)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setOpen(l)}>
                  <td><b>{l.code}</b></td>
                  <td>{l.farmer_groups?.name}</td>
                  {!isClient && <td>{l.clients?.name}</td>}
                  <td className="num">{l.bags}</td>
                  <td className="num">{kg(l.net_kg)}</td>
                  <td><GradeChip grade={l.grade} /></td>
                  <td>{sold(l) ? <span className="chip">Sold on</span> : <Chip status={l.status} />}</td>
                  <td>{box(l) ? <><b>{box(l).code}</b>{box(l).orders?.code && <small className="muted"> · {box(l).orders.code}</small>}</> : <span className="muted">—</span>}</td>
                  <td>{sold(l) ? <span className="muted">—</span> : l.store_slot || '—'}{!sold(l) && overdue(l) && <span className="chip warn" style={{ marginLeft: 6 }}>Past due-out</span>}</td>
                  <td className="muted">{when(l.received_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Sheet open={!!open} onClose={() => { setOpen(null); if (params.get('open')) setParams({}); }} title={open ? `Lot ${open.code}` : ''} wide>
        {open && <LotDetail lot={open} />}
      </Sheet>
    </Page>
  );
}

function LotDetail({ lot }) {
  const d = useData(() => Promise.all([
    q(supabase.from('lot_farmers').select('kg, farmers(full_name, phone)').eq('lot_id', lot.id)),
    q(supabase.from('grades').select('*').eq('lot_id', lot.id).order('graded_at', { ascending: false })),
    q(supabase.from('farmer_payments').select('id, amount, status, due_at, transfer_ref, farmers(full_name)').eq('lot_id', lot.id)),
    q(supabase.from('container_lots').select('containers(code, status)').eq('lot_id', lot.id)),
  ]), [lot.id]);
  if (d.loading) return <Loading />;
  if (d.error) return <ErrorBox error={d.error} />;
  const [farmers, grades, pays, cont] = d.data;
  const g = grades[0];
  return (
    <div className="stack">
      <div className="summary">
        <div><small>Group</small><b>{lot.farmer_groups?.name}</b></div>
        <div><small>Exporter</small><b>{lot.clients?.name}</b></div>
        <div><small>Bags · weight</small><b>{lot.bags} · {kg(lot.net_kg)}</b></div>
        <div><small>Status</small><b><Chip status={lot.status} /></b></div>
        <div><small>Grade</small><b><GradeChip grade={lot.grade} /></b></div>
        <div><small>Container</small><b>{cont[0]?.containers?.code || '—'}</b></div>
        <div><small>Store</small><b>{lot.store_slot || '—'}</b></div>
        <div><small>Due out</small><b>{lot.due_out_at ? when(lot.due_out_at) : '—'}{overdue(lot) ? ' · overdue' : ''}</b></div>
      </div>
      {g && (
        <div className="cut-test">
          <h3>Cut test <small className="muted">· {when(g.graded_at)}</small></h3>
          <div className="cut-grid">
            {[['Moisture', g.moisture, '%'], ['Foreign matter', g.foreign_matter, '%'], ['Mouldy', g.mouldy, '%'], ['Slaty', g.slaty, '%'], ['Defective', g.defective, '%'], ['Bean count', g.bean_count, '']].map(([l, val, u]) => (
              <div key={l}><small>{l}</small><b>{val ?? '—'}{u}</b></div>
            ))}
          </div>
          {g.reason && <p className="muted small">{g.reason}</p>}
        </div>
      )}
      <h3>Farmers in this lot</h3>
      <div className="rows compact">
        {farmers.map((f, i) => {
          const p = pays.find((x) => x.farmers?.full_name === f.farmers?.full_name);
          const due = p?.status === 'due' ? dueLabel(p.due_at) : null;
          return (
            <div className="row" key={i}>
              <span className="row-main"><b>{f.farmers?.full_name}</b><small>{kg(f.kg)}</small></span>
              <span className="row-side">
                {p ? <><b>{naira(p.amount)}</b>{due ? <span className={'chip ' + due.tone}>{due.text}</span> : <Chip status={p.status} />}</> : <small className="muted">No payment yet</small>}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** a lot still in the hub after its 14 included storage days */
function overdue(l) {
  return ['received', 'hold', 'referee', 'graded', 'allocated'].includes(l.status) && l.due_out_at && new Date(l.due_out_at) < new Date();
}
