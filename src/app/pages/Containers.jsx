import React, { useState } from 'react';
import { useAuth } from '../auth.jsx';
import { q, rpc, supabase, useData, kg, when } from '../lib.js';
import { Btn, Card, Chip, Empty, ErrorBox, Field, GradeChip, Icon, Loading, Page, Progress, Sheet, useToast } from '../ui.jsx';

const FULL = 200;

export default function Containers() {
  const { profile } = useAuth();
  const canEdit = profile.role === 'hub_manager';
  const toast = useToast();
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  const list = useData(() => q(supabase.from('containers').select('id, code, grade, status, fpis, naqs, seal_no, sealed_at, dispatched_at, created_at, clients(id, name), container_lots(lots(bags, net_kg))').order('created_at', { ascending: false })), []);
  const open = list.data?.find((c) => c.id === openId);

  return (
    <Page title="Containers" sub="A container is sealed at exactly 200 bags, after FPIS and NAQS checks, with every farmer paid."
      actions={canEdit && <Btn icon="plus" onClick={() => setCreating(true)}>New container</Btn>}>
      {list.loading ? <Loading /> : list.error ? <ErrorBox error={list.error} retry={list.reload} /> : list.data.length === 0 ? <Empty icon="box" title="No containers yet" /> : (
        <div className="cont-grid">
          {list.data.map((c) => {
            const bags = c.container_lots.reduce((s, x) => s + (x.lots?.bags || 0), 0);
            return (
              <button key={c.id} className="cont-card" onClick={() => setOpenId(c.id)}>
                <div className="cont-top"><b>{c.code}</b><Chip status={c.status} /></div>
                <small className="muted">{c.clients?.name} · <GradeChip grade={c.grade} /></small>
                <div className="cont-bags"><b>{bags}</b><span>/ {FULL} bags</span></div>
                <Progress value={bags} max={FULL} tone={bags === FULL ? 'ok' : ''} />
                <div className="checks">
                  <span className={c.fpis ? 'on' : ''}><Icon name={c.fpis ? 'check' : 'clock'} size={14} /> FPIS</span>
                  <span className={c.naqs ? 'on' : ''}><Icon name={c.naqs ? 'check' : 'clock'} size={14} /> NAQS</span>
                  {c.seal_no && <span className="on"><Icon name="seal" size={14} /> {c.seal_no}</span>}
                </div>
              </button>
            );
          })}
        </div>
      )}
      <Sheet open={!!open} onClose={() => setOpenId(null)} title={open ? `Container ${open.code}` : ''} wide>
        {open && <ContainerDetail c={open} canEdit={canEdit} onChange={list.reload} toast={toast} />}
      </Sheet>
      <Sheet open={creating} onClose={() => setCreating(false)} title="New container">
        <NewContainer onDone={(id) => { setCreating(false); list.reload().then(() => setOpenId(id)); }} toast={toast} />
      </Sheet>
    </Page>
  );
}

function NewContainer({ onDone, toast }) {
  const clients = useData(() => q(supabase.from('clients').select('id, name').eq('status', 'approved').order('name')), []);
  const [client, setClient] = useState('');
  const [grade, setGrade] = useState('Grade I');
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try { const id = await rpc('create_container', { p_client: client, p_grade: grade }); toast('Container created'); onDone(id); }
    catch (e) { toast(e.message, 'bad'); }
    setBusy(false);
  }
  return (
    <div className="stack">
      <Field label="Exporter">
        <select value={client} onChange={(e) => setClient(e.target.value)}>
          <option value="">Choose…</option>
          {clients.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </Field>
      <Field label="Grade" hint="Only lots of this grade can go in.">
        <div className="seg">
          {['Grade I', 'Grade II', 'Sub-grade'].map((g) => <button type="button" key={g} className={grade === g ? 'on' : ''} onClick={() => setGrade(g)}>{g}</button>)}
        </div>
      </Field>
      <Btn busy={busy} disabled={!client} onClick={go} className="block">Create container</Btn>
    </div>
  );
}

function ContainerDetail({ c, canEdit, onChange, toast }) {
  const [busy, setBusy] = useState(null);
  const [seal, setSeal] = useState('');
  const d = useData(() => Promise.all([
    q(supabase.from('container_lots').select('lot_id, lots(id, code, bags, net_kg, grade, farmer_groups(name))').eq('container_id', c.id)),
    canEdit && c.status === 'building'
      ? q(supabase.from('lots').select('id, code, bags, net_kg, farmer_groups(name)').eq('status', 'graded').eq('client_id', c.clients.id).eq('grade', c.grade).order('code'))
      : Promise.resolve([]),
  ]), [c.id, c.status, c.fpis, c.naqs]);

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
  const left = FULL - bags;
  const steps = [
    { done: bags === FULL, label: `Fill to ${FULL} bags`, detail: `${bags} of ${FULL}` },
    { done: c.fpis, label: 'FPIS inspection recorded' },
    { done: c.naqs, label: 'NAQS phytosanitary check recorded' },
    { done: c.status !== 'building', label: 'Sealed', detail: c.seal_no ? `Seal ${c.seal_no} · ${when(c.sealed_at)}` : '' },
    { done: c.status === 'dispatched', label: 'Dispatched to port', detail: c.dispatched_at ? when(c.dispatched_at) : '' },
  ];

  return (
    <div className="stack">
      <div className="summary">
        <div><small>Exporter</small><b>{c.clients?.name}</b></div>
        <div><small>Grade</small><b><GradeChip grade={c.grade} /></b></div>
        <div><small>Status</small><b><Chip status={c.status} /></b></div>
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
          <h3>Add a lot <small className="muted">· {c.grade}, {c.clients?.name}, {left} bags of space</small></h3>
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
            <h3>Checks</h3>
            <div className="btn-row">
              <Btn kind={c.fpis ? 'ok' : 'ghost'} icon={c.fpis ? 'check' : 'clock'} busy={busy === 'fpis'} onClick={() => act('fpis', () => rpc('set_container_checks', { p_container: c.id, p_fpis: !c.fpis, p_naqs: c.naqs }), 'FPIS updated')}>FPIS {c.fpis ? 'done' : 'not done'}</Btn>
              <Btn kind={c.naqs ? 'ok' : 'ghost'} icon={c.naqs ? 'check' : 'clock'} busy={busy === 'naqs'} onClick={() => act('naqs', () => rpc('set_container_checks', { p_container: c.id, p_fpis: c.fpis, p_naqs: !c.naqs }), 'NAQS updated')}>NAQS {c.naqs ? 'done' : 'not done'}</Btn>
            </div>
            <h3>Seal</h3>
            <div className="inline-form">
              <input placeholder="Seal number, e.g. P2P-004418" value={seal} onChange={(e) => setSeal(e.target.value)} aria-label="Seal number" />
              <Btn icon="seal" busy={busy === 'seal'} disabled={!seal.trim()} onClick={() => act('seal', () => rpc('seal_container', { p_container: c.id, p_seal: seal.trim() }), 'Container sealed')}>Seal</Btn>
            </div>
            <small className="muted">The system will refuse to seal if bags are not exactly {FULL}, checks are missing, or a farmer has been waiting more than 72 hours for payment.</small>
          </Card>
        </>
      )}
      {canEdit && c.status === 'sealed' && (
        <Btn icon="truck" busy={busy === 'go'} className="block big" onClick={() => act('go', () => rpc('dispatch_container', { p_container: c.id }), 'Dispatched to port')}>Dispatch to port</Btn>
      )}
    </div>
  );
}
