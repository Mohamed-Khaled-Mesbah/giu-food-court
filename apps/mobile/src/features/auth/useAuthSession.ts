import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { getSupabaseClient } from '../../lib/supabase';

function isValidSession(session: Session | null): session is Session {
  return !!session && !session.user.is_anonymous && (session.expires_at ?? 0) * 1000 > Date.now();
}

export function useAuthSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let stop: (() => void) | undefined;

    async function subscribe() {
      try {
        const { auth } = getSupabaseClient();
        const { data: { subscription } } = auth.onAuthStateChange((_event, nextSession) => {
          if (!active) return;
          setSession(isValidSession(nextSession) ? nextSession : null);
          setLoading(false);
        });

        const appState = Platform.OS === 'web' ? undefined : AppState.addEventListener('change', (state) => {
          if (state === 'active') {
            setSession((current) => isValidSession(current) ? current : null);
            void auth.startAutoRefresh();
          } else {
            void auth.stopAutoRefresh();
          }
        });

        stop = () => {
          subscription.unsubscribe();
          appState?.remove();
          if (appState) void auth.stopAutoRefresh();
        };
        if (appState && AppState.currentState === 'active') void auth.startAutoRefresh();

        const { error } = await auth.getSession();
        if (error && active) setLoading(false);
      } catch {
        if (active) setLoading(false);
      }
    }

    void subscribe();
    return () => { active = false; stop?.(); };
  }, []);

  useEffect(() => {
    if (!session) return;

    const delay = Math.max(0, (session.expires_at ?? 0) * 1000 - Date.now());
    const timer = setTimeout(() => {
      setSession((current) => current === session ? null : current);
    }, delay);
    return () => clearTimeout(timer);
  }, [session]);

  return { loading, session };
}
