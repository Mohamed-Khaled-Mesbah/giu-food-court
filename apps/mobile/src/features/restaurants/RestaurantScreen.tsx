import { useCallback, useState } from 'react';
import { AccessibilityInfo, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '../../ui/Button';
import { ContentState } from '../../ui/ContentState';
import { Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { useRequest } from '../../ui/useRequest';
import { formatEgp, getCartTotals } from '../cart/cart';
import type { Cart } from '../cart/cart';
import type { MenuItem, Restaurant, RestaurantCatalog } from './catalog';
import { MenuItemCard } from './MenuItemCard';

type Selection = { item: MenuItem; quantity: number };

type Props = {
  restaurant: Restaurant;
  loadMenu: RestaurantCatalog['getMenu'];
  cart: Cart;
  onBack: () => void;
  onOpenCart: () => void;
  onAdd: (selection: Selection, replace: boolean) => void;
};

export function RestaurantScreen({ restaurant, loadMenu, cart, onBack, onOpenCart, onAdd }: Props) {
  const load = useCallback((signal: AbortSignal) => loadMenu(restaurant.id, signal), [loadMenu, restaurant.id]);
  const { state, refreshing, retry, pullRefresh } = useRequest(load);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [pending, setPending] = useState<Selection | null>(null);
  const [feedback, setFeedback] = useState('');
  const { itemCount, total } = getCartTotals(cart);
  const categories = state.status === 'ready' ? state.data.filter((category) => category.items.length > 0) : [];
  const visibleCategories = categoryId === null ? categories : categories.filter(({ id }) => id === categoryId);

  function addToCart(selection: Selection, replace = false) {
    onAdd(selection, replace);
    const message = `Added ${selection.quantity} × ${selection.item.name}`;
    setFeedback(message);
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
  }

  function selectItem(item: MenuItem, quantity: number) {
    if (!restaurant.isAcceptingOrders || !item.isAvailable) return;
    const selection = { item, quantity };
    if (cart && cart.restaurant.id !== restaurant.id) {
      setPending(selection);
      return;
    }

    addToCart(selection);
  }

  return (
    <Screen
      title="Menu"
      onBack={onBack}
      refreshing={refreshing}
      onRefresh={pullRefresh}
      action={itemCount === 0 ? <Button label="Cart (0)" variant="secondary" onPress={onOpenCart} /> : undefined}
      footer={itemCount > 0 && (
        <>
          {!!feedback && <Text accessibilityLiveRegion="polite" style={styles.feedback}>{feedback}</Text>}
          <Button label={`View cart (${itemCount}) · ${formatEgp(total)}`} onPress={onOpenCart} />
        </>
      )}
    >
      <View style={[styles.hero, { backgroundColor: restaurant.accent }]}>
        <Text style={styles.symbol} aria-hidden>{restaurant.symbol}</Text>
        <View style={styles.heroCopy}>
          <Text accessibilityRole="header" style={styles.title}>{restaurant.name}</Text>
          <Text style={styles.description}>{restaurant.description}</Text>
          <Text style={styles.pickupLabel}>
            {restaurant.isAcceptingOrders ? 'Campus pickup · Open' : 'Campus pickup · Paused'}
          </Text>
        </View>
      </View>

      {!restaurant.isAcceptingOrders && (
        <View accessibilityRole="alert" style={styles.closedNotice}>
          <Text style={styles.closedTitle}>Not accepting orders right now</Text>
          <Text style={styles.closedDescription}>You can still browse the menu. Check back shortly when the kitchen reopens.</Text>
        </View>
      )}

      {state.status === 'loading' && <ContentState title="Loading menu…" loading />}
      {state.status === 'error' && (
        <ContentState
          title="Couldn’t load this menu"
          description="Check your connection and try again."
          action={{ label: 'Try again', onPress: retry }}
        />
      )}
      {state.status === 'ready' && visibleCategories.length === 0 && (
        <ContentState
          title="No items available"
          description={categoryId === null ? 'This restaurant has no available menu items right now.' : 'This category is empty.'}
          action={categoryId === null ? undefined : { label: 'Show all items', onPress: () => setCategoryId(null) }}
        />
      )}
      {categories.length > 1 && (
        <View accessibilityRole="tablist" accessibilityLabel="Menu categories" style={styles.filters}>
          {[{ id: null, name: 'All items' }, ...categories].map(({ id, name }) => (
            <Pressable
              key={id ?? 'all'}
              accessibilityRole="tab"
              aria-selected={categoryId === id}
              onPress={() => setCategoryId(id)}
              style={({ pressed }) => [styles.filter, categoryId === id && styles.filterSelected, pressed && styles.pressed]}
            >
              <Text style={[styles.filterLabel, categoryId === id && styles.filterLabelSelected]}>{name}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {visibleCategories.map((category) => (
        <View key={category.id} style={styles.category}>
          <Text accessibilityRole="header" style={styles.categoryTitle}>{category.name}</Text>
          {category.items.map((item) => (
            <MenuItemCard
              key={item.id}
              item={item}
              restaurantClosed={!restaurant.isAcceptingOrders}
              onAdd={selectItem}
            />
          ))}
        </View>
      ))}

      <Modal transparent animationType="fade" visible={pending !== null} onRequestClose={() => setPending(null)}>
        <View style={styles.overlay}>
          <View accessibilityViewIsModal style={styles.dialog}>
            <Text accessibilityRole="header" style={styles.categoryTitle}>Start a new cart?</Text>
            <Text style={styles.description}>
              Your cart has items from {cart?.restaurant.name}. Starting a cart for {restaurant.name} will remove those items.
            </Text>
            <Button label="Keep current cart" variant="secondary" onPress={() => setPending(null)} />
            <Button label="Replace cart" onPress={() => {
              if (pending) addToCart(pending, true);
              setPending(null);
            }} />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: 20 },
  symbol: { fontSize: 34 },
  heroCopy: { flex: 1, gap: 4 },
  title: { color: colors.ink, fontSize: 26, fontWeight: '800', letterSpacing: -0.6 },
  description: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  pickupLabel: { color: colors.forest, fontSize: 13, fontWeight: '700' },
  closedNotice: { gap: 4, padding: 14, borderRadius: 16, backgroundColor: '#FFF0CD', borderWidth: 1, borderColor: '#E5CFA0' },
  closedTitle: { color: '#6A4518', fontSize: 15, fontWeight: '800' },
  closedDescription: { color: '#6A4518', fontSize: 14, lineHeight: 20 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filter: {
    minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper,
  },
  filterSelected: { backgroundColor: colors.forest, borderColor: colors.forest },
  filterLabel: { color: colors.forest, fontSize: 14, fontWeight: '700' },
  filterLabelSelected: { color: colors.paper },
  category: { gap: 10 },
  categoryTitle: { color: colors.ink, fontSize: 21, fontWeight: '800' },
  feedback: { color: colors.forest, fontSize: 14, textAlign: 'center', fontWeight: '700' },
  pressed: { opacity: 0.75 },
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: '#14251DB3' },
  dialog: { width: '100%', maxWidth: 380, gap: 12, padding: 20, borderRadius: 20, backgroundColor: colors.paper },
});
