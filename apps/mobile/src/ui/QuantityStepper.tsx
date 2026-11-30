import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from './theme';

type Props = {
  itemName: string;
  quantity: number;
  onDecrease: () => void;
  onIncrease: () => void;
  decreaseDisabled?: boolean;
  increaseDisabled?: boolean;
};

export function QuantityStepper({ itemName, quantity, onDecrease, onIncrease, decreaseDisabled, increaseDisabled }: Props) {
  return (
    <View style={styles.stepper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Decrease quantity of ${itemName}`}
        accessibilityState={{ disabled: decreaseDisabled }}
        disabled={decreaseDisabled}
        onPress={onDecrease}
        style={({ pressed }) => [styles.button, (pressed || decreaseDisabled) && styles.dimmed]}
      >
        <Text style={styles.symbol}>−</Text>
      </Pressable>
      <Text
        accessibilityLabel={`${itemName} quantity: ${quantity}`}
        accessibilityLiveRegion="polite"
        style={styles.quantity}
      >
        {quantity}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Increase quantity of ${itemName}`}
        accessibilityState={{ disabled: increaseDisabled }}
        disabled={increaseDisabled}
        onPress={onIncrease}
        style={({ pressed }) => [styles.button, (pressed || increaseDisabled) && styles.dimmed]}
      >
        <Text style={styles.symbol}>+</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  stepper: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.canvas, borderRadius: 14 },
  button: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  symbol: { color: colors.forest, fontSize: 22, fontWeight: '600' },
  quantity: { minWidth: 24, color: colors.ink, fontSize: 15, fontWeight: '800', textAlign: 'center' },
  dimmed: { opacity: 0.4 },
});
