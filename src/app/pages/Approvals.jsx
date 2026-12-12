import React, { useState } from 'react';
import { q, rpc, supabase, useData, naira, when } from '../lib.js';
import { Btn, Card, Chip, Empty, ErrorBox, Loading, Page, useToast } from '../ui.jsx';

export default function Approvals() {
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const c = useData(() => q(supabase.from('clients').select('*').order('created_at', { ascending: false })), []);
  const pending = (c.data || []).filter((x) => x.status === 'pending');
  const others = (c.data || []).filter((x) => x.status !== 'pending');
  async function approve(x) {
    setBusy(x.id);
    try { await rpc('approve_client', { p_client: x.id }); toast(`${x.name} approved`); c.reload(); } catch (e) { toast(e.message, 'bad'); }
    setBusy(null);
  }
  return (
    <Page title="Approvals" sub="Exporters who asked to work with the hub. Only approved exporters can have cocoa received for them.">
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
              <thead><tr><th>Company</th><th>Type</th><th>Deal</th><th className="num">Grade I /kg</th><th className="num">Grade II /kg</th><th className="num">Sub-grade /kg</th><th>Status</th></tr></thead>
              <tbody>
                {others.map((x) => (
                  <tr key={x.id}><td><b>{x.name}</b></td><td>{x.kind}</td><td>{x.deal === 'season' ? 'Season' : 'Rate card'}</td>
                    <td className="num">{naira(x.price_grade1)}</td><td className="num">{naira(x.price_grade2)}</td><td className="num">{naira(x.price_sub)}</td><td><Chip status={x.status} /></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Page>
  );
}
