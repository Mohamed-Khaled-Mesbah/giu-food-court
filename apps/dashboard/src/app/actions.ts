'use server';

import { redirect } from 'next/navigation';

import { orderStatuses } from '../lib/order-types';
import type { OrderStatus } from '../lib/order-types';
import { getStaffAccess, orderWorkflowMissing } from '../lib/staff-orders';
import { staffSupabase } from '../lib/supabase/server';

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
