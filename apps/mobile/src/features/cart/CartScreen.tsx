import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '../../ui/Button';
import { ContentState } from '../../ui/ContentState';
import { FoodPhoto } from '../../ui/FoodPhoto';
import { QuantityStepper } from '../../ui/QuantityStepper';
import { Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { formatEgp, getCartTotals, MAX_ITEM_QUANTITY } from './cart';
import type { Cart } from './cart';
import { PriceSummary } from './PriceSummary';

type Props = {
  cart: Cart;
  onBack: () => void;
  onBrowse: () => void;
  onCheckout: () => void;
  onClear: () => void;
  onUpdate: (type: 'increase' | 'decrease' | 'remove', itemId: string) => void;
};

export function CartScreen({ cart, onBack, onBrowse, onCheckout, onClear, onUpdate }: Props) {
  const totals = getCartTotals(cart);
  const paused = cart ? !cart.restaurant.isAcceptingOrders : false;

  return (
    <Screen
      title="Your cart"
      onBack={onBack}
      action={cart ? <Button label="Clear" accessibilityLabel="Clear cart" variant="secondary" onPress={onClear} /> : undefined}
      footer={cart && (
        <Button
          label={paused ? 'Restaurant paused' : 'Continue to checkout'}
          disabled={paused}
          onPress={onCheckout}
        />
      )}
    >
      {cart ? (
        <>
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={styles.title}>{cart.restaurant.name}</Text>
            <Text style={styles.description}>Campus pickup · {totals.itemCount} {totals.itemCount === 1 ? 'item' : 'items'}</Text>
          </View>
          {paused && (
            <Text accessibilityRole="alert" style={styles.pausedNotice}>
              This restaurant is currently paused and cannot accept new orders right now.
            </Text>
          )}
          <View style={styles.lines}>
            {cart.lines.map(({ item, quantity }) => (
              <View key={item.id} style={styles.line}>
                <View style={styles.details}>
                  <FoodPhoto source={item.image} size={64} />
                  <View style={styles.copy}>
                    <Text style={styles.name}>{item.name}</Text>
                    <Text style={styles.description}>{formatEgp(item.pricePiastres)} each</Text>
                    <Text style={styles.price}>{formatEgp(item.pricePiastres * quantity)}</Text>
                  </View>
                </View>
                <View style={styles.controls}>
                  <QuantityStepper
                    itemName={item.name}
                    quantity={quantity}
                    increaseDisabled={quantity >= MAX_ITEM_QUANTITY}
                    onDecrease={() => onUpdate('decrease', item.id)}
                    onIncrease={() => onUpdate('increase', item.id)}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${item.name}`}
                    onPress={() => onUpdate('remove', item.id)}
                    style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
                  >
                    <Text style={styles.removeLabel}>Remove</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
          <PriceSummary subtotal={totals.subtotal} total={totals.total} />
        </>
      ) : (
        <ContentState
          title="Your cart is empty"
          description="Choose something from a restaurant menu to get started."
          action={{ label: 'Browse restaurants', onPress: onBrowse }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 4 },
  title: { color: colors.ink, fontSize: 26, fontWeight: '800', letterSpacing: -0.6 },
  description: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  pausedNotice: { color: '#6A4518', backgroundColor: '#FFF0CD', padding: 12, borderRadius: 12, fontSize: 14, lineHeight: 20 },
  lines: { gap: 10 },
  line: { gap: 10, padding: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper },
  details: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  copy: { flex: 1, gap: 3 },
  name: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  price: { color: colors.forest, fontSize: 15, fontWeight: '800' },
  controls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  remove: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  removeLabel: { color: '#863B2D', fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.7 },
});
