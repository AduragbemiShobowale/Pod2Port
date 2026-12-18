import React, { createContext, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { STATUS_WORDS, gradeTone } from './lib.js';
import { podMark } from '../brand/loader.js';

const MINI = podMark({ ring: false, size: 42 });

/* ---------- icons (simple line set) ---------- */
const P = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  truck: 'M3 6h11v9H3zM14 9h4l3 3v3h-7M7.5 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17.5 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  flask: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3M7.5 15h9',
  box: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
  sack: 'M8 4h8l-1 3c3 1.5 5 5 5 8.5S17 21 12 21s-8-2-8-5.5S6 8.5 9 7zM9 7h6',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7M18 14a5 5 0 0 1 4 5v2',
  check: 'M4 12l5 5L20 6',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  money: 'M2 7h20v10H2zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 10v.01M18 14v.01',
  map: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',
  bank: 'M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  activity: 'M3 12h4l3-8 4 16 3-8h4',
  plus: 'M12 5v14M5 12h14',
  out: 'M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  back: 'M19 12H5M11 18l-6-6 6-6',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  x: 'M6 6l12 12M18 6L6 18',
  alert: 'M12 3l10 18H2zM12 10v5M12 18v.01',
  key: 'M14 10a4 4 0 1 0-4 4M10 14l-7 7M6 17l2 2M14 10a4 4 0 0 0 4-4',
  pin: 'M12 22s7-6.5 7-12a7 7 0 1 0-14 0c0 5.5 7 12 7 12zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  download: 'M12 4v12M7 11l5 5 5-5M4 20h16',
  seal: 'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.5 14L7 22l5-3 5 3-1.5-8',
  phone: 'M7 3h10v18H7zM11 18h2',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  cart: 'M3 4h2l2.4 11h10.2l2-8H6.2M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM17 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  doc: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5',
  steer: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM3.5 10.5l6.5 1M20.5 10.5l-6.5 1M12 14v7',
  ban: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8',
  scale: 'M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0zM12 3l-2 2h4z',
};
export function Icon({ name, size = 20, stroke = 1.8, className = '' }) {
  return (
    <svg className={'ic ' + className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name] || P.box} />
    </svg>
  );
}

/* ---------- toasts ---------- */
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = (text, tone = 'ok') => {
    const id = Math.random();
    setItems((x) => [...x, { id, text, tone }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), tone === 'bad' ? 6500 : 3800);
  };
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => <div key={t.id} className={'toast ' + t.tone}><Icon name={t.tone === 'bad' ? 'alert' : 'check'} size={18} />{t.text}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------- building blocks ---------- */
export function Page({ title, sub, back, actions, children }) {
  return (
    <div className="page">
      <div className="page-head">
        <div>
          {back && <Link to={back} className="back"><Icon name="back" size={16} /> Back</Link>}
          <h1>{title}</h1>
          {sub && <p className="sub">{sub}</p>}
        </div>
        {actions && <div className="page-actions">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
export const Card = ({ children, className = '', ...p }) => <div className={'card ' + className} {...p}>{children}</div>;

export function Stat({ label, value, tone = '', icon, to, text }) {
  const inner = (
    <>
      {icon && <span className="stat-ic"><Icon name={icon} size={18} /></span>}
      <b className={text ? 'txt' : ''}>{value}</b>
      <span>{label}</span>
    </>
  );
  return to ? <Link to={to} className={'stat ' + tone}>{inner}</Link> : <div className={'stat ' + tone}>{inner}</div>;
}

export function Action({ to, icon, title, text, badge, tone = '' }) {
  return (
    <Link to={to} className={'action ' + tone}>
      <span className="action-ic"><Icon name={icon} size={26} /></span>
      <span className="action-txt"><b>{title}</b><small>{text}</small></span>
      {badge ? <span className="badge">{badge}</span> : <Icon name="arrow" size={18} className="action-go" />}
    </Link>
  );
}

export function Chip({ status, children, tone }) {
  const t = tone || {
    received: 'warn', graded: 'ok', hold: 'hold', referee: 'warn', rejected: 'bad', allocated: 'info', shipped: 'done',
    building: 'warn', sealed: 'info', dispatched: 'info', delivered: 'ok', requested: 'warn', accepted: 'info', declined: 'bad', cancelled: 'muted', due: 'warn', paid: 'info', confirmed: 'ok', disputed: 'bad',
    pending: 'warn', active: 'ok', suspended: 'bad', approved: 'ok', clear: 'ok', flagged: 'bad',
  }[status] || 'muted';
  return <span className={'chip ' + t}>{children || STATUS_WORDS[status] || status}</span>;
}
export const GradeChip = ({ grade }) => grade ? <span className={'chip grade ' + gradeTone(grade)}>{grade}</span> : <span className="chip muted">Not graded</span>;

export function Btn({ children, kind = 'primary', icon, busy, className = '', ...p }) {
  return (
    <button className={`btn ${kind} ${className}`} disabled={busy || p.disabled} {...p}>
      {busy ? <span className="spin" /> : icon && <Icon name={icon} size={18} />}
      {children}
    </button>
  );
}

export function Field({ label, hint, error, children }) {
  return (
    <label className={'field' + (error ? ' has-error' : '')}>
      <span className="field-label">{label}</span>
      {children}
      {error ? <span className="field-error">{error}</span> : hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function Sheet({ open, onClose, title, children, wide, center }) {
  useEffect(() => {
    if (!open) return;
    const k = (e) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    document.documentElement.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', k); document.documentElement.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  // rendered on <body> so no parent (e.g. the sticky sidebar) can trap it under the page
  return createPortal(
    <div className={'sheet-wrap' + (center ? ' center' : '')} onClick={onClose}>
      <div className={'sheet' + (wide ? ' wide' : '') + (center ? ' center' : '')} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" /></button></div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function Empty({ icon = 'box', title, text, children }) {
  return (
    <div className="empty">
      <span className="empty-ic"><Icon name={icon} size={28} /></span>
      <b>{title}</b>
      {text && <p>{text}</p>}
      {children}
    </div>
  );
}
export const Loading = ({ text = 'Loading' }) => (
  <div className="loading" role="status"><span className="loading-mark" dangerouslySetInnerHTML={{ __html: MINI }} /><span>{text}…</span></div>
);
export const ErrorBox = ({ error, retry }) => (
  <div className="error-box"><Icon name="alert" /> <span>{error}</span>{retry && <button className="link" onClick={retry}>Try again</button>}</div>
);

export function Steps({ step, labels }) {
  return (
    <ol className="steps">
      {labels.map((l, i) => <li key={l} className={i < step ? 'done' : i === step ? 'on' : ''}><span>{i < step ? '✓' : i + 1}</span>{l}</li>)}
    </ol>
  );
}

export function Search({ value, onChange, placeholder }) {
  return (
    <div className="search"><Icon name="search" size={18} /><input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} /></div>
  );
}

export function Progress({ value, max, tone = '' }) {
  const pct = Math.min(100, (value / max) * 100);
  return <div className={'bar ' + tone}><span style={{ width: pct + '%' }} /></div>;
}
