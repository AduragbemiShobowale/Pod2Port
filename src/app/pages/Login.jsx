import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase, normalisePhone, phoneEmail, pinPassword, friendly } from '../lib.js';
import { Btn, Field, Icon } from '../ui.jsx';
import BeanField from '../BeanField.jsx';

const DEMO = [
  { label: 'Director', who: 'Tola Adeyemi', email: 'director@demo.pod2port.app', icon: 'shield' },
  { label: 'Hub manager', who: 'Kunle Bamidele', email: 'manager@demo.pod2port.app', icon: 'truck' },
  { label: 'Grader', who: 'Funmi Ojo', email: 'grader@demo.pod2port.app', icon: 'flask' },
  { label: 'Field officer', who: 'Segun Alabi', email: 'officer@demo.pod2port.app', icon: 'users' },
  { label: 'Exporter', who: 'Amaka Eze · Ridgeway', email: 'client@demo.pod2port.app', icon: 'box' },
  { label: 'Processor', who: 'Femi Ojo · Akure Grind', email: 'processor@demo.pod2port.app', icon: 'flask' },
  { label: 'Buying agent', who: 'Kemi Oyelaran · Oyelaran Trading', email: 'agent@demo.pod2port.app', icon: 'cart' },
  { label: 'Farmer', who: 'Bisi Akinola', phone: '08030000001', pin: '1234', icon: 'sack' },
  { label: 'Driver', who: 'Musa Danjuma', phone: '08039990001', pin: '2468', icon: 'truck' },
];

export default function Login() {
  const [mode, setMode] = useState('phone'); // phone | email | signup
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [company, setCompany] = useState('');
  const [name, setName] = useState('');
  const [kind, setKind] = useState('exporter');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const navigate = useNavigate();

  async function signIn(em, pw, tag) {
    setError(''); setBusy(tag);
    const { error } = await supabase.auth.signInWithPassword({ email: em, password: pw });
    if (error) setError(friendly(error.message));
    else navigate('/', { replace: true });
    setBusy(null);
  }
  function phoneSubmit(e) {
    e.preventDefault();
    const p = normalisePhone(phone);
    if (!p) return setError('Enter your phone number, for example 0803 000 0001.');
    if (!/^\d{4}$/.test(pin)) return setError('Your PIN is 4 numbers.');
    signIn(phoneEmail(p), pinPassword(pin, p), 'phone');
  }
  function emailSubmit(e) { e.preventDefault(); signIn(email.trim(), password, 'email'); }
  async function signupSubmit(e) {
    e.preventDefault(); setError('');
    if (!company.trim() || !name.trim()) return setError('Add your company name and your name.');
    if (password.length < 8) return setError('Use a password of at least 8 characters.');
    setBusy('signup');
    const { error } = await supabase.auth.signUp({
      email: email.trim(), password,
      options: { data: { signup: 'client', company: company.trim(), full_name: name.trim(), kind } },
    });
    setBusy(null);
    if (error) return setError(friendly(error.message));
    setDone('Request sent. If email confirmation is switched on, confirm your email, then sign in. The hub team will approve your company.');
  }
  function demo(d) {
    if (d.phone) { const p = normalisePhone(d.phone); return signIn(phoneEmail(p), pinPassword(d.pin, p), d.label); }
    signIn(d.email, 'pod2port-demo', d.label);
  }

  return (
    <div className="login">
      <div className="login-art">
        <BeanField />
        <a href="/"><img src="/brand/pod2port-horizontal-white.svg" alt="Pod2Port — From African Pods to Global Markets" className="login-logo" /></a>
        <div>
          <h1>The Lot Register</h1>
          <p>Every sack received, graded, paid for and shipped, all in one place.</p>
          <ul>
            <li><Icon name="check" size={18} /> Farmers see their grade and their money</li>
            <li><Icon name="check" size={18} /> Exporters pay farmers within 48 hours</li>
            <li><Icon name="check" size={18} /> Every bag traced to a mapped plot</li>
          </ul>
        </div>
        <a href="/" className="login-back"><Icon name="back" size={16} /> Back to the website</a>
      </div>

      <div className="login-panel">
        <div className="login-box">
          <h2>{mode === 'signup' ? 'Request a buyer account' : 'Sign in'}</h2>
          {mode !== 'signup' && (
            <div className="seg" role="tablist">
              <button role="tab" aria-selected={mode === 'phone'} className={mode === 'phone' ? 'on' : ''} onClick={() => { setMode('phone'); setError(''); }}><Icon name="phone" size={16} /> Phone &amp; PIN</button>
              <button role="tab" aria-selected={mode === 'email'} className={mode === 'email' ? 'on' : ''} onClick={() => { setMode('email'); setError(''); }}><Icon name="mail" size={16} /> Email</button>
            </div>
          )}

          {error && <div className="error-box"><Icon name="alert" /> <span>{error}</span></div>}
          {done && <div className="ok-box"><Icon name="check" /> <span>{done}</span></div>}

          {mode === 'phone' && (
            <form onSubmit={phoneSubmit} className="stack">
              <p className="muted small">For farmers and truck drivers. The hub gave you your PIN.</p>
              <Field label="Phone number"><input inputMode="tel" autoComplete="tel" placeholder="0803 000 0001" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
              <Field label="4-digit PIN"><input className="pin" inputMode="numeric" type="password" maxLength={4} placeholder="••••" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} /></Field>
              <Btn busy={busy === 'phone'} className="block big">Sign in</Btn>
            </form>
          )}
          {mode === 'email' && (
            <form onSubmit={emailSubmit} className="stack">
              <p className="muted small">For hub staff and exporters.</p>
              <Field label="Email"><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
              <Field label="Password"><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
              <Btn busy={busy === 'email'} className="block big">Sign in</Btn>
              <button type="button" className="link center" onClick={() => { setMode('signup'); setError(''); }}>New exporter, processor or buying agent? Request an account</button>
            </form>
          )}
          {mode === 'signup' && (
            <form onSubmit={signupSubmit} className="stack">
              <Field label="Company name"><input value={company} onChange={(e) => setCompany(e.target.value)} /></Field>
              <Field label="Company type">
                <select value={kind} onChange={(e) => setKind(e.target.value)}>
                  <option value="exporter">Exporter</option><option value="processor">Processor</option><option value="trader">Licensed buying agent</option>
                </select>
              </Field>
              <Field label="Your name"><input value={name} onChange={(e) => setName(e.target.value)} /></Field>
              <Field label="Work email"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
              <Field label="Password" hint="At least 8 characters"><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
              <Btn busy={busy === 'signup'} className="block big">Send request</Btn>
              <button type="button" className="link center" onClick={() => { setMode('email'); setError(''); setDone(''); }}>I already have an account</button>
            </form>
          )}

          <div className="demo">
            <div className="demo-head"><span>Try a demo account</span><small>One click, no typing</small></div>
            <div className="demo-grid">
              {DEMO.map((d) => (
                <button key={d.label} className="demo-btn" onClick={() => demo(d)} disabled={!!busy}>
                  {busy === d.label ? <span className="spin dark" /> : <Icon name={d.icon} size={18} />}
                  <span><b>{d.label}</b><small>{d.who}</small></span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
