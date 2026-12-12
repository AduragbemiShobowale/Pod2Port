import React, { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ROLE_WORDS } from './lib.js';
import { AuthProvider, useAuth } from './auth.jsx';
import { Icon, ToastProvider, Loading } from './ui.jsx';
import Login from './pages/Login.jsx';
import Home from './pages/Home.jsx';
import Receive from './pages/Receive.jsx';
import Grade from './pages/Grade.jsx';
import Lots from './pages/Lots.jsx';
import Containers from './pages/Containers.jsx';
import Farmers from './pages/Farmers.jsx';
import Approvals from './pages/Approvals.jsx';
import Activity from './pages/Activity.jsx';
import Payments from './pages/Payments.jsx';
import Trace from './pages/Trace.jsx';
import Payout from './pages/Payout.jsx';
import './app.css';

/* navigation per role — kept short on purpose */
const NAV = {
  director: [['/', 'Overview', 'home'], ['/approvals', 'Approvals', 'shield'], ['/lots', 'Lots', 'sack'], ['/containers', 'Containers', 'box'], ['/activity', 'Activity', 'activity']],
  hub_manager: [['/', 'Home', 'home'], ['/receive', 'Receive', 'truck'], ['/grade', 'Grade', 'flask'], ['/containers', 'Containers', 'box'], ['/farmers', 'Farmers', 'users']],
  grader: [['/', 'Home', 'home'], ['/grade', 'Grade', 'flask'], ['/receive', 'Receive', 'truck']],
  field_officer: [['/', 'Home', 'home'], ['/farmers', 'Farmers', 'users']],
  client: [['/', 'Home', 'home'], ['/payments', 'Pay farmers', 'money'], ['/lots', 'My lots', 'sack'], ['/containers', 'Containers', 'box'], ['/trace', 'Traceability', 'map']],
  farmer: [['/', 'Home', 'home'], ['/payments', 'My money', 'money'], ['/payout', 'Bank account', 'bank']],
};

function Shell() {
  const { profile, signOut, session } = useAuth();
  const loc = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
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
    <div className="shell">
      <aside className="side">
        <a href="/" className="side-logo" title="Pod2Port website"><img src="/brand/pod2port-nav-white.svg" alt="Pod2Port" /></a>
        <nav>
          {nav.map(([to, label, icon]) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => 'side-link' + (isActive ? ' on' : '')}>
              <Icon name={icon} /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="side-user">
          <span className="avatar">{initials}</span>
          <div><b>{profile.full_name}</b><small>{ROLE_WORDS[profile.role]}{profile.clients?.name ? ' · ' + profile.clients.name : ''}</small></div>
          <button className="icon-btn" onClick={signOut} title="Sign out" aria-label="Sign out"><Icon name="out" /></button>
        </div>
      </aside>
      <header className="topbar">
        <img src="/brand/pod2port-nav-white.svg" alt="Pod2Port" />
        <div className="topbar-user"><span className="avatar sm">{initials}</span><button className="icon-btn light" onClick={signOut} aria-label="Sign out"><Icon name="out" /></button></div>
      </header>
      <main className="main">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/receive" element={<Receive />} />
          <Route path="/grade" element={<Grade />} />
          <Route path="/lots" element={<Lots />} />
          <Route path="/containers" element={<Containers />} />
          <Route path="/farmers" element={<Farmers />} />
          <Route path="/approvals" element={<Approvals />} />
          <Route path="/activity" element={<Activity />} />
          <Route path="/payments" element={<Payments />} />
          <Route path="/trace" element={<Trace />} />
          <Route path="/payout" element={<Payout />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <nav className="tabs" aria-label="Main">
        {nav.map(([to, label, icon]) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => 'tab' + (isActive ? ' on' : '')}>
            <Icon name={icon} size={22} /><span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

function Gate() {
  const { loading, session } = useAuth();
  if (loading) return <div className="center-screen"><Loading /></div>;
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
