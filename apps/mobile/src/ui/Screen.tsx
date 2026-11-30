import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from './Button';
import { colors, contentWidth } from './theme';

type Props = {
  title: string;
  onBack: () => void;
  action?: ReactNode;
  footer?: ReactNode;
  backDisabled?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  children: ReactNode;
};

export function Screen({ title, onBack, action, footer, backDisabled, refreshing = false, onRefresh, children }: Props) {
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Button label="‹ Back" accessibilityLabel="Go back" variant="secondary" onPress={onBack} disabled={backDisabled} />
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        {action}
      </View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? (
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.forest} colors={[colors.forest]} />
        ) : undefined}
      >
        <View style={styles.content}>{children}</View>
      </ScrollView>
      {footer && <View style={styles.footer}><View style={styles.footerContent}>{footer}</View></View>}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  header: {
    width: '100%',
    maxWidth: contentWidth + 40,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  title: { flex: 1, color: colors.ink, fontSize: 19, fontWeight: '800' },
  scroll: { flex: 1 },
  scrollContent: { alignItems: 'center', paddingHorizontal: 20, paddingTop: 6, paddingBottom: 24 },
  content: { width: '100%', maxWidth: contentWidth, gap: 18 },
  footer: { alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: 1, borderColor: colors.line },
  footerContent: { width: '100%', maxWidth: contentWidth, gap: 8 },
});
