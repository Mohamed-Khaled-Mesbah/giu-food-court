import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { getSupabaseClient } from '../../lib/supabase';
import { Button } from '../../ui/Button';
import { ContentState } from '../../ui/ContentState';
import { Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { useRequest } from '../../ui/useRequest';
import { MAX_DISPLAY_NAME_LENGTH, saveStudentDisplayName } from '../auth/profile';
import { formatEgp } from '../cart/cart';
import { formatCampusDateTime, formatOrderCode, isActiveOrderStatus, listStudentOrders, orderStatusLabel } from './orders';
import type { OrderStatus, SavedOrder } from './orders';

type OrderFilter = 'active' | 'past' | 'all';

const progressSteps: { status: OrderStatus; label: string }[] = [
  { status: 'pending', label: 'Pending' },
  { status: 'accepted', label: 'Accepted' },
  { status: 'preparing', label: 'Preparing' },
  { status: 'ready', label: 'Ready' },
];

function statusTone(status: OrderStatus) {
  switch (status) {
    case 'pending': return { bg: '#FFF0CD', text: '#6A4518' };
    case 'accepted':
    case 'preparing': return { bg: '#E6EFF7', text: '#274D6A' };
    case 'ready': return { bg: '#DFEFDA', text: '#234A32' };
    case 'cancelled': return { bg: '#FAEAE5', text: '#792A20' };
    default: return { bg: '#EBEFEA', text: '#43534B' };
  }
}

function OrderProgress({ status }: { status: OrderStatus }) {
  const stepIndex = progressSteps.findIndex((step) => step.status === status);
  if (stepIndex < 0) return null;

  return (
    <View style={styles.progress} accessibilityLabel={`Step ${stepIndex + 1} of ${progressSteps.length}: ${progressSteps[stepIndex].label}`}>
      {progressSteps.map((step, index) => {
        const reached = index <= stepIndex;
        return (
          <View key={step.status} style={styles.progressStep}>
            <View style={[styles.progressBar, reached && styles.progressBarActive]} />
            <Text style={[styles.progressLabel, reached && styles.progressLabelActive]}>{step.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function MyOrdersScreen({ studentId, email, displayName, onDisplayNameChange, onBack }: {
  studentId: string;
  email?: string;
  displayName?: string | null;
  onDisplayNameChange: (name: string) => void;
  onBack: () => void;
}) {
  const previousSnapshot = useRef(new Map<string, { status: OrderStatus; eta: number | null }>());
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState<OrderFilter>('all');
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(displayName ?? '');
  const [savingName, setSavingName] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState('');

  const loadOrders = useCallback(async (signal: AbortSignal) => {
    const orders = await listStudentOrders(studentId, signal);
    if (signal.aborted) return orders;

    const readyOrder = orders.find((order) => order.status === 'ready'
      && previousSnapshot.current.has(order.id) && previousSnapshot.current.get(order.id)?.status !== 'ready');
    const changedEta = orders.find((order) => order.estimatedPreparationMinutes !== null && order.status !== 'cancelled'
      && previousSnapshot.current.has(order.id)
      && previousSnapshot.current.get(order.id)?.eta !== order.estimatedPreparationMinutes);

    previousSnapshot.current = new Map(
      orders.map(({ id, status, estimatedPreparationMinutes }) => [id, { status, eta: estimatedPreparationMinutes }]),
    );

    const announcement = readyOrder
      ? `${readyOrder.restaurantName} marked order ${formatOrderCode(readyOrder.id)} ready for pickup!`
      : changedEta
        ? `${changedEta.restaurantName} updated your prep estimate to ${changedEta.estimatedPreparationMinutes} min.`
        : '';

    if (announcement) {
      setNotice(announcement);
      if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(announcement);
    }
    return orders;
  }, [studentId]);
  const { state, refreshing, retry, refresh, pullRefresh } = useRequest(loadOrders);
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

  async function saveProfile() {
    if (savingName) return;
    setProfileFeedback('');
    setSavingName(true);
    try {
      const saved = await saveStudentDisplayName(studentId, nameInput);
      onDisplayNameChange(saved);
      setEditingName(false);
      setProfileFeedback('Display name saved.');
    } catch (failure) {
      setProfileFeedback(failure instanceof Error ? failure.message : 'Couldn’t save display name.');
    } finally {
      setSavingName(false);
    }
  }

  const allOrders: SavedOrder[] = state.status === 'ready' ? state.data : [];
  const activeOrders = allOrders.filter((order) => isActiveOrderStatus(order.status));
  const pastOrders = allOrders.filter((order) => !isActiveOrderStatus(order.status));
  const visibleOrders = filter === 'active' ? activeOrders : filter === 'past' ? pastOrders : allOrders;

  const filterOptions: { key: OrderFilter; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: allOrders.length },
    { key: 'active', label: 'Active', count: activeOrders.length },
    { key: 'past', label: 'Past', count: pastOrders.length },
  ];

  return (
    <Screen
      title="My Orders"
      onBack={onBack}
      refreshing={refreshing}
      onRefresh={pullRefresh}
      action={<Button label="Refresh" variant="secondary" onPress={retry} disabled={state.status === 'loading'} />}
    >
      <View style={styles.accountCard}>
        <View style={styles.account}>
          <View style={styles.identity}>
            <Text style={styles.displayName}>{displayName || 'GIU Student'}</Text>
            {email && <Text style={styles.email}>{email}</Text>}
          </View>
          <View style={styles.accountButtons}>
            <Button
              label={editingName ? 'Cancel' : displayName ? 'Edit name' : 'Add name'}
              variant="secondary"
              disabled={savingName}
              onPress={() => {
                setProfileFeedback('');
                setNameInput(displayName ?? '');
                setEditingName((current) => !current);
              }}
            />
            <Button label="Sign out" variant="secondary" busy={signingOut} onPress={() => void signOut()} />
          </View>
        </View>
        {editingName && (
          <View style={styles.nameEditor}>
            <TextInput
              accessibilityLabel="Display name"
              placeholder="Your name for campus pickup"
              placeholderTextColor={colors.muted}
              maxLength={MAX_DISPLAY_NAME_LENGTH}
              editable={!savingName}
              returnKeyType="done"
              style={styles.nameInput}
              value={nameInput}
              onChangeText={setNameInput}
              onSubmitEditing={() => void saveProfile()}
            />
            <Button label="Save name" busy={savingName} onPress={() => void saveProfile()} />
          </View>
        )}
        {!!profileFeedback && <Text accessibilityLiveRegion="polite" style={styles.description}>{profileFeedback}</Text>}
      </View>

      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {!!notice && <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}

      {state.status === 'ready' && allOrders.length > 0 && (
        <View accessibilityRole="tablist" accessibilityLabel="Filter orders" style={styles.filters}>
          {filterOptions.map((option) => {
            const selected = filter === option.key;
            return (
              <Pressable
                key={option.key}
                accessibilityRole="tab"
                aria-selected={selected}
                onPress={() => setFilter(option.key)}
                style={({ pressed }) => [styles.filter, selected && styles.filterSelected, pressed && styles.pressed]}
              >
                <Text style={[styles.filterLabel, selected && styles.filterLabelSelected]}>
                  {option.label} ({option.count})
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {state.status === 'loading' && <ContentState title="Loading your orders…" loading />}
      {state.status === 'error' && (
        <ContentState title="Couldn’t load your orders" description="Check your connection and try again." action={{ label: 'Try again', onPress: retry }} />
      )}
      {state.status === 'ready' && allOrders.length === 0 && (
        <ContentState title="No orders yet" description="Your saved pickup orders will appear here." />
      )}
      {state.status === 'ready' && allOrders.length > 0 && visibleOrders.length === 0 && (
        <ContentState
          title={filter === 'active' ? 'No active orders' : 'No past orders'}
          description={filter === 'active' ? 'You have no orders currently in progress.' : 'Completed and cancelled orders will appear here.'}
          action={{ label: 'Show all orders', onPress: () => setFilter('all') }}
        />
      )}
      {state.status === 'ready' && visibleOrders.map((order) => {
        const tone = statusTone(order.status);
        return (
          <View key={order.id} style={styles.order}>
            <View style={styles.orderHeader}>
              <View style={styles.orderHeading}>
                <Text accessibilityRole="header" style={styles.title}>{order.restaurantName}</Text>
                <Text style={styles.pickupCode}>{formatOrderCode(order.id)}</Text>
              </View>
              <Text accessibilityLiveRegion="polite" style={[styles.statusBadge, { backgroundColor: tone.bg, color: tone.text }]}>
                {orderStatusLabel(order.status, order.rejectionReason)}
              </Text>
            </View>

            <OrderProgress status={order.status} />

            {order.estimatedPreparationMinutes !== null && order.status !== 'cancelled' && (
              <Text accessibilityLiveRegion="polite" style={styles.etaText}>
                Estimated prep time: {order.estimatedPreparationMinutes} min
              </Text>
            )}
            {order.rejectionReason && (
              <View style={styles.rejectionBox}>
                <Text style={styles.rejectionTitle}>Rejection reason</Text>
                <Text style={styles.rejectionText}>{order.rejectionReason}</Text>
              </View>
            )}

            {order.items.length > 0 && (
              <View style={styles.itemsList}>
                {order.items.map((item) => (
                  <View key={item.id} style={styles.itemRow}>
                    <Text style={styles.itemName}>{item.quantity} × {item.name}</Text>
                    <Text style={styles.itemPrice}>{formatEgp(item.totalPiastres)}</Text>
                  </View>
                ))}
              </View>
            )}

            <View style={styles.meta}>
              <Text style={styles.description}>Requested pickup: {formatCampusDateTime(order.requestedPickupAt)}</Text>
              <Text style={styles.description}>Placed: {formatCampusDateTime(order.createdAt)}</Text>
              <Text selectable style={styles.reference}>Ref: {order.id}</Text>
            </View>

            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalValue}>{formatEgp(order.totalPiastres)}</Text>
            </View>
          </View>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  accountCard: { gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper },
  account: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 },
  identity: { flexShrink: 1, gap: 2 },
  displayName: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  email: { flexShrink: 1, color: colors.muted, fontSize: 13 },
  accountButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  nameEditor: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  nameInput: {
    flex: 1,
    minWidth: 180,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    backgroundColor: colors.canvas,
    color: colors.ink,
    fontSize: 15,
  },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filter: {
    minHeight: 42, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 21, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper,
  },
  filterSelected: { backgroundColor: colors.forest, borderColor: colors.forest },
  filterLabel: { color: colors.forest, fontSize: 14, fontWeight: '700' },
  filterLabelSelected: { color: colors.paper },
  pressed: { opacity: 0.75 },
  notice: { color: colors.forest, backgroundColor: colors.tint, padding: 12, borderRadius: 12, fontSize: 14, fontWeight: '700' },
  error: { color: '#863B2D', fontSize: 14 },
  order: { gap: 10, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper },
  orderHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  orderHeading: { flex: 1, gap: 2 },
  title: { color: colors.ink, fontWeight: '800', fontSize: 18 },
  pickupCode: { color: colors.forest, fontWeight: '800', fontSize: 15, letterSpacing: 0.4 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, fontSize: 13, fontWeight: '800', overflow: 'hidden' },
  progress: { flexDirection: 'row', gap: 6 },
  progressStep: { flex: 1, gap: 4 },
  progressBar: { height: 5, borderRadius: 3, backgroundColor: colors.line },
  progressBarActive: { backgroundColor: colors.forest },
  progressLabel: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  progressLabelActive: { color: colors.forest, fontWeight: '800' },
  etaText: { color: colors.forest, fontSize: 14, fontWeight: '700' },
  rejectionBox: { gap: 3, padding: 10, borderRadius: 12, backgroundColor: '#FAEAE5' },
  rejectionTitle: { color: '#792A20', fontSize: 13, fontWeight: '800' },
  rejectionText: { color: '#792A20', fontSize: 14, lineHeight: 19 },
  itemsList: { gap: 6, paddingVertical: 8, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 },
  itemName: { flex: 1, color: colors.ink, fontSize: 14 },
  itemPrice: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  meta: { gap: 2 },
  description: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  reference: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 2 },
  totalLabel: { color: colors.muted, fontSize: 14, fontWeight: '700' },
  totalValue: { color: colors.forest, fontWeight: '800', fontSize: 16 },
});
