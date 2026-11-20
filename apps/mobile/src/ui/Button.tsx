import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { colors } from './theme';

type Props = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  accessibilityLabel?: string;
  disabled?: boolean;
  busy?: boolean;
};

export function Button({ label, onPress, variant = 'primary', accessibilityLabel, disabled, busy }: Props) {
  const secondary = variant === 'secondary';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [styles.button, secondary && styles.secondary, (pressed || disabled) && styles.pressed]}
    >
      {busy && <ActivityIndicator color={secondary ? colors.forest : colors.paper} />}
      <Text style={[styles.label, secondary && styles.secondaryLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.forest,
    borderRadius: 14,
    backgroundColor: colors.forest,
  },
  secondary: { borderColor: colors.line, backgroundColor: colors.paper },
  label: { color: colors.paper, fontSize: 15, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  secondaryLabel: { color: colors.forest },
  pressed: { opacity: 0.75 },
});
