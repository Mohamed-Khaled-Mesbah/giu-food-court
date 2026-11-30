import { StyleSheet, Text, View } from 'react-native';

import { Button } from '../../ui/Button';
import { Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { formatEgp } from '../cart/cart';
import { formatCampusDateTime, formatOrderCode, orderStatusLabel } from './orders';
import type { SavedOrder } from './orders';

export function OrderConfirmationScreen({ order, onBack, onViewOrders }: {
  order: SavedOrder;
  onBack: () => void;
  onViewOrders: () => void;
}) {
  return (
    <Screen title="Order confirmation" onBack={onBack} footer={<Button label="View My Orders" onPress={onViewOrders} />}>
      <View style={styles.statusCard}>
        <Text accessibilityRole="header" style={styles.title}>Order saved</Text>
        <Text style={styles.pickupCode}>Pickup code {formatOrderCode(order.id)}</Text>
        <Text style={styles.status}>{orderStatusLabel(order.status)}</Text>
        {order.status === 'pending' && <Text style={styles.description}>Your order is waiting for the restaurant to accept it. Show your pickup code at the counter.</Text>}
      </View>

      <View style={styles.details}>
        <Text accessibilityRole="header" style={styles.title}>{order.restaurantName}</Text>
        <Text style={styles.label}>Order reference</Text>
        <Text selectable style={styles.description}>{order.id}</Text>
        <Text style={styles.label}>Requested pickup time</Text>
        <Text style={styles.description}>{formatCampusDateTime(order.requestedPickupAt)} · Cairo time</Text>
      </View>

      <View style={styles.details}>
        <Text accessibilityRole="header" style={styles.title}>Ordered items</Text>
        {order.items.map((item) => (
          <View key={item.id} style={styles.line}>
            <Text style={styles.name}>{item.quantity} × {item.name}</Text>
            <Text style={styles.label}>{formatEgp(item.totalPiastres)}</Text>
          </View>
        ))}
        <View style={[styles.line, styles.totalRow]}>
          <Text style={styles.status}>Confirmed total</Text>
          <Text style={styles.status}>{formatEgp(order.totalPiastres)}</Text>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  statusCard: { gap: 6, padding: 16, borderRadius: 18, backgroundColor: colors.tint },
  details: { gap: 8, padding: 16, borderRadius: 18, backgroundColor: colors.paper, borderColor: colors.line, borderWidth: 1 },
  title: { color: colors.ink, fontWeight: '800', fontSize: 20 },
  pickupCode: { color: colors.forest, fontWeight: '800', fontSize: 24, letterSpacing: 0.5 },
  status: { color: colors.forest, fontWeight: '800', fontSize: 16 },
  description: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  label: { color: colors.ink, fontWeight: '700', fontSize: 14 },
  line: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  name: { flex: 1, color: colors.ink, fontSize: 15 },
  totalRow: { borderTopColor: colors.line, borderTopWidth: 1, marginTop: 4, paddingTop: 10 },
});
