'use server';

import { createClient, isAuthError } from '@supabase/supabase-js';
import { redirect } from 'next/navigation';

import { orderStatuses } from '../lib/order-types';
import type { OrderStatus } from '../lib/order-types';
import { InvalidPasswordResetInput, parseRecoveryInput } from '../lib/recovery';
import { getStaffAccess, orderWorkflowMissing } from '../lib/staff-orders';
import { supabaseConfig } from '../lib/supabase/config';
import { staffSupabase } from '../lib/supabase/server';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ResetActionState = {
  ok?: boolean;
  error?: string;
  message?: string;
  email?: string;
};

export async function signIn(_previous: string, form: FormData): Promise<string> {
  const email = String(form.get('email') ?? '').trim();
  const password = String(form.get('password') ?? '');
  if (!email || !password) return 'Enter your email address and password.';

  try {
    const client = await staffSupabase();
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error?.code === 'email_not_confirmed') return 'Confirm your email before signing in.';
    if (error?.code === 'invalid_credentials') return 'Check your email address and password.';
    if (error) return 'Sign-in failed. Try again in a moment.';
  } catch {
    return 'Couldn’t connect to Supabase. Try again in a moment.';
  }
  redirect('/');
}

function recoveryErrorMessage(error: unknown) {
  if (error instanceof InvalidPasswordResetInput) return error.message;
  if (isAuthError(error)) {
    switch (error.code) {
      case 'email_address_not_authorized':
        return 'This development project can only email approved addresses. Use an approved test account.';
      case 'over_email_send_rate_limit':
        return 'Too many emails were requested. Wait a little and try again.';
      case 'weak_password':
        return error.message;
      case 'same_password':
        return 'Choose a password different from your current password.';
      case 'otp_expired':
        return 'This code or link is invalid, expired, or already used. Request a new reset email.';
      case 'session_not_found':
      case 'session_expired':
        return 'Your recovery session expired. Request a new reset email.';
    }
  }
  return 'Couldn’t complete the password reset. Check your connection and try again.';
}

export async function requestPasswordReset(_previous: ResetActionState, form: FormData): Promise<ResetActionState> {
  const email = String(form.get('email') ?? '').trim();
  if (!emailPattern.test(email)) return { error: 'Enter a valid email address.' };

  const config = supabaseConfig();
  if (!config) return { error: 'The dashboard Supabase configuration is missing.' };

  try {
    const { auth } = createClient(config.url, config.key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { error } = await auth.resetPasswordForEmail(email);
    if (error) return { error: recoveryErrorMessage(error) };
    return {
      ok: true,
      email,
      message: 'If an account exists for this address, check your inbox for a reset email and complete the reset below.',
    };
  } catch (failure) {
    return { error: recoveryErrorMessage(failure) };
  }
}

export async function completePasswordReset(_previous: ResetActionState, form: FormData): Promise<ResetActionState> {
  const email = String(form.get('email') ?? '').trim();
  const codeOrLink = String(form.get('codeOrLink') ?? '');
  const password = String(form.get('password') ?? '');

  if (!emailPattern.test(email)) return { error: 'Enter a valid email address.' };
  if (password.length < 6) return { error: 'Choose a new password with at least six characters.' };

  const config = supabaseConfig();
  if (!config) return { error: 'The dashboard Supabase configuration is missing.' };

  let credentials: ReturnType<typeof parseRecoveryInput>;
  try {
    credentials = parseRecoveryInput(email, codeOrLink, config.url);
  } catch (failure) {
    return { error: recoveryErrorMessage(failure) };
  }

  // Keep the recovery session completely isolated from the browser's SSR cookies.
  const { auth } = createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  try {
    const verified = await auth.verifyOtp({ ...credentials, type: 'recovery' });
    if (verified.error) return { error: recoveryErrorMessage(verified.error) };
    if (!verified.data.session) return { error: 'The reset could not be verified. Request a new email.' };

    const updated = await auth.updateUser({ password });
    if (updated.error) return { error: recoveryErrorMessage(updated.error) };

    return { ok: true, email, message: 'Password updated. Sign in with your new password.' };
  } catch (failure) {
    return { error: recoveryErrorMessage(failure) };
  } finally {
    await auth.signOut({ scope: 'local' }).catch(() => undefined);
  }
}

export async function signOut() {
  try {
    const client = await staffSupabase();
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) throw error;
  } catch {
    redirect('/?notice=sign-out');
  }
  redirect('/');
}

const uuidPattern = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export async function manageOrder(form: FormData): Promise<{ error?: string }> {
  const orderId = String(form.get('order') ?? '');
  const expectedUpdatedAt = String(form.get('version') ?? '');
  const status = String(form.get('status') ?? '') as OrderStatus;
  const etaInput = String(form.get('eta') ?? '');
  const eta = etaInput ? Number(etaInput) : null;
  const reason = String(form.get('reason') ?? '').trim();

  if (!uuidPattern.test(orderId) || !Number.isFinite(Date.parse(expectedUpdatedAt)) || !orderStatuses.includes(status)) {
    return { error: 'Refresh the order and try again.' };
  }
  if (eta !== null && (!Number.isInteger(eta) || eta < 1 || eta > 240)) return { error: 'Enter a preparation estimate from 1 to 240 minutes.' };
  if (reason.length > 250) return { error: 'Use up to 250 characters for the rejection reason.' };

  try {
    const access = await getStaffAccess();
    if (access.kind !== 'user' || !access.restaurants.length) return { error: 'A restaurant staff assignment is required.' };

    const { error } = await access.client.rpc('manage_order', {
      p_order_id: orderId,
      p_expected_updated_at: expectedUpdatedAt,
      p_new_status: status,
      p_preparation_minutes: eta,
      p_rejection_reason: reason || null,
    }).retry(false);

    if (!error) return {};
    if (error.code === 'PGRST202') return { error: orderWorkflowMissing };
    if (error.code === '40001') return { error: 'This order already changed. Review the current status before trying again.' };
    if (error.code === '42501') return { error: 'You don’t have staff access to this order.' };
    if (error.code === '22023' || error.code === '23514') return { error: error.message };
    return { error: 'Couldn’t confirm the update. Refresh the order before trying again.' };
  } catch {
    return { error: 'Couldn’t confirm the update. Refresh the order before trying again.' };
  }
}
