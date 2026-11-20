import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import lunchPhoto from '../../../assets/campus-lunch.jpg';
import { Button } from '../../ui/Button';
import { ContentState } from '../../ui/ContentState';
import { colors, contentWidth } from '../../ui/theme';
import { useRequest } from '../../ui/useRequest';
import type { Restaurant, RestaurantCatalog } from './catalog';

type Props = {
  loadRestaurants: RestaurantCatalog['listRestaurants'];
  onOpenRestaurant: (restaurant: Restaurant) => void;
  onOpenCart: () => void;
  itemCount: number;
  onOpenOrders: () => void;
};

export function WelcomeScreen({ loadRestaurants, onOpenRestaurant, onOpenCart, itemCount, onOpenOrders }: Props) {
  const { state, retry } = useRequest(loadRestaurants);

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.content}>
          <View style={styles.brand}>
            <View style={styles.brandMark} aria-hidden>
              <Text style={styles.brandInitials}>GIU</Text>
            </View>
            <Text style={styles.brandName}>GIU Food Court</Text>
            <Button label={`Cart (${itemCount})`} variant="secondary" onPress={onOpenCart} />
          </View>

          <View style={styles.accountActions}>
            <Button label="My Orders" variant="secondary" onPress={onOpenOrders} />
          </View>

          <View style={styles.hero}>
            <Image source={lunchPhoto} style={styles.heroImage} resizeMode="cover" accessible={false} />
            <View style={styles.heroCopy}>
              <Text accessibilityRole="header" style={styles.heroTitle}>
                Good food between classes.
              </Text>
              <Text style={styles.heroDescription}>
                Explore the menus and plan a campus pickup between classes.
              </Text>
            </View>
          </View>

          <View style={styles.restaurants}>
            <View style={styles.sectionIntro}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Explore restaurants</Text>
              <Text style={styles.sectionNote}>Menus and prices for campus pickup</Text>
            </View>

            {state.status === 'loading' && <ContentState title="Loading restaurants…" loading />}
            {state.status === 'error' && (
              <ContentState
                title="Couldn’t load restaurants"
                description="Check your connection and try again."
                action={{ label: 'Try again', onPress: retry }}
              />
            )}
            {state.status === 'ready' && state.data.length === 0 && (
              <ContentState title="No restaurants available" description="Check back later for campus pickup menus." />
            )}
            {state.status === 'ready' && state.data.map((restaurant) => (
              <Pressable
                key={restaurant.id}
                accessibilityRole="button"
                accessibilityLabel={`View ${restaurant.name} menu`}
                accessibilityHint={restaurant.description}
                onPress={() => onOpenRestaurant(restaurant)}
                style={({ pressed }) => [styles.restaurant, pressed && styles.restaurantPressed]}
              >
                <View style={[styles.restaurantIcon, { backgroundColor: restaurant.accent }]} aria-hidden>
                  <Text style={styles.restaurantSymbol}>{restaurant.symbol}</Text>
                </View>
                <View style={styles.restaurantCopy}>
                  <Text style={styles.restaurantName}>{restaurant.name}</Text>
                  <Text style={styles.restaurantDescription}>{restaurant.description}</Text>
                </View>
                <Text style={styles.chevron} aria-hidden>›</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  scrollContent: { alignItems: 'center', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 28 },
  content: { width: '100%', maxWidth: contentWidth, gap: 24 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  accountActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: -12 },
  brandMark: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 44,
    minHeight: 42,
    padding: 7,
    borderRadius: 13,
    backgroundColor: colors.forest,
  },
  brandInitials: { color: '#F2F3D1', fontSize: 13, fontWeight: '800', letterSpacing: 1 },
  brandName: { flex: 1, color: colors.ink, fontSize: 18, fontWeight: '800' },
  hero: { overflow: 'hidden', borderRadius: 24, backgroundColor: colors.forest },
  heroImage: { width: '100%', height: 180 },
  heroCopy: { gap: 10, paddingHorizontal: 22, paddingVertical: 20 },
  heroTitle: { color: '#FFFCED', fontSize: 36, fontWeight: '800', letterSpacing: -1.25 },
  heroDescription: { color: '#D8E8DC', fontSize: 16, lineHeight: 23 },
  restaurants: { gap: 10 },
  sectionIntro: { gap: 4, marginBottom: 3 },
  sectionTitle: { color: colors.ink, fontSize: 25, fontWeight: '800', letterSpacing: -0.5 },
  sectionNote: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  restaurant: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 17,
    backgroundColor: colors.paper,
  },
  restaurantIcon: { width: 46, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  restaurantSymbol: { fontSize: 22 },
  restaurantCopy: { flex: 1, gap: 3 },
  restaurantName: { color: colors.ink, fontSize: 17, fontWeight: '700' },
  restaurantDescription: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  restaurantPressed: { backgroundColor: colors.tint },
  chevron: { color: colors.forest, fontSize: 25, paddingHorizontal: 4 },
});
