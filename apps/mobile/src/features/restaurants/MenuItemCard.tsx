import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '../../ui/Button';
import { FoodPhoto } from '../../ui/FoodPhoto';
import { QuantityStepper } from '../../ui/QuantityStepper';
import { colors } from '../../ui/theme';
import { formatEgp } from '../cart/cart';
import type { MenuItem } from './catalog';

export function MenuItemCard({ item, onAdd }: { item: MenuItem; onAdd: (item: MenuItem, quantity: number) => void }) {
  const [quantity, setQuantity] = useState(1);

  return (
    <View style={styles.card}>
      <View style={styles.details}>
        <FoodPhoto source={item.image} size={96} />
        <View style={styles.copy}>
          <Text style={styles.name}>{item.name}</Text>
          <Text style={styles.description}>{item.description}</Text>
          <Text style={styles.price}>{formatEgp(item.pricePiastres)}</Text>
        </View>
      </View>
      <View style={styles.controls}>
        <QuantityStepper
          itemName={item.name}
          quantity={quantity}
          decreaseDisabled={quantity === 1}
          onDecrease={() => setQuantity((current) => Math.max(1, current - 1))}
          onIncrease={() => setQuantity((current) => current + 1)}
        />
        <View style={styles.add}>
          <Button
            label="Add to cart"
            accessibilityLabel={`Add ${quantity} × ${item.name} to cart`}
            onPress={() => onAdd(item, quantity)}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12, padding: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper },
  details: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  copy: { flex: 1, gap: 4 },
  name: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  description: { color: colors.muted, fontSize: 14, lineHeight: 19 },
  price: { color: colors.forest, fontSize: 15, fontWeight: '800' },
  controls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  add: { flexGrow: 1 },
});
