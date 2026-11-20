import 'react-native-url-polyfill/auto';

import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

import { sessionStorage } from './secure-storage';

function getConfig() {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !publishableKey) {
    throw new Error('Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in apps/mobile/.env.local.');
  }

  return { url, publishableKey };
}

let client: SupabaseClient | undefined;

export function getSupabaseClient(): SupabaseClient {
  if (client) return client;

  const { url, publishableKey } = getConfig();

  client = createClient(url, publishableKey, {
    db: { timeout: 12_000 },
    auth: {
      storage: sessionStorage,
      persistSession: Platform.OS !== 'web',
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });

  return client;
}

export class InvalidPasswordResetInput extends Error {}

function readRecoveryTokenHash(link: string, projectUrl: string) {
  const invalidLink = 'Copy the original Reset Password link from your email. If you already opened it, request a new email.';
  let recoveryUrl: URL;

  try {
    recoveryUrl = new URL(link);
  } catch {
    throw new InvalidPasswordResetInput(invalidLink);
  }

  const tokenHash = recoveryUrl.searchParams.get('token');
  if (recoveryUrl.origin !== new URL(projectUrl).origin || recoveryUrl.pathname !== '/auth/v1/verify'
      || recoveryUrl.searchParams.get('type') !== 'recovery' || !tokenHash) {
    throw new InvalidPasswordResetInput(invalidLink);
  }
  return tokenHash;
}

export async function verifyPasswordReset(email: string, codeOrLink: string) {
  const { url, publishableKey } = getConfig();
  const value = codeOrLink.trim();
  const isCode = /^\d+$/.test(value);
  if (isCode && (value.length < 6 || value.length > 10)) {
    throw new InvalidPasswordResetInput('Enter the full reset code from your email.');
  }
  const credentials = isCode
    ? { email, token: value }
    : { token_hash: readRecoveryTokenHash(value, url) };

  // Keep the recovery session separate from the signed-in app session.
  const { auth } = createClient(url, publishableKey, {
    auth: {
      storageKey: 'giu-password-recovery',
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  const { data, error } = await auth.verifyOtp({ ...credentials, type: 'recovery' });
  if (error) throw error;
  if (!data.session) throw new InvalidPasswordResetInput('The reset could not be verified. Request a new email.');
  return auth;
}
