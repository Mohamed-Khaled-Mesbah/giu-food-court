import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { formatEgp, getCartTotals } from './cart';
import type { Cart } from './cart';
import { PriceSummary } from './PriceSummary';

const pickupOptions = [
  { minutes: 15, label: 'As soon as possible', description: 'About 15 minutes' },
  { minutes: 30, label: 'In 30 minutes' },
  { minutes: 45, label: 'In 45 minutes' },
] as const;

type Props = { cart: NonNullable<Cart>; onBack: () => void };

export function CheckoutScreen({ cart, onBack }: Props) {
  const [pickup, setPickup] = useState<(typeof pickupOptions)[number] | null>(null);
  const { subtotal, total } = getCartTotals(cart);

  return (
    <Screen title="Checkout" onBack={onBack}>
      <View style={styles.preview}>
        <Text accessibilityRole="header" style={styles.previewTitle}>Mock checkout</Text>
        <Text style={styles.description}>Preview campus pickup. Orders and payments are disabled in this demo.</Text>
      </View>

      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Pickup time</Text>
        <Text style={styles.description}>Collect at the {cart.restaurant.name} counter.</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Pickup time" style={styles.options}>
          {pickupOptions.map((option) => {
            const selected = pickup?.minutes === option.minutes;

            return (
              <Pressable
                key={option.minutes}
                accessibilityRole="radio"
                aria-checked={selected}
                onPress={() => setPickup(option)}
                style={({ pressed }) => [styles.option, selected && styles.selected, pressed && styles.pressed]}
              >
                <View aria-hidden style={[styles.radio, selected && styles.radioSelected]}>
                  {selected && <View style={styles.dot} />}
                </View>
                <View style={styles.optionCopy}>
                  <Text style={styles.label}>{option.label}</Text>
                  {'description' in option && <Text style={styles.description}>{option.description}</Text>}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Pickup summary</Text>
        <Text accessibilityLiveRegion="polite" style={styles.description}>
          {pickup ? `Selected pickup: ${pickup.label}` : 'Choose a pickup time to complete the preview.'}
        </Text>
        <View style={styles.items}>
          {cart.lines.map(({ item, quantity }) => (
            <View key={item.id} style={styles.item}>
              <Text style={styles.itemName}>{quantity} × {item.name}</Text>
              <Text style={styles.label}>{formatEgp(item.pricePiastres * quantity)}</Text>
            </View>
          ))}
        </View>
        <PriceSummary subtotal={subtotal} total={total} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  preview: { gap: 4, padding: 16, backgroundColor: colors.tint, borderRadius: 18 },
  previewTitle: { color: colors.forest, fontSize: 17, fontWeight: '800' },
  description: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  section: { gap: 8 },
  sectionTitle: { color: colors.ink, fontSize: 22, fontWeight: '800' },
  options: { gap: 8 },
  option: {
    minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12,
    borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper,
  },
  selected: { borderColor: colors.forest, backgroundColor: colors.tint },
  radio: { width: 21, height: 21, borderRadius: 11, borderWidth: 1, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: colors.forest },
  dot: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.forest },
  optionCopy: { flex: 1 },
  label: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  pressed: { opacity: 0.75 },
  items: { gap: 8, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper },
  item: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  itemName: { flex: 1, color: colors.ink, fontSize: 15 },
});
