import React, { useState } from 'react';
import { q, supabase, useData, when } from '../lib.js';
import { Empty, ErrorBox, Icon, Loading, Page, Search } from '../ui.jsx';

const ICON = (a = '') => /grade/i.test(a) ? 'flask' : /receiv|lot/i.test(a) ? 'truck' : /pay/i.test(a) ? 'money' : /container|seal|dispatch/i.test(a) ? 'box' : /farmer|plot|pin/i.test(a) ? 'users' : /client|approv/i.test(a) ? 'shield' : 'activity';

export default function Activity() {
  const [term, setTerm] = useState('');
  const a = useData(() => q(supabase.from('activity_log').select('*').order('at', { ascending: false }).limit(300)), []);
  const rows = (a.data || []).filter((x) => !term || [x.actor_name, x.action, x.detail].join(' ').toLowerCase().includes(term.toLowerCase()));
  return (
    <Page title="Activity" sub="Everything that changed, who did it and when. Nothing can be edited or deleted here.">
      <div className="toolbar"><Search value={term} onChange={setTerm} placeholder="Search person, action or lot" /></div>
      {a.loading ? <Loading /> : a.error ? <ErrorBox error={a.error} /> : rows.length === 0 ? <Empty icon="activity" title="Nothing yet" /> : (
        <ol className="timeline">
          {rows.map((x) => (
            <li key={x.id}>
              <span className="tl-ic"><Icon name={ICON(x.action)} size={16} /></span>
              <div><b>{x.action}</b> <span className="muted">{x.detail}</span><small>{x.actor_name || 'System'} · {when(x.at)}</small></div>
            </li>
          ))}
        </ol>
      )}
    </Page>
  );
}
