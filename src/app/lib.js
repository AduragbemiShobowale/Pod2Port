import { createClient } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://dbubyobpwrjmeycakejx.supabase.co';
const KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_4Y7yAd_jGZprqpsEs0HELw_vxX1IKxk';
export const supabase = createClient(SUPABASE_URL, KEY, { auth: { persistSession: true, autoRefreshToken: true } });

/* phone + PIN sign-in (farmers, field agents, drivers) */
export function normalisePhone(raw) {
  const d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('234') && d.length === 13) return d;
  if (d.startsWith('0') && d.length === 11) return '234' + d.slice(1);
  if (d.length === 10) return '234' + d;
  return null;
}
export const phoneEmail = (p) => `${p}@farmer.pod2port.app`;
export const pinPassword = (pin, p) => `P2P-${pin}-${p}`;
export function prettyPhone(p) {
  if (!p) return '';
  const s = String(p);
  return s.startsWith('234') ? '0' + s.slice(3, 6) + ' ' + s.slice(6, 9) + ' ' + s.slice(9) : s;
}

/* formatting */
export const naira = (n) => '₦' + Math.round(Number(n || 0)).toLocaleString('en-NG');
export const kg = (n) => Number(n || 0).toLocaleString('en-NG', { maximumFractionDigits: 1 }) + ' kg';
export const tonnes = (n) => Number(n || 0).toLocaleString('en-NG', { maximumFractionDigits: 1 }) + ' t';
export function when(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}
export function ago(ts) {
  const s = (Date.now() - new Date(ts).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  if (s < 86400) return Math.floor(s / 3600) + ' h ago';
  return Math.floor(s / 86400) + ' d ago';
}
/** hours until due (negative = overdue) */
export function hoursLeft(due) { return (new Date(due).getTime() - Date.now()) / 3600000; }
export function dueLabel(due) {
  const h = hoursLeft(due);
  if (h >= 1) return { text: `${Math.floor(h)} h left`, tone: h < 12 ? 'warn' : 'ok' };
  if (h > 0) return { text: `${Math.max(1, Math.floor(h * 60))} min left`, tone: 'warn' };
  return { text: `${Math.ceil(-h)} h late`, tone: 'bad' };
}
export function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/* grading — mirrors grade_of() in the database (NEPC grade specification) */
export function gradeOf({ moisture, fm, mouldy, slaty, defective, beanCount, placenta }) {
  const n = (x) => Number(x || 0);
  if (placenta) return { grade: 'Rejected', reason: 'Placenta present' };
  if (n(moisture) > 7.5) return { grade: 'Hold: re-dry', reason: `Moisture ${n(moisture)}% is above 7.5%` };
  if (n(fm) > 2) return { grade: 'Hold: clean', reason: `Foreign matter ${n(fm)}% is above 2%` };
  if (n(mouldy) > 4) return { grade: 'Rejected', reason: 'Mouldy beans above 4%' };
  if (n(defective) > 6) return { grade: 'Rejected', reason: 'Defective beans above 6%' };
  let g, r = '';
  if (n(mouldy) <= 3 && n(slaty) <= 3 && n(defective) <= 3) g = 'Grade I';
  else if (n(slaty) <= 8) g = 'Grade II';
  else { g = 'Sub-grade'; r = 'Slaty beans above 8%'; }
  if (n(beanCount) > 100) r = (r ? r + '; ' : '') + 'Small beans (count above 100)';
  return { grade: g, reason: r };
}
export function gradeTone(g) {
  if (!g) return 'muted';
  if (g === 'Grade I') return 'g1';
  if (g === 'Grade II') return 'g2';
  if (g === 'Sub-grade') return 'sg';
  if (g.startsWith('Hold')) return 'hold';
  return 'bad';
}
export const STATUS_WORDS = {
  received: 'Waiting for grading', graded: 'Graded', hold: 'On hold', referee: 'Referee check', rejected: 'Rejected', allocated: 'In a container', shipped: 'Shipped',
  building: 'Being filled', sealed: 'Sealed', dispatched: 'On its way', delivered: 'Delivered',
  requested: 'Waiting for hub', accepted: 'Accepted', declined: 'Declined', cancelled: 'Cancelled',
  due: 'To pay', paid: 'Paid, awaiting farmer', confirmed: 'Farmer confirmed', disputed: 'Farmer says not received',
  pending: 'Waiting', active: 'Active', suspended: 'Suspended', approved: 'Approved',
  clear: 'Clear', flagged: 'Flagged',
};

export const BUYER_WORDS = { exporter: 'Exporter', processor: 'Processor', trader: 'Licensed buying agent' };
export const BUYER_INTRO = {
  exporter: 'You export cocoa beans. Your containers are inspected by FPIS and NAQS at the hub, then trucked to the port.',
  processor: 'You grind cocoa here in Nigeria. Your containers go straight to your factory, so no export certificates (FPIS, NAQS) are needed.',
  trader: 'You buy cocoa as a licensed buying agent and sell it on. The hub grades and holds it for you; export certificates are your final buyer’s job, so none are needed here.',
};
export const roleWord = (p) => (p?.role === 'client' ? BUYER_WORDS[p.clients?.kind] || 'Exporter' : ROLE_WORDS[p?.role]);
export const ROLE_WORDS = { director: 'Director', hub_manager: 'Hub manager', grader: 'Grader', field_officer: 'Field officer', client: 'Exporter', farmer: 'Farmer', driver: 'Driver' };

/* tiny data hook */
export function useData(fn, deps = []) {
  const [state, set] = useState({ data: null, error: null, loading: true, refreshing: false });
  const ticket = useRef(0);
  // keep = true: refresh in place (the screen keeps showing what it has, nothing is cleared)
  const run = useCallback(async (keep) => {
    const me = ++ticket.current;
    set((s) => (keep && s.data != null ? { ...s, refreshing: true } : { data: null, error: null, loading: true, refreshing: false }));
    try {
      const data = await fn();
      if (me === ticket.current) set({ data, error: null, loading: false, refreshing: false });
    } catch (e) {
      if (me === ticket.current) set((s) => ({ data: keep ? s.data : null, error: e.message || String(e), loading: false, refreshing: false }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { run(false); }, [run]);
  const reload = useCallback(() => run(true), [run]);
  return { ...state, reload };
}
export async function q(promise) {
  const { data, error } = await promise;
  if (error) throw new Error(friendly(error.message));
  return data;
}
export async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(friendly(error.message));
  return data;
}
export function friendly(msg = '') {
  if (/Invalid login credentials/i.test(msg)) return 'That sign-in did not match. Check the details and try again.';
  if (/Failed to fetch|NetworkError/i.test(msg)) return 'No connection. Check your internet and try again.';
  if (/rate limit|too many/i.test(msg)) return 'Too many attempts. Wait a minute and try again.';
  return msg;
}

export const BANKS = ['Access Bank', 'Fidelity Bank', 'First Bank', 'FCMB', 'GTBank', 'Keystone Bank', 'Moniepoint', 'OPay', 'Polaris Bank', 'Stanbic IBTC', 'Sterling Bank', 'UBA', 'Union Bank', 'Wema Bank', 'Zenith Bank'];
export const BAG_KG = 62.5;

export const POSITIONS = ['Warehouse manager', 'Store keeper', 'Logistics officer', 'Quality officer', 'Security officer', 'Operations manager'];
