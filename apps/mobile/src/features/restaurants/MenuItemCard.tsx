import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '../../ui/Button';
import { FoodPhoto } from '../../ui/FoodPhoto';
import { QuantityStepper } from '../../ui/QuantityStepper';
import { colors } from '../../ui/theme';
import { formatEgp, MAX_ITEM_QUANTITY } from '../cart/cart';
import type { MenuItem } from './catalog';

export function MenuItemCard({ item, restaurantClosed = false, onAdd }: {
  item: MenuItem;
  restaurantClosed?: boolean;
  onAdd: (item: MenuItem, quantity: number) => void;
}) {
  const [quantity, setQuantity] = useState(1);
  const unavailable = !item.isAvailable;
  const disabled = unavailable || restaurantClosed;

  function handleAdd() {
    onAdd(item, quantity);
    setQuantity(1);
  }

  return (
    <View style={[styles.card, unavailable && styles.unavailableCard]}>
      <View style={styles.details}>
        <FoodPhoto source={item.image} size={96} />
        <View style={styles.copy}>
          <View style={styles.nameRow}>
            <Text style={styles.name}>{item.name}</Text>
            {unavailable && <Text style={styles.soldOutBadge}>Sold out</Text>}
          </View>
          <Text style={styles.description}>{item.description}</Text>
          <Text style={styles.price}>{formatEgp(item.pricePiastres)}</Text>
        </View>
      </View>
      <View style={styles.controls}>
        <QuantityStepper
          itemName={item.name}
          quantity={quantity}
          decreaseDisabled={disabled || quantity === 1}
          increaseDisabled={disabled || quantity >= MAX_ITEM_QUANTITY}
          onDecrease={() => setQuantity((current) => Math.max(1, current - 1))}
          onIncrease={() => setQuantity((current) => Math.min(MAX_ITEM_QUANTITY, current + 1))}
        />
        <View style={styles.add}>
          <Button
            label={unavailable ? 'Sold out' : restaurantClosed ? 'Currently closed' : 'Add to cart'}
            accessibilityLabel={unavailable ? `${item.name} is sold out` : restaurantClosed ? `${item.name} unavailable while restaurant is closed` : `Add ${quantity} × ${item.name} to cart`}
            disabled={disabled}
            onPress={handleAdd}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12, padding: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper },
  unavailableCard: { opacity: 0.72 },
  details: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  copy: { flex: 1, gap: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  name: { color: colors.ink, fontSize: 17, fontWeight: '800', flexShrink: 1 },
  soldOutBadge: {
    color: '#792A20',
    backgroundColor: '#FAEAE5',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    fontSize: 12,
    fontWeight: '700',
    overflow: 'hidden',
  },
  description: { color: colors.muted, fontSize: 14, lineHeight: 19 },
  price: { color: colors.forest, fontSize: 15, fontWeight: '800' },
  controls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  add: { flexGrow: 1 },
});
