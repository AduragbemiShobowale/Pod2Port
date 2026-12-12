import React, { useState } from 'react';
import { q, rpc, supabase, useData, when } from '../lib.js';
import { Btn, Chip, Empty, ErrorBox, Loading, Page, useToast } from '../ui.jsx';

const KIND = { exporter: 'Exporter', processor: 'Processor', trader: 'Buying agent', farmer: 'Farmer / group', partner: 'Partner', other: 'Other' };

export default function Enquiries() {
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const [show, setShow] = useState('new');
  const e = useData(() => q(supabase.from('enquiries').select('*').order('created_at', { ascending: false }).limit(300)), []);
  const rows = (e.data || []).filter((x) => show === 'all' || x.status === show);
  async function answer(x) {
    setBusy(x.id);
    try { await rpc('answer_enquiry', { p_id: x.id }); toast('Marked as answered'); await e.reload(); } catch (err) { toast(err.message, 'bad'); }
    setBusy(null);
  }
  const count = (s) => (e.data || []).filter((x) => s === 'all' || x.status === s).length;
  return (
    <Page title="Enquiries" sub="Messages sent from the contact form on the public website. Reply by email or phone, then mark them answered.">
      <div className="seg small-seg">
        {['new', 'answered', 'all'].map((s) => <button key={s} className={show === s ? 'on' : ''} onClick={() => setShow(s)}>{s[0].toUpperCase() + s.slice(1)} ({count(s)})</button>)}
      </div>
      {e.loading ? <Loading /> : e.error ? <ErrorBox error={e.error} /> : rows.length === 0 ? <Empty icon="mail" title="Nothing here" text="New messages from the website show up here." /> : (
        <div className="enq-list">
          {rows.map((x) => (
            <article className="card enq" key={x.id}>
              <div className="enq-top">
                <div><b>{x.name}</b>{x.company && <span className="muted"> · {x.company}</span>}<small className="muted">{when(x.created_at)}</small></div>
                <Chip tone={x.status === 'new' ? 'warn' : 'ok'}>{x.status === 'new' ? 'New' : 'Answered'}</Chip>
              </div>
              <p className="enq-kind"><Chip tone="info">{KIND[x.kind]}</Chip></p>
              <p className="enq-msg">{x.message}</p>
              <div className="enq-foot">
                <a className="link" href={`mailto:${x.email}?subject=${encodeURIComponent('Your enquiry to Pod2Port')}`}>{x.email}</a>
                {x.phone && <a className="link" href={`tel:${x.phone}`}>{x.phone}</a>}
                {x.status === 'new' && <Btn kind="ghost" icon="check" busy={busy === x.id} onClick={() => answer(x)}>Mark answered</Btn>}
                {x.answered_at && <small className="muted">Answered {when(x.answered_at)}</small>}
              </div>
            </article>
          ))}
        </div>
      )}
    </Page>
  );
}
