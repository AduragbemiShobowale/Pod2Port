import React, { useState } from 'react';
import { q, rpc, supabase, useData, naira, when } from '../lib.js';
import { useAuth } from '../auth.jsx';
import { PricesCard } from '../Prices.jsx';
import { Btn, Card, Chip, Empty, ErrorBox, Field, Loading, Page, Sheet, useToast } from '../ui.jsx';

export default function Approvals() {
  const toast = useToast();
  const { profile } = useAuth();
  const isDirector = profile.role === 'director';
  const [busy, setBusy] = useState(null);
  const [suspending, setSuspending] = useState(null);
  const [why, setWhy] = useState('');
  const [pricing, setPricing] = useState(null);
  async function setStatus(x, suspend) {
    setBusy('s' + x.id);
    try { await rpc('set_client_status', { p_client: x.id, p_suspend: suspend, p_reason: why }); toast(suspend ? `${x.name} suspended` : `${x.name} restored`); setSuspending(null); setWhy(''); c.reload(); }
    catch (e) { toast(e.message, 'bad'); }
    setBusy(null);
  }
  const c = useData(() => q(supabase.from('clients').select('*').order('created_at', { ascending: false })), []);
  const pending = (c.data || []).filter((x) => x.status === 'pending');
  const others = (c.data || []).filter((x) => x.status !== 'pending');
  async function approve(x) {
    setBusy(x.id);
    try { await rpc('approve_client', { p_client: x.id }); toast(`${x.name} approved`); c.reload(); } catch (e) { toast(e.message, 'bad'); }
    setBusy(null);
  }
  return (
    <Page title="Exporters" sub="Approve companies that ask to work with the hub. Only approved exporters can order, or have cocoa received for them. The director can suspend and restore them.">
      {c.loading ? <Loading /> : c.error ? <ErrorBox error={c.error} /> : (
        <>
          <h2 className="h2">Waiting ({pending.length})</h2>
          {pending.length === 0 ? <Empty icon="check" title="Nobody waiting" text="New requests will show here." /> : (
            <div className="cards">
              {pending.map((x) => (
                <Card key={x.id} className="approve">
                  <div><b>{x.name}</b><small className="muted">{x.kind} · {x.contact_email} · asked {when(x.created_at)}</small><small className="muted">Deal: {x.deal === 'season' ? 'Season contract' : 'Rate card'}</small></div>
                  <Btn icon="check" busy={busy === x.id} onClick={() => approve(x)}>Approve</Btn>
                </Card>
              ))}
            </div>
          )}
          <h2 className="h2">All exporters</h2>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Company</th><th>Type</th><th>Deal</th><th className="num">Grade I /kg</th><th className="num">Grade II /kg</th><th className="num">Sub-grade /kg</th><th className="num">Hub fee /t</th><th>Status</th>{isDirector && <th></th>}</tr></thead>
              <tbody>
                {others.map((x) => (
                  <tr key={x.id}><td><b>{x.name}</b></td><td>{x.kind}</td><td>{x.deal === 'season' ? 'Season' : 'Rate card'}</td>
                    <td className="num">{naira(x.price_grade1)}</td><td className="num">{naira(x.price_grade2)}</td><td className="num">{naira(x.price_sub)}</td><td className="num">{naira(x.fee_per_t)}</td>
                    <td><Chip status={x.status} />{x.status_reason && <small className="muted block">{x.status_reason}</small>}</td>
                    {isDirector && <td className="nowrap"><button className="link" onClick={() => setPricing(x.id)}>Prices</button> · {x.status === 'approved'
                      ? <button className="link bad-text" onClick={() => setSuspending(x)}>Suspend</button>
                      : x.status === 'suspended' ? <Btn kind="ghost" busy={busy === 's' + x.id} onClick={() => setStatus(x, false)}>Restore</Btn> : null}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <Sheet open={!!pricing} onClose={() => setPricing(null)} title="Prices and hub fee" wide>
        {pricing && (c.data || []).find((x) => x.id === pricing) && <PricesCard client={(c.data || []).find((x) => x.id === pricing)} canEdit canFee onSaved={c.reload} />}
      </Sheet>
      <Sheet open={!!suspending} onClose={() => setSuspending(null)} title={suspending ? `Suspend ${suspending.name}?` : ''} center>
        {suspending && (
          <div className="stack">
            <p className="muted small">They will not be able to place orders, and no cocoa can be received for them. Farmers they already owe must still be paid.</p>
            <Field label="Reason" hint="Saved in the activity log."><textarea rows={3} value={why} onChange={(e) => setWhy(e.target.value)} autoFocus /></Field>
            <div className="btn-row end">
              <Btn kind="ghost" onClick={() => setSuspending(null)}>Keep approved</Btn>
              <Btn kind="danger" busy={busy === 's' + suspending.id} disabled={!why.trim()} onClick={() => setStatus(suspending, true)}>Suspend</Btn>
            </div>
          </div>
        )}
      </Sheet>
    </Page>
  );
}
