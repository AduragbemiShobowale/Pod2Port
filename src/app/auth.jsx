import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from './lib.js';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, session: null, profile: null });
  async function load(session) {
    if (!session) return setState({ loading: false, session: null, profile: null });
    const { data } = await supabase
      .from('profiles')
      .select('id, role, full_name, client_id, farmer_id, welcomed_at, clients(name, status, kind)')
      .eq('id', session.user.id)
      .maybeSingle();
    setState({ loading: false, session, profile: data });
  }
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => load(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((evt, session) => {
      if (evt === 'SIGNED_IN' || evt === 'SIGNED_OUT' || evt === 'USER_UPDATED') setTimeout(() => load(session), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, []);
  const signOut = async () => { await supabase.auth.signOut(); };
  return <AuthCtx.Provider value={{ ...state, signOut, reload: () => load(state.session) }}>{children}</AuthCtx.Provider>;
}
