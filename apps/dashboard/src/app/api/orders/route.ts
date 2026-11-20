import type { NextRequest } from 'next/server';

import { getStaffAccess, readRestaurantOrders, staffReadError } from '../../../lib/staff-orders';

const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(request: NextRequest) {
  try {
    const access = await getStaffAccess();
    if (access.kind !== 'user') return Response.json({ error: 'Sign in to view orders.' }, { status: 401, headers });
    const restaurant = access.restaurants.find(({ id }) => id === request.nextUrl.searchParams.get('restaurant'));
    if (!restaurant) return Response.json({ error: 'You don’t have staff access to this restaurant.' }, { status: 403, headers });

    const orders = await readRestaurantOrders(access.client, restaurant.id);
    return Response.json({ orders }, { headers });
  } catch (error) {
    return Response.json({ error: staffReadError(error) }, { status: 503, headers });
  }
}
