import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../../ui/theme';
import { formatEgp } from './cart';

export function PriceSummary({ subtotal, total, totalLabel = 'Total' }: { subtotal: number; total: number; totalLabel?: string }) {
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={styles.label}>Subtotal</Text>
        <Text style={styles.value}>{formatEgp(subtotal)}</Text>
      </View>
      <View style={[styles.row, styles.totalRow]}>
        <Text style={styles.total}>{totalLabel}</Text>
        <Text style={styles.total}>{formatEgp(total)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper },
  row: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  label: { color: colors.muted, fontSize: 15 },
  value: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  totalRow: { borderTopWidth: 1, borderColor: colors.line, paddingTop: 12 },
  total: { color: colors.forest, fontSize: 19, fontWeight: '800' },
});
