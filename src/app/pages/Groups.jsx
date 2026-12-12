import React, { useState } from 'react';
import { q, rpc, supabase, useData, when } from '../lib.js';
import { Btn, Chip, Empty, ErrorBox, Field, Loading, Page, Sheet, useToast } from '../ui.jsx';

/* A farmer group (co-op) sells all its cocoa to one exporter for the season.
   That link decides whose lots a delivery becomes when it is received at the hub. */
export default function Groups() {
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const d = useData(() => Promise.all([
    q(supabase.from('farmer_groups').select('id, name, lga, client_id, client_since, clients(name), farmers(id, status), lots(id, status)').order('name')),
    q(supabase.from('clients').select('id, name, status').eq('status', 'approved').order('name')),
  ]), []);
  const [groups, clients] = d.data || [[], []];

  return (
    <Page title="Farmer groups" sub="Each group of farmers sells to one exporter for the season. Cocoa a group delivers becomes that exporter's lot the moment it is received."
      actions={<Btn icon="plus" onClick={() => setAdding(true)}>Add a group</Btn>}>
      {d.loading ? <Loading /> : d.error ? <ErrorBox error={d.error} retry={d.reload} /> : groups.length === 0 ? <Empty icon="users" title="No groups yet" /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Group</th><th>Area (LGA)</th><th className="num">Farmers</th><th className="num">Deliveries</th><th>Sells to</th><th></th></tr></thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.id}>
                  <td><b>{g.name}</b></td>
                  <td>{g.lga}</td>
                  <td className="num">{g.farmers.filter((f) => f.status === 'active').length} active · {g.farmers.length}</td>
                  <td className="num">{g.lots.length}</td>
                  <td>{g.clients ? <><b>{g.clients.name}</b>{g.client_since && <small className="muted block">since {when(g.client_since)}</small>}</> : <Chip tone="warn">No exporter</Chip>}</td>
                  <td><button className="link" onClick={() => setEditing(g)}>Change exporter</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a farmer group">
        <NewGroup clients={clients} toast={toast} onDone={() => { setAdding(false); d.reload(); }} />
      </Sheet>
      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing ? `${editing.name}: exporter` : ''} center>
        {editing && <ChangeClient g={editing} clients={clients} toast={toast} onDone={() => { setEditing(null); d.reload(); }} />}
      </Sheet>
    </Page>
  );
}

function NewGroup({ clients, toast, onDone }) {
  const [f, setF] = useState({ name: '', lga: '', client: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function go(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await rpc('create_group', { p_name: f.name, p_lga: f.lga, p_client: f.client || null }); toast(`${f.name} added`); onDone(); }
    catch (x) { setErr(x.message); }
    setBusy(false);
  }
  return (
    <form className="stack" onSubmit={go}>
      <Field label="Group name"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Owo Cocoa Farmers Union" required /></Field>
      <Field label="Local government area"><input value={f.lga} onChange={(e) => setF({ ...f, lga: e.target.value })} placeholder="e.g. Owo" required /></Field>
      <Field label="Sells to (this season)" hint="Record the exporter the group signed with. You can leave it empty and set it later.">
        <select value={f.client} onChange={(e) => setF({ ...f, client: e.target.value })}>
          <option value="">No exporter yet</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </Field>
      {err && <ErrorBox error={err} />}
      <Btn busy={busy} className="block big" icon="check">Add group</Btn>
    </form>
  );
}

function ChangeClient({ g, clients, toast, onDone }) {
  const [client, setClient] = useState(g.client_id || '');
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try { await rpc('set_group_client', { p_group: g.id, p_client: client || null }); toast('Exporter updated'); onDone(); }
    catch (e) { toast(e.message, 'bad'); }
    setBusy(false);
  }
  return (
    <div className="stack">
      <Field label="Sells to">
        <select value={client} onChange={(e) => setClient(e.target.value)}>
          <option value="">No exporter</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </Field>
      <p className="muted small">Only change this when the group's contract changes. Cocoa already received stays with the exporter it was received for. While a group has no exporter, the hub cannot receive its cocoa.</p>
      <div className="btn-row end">
        <Btn busy={busy} disabled={client === (g.client_id || '')} onClick={go}>Save</Btn>
      </div>
    </div>
  );
}
