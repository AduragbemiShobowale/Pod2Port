import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from './auth.jsx';
import { rpc } from './lib.js';
import { podMark } from '../brand/loader.js';
import { Icon } from './ui.jsx';

const MARK = podMark({ ring: false, size: 120 });

const TIPS = {
  farmer: [['sack', 'See every delivery, its weight and grade'], ['money', 'Know what you are owed and when it is paid'], ['bank', 'Add your bank account so buyers can pay you']],
  client: [['cart', 'Order cocoa by grade and number of containers'], ['money', 'Pay farmers within 48 hours of grading'], ['truck', 'Track containers and share your delivery code']],
  driver: [['truck', 'Your trip shows on the home page'], ['key', 'Get the 6-digit code from the receiver at the gate'], ['clock', 'Every trip you make is kept in your history']],
  hub_manager: [['truck', 'Receive and weigh deliveries'], ['box', 'Build, seal and dispatch containers'], ['steer', 'Give drivers their trips']],
  grader: [['flask', 'Grade samples blind, by sample code only'], ['users', 'A second grader checks every sample; you never see their results'], ['alert', 'If the two checks differ, a referee grades a fresh sample']],
  field_officer: [['users', 'Register farmers with their consent'], ['map', 'Map every plot before cocoa is received'], ['key', 'Give farmers their phone PIN']],
  director: [['shield', 'Approve and suspend buyers'], ['activity', 'See every action, who did it and when'], ['cart', 'Watch orders and containers move']],
};
const LINES = [
  'Have a pod-sitively good time with us.',
  'We think you’re going to be a great bean.',
  'Things are about to get cocoa-nutty around here.',
];
const demoKey = (id) => `p2p-welcomed-${id}`;

export default function Welcome() {
  const { profile, session, reload } = useAuth();
  const isDemo = /@demo\.pod2port\.app$/.test(session?.user?.email || '');
  const fresh = profile && (!profile.welcomed_at || (isDemo && !localStorage.getItem(demoKey(profile.id))));
  const [open, setOpen] = useState(false);
  const [line] = useState(() => LINES[(Math.random() * LINES.length) | 0]);
  useEffect(() => { if (fresh) { const t = setTimeout(() => setOpen(true), 500); return () => clearTimeout(t); } }, [fresh]);
  useEffect(() => {
    if (!open) return;
    const k = (e) => e.key === 'Escape' && close();
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });
  if (!open) return null;
  const first = (profile.full_name || '').split(' ')[0] || 'there';
  const tips = TIPS[profile.role] || TIPS.director;
  async function close() {
    setOpen(false);
    if (isDemo) localStorage.setItem(demoKey(profile.id), '1');
    if (!profile.welcomed_at) { try { await rpc('mark_welcomed'); reload(); } catch { /* shows again next time; harmless */ } }
  }
  return createPortal(
    <div className="welcome-wrap" onClick={close}>
      <div className="welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-h" onClick={(e) => e.stopPropagation()}>
        <div className="welcome-confetti" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ '--i': i }} />)}</div>
        <div className="welcome-mark" dangerouslySetInnerHTML={{ __html: MARK }} />
        <p className="eyebrow">Welcome to Pod2Port</p>
        <h2 id="welcome-h">You’re in the pod, {first}!</h2>
        <p className="welcome-line">{line}</p>
        <ul className="welcome-tips">
          {tips.map(([ic, t]) => <li key={t}><span><Icon name={ic} size={18} /></span>{t}</li>)}
        </ul>
        <button className="btn welcome-go" onClick={close} autoFocus>Let’s crack on <Icon name="arrow" size={18} /></button>
      </div>
    </div>,
    document.body,
  );
}
