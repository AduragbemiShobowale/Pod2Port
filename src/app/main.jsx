import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ROLE_WORDS, roleWord } from './lib.js';
import { AuthProvider, useAuth } from './auth.jsx';
import { Icon, ToastProvider, Loading, Btn, Sheet } from './ui.jsx';
import Login from './pages/Login.jsx';
import Home from './pages/Home.jsx';
import Receive from './pages/Receive.jsx';
import Grade from './pages/Grade.jsx';
import Lots from './pages/Lots.jsx';
import Containers from './pages/Containers.jsx';
import Farmers from './pages/Farmers.jsx';
import Approvals from './pages/Approvals.jsx';
import Activity from './pages/Activity.jsx';
import Enquiries from './pages/Enquiries.jsx';
import Welcome from './Welcome.jsx';
import Payments from './pages/Payments.jsx';
import Trace from './pages/Trace.jsx';
import Payout from './pages/Payout.jsx';
import Orders from './pages/Orders.jsx';
import Drivers from './pages/Drivers.jsx';
import Groups from './pages/Groups.jsx';
import Referee from './pages/Referee.jsx';
import Subgrade from './pages/Subgrade.jsx';
import './app.css';
import { hideSplash } from '../brand/loader.js';

/* navigation per role — kept short on purpose */
const NAV = {
  director: [['/', 'Overview', 'home'], ['/approvals', 'Exporters', 'shield'], ['/orders', 'Orders', 'cart'], ['/lots', 'Lots', 'sack'], ['/referee', 'Referee', 'scale'], ['/containers', 'Containers', 'box'], ['/groups', 'Groups', 'map'], ['/activity', 'Activity', 'activity']],
  hub_manager: [['/', 'Home', 'home'], ['/receive', 'Receive', 'truck'], ['/grade', 'Grade', 'flask'], ['/referee', 'Referee', 'scale'], ['/orders', 'Orders', 'cart'], ['/containers', 'Containers', 'box'], ['/drivers', 'Drivers', 'steer'], ['/farmers', 'Farmers', 'users'], ['/groups', 'Groups', 'map']],
  grader: [['/', 'Home', 'home'], ['/grade', 'Grade', 'flask']],
  field_officer: [['/', 'Home', 'home'], ['/farmers', 'Farmers', 'users']],
  client: [['/', 'Home', 'home'], ['/orders', 'Orders', 'cart'], ['/payments', 'Pay farmers', 'money'], ['/lots', 'My cocoa', 'sack'], ['/subgrade', 'Sub-grade sales', 'arrow'], ['/containers', 'Containers', 'box'], ['/trace', 'Traceability', 'map']],
  farmer: [['/', 'Home', 'home'], ['/payments', 'My money', 'money'], ['/payout', 'Bank account', 'bank']],
  driver: [['/', 'My trips', 'truck']],
};

/* every screen a role may open: its menu, plus screens linked from its home page. Anything else sends you home. */
const EXTRA = {
  director: ['/farmers', '/trace', '/drivers', '/enquiries', '/subgrade'],
  hub_manager: ['/lots', '/approvals', '/enquiries', '/subgrade'],
};
const PAGES = {
  '/receive': Receive, '/grade': Grade, '/lots': Lots, '/containers': Containers, '/farmers': Farmers,
  '/approvals': Approvals, '/orders': Orders, '/drivers': Drivers, '/groups': Groups, '/activity': Activity, '/enquiries': Enquiries, '/payments': Payments, '/trace': Trace, '/payout': Payout, '/referee': Referee, '/subgrade': Subgrade,
};
const allowedFor = (role) => [...(NAV[role] || []).map(([to]) => to), ...(EXTRA[role] || [])];

function SignOutButton({ className = '', light }) {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  async function go() { setBusy(true); navigate('/', { replace: true }); await signOut(); }
  return (
    <>
      <button className={'icon-btn ' + (light ? 'light ' : '') + className} onClick={() => setOpen(true)} title="Sign out" aria-label="Sign out"><Icon name="out" /></button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Sign out?" center>
        <div className="stack">
          <p className="muted">You will need your details again to get back in.</p>
          <div className="btn-row end">
            <Btn kind="ghost" onClick={() => setOpen(false)}>Stay signed in</Btn>
            <Btn icon="out" busy={busy} onClick={go}>Sign out</Btn>
          </div>
        </div>
      </Sheet>
    </>
  );
}

function Shell() {
  const { profile, signOut, session } = useAuth();
  const loc = useLocation();
  const navigate = useNavigate();
  const lastUser = useRef(null);
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  // a different person signed in on this device: always start them on their own home screen
  useEffect(() => {
    if (lastUser.current && lastUser.current !== session.user.id) navigate('/', { replace: true });
    lastUser.current = session.user.id;
  }, [session.user.id, navigate]);
  if (!profile) {
    return (
      <div className="center-screen">
        <div className="card narrow">
          <h2>Your account is not set up yet</h2>
          <p className="muted">You are signed in as {session.user.email}, but this account has no role yet. Ask the hub manager to finish setting it up.</p>
          <button className="btn primary" onClick={signOut}>Sign out</button>
        </div>
      </div>
    );
  }
  if (profile.role === 'client' && profile.clients?.status !== 'approved') {
    return (
      <div className="center-screen">
        <div className="card narrow">
          <img src="/brand/pod2port-icon-map-green.svg" alt="" height="56" />
          <h2>Thanks, we have your request</h2>
          <p className="muted">{profile.clients?.name || 'Your company'} is waiting for the Pod2Port hub team to approve it. Once approved, your lots will show here.</p>
          <button className="btn ghost" onClick={signOut}>Sign out</button>
        </div>
      </div>
    );
  }
  const nav = NAV[profile.role] || [];
  const initials = (profile.full_name || '?').split(' ').map((w) => w[0]).slice(0, 2).join('');
  return (
    <div className={'shell' + (nav.length > 1 ? '' : ' no-tabs')}>
      <aside className="side">
        <Link to="/" className="side-logo" title="Home"><img src="/brand/pod2port-nav-white.svg" alt="Pod2Port, home" /></Link>
        <nav>
          {nav.map(([to, label, icon]) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => 'side-link' + (isActive ? ' on' : '')}>
              <Icon name={icon} /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="side-user">
          <span className="avatar">{initials}</span>
          <div><b>{profile.full_name}</b><small>{roleWord(profile)}{profile.clients?.name ? ' · ' + profile.clients.name : ''}</small></div>
          <SignOutButton />
        </div>
      </aside>
      <header className="topbar">
        <Link to="/" className="topbar-logo" title="Home"><img src="/brand/pod2port-nav-white.svg" alt="Pod2Port, home" /></Link>
        <div className="topbar-user"><span className="avatar sm">{initials}</span><SignOutButton light /></div>
      </header>
      <main className="main">
        <Routes>
          <Route path="/" element={<Home />} />
          {allowedFor(profile.role).filter((p) => p !== '/').map((p) => {
            const P = PAGES[p];
            return <Route key={p} path={p} element={<P />} />;
          })}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <Welcome />
      {nav.length > 1 && <nav className="tabs" aria-label="Main">
        {nav.map(([to, label, icon]) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => 'tab' + (isActive ? ' on' : '')}>
            <Icon name={icon} size={22} /><span>{label}</span>
          </NavLink>
        ))}
      </nav>}
    </div>
  );
}

function Gate() {
  const { loading, session } = useAuth();
  useEffect(() => { if (!loading) hideSplash(1100); }, [loading]);
  if (loading) return null; // the brand splash from index.html stays on screen
  return session ? <Shell /> : <Login />;
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter basename="/app">
      <ToastProvider>
        <AuthProvider>
          <Gate />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
