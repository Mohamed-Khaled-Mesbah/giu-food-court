import Link from 'next/link';

import type { DashboardOrder } from '../lib/order-types';
import { getStaffAccess, readRestaurantOrders, staffReadError } from '../lib/staff-orders';
import { supabaseConfig } from '../lib/supabase/config';
import { DashboardFrame } from './dashboard-frame';
import { OrderWorkspace } from './order-workspace';
import { SignIn } from './sign-in';

export const dynamic = 'force-dynamic';

export default async function DashboardPage({ searchParams }: {
  searchParams: Promise<{ restaurant?: string | string[]; notice?: string }>;
}) {
  if (!supabaseConfig()) {
    return <DashboardFrame><section className="panel"><h1>Connect Supabase</h1><p>Set the project URL and publishable key in <code>apps/dashboard/.env.local</code>.</p></section></DashboardFrame>;
  }

  const { restaurant, notice } = await searchParams;
  let access: Awaited<ReturnType<typeof getStaffAccess>>;
  try {
    access = await getStaffAccess();
  } catch {
    return <DashboardFrame><section className="panel"><h1>Dashboard unavailable</h1><p>Couldn’t verify your staff session.</p><Link href="/">Try again</Link></section></DashboardFrame>;
  }

  if (access.kind === 'guest') return <DashboardFrame><SignIn /></DashboardFrame>;
  const signOutFailed = notice === 'sign-out';
  if (!access.restaurants.length) {
    return (
      <DashboardFrame signedIn notice={signOutFailed}>
        <section className="panel"><h1>Restaurant staff access required</h1><p>Ask your project administrator to assign this account to a restaurant.</p></section>
      </DashboardFrame>
    );
  }

  const selected = restaurant === undefined ? access.restaurants[0] : access.restaurants.find(({ id }) => id === restaurant);
  if (!selected) {
    return <DashboardFrame signedIn><section className="panel"><h1>Restaurant unavailable</h1><p>Your account has no staff assignment for this restaurant.</p><Link href="/">Open your pickup queue</Link></section></DashboardFrame>;
  }

  let orders: DashboardOrder[] = [];
  let error = '';
  try {
    orders = await readRestaurantOrders(access.client, selected.id);
  } catch (failure) {
    error = staffReadError(failure);
  }

  return (
    <DashboardFrame signedIn notice={signOutFailed}>
      <OrderWorkspace key={selected.id} restaurant={selected} restaurants={access.restaurants} initialOrders={orders} initialError={error} />
    </DashboardFrame>
  );
}
