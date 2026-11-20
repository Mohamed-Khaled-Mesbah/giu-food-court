'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import { formatEgp, formatTime } from '../lib/order-types';
import type { DashboardOrder, StaffRestaurant } from '../lib/order-types';
import { realtimeClient } from '../lib/supabase/browser';
import { manageOrder } from './actions';
import { OrderDetails, Status } from './order-details';

const filters = [
  { label: 'All orders', includes: () => true },
  { label: 'Pending', includes: (order: DashboardOrder) => order.status === 'pending' },
  { label: 'In progress', includes: (order: DashboardOrder) => order.status === 'accepted' || order.status === 'preparing' },
  { label: 'Ready', includes: (order: DashboardOrder) => order.status === 'ready' },
  { label: 'Closed', includes: (order: DashboardOrder) => order.status === 'completed' || order.status === 'cancelled' },
];

type Props = { restaurant: StaffRestaurant; restaurants: StaffRestaurant[]; initialOrders: DashboardOrder[]; initialError: string };

export function OrderWorkspace({ restaurant, restaurants, initialOrders, initialError }: Props) {
  const router = useRouter();
  const [orders, setOrders] = useState(initialOrders);
  const [loadError, setLoadError] = useState(initialError);
  const [feedback, setFeedback] = useState<{ error?: string; message?: string }>({});
  const [filter, setFilter] = useState(0);
  const [selectedId, setSelectedId] = useState<string>();
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | null>(null);
  const updating = useRef(false);

  const refresh = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    try {
      const response = await fetch(`/api/orders?restaurant=${encodeURIComponent(restaurant.id)}`, {
        cache: 'no-store', signal: controller.signal,
      });
      const data: { orders?: DashboardOrder[]; error?: string } = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok || !data.orders) {
        if (response.status === 401 || response.status === 403) setOrders([]);
        throw new Error(data.error ?? 'Couldn’t refresh orders. Try again.');
      }
      setOrders(data.orders);
      setLoadError('');
    } catch (error) {
      if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : 'Couldn’t refresh orders. Try again.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [restaurant.id]);

  useEffect(() => {
    let active = true;
    const client = realtimeClient();
    const channel = client?.channel(`restaurant-orders:${restaurant.id}`, { config: { private: true } })
      .on('broadcast', { event: 'orders_changed' }, () => void refresh());

    if (client && channel) {
      void client.realtime.setAuth().then(() => {
        if (active) channel.subscribe((status) => {
          setLive(status === 'SUBSCRIBED');
          if (status === 'SUBSCRIBED') void refresh();
        });
      }).catch(() => undefined);
    }

    const refreshVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const interval = window.setInterval(refreshVisible, 15_000);
    document.addEventListener('visibilitychange', refreshVisible);
    return () => {
      active = false;
      request.current?.abort();
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refreshVisible);
      if (channel) void client?.removeChannel(channel);
    };
  }, [refresh, restaurant.id]);

  async function update(form: FormData) {
    if (updating.current) return;
    updating.current = true;
    setPending(true);
    setFeedback({});
    try {
      const result = await manageOrder(form);
      setFeedback(result.error ? { error: result.error } : { message: 'Order updated.' });
    } catch {
      setFeedback({ error: 'Couldn’t confirm the update. Check the current order before trying again.' });
    } finally {
      await refresh();
      updating.current = false;
      setPending(false);
    }
  }

  const visible = orders.filter(filters[filter].includes);
  const selected = visible.find(({ id }) => id === selectedId) ?? visible[0];

  return (
    <>
      <section className="workspace-heading">
        <div><h1>{restaurant.name}</h1><p className="muted">Pickup queue · Cairo time</p></div>
        <div className="workspace-controls">
          {restaurants.length > 1 && (
            <label>Restaurant<select value={restaurant.id} onChange={(event) => router.push(`/?restaurant=${encodeURIComponent(event.target.value)}`)}>
              {restaurants.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select></label>
          )}
          <div className="refresh-controls">
            <span className={live ? 'connection live' : 'connection'}>{live ? 'Realtime connected' : 'Auto-refresh every 15s'}</span>
            <button className="button secondary" type="button" onClick={() => void refresh()} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</button>
          </div>
        </div>
      </section>

      {loadError && <p className="feedback error" role="alert">{loadError}</p>}
      {feedback.error && <p className="feedback error" role="alert">{feedback.error}</p>}
      {feedback.message && <p className="feedback success" role="status">{feedback.message}</p>}

      <div className="queue-layout">
        <section className="panel queue-panel" aria-labelledby="queue-title">
          <h2 id="queue-title">Orders</h2>
          <div className="filters" aria-label="Filter orders">
            {filters.map(({ label, includes }, index) => (
              <button type="button" key={label} aria-pressed={filter === index} onClick={() => setFilter(index)}>
                {label} <span>{orders.filter(includes).length}</span>
              </button>
            ))}
          </div>
          {visible.length === 0 ? <p className="empty" role="status">{loadError ? 'Orders are unavailable.' : loading ? 'Loading orders…' : 'No orders in this view.'}</p> : (
            <ul className="order-list">{visible.map((order) => (
              <li key={order.id}>
                <button className="order-row" type="button" aria-pressed={selected?.id === order.id} onClick={() => setSelectedId(order.id)}>
                  <span className="order-row-top"><strong>#{order.id.slice(0, 8).toUpperCase()}</strong><Status order={order} /></span>
                  <span className="order-row-bottom"><span>Pickup {formatTime(order.requested_pickup_at)}</span><strong>{formatEgp(order.total_piastres)}</strong></span>
                </button>
              </li>
            ))}</ul>
          )}
        </section>
        {selected && <OrderDetails key={`${selected.id}-${selected.updated_at}`} order={selected} pending={pending} onUpdate={(form) => void update(form)} />}
      </div>
    </>
  );
}
