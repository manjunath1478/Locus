import type { Session, User } from '@supabase/supabase-js';
import { create } from 'zustand';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { safeJsonParse, validateEmail } from '@/lib/utils';
import type { Profile } from '@/types/database';

export interface AuthUser {
  id: string;
  email: string | null;
  displayName: string;
  isAnonymous: boolean;
  provider: 'google' | 'email' | 'anonymous';
}

interface DemoSessionSnapshot {
  user: AuthUser;
  profile: Profile;
}

const DEMO_SESSION_KEY = 'locus_demo_auth_session_v1';
const GUEST_SESSION_KEY = 'locus_guest_session';

function createDefaultProfile(userId: string, displayName: string): Profile {
  const now = new Date().toISOString();
  return {
    id: userId,
    display_name: displayName,
    active_workspace_id: 'demo-ws-exam',
    theme_id: 'default',
    surface_mode: 'frosted-glass',
    primary_hex: '#8B5CF6',
    secondary_hex: '#00F0FF',
    ritual_copy_on: true,
    sfx_on: true,
    motion_mode: 'full',
    wallpaper_path: null,
    daily_goal_mins: 180,
    created_at: now,
    updated_at: now,
  };
}

function mapSupabaseUser(sbUser: User): AuthUser {
  const metadata = sbUser.user_metadata as Record<string, unknown> | undefined;
  const rawName =
    (typeof metadata?.full_name === 'string' && metadata.full_name.trim()) ||
    (typeof metadata?.name === 'string' && metadata.name.trim()) ||
    (sbUser.email ? sbUser.email.split('@')[0] : 'Guest Scholar');

  const isAnon = Boolean(sbUser.is_anonymous);
  const providerMeta = sbUser.app_metadata?.provider;
  const provider: AuthUser['provider'] = isAnon
    ? 'anonymous'
    : providerMeta === 'google'
      ? 'google'
      : 'email';

  return {
    id: sbUser.id,
    email: sbUser.email ?? null,
    displayName: rawName,
    isAnonymous: isAnon,
    provider,
  };
}

function persistDemoSnapshot(snapshot: DemoSessionSnapshot | null): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    if (!snapshot) {
      window.sessionStorage.removeItem(DEMO_SESSION_KEY);
      window.localStorage.removeItem(DEMO_SESSION_KEY);
      window.localStorage.removeItem(GUEST_SESSION_KEY);
    } else {
      const serialized = JSON.stringify(snapshot);
      window.sessionStorage.setItem(DEMO_SESSION_KEY, serialized);
      window.localStorage.setItem(DEMO_SESSION_KEY, serialized);
      if (snapshot.user.isAnonymous) {
        window.localStorage.setItem(GUEST_SESSION_KEY, '1');
      } else {
        window.localStorage.removeItem(GUEST_SESSION_KEY);
      }
    }
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

function loadDemoSnapshot(): DemoSessionSnapshot | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw =
      window.localStorage.getItem(DEMO_SESSION_KEY) ??
      window.sessionStorage.getItem(DEMO_SESSION_KEY);
    const parsed = safeJsonParse<DemoSessionSnapshot | null>(raw, null);
    if (parsed) return parsed;
    if (window.localStorage.getItem(GUEST_SESSION_KEY) === '1') {
      const id = 'guest-local-scholar';
      const user: AuthUser = {
        id,
        email: null,
        displayName: 'Guest Scholar',
        isAnonymous: true,
        provider: 'anonymous',
      };
      const snapshot = { user, profile: createDefaultProfile(id, user.displayName) };
      persistDemoSnapshot(snapshot);
      return snapshot;
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchProfileForUser(userId: string): Promise<Profile | null> {
  if (!isSupabaseConfigured) {
    return null;
  }
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    return null;
  }
  return data;
}

function generateLocalUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return '00000000-0000-4000-8000-000000000000'.replace(/[0]/g, () =>
    Math.floor(Math.random() * 16).toString(16),
  );
}

interface AuthState {
  user: AuthUser | null;
  profile: Profile | null;
  session: Session | null;
  isInitialized: boolean;
  isLoading: boolean;
  isAnonymous: boolean;
  isDemoMode: boolean;
  error: string | null;
  notice: string | null;
  initialize: () => () => void;
  signInWithGoogle: () => Promise<boolean>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (
    email: string,
    password: string,
    displayName?: string,
  ) => Promise<boolean>;
  signInAsGuest: () => Promise<boolean>;
  upgradeGuestWithGoogle: () => Promise<boolean>;
  signOut: () => Promise<void>;
  clearFeedback: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  profile: null,
  session: null,
  isInitialized: false,
  isLoading: false,
  isAnonymous: false,
  isDemoMode: !isSupabaseConfigured,
  error: null,
  notice: null,

  initialize: () => {
    if (!isSupabaseConfigured) {
      const saved = loadDemoSnapshot();
      set({
        user: saved?.user ?? null,
        profile: saved?.profile ?? null,
        session: null,
        isAnonymous: saved?.user.isAnonymous ?? false,
        isDemoMode: true,
        isInitialized: true,
        isLoading: false,
      });
      return () => undefined;
    }

    let isMounted = true;

    const syncSession = async (session: Session | null) => {
      if (!isMounted) {
        return;
      }
      if (!session?.user) {
        const savedFallback = loadDemoSnapshot();
        if (savedFallback) {
          set({
            user: savedFallback.user,
            profile: savedFallback.profile,
            session: null,
            isAnonymous: savedFallback.user.isAnonymous,
            isDemoMode: true,
            isInitialized: true,
            isLoading: false,
          });
          return;
        }
        set({
          user: null,
          profile: null,
          session: null,
          isAnonymous: false,
          isDemoMode: false,
          isInitialized: true,
          isLoading: false,
        });
        return;
      }

      const mapped = mapSupabaseUser(session.user);
      if (mapped.isAnonymous && typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(GUEST_SESSION_KEY, '1');
        } catch {
          // Ignore storage restrictions
        }
      }
      const profile =
        (await fetchProfileForUser(session.user.id)) ??
        createDefaultProfile(session.user.id, mapped.displayName);

      if (!isMounted) {
        return;
      }

      set({
        user: mapped,
        profile,
        session,
        isAnonymous: mapped.isAnonymous,
        isDemoMode: false,
        isInitialized: true,
        isLoading: false,
      });
    };

    void supabase.auth.getSession().then(({ data, error }) => {
      if (error && isMounted) {
        set({ error: error.message, isInitialized: true, isLoading: false });
        return;
      }
      void syncSession(data.session);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        void syncSession(nextSession);
      },
    );

    return () => {
      isMounted = false;
      subscription.subscription.unsubscribe();
    };
  },

  signInWithGoogle: async () => {
    set({ isLoading: true, error: null, notice: null });

    if (!isSupabaseConfigured) {
      const id = generateLocalUuid();
      const user: AuthUser = {
        id,
        email: 'scholar@locus.local',
        displayName: 'Scholar Preview',
        isAnonymous: false,
        provider: 'google',
      };
      const profile = createDefaultProfile(id, user.displayName);
      persistDemoSnapshot({ user, profile });
      set({
        user,
        profile,
        session: null,
        isAnonymous: false,
        isDemoMode: true,
        isLoading: false,
        notice:
          'Local preview session started. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to connect live Google OAuth.',
      });
      return true;
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
      },
    });

    if (error) {
      set({ isLoading: false, error: error.message });
      return false;
    }

    set({ isLoading: false });
    return true;
  },

  signInWithEmail: async (email: string, password: string) => {
    const trimmedEmail = email.trim();
    if (!validateEmail(trimmedEmail)) {
      set({ error: 'Please enter a valid email address.', notice: null });
      return false;
    }
    if (password.length < 6) {
      set({
        error: 'Password must be at least 6 characters long.',
        notice: null,
      });
      return false;
    }

    set({ isLoading: true, error: null, notice: null });

    if (!isSupabaseConfigured) {
      const id = generateLocalUuid();
      const displayName = trimmedEmail.split('@')[0] || 'Scholar';
      const user: AuthUser = {
        id,
        email: trimmedEmail,
        displayName,
        isAnonymous: false,
        provider: 'email',
      };
      const profile = createDefaultProfile(id, displayName);
      persistDemoSnapshot({ user, profile });
      set({
        user,
        profile,
        session: null,
        isAnonymous: false,
        isDemoMode: true,
        isLoading: false,
        notice:
          'Signed in to local preview mode. Configure Supabase env vars to enable cloud sync.',
      });
      return true;
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: trimmedEmail,
      password,
    });

    if (error) {
      set({ isLoading: false, error: error.message });
      return false;
    }

    if (data.user) {
      const mapped = mapSupabaseUser(data.user);
      const profile =
        (await fetchProfileForUser(data.user.id)) ??
        createDefaultProfile(data.user.id, mapped.displayName);
      set({
        user: mapped,
        profile,
        session: data.session,
        isAnonymous: mapped.isAnonymous,
        isLoading: false,
      });
    } else {
      set({ isLoading: false });
    }

    return true;
  },

  signUpWithEmail: async (
    email: string,
    password: string,
    displayName?: string,
  ) => {
    const trimmedEmail = email.trim();
    const cleanedName = displayName?.trim() || trimmedEmail.split('@')[0] || 'Scholar';

    if (!validateEmail(trimmedEmail)) {
      set({ error: 'Please enter a valid email address.', notice: null });
      return false;
    }
    if (password.length < 6) {
      set({
        error: 'Password must be at least 6 characters long.',
        notice: null,
      });
      return false;
    }

    set({ isLoading: true, error: null, notice: null });

    if (!isSupabaseConfigured) {
      const id = generateLocalUuid();
      const user: AuthUser = {
        id,
        email: trimmedEmail,
        displayName: cleanedName,
        isAnonymous: false,
        provider: 'email',
      };
      const profile = createDefaultProfile(id, cleanedName);
      persistDemoSnapshot({ user, profile });
      set({
        user,
        profile,
        session: null,
        isAnonymous: false,
        isDemoMode: true,
        isLoading: false,
        notice:
          'Account created in local preview mode. Connect Supabase env vars to sync across devices.',
      });
      return true;
    }

    const { data, error } = await supabase.auth.signUp({
      email: trimmedEmail,
      password,
      options: {
        data: { full_name: cleanedName },
        emailRedirectTo: `${window.location.origin}/`,
      },
    });

    if (error) {
      set({ isLoading: false, error: error.message });
      return false;
    }

    if (data.session && data.user) {
      const mapped = mapSupabaseUser(data.user);
      const profile =
        (await fetchProfileForUser(data.user.id)) ??
        createDefaultProfile(data.user.id, cleanedName);
      set({
        user: mapped,
        profile,
        session: data.session,
        isAnonymous: mapped.isAnonymous,
        isLoading: false,
      });
      return true;
    }

    set({
      isLoading: false,
      notice: 'Check your inbox to confirm your email address before signing in.',
    });
    return true;
  },

  signInAsGuest: async () => {
    set({ isLoading: true, error: null, notice: null });

    const enterLocalGuest = (noticeMessage: string | null) => {
      const id = generateLocalUuid();
      const user: AuthUser = {
        id,
        email: null,
        displayName: 'Guest Scholar',
        isAnonymous: true,
        provider: 'anonymous',
      };
      const profile = createDefaultProfile(id, user.displayName);
      persistDemoSnapshot({ user, profile });
      set({
        user,
        profile,
        session: null,
        isAnonymous: true,
        isDemoMode: true,
        isLoading: false,
        notice: noticeMessage,
      });
      return true;
    };

    if (!isSupabaseConfigured) {
      return enterLocalGuest(null);
    }

    const { data, error } = await supabase.auth.signInAnonymously();
    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes('anonymous') && msg.includes('disabled')) {
        return enterLocalGuest(
          'Local Guest session active. Enable Authentication → Providers → Anonymous Sign-Ins in your Supabase Dashboard for cloud-synced guest sessions.',
        );
      }
      set({ isLoading: false, error: error.message });
      return false;
    }

    if (data.user) {
      const mapped = mapSupabaseUser(data.user);
      const profile =
        (await fetchProfileForUser(data.user.id)) ??
        createDefaultProfile(data.user.id, mapped.displayName);
      try {
        window.localStorage.setItem(GUEST_SESSION_KEY, '1');
      } catch {
        // Ignore storage restrictions
      }
      set({
        user: mapped,
        profile,
        session: data.session,
        isAnonymous: true,
        isDemoMode: false,
        isLoading: false,
      });
    } else {
      set({ isLoading: false });
    }

    return true;
  },

  upgradeGuestWithGoogle: async () => {
    const currentUser = get().user;
    const isDemo = get().isDemoMode;
    if (!currentUser || !currentUser.isAnonymous) {
      return false;
    }

    set({ isLoading: true, error: null, notice: null });

    if (!isSupabaseConfigured || isDemo) {
      if (isSupabaseConfigured && isDemo) {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo: `${window.location.origin}/`,
          },
        });
        if (error) {
          set({ isLoading: false, error: error.message });
          return false;
        }
        set({ isLoading: false });
        return true;
      }

      // Preserve exact guest UUID during local preview upgrade
      const upgradedUser: AuthUser = {
        ...currentUser,
        email: 'linked.scholar@locus.local',
        displayName: 'Linked Scholar',
        isAnonymous: false,
        provider: 'google',
      };
      const existingProfile =
        get().profile ??
        createDefaultProfile(currentUser.id, upgradedUser.displayName);
      const updatedProfile: Profile = {
        ...existingProfile,
        display_name: upgradedUser.displayName,
        updated_at: new Date().toISOString(),
      };
      persistDemoSnapshot({ user: upgradedUser, profile: updatedProfile });
      set({
        user: upgradedUser,
        profile: updatedProfile,
        isAnonymous: false,
        isLoading: false,
        notice:
          'Guest UUID preserved and upgraded in local preview. Live Supabase uses linkIdentity({ provider: "google" }).',
      });
      return true;
    }

    const { error } = await supabase.auth.linkIdentity({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
      },
    });

    if (error) {
      set({ isLoading: false, error: error.message });
      return false;
    }

    set({ isLoading: false });
    return true;
  },

  signOut: async () => {
    set({ isLoading: true, error: null, notice: null });
    persistDemoSnapshot(null);

    if (!isSupabaseConfigured) {
      set({
        user: null,
        profile: null,
        session: null,
        isAnonymous: false,
        isLoading: false,
      });
      return;
    }

    const { error } = await supabase.auth.signOut();
    if (error) {
      set({ isLoading: false, error: error.message });
      return;
    }

    set({
      user: null,
      profile: null,
      session: null,
      isAnonymous: false,
      isDemoMode: false,
      isLoading: false,
    });
  },

  clearFeedback: () => set({ error: null, notice: null }),
}));
