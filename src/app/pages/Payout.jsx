import React, { useEffect, useState } from 'react';
import { useAuth } from '../auth.jsx';
import { q, rpc, supabase, useData, BANKS, when } from '../lib.js';
import { Btn, Card, ErrorBox, Field, Icon, Loading, Page, useToast } from '../ui.jsx';

export default function Payout() {
  const { profile } = useAuth();
  const toast = useToast();
  const me = useData(() => q(supabase.from('farmers').select('full_name, bank_name, account_no, account_name, account_changed_at').eq('id', profile.farmer_id).single()), []);
  const [f, setF] = useState({ bank: '', acct: '', name: '' });
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (me.data) { setF({ bank: me.data.bank_name || '', acct: me.data.account_no || '', name: me.data.account_name || me.data.full_name }); setEditing(!me.data.account_no); } }, [me.data]);

  async function save(e) {
    e.preventDefault(); setErr('');
    if (!/^\d{10}$/.test(f.acct)) return setErr('Your account number has 10 digits.');
    setBusy(true);
    try { await rpc('set_payout', { p_bank: f.bank, p_account: f.acct, p_name: f.name.trim() }); toast('Bank account saved'); setEditing(false); me.reload(); }
    catch (e2) { setErr(e2.message); }
    setBusy(false);
  }
  if (me.loading) return <Loading />;
  if (me.error) return <ErrorBox error={me.error} />;
  return (
    <Page title="My bank account" sub="Exporters pay you straight into this account. Pod2Port never holds your money.">
      {!editing && me.data.account_no ? (
        <Card className="bank-card">
          <Icon name="bank" size={30} />
          <div><b>{me.data.bank_name}</b><span className="acct">{me.data.account_no}</span><small>{me.data.account_name}</small>
            {me.data.account_changed_at && <small className="muted">Last changed {when(me.data.account_changed_at)}</small>}</div>
          <Btn kind="ghost" onClick={() => setEditing(true)}>Change</Btn>
        </Card>
      ) : (
        <form className="card stack narrow-form" onSubmit={save}>
          {err && <div className="error-box"><Icon name="alert" /><span>{err}</span></div>}
          <Field label="Bank"><select value={f.bank} onChange={(e) => setF({ ...f, bank: e.target.value })} required><option value="">Choose your bank…</option>{BANKS.map((b) => <option key={b}>{b}</option>)}</select></Field>
          <Field label="Account number" hint="10 digits"><input inputMode="numeric" maxLength={10} value={f.acct} onChange={(e) => setF({ ...f, acct: e.target.value.replace(/\D/g, '') })} required /></Field>
          <Field label="Name on the account" hint={`Must include your registered name: ${me.data.full_name}`}><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field>
          <div className="btn-row">
            {me.data.account_no && <Btn type="button" kind="ghost" onClick={() => setEditing(false)}>Cancel</Btn>}
            <Btn busy={busy} icon="check">Save account</Btn>
          </div>
          <p className="muted small"><Icon name="shield" size={14} /> To protect you, the account name must match your registered name, and every change is recorded.</p>
        </form>
      )}
    </Page>
  );
}
