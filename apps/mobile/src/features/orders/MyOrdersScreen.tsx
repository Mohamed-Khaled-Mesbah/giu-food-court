import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Platform, StyleSheet, Text, View } from 'react-native';

import { getSupabaseClient } from '../../lib/supabase';
import { Button } from '../../ui/Button';
import { ContentState } from '../../ui/ContentState';
import { Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { useRequest } from '../../ui/useRequest';
import { formatEgp } from '../cart/cart';
import { formatCampusDateTime, listStudentOrders, orderStatusLabel } from './orders';

export function MyOrdersScreen({ studentId, email, onBack }: { studentId: string; email?: string; onBack: () => void }) {
  const previousEstimates = useRef(new Map<string, number | null>());
  const [notice, setNotice] = useState('');

  const loadOrders = useCallback(async (signal: AbortSignal) => {
    const orders = await listStudentOrders(studentId, signal);
    if (signal.aborted) return orders;

    const changed = orders.find((order) => order.estimatedPreparationMinutes !== null && order.status !== 'cancelled'
      && previousEstimates.current.has(order.id) && previousEstimates.current.get(order.id) !== order.estimatedPreparationMinutes);
    previousEstimates.current = new Map(orders.map(({ id, estimatedPreparationMinutes }) => [id, estimatedPreparationMinutes]));
    if (changed) {
      const message = `${changed.restaurantName} updated your prep estimate to ${changed.estimatedPreparationMinutes} min.`;
      setNotice(message);
      if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
    }
    return orders;
  }, [studentId]);
  const { state, retry, refresh } = useRequest(loadOrders);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const client = getSupabaseClient();
    const channel = client.channel(`student-orders:${studentId}`, { config: { private: true } })
      .on('broadcast', { event: 'orders_changed' }, refresh);

    void client.realtime.setAuth().then(() => {
      if (active) channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') refresh();
      });
    }).catch(() => undefined);

    const timer = setInterval(() => {
      if (AppState.currentState === 'active') refresh();
    }, 15_000);
    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') refresh();
    });

    return () => {
      active = false;
      clearInterval(timer);
      appState.remove();
      void client.removeChannel(channel);
    };
  }, [refresh, studentId]);

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    setError('');
    try {
      const { error } = await getSupabaseClient().auth.signOut({ scope: 'local' });
      if (error) throw error;
    } catch {
      setError('Couldn’t sign out. Try again.');
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <Screen
      title="My Orders"
      onBack={onBack}
      action={<Button label="Refresh" variant="secondary" onPress={retry} disabled={state.status === 'loading'} />}
    >
      <View style={styles.account}>
        {email && <Text style={styles.email}>{email}</Text>}
        <Button label="Sign out" variant="secondary" busy={signingOut} onPress={() => void signOut()} />
      </View>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {!!notice && <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
      {state.status === 'loading' && <ContentState title="Loading your orders…" loading />}
      {state.status === 'error' && (
        <ContentState title="Couldn’t load your orders" description="Check your connection and try again." action={{ label: 'Try again', onPress: retry }} />
      )}
      {state.status === 'ready' && state.data.length === 0 && (
        <ContentState title="No orders yet" description="Your saved pickup orders will appear here." />
      )}
      {state.status === 'ready' && state.data.map((order) => (
        <View key={order.id} style={styles.order}>
          <Text accessibilityRole="header" style={styles.title}>{order.restaurantName}</Text>
          <Text accessibilityLiveRegion="polite" style={styles.status}>{orderStatusLabel(order.status, order.rejectionReason)}</Text>
          {order.estimatedPreparationMinutes !== null && order.status !== 'cancelled' && (
            <Text accessibilityLiveRegion="polite" style={styles.description}>Estimated prep time {order.estimatedPreparationMinutes} min</Text>
          )}
          {order.rejectionReason && <Text style={styles.description}>Rejection reason: {order.rejectionReason}</Text>}
          <Text style={styles.description}>Requested pickup {formatCampusDateTime(order.requestedPickupAt)}</Text>
          <Text selectable style={styles.description}>{order.id}</Text>
          <Text style={styles.status}>{formatEgp(order.totalPiastres)}</Text>
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  account: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  email: { flexShrink: 1, color: colors.muted, fontSize: 14 },
  notice: { color: colors.forest, backgroundColor: colors.tint, padding: 12, borderRadius: 12, fontSize: 14 },
  error: { color: '#863B2D', fontSize: 14 },
  order: { gap: 6, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper },
  title: { color: colors.ink, fontWeight: '800', fontSize: 18 },
  status: { color: colors.forest, fontWeight: '800', fontSize: 15 },
  description: { color: colors.muted, fontSize: 14, lineHeight: 20 },
});
