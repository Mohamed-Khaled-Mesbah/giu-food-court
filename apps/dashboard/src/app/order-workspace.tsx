'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import { countOrderItems, formatEgp, formatOrderCode, formatTime, matchesOrderSearch } from '../lib/order-types';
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

function playAlertChime(context: AudioContext | null) {
  if (!context || context.state !== 'running') return;
  try {
    const now = context.currentTime;
    const notes = [660, 880];
    notes.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, now + index * 0.14);
      gain.gain.setValueAtTime(0.0001, now + index * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.12, now + index * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.14 + 0.2);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(now + index * 0.14);
      oscillator.stop(now + index * 0.14 + 0.22);
    });
  } catch {
    // Ignore browser audio errors so order updates never fail.
  }
}

type Props = { restaurant: StaffRestaurant; restaurants: StaffRestaurant[]; initialOrders: DashboardOrder[]; initialError: string };

export function OrderWorkspace({ restaurant, restaurants, initialOrders, initialError }: Props) {
  const router = useRouter();
  const [orders, setOrders] = useState(initialOrders);
  const [loadError, setLoadError] = useState(initialError);
  const [feedback, setFeedback] = useState<{ error?: string; message?: string }>({});
  const [filter, setFilter] = useState(0);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>();
  const [newPendingOrderId, setNewPendingOrderId] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | null>(null);
  const updating = useRef(false);
  const knownIds = useRef(new Set(initialOrders.map((order) => order.id)));
  const soundEnabledRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    return () => {
      if (audioContextRef.current) void audioContextRef.current.close().catch(() => undefined);
    };
  }, []);

  function toggleSound() {
    const next = !soundEnabled;
    soundEnabledRef.current = next;
    setSoundEnabled(next);
    if (next && typeof window !== 'undefined') {
      const AudioCtor = window.AudioContext;
      if (AudioCtor) {
        audioContextRef.current ??= new AudioCtor();
        void audioContextRef.current.resume().then(() => playAlertChime(audioContextRef.current)).catch(() => undefined);
      }
    }
  }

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

      const incomingPending = data.orders.find((order) => order.status === 'pending' && !knownIds.current.has(order.id));
      knownIds.current = new Set(data.orders.map((order) => order.id));
      if (incomingPending) {
        setNewPendingOrderId(incomingPending.id);
        if (soundEnabledRef.current) playAlertChime(audioContextRef.current);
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

  const pendingCount = orders.filter(filters[1].includes).length;
  const inProgressCount = orders.filter(filters[2].includes).length;
  const readyCount = orders.filter(filters[3].includes).length;
  const visible = orders.filter((order) => filters[filter].includes(order) && matchesOrderSearch(order, search));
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
            <button className="button secondary" type="button" aria-pressed={soundEnabled} onClick={toggleSound}>
              {soundEnabled ? 'Sound: On' : 'Sound: Off'}
            </button>
            <button className="button secondary" type="button" onClick={() => void refresh()} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</button>
          </div>
        </div>
      </section>

      <section className="summary-strip" aria-label="Queue summary">
        <button type="button" className={pendingCount > 0 ? 'summary-card highlight' : 'summary-card'} onClick={() => setFilter(1)}>
          <span className="summary-label">Pending review</span>
          <strong className="summary-value">{pendingCount}</strong>
        </button>
        <button type="button" className="summary-card" onClick={() => setFilter(2)}>
          <span className="summary-label">In progress</span>
          <strong className="summary-value">{inProgressCount}</strong>
        </button>
        <button type="button" className="summary-card" onClick={() => setFilter(3)}>
          <span className="summary-label">Ready for pickup</span>
          <strong className="summary-value">{readyCount}</strong>
        </button>
      </section>

      {newPendingOrderId && (
        <div className="feedback alert-banner" role="status">
          <span>New pickup order <strong>{formatOrderCode(newPendingOrderId)}</strong> arrived.</span>
          <div className="alert-actions">
            <button
              type="button"
              className="button"
              onClick={() => {
                setFilter(1);
                setSearch('');
                setSelectedId(newPendingOrderId);
                setNewPendingOrderId(null);
              }}
            >
              View order
            </button>
            <button type="button" className="button secondary" onClick={() => setNewPendingOrderId(null)}>Dismiss</button>
          </div>
        </div>
      )}

      {loadError && <p className="feedback error" role="alert">{loadError}</p>}
      {feedback.error && <p className="feedback error" role="alert">{feedback.error}</p>}
      {feedback.message && <p className="feedback success" role="status">{feedback.message}</p>}

      <div className="queue-layout">
        <section className="panel queue-panel" aria-labelledby="queue-title">
          <h2 id="queue-title">Orders</h2>
          <div className="search-row">
            <input
              type="search"
              aria-label="Search orders by code or item"
              placeholder="Search #code or item…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {search && (
              <button type="button" className="button secondary" onClick={() => setSearch('')}>Clear</button>
            )}
          </div>
          <div className="filters" aria-label="Filter orders">
            {filters.map(({ label, includes }, index) => (
              <button type="button" key={label} aria-pressed={filter === index} onClick={() => setFilter(index)}>
                {label} <span>{orders.filter(includes).length}</span>
              </button>
            ))}
          </div>
          {visible.length === 0 ? <p className="empty" role="status">{loadError ? 'Orders are unavailable.' : loading ? 'Loading orders…' : search ? 'No matching orders.' : 'No orders in this view.'}</p> : (
            <ul className="order-list">{visible.map((order) => {
              const itemCount = countOrderItems(order);
              return (
                <li key={order.id}>
                  <button className="order-row" type="button" aria-pressed={selected?.id === order.id} onClick={() => setSelectedId(order.id)}>
                    <span className="order-row-top"><strong>{formatOrderCode(order.id)}</strong><Status order={order} /></span>
                    <span className="order-row-bottom">
                      <span>{itemCount} {itemCount === 1 ? 'item' : 'items'} · Pickup {formatTime(order.requested_pickup_at)}</span>
                      <strong>{formatEgp(order.total_piastres)}</strong>
                    </span>
                  </button>
                </li>
              );
            })}</ul>
          )}
        </section>
        {selected && <OrderDetails key={`${selected.id}-${selected.updated_at}`} order={selected} pending={pending} onUpdate={(form) => void update(form)} />}
      </div>
    </>
  );
}
