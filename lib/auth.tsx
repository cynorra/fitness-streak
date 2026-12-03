import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Session } from '@supabase/supabase-js';
import { supabase, Profile } from './supabase';

type AuthContextType = {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  profileLoadFailed: boolean;
  refreshProfile: () => Promise<void>;
};

const PROFILE_CACHE_KEY = '@vitatribe_profile_cache';

const AuthContext = createContext<AuthContextType>({
  session: null,
  profile: null,
  loading: true,
  profileLoadFailed: false,
  refreshProfile: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoadFailed, setProfileLoadFailed] = useState(false);

  // Offline-friendly: remember the last profile so a missing connection never looks like "no profile".
  const loadProfile = async (userId: string) => {
    try {
      // A hanging connection must not block the app: after 8s fall through to the cached profile.
      const { data, error } = await Promise.race([
        supabase.from('profiles').select('*').eq('id', userId).single(),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('profile timeout')), 8000)),
      ]);
      if (data) {
        // Cache first: notification scheduling reads the role from it.
        await AsyncStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(data)).catch(() => {});
        setProfile(data as Profile);
        setProfileLoadFailed(false);
        return;
      }
      // PGRST116 = no row (genuinely no profile yet); anything else is a transport/server failure.
      if (error && error.code !== 'PGRST116') throw error;
      setProfileLoadFailed(false);
    } catch (e) {
      console.log('[Auth] loadProfile failed:', e);
      try {
        const cached = await AsyncStorage.getItem(PROFILE_CACHE_KEY);
        const parsed = cached ? JSON.parse(cached) : null;
        if (parsed?.id === userId) {
          setProfile(parsed as Profile);
          setProfileLoadFailed(false);
          return;
        }
      } catch {}
      setProfileLoadFailed(true);
    }
  };

  const refreshProfile = async () => {
    if (session?.user) {
      await loadProfile(session.user.id);
    }
  };

  useEffect(() => {
    let settled = false;
    const done = () => {
      settled = true;
      setLoading(false);
    };

    // getSession() refreshes an expired token over the network; on a hanging connection it never returns and
    // the app sat on the splash forever. After 8s use the session saved on the device and carry on.
    const guard = setTimeout(async () => {
      if (settled) return;
      console.log('[Auth] getSession timed out, using stored session');
      try {
        const host = new URL(process.env.EXPO_PUBLIC_SUPABASE_URL || '').hostname.split('.')[0];
        const raw = await AsyncStorage.getItem(`sb-${host}-auth-token`);
        const stored = raw ? JSON.parse(raw) : null;
        if (stored?.user && !settled) {
          setSession(stored as Session);
          await loadProfile(stored.user.id);
        }
      } catch {}
      if (!settled) done();
    }, 8000);

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (settled) return;
      setSession(session);
      if (session?.user) {
        loadProfile(session.user.id).finally(() => { clearTimeout(guard); done(); });
      } else {
        clearTimeout(guard);
        done();
      }
    }).catch((e) => {
      console.log('[Auth] getSession failed:', e);
      clearTimeout(guard);
      done();
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session?.user) {
        loadProfile(session.user.id);
      } else {
        setProfile(null);
        setProfileLoadFailed(false);
        AsyncStorage.removeItem(PROFILE_CACHE_KEY).catch(() => {});
      }
    });

    return () => {
      clearTimeout(guard);
      listener.subscription.unsubscribe();
    };
  }, []);

  return (
    <AuthContext.Provider value={{ session, profile, loading, profileLoadFailed, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
