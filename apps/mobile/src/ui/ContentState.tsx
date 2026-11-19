import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Button } from './Button';
import { colors } from './theme';

type Props = {
  title: string;
  description?: string;
  loading?: boolean;
  action?: { label: string; onPress: () => void };
};

export function ContentState({ title, description, loading, action }: Props) {
  return (
    <View style={styles.card}>
      {loading && <ActivityIndicator color={colors.forest} />}
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.title}>{title}</Text>
      {description && <Text style={styles.description}>{description}</Text>}
      {action && <Button label={action.label} onPress={action.onPress} variant="secondary" />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    gap: 10,
    padding: 24,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 18,
    backgroundColor: colors.paper,
  },
  title: { color: colors.ink, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  description: { color: colors.muted, fontSize: 15, lineHeight: 22, textAlign: 'center' },
});
