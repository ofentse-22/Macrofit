import { createClient } from '@supabase/supabase-js';

const environment = import.meta.env || {};
const supabaseUrl = environment.VITE_SUPABASE_URL?.trim() || '';
const supabaseAnonKey = environment.VITE_SUPABASE_ANON_KEY?.trim() || '';

let client;
let configurationError = '';

if (!supabaseUrl || !supabaseAnonKey) {
  configurationError = 'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable account features.';
} else {
  try {
    const url = new URL(supabaseUrl);
    if (!['http:', 'https:'].includes(url.protocol)) {
      throw new Error('Unsupported protocol');
    }

    client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    });
  } catch {
    configurationError = 'Supabase configuration is invalid. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.';
  }
}

function createUnavailableClient(message) {
  const error = { message };
  const unavailableResponse = async () => ({
    data: { user: null, session: null },
    error,
  });

  return {
    auth: {
      getUser: unavailableResponse,
      getSession: unavailableResponse,
      signUp: unavailableResponse,
      signInWithPassword: unavailableResponse,
      signOut: async () => ({ error }),
      updateUser: unavailableResponse,
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe() {} } },
      }),
    },
    from() {
      throw new Error(message);
    },
  };
}

export const supabaseConfigured = Boolean(client);
export const supabaseConfigError = configurationError;
export const supabase = client || createUnavailableClient(configurationError);
