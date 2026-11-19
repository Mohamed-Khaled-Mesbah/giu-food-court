import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useReducer, useState } from 'react';
import { BackHandler } from 'react-native';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';

import { cartReducer, getCartTotals } from './features/cart/cart';
import { CartScreen } from './features/cart/CartScreen';
import { CheckoutScreen } from './features/cart/CheckoutScreen';
import type { Restaurant } from './features/restaurants/catalog';
import { RestaurantScreen } from './features/restaurants/RestaurantScreen';
import { mockRestaurantCatalog } from './features/restaurants/sample-restaurants';
import { WelcomeScreen } from './features/restaurants/WelcomeScreen';

type Route =
  | { name: 'home' }
  | { name: 'restaurant'; restaurant: Restaurant }
  | { name: 'cart' }
  | { name: 'checkout' };

const home: Route = { name: 'home' };

export default function App() {
  const [routes, setRoutes] = useState<Route[]>([home]);
  const [cart, dispatch] = useReducer(cartReducer, null);
  const route = routes[routes.length - 1];
  const canGoBack = routes.length > 1;

  function open(nextRoute: Route) {
    setRoutes((stack) => stack[stack.length - 1].name === nextRoute.name ? stack : [...stack, nextRoute]);
  }

  const goBack = useCallback(() => {
    setRoutes((stack) => stack.length > 1 ? stack.slice(0, -1) : stack);
  }, []);

  useEffect(() => {
    if (!canGoBack) return;

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack();
      return true;
    });
    return () => subscription.remove();
  }, [canGoBack, goBack]);

  function renderScreen() {
    switch (route.name) {
      case 'home':
        return (
          <WelcomeScreen
            loadRestaurants={mockRestaurantCatalog.listRestaurants}
            itemCount={getCartTotals(cart).itemCount}
            onOpenRestaurant={(restaurant) => open({ name: 'restaurant', restaurant })}
            onOpenCart={() => open({ name: 'cart' })}
          />
        );
      case 'restaurant': {
        const { restaurant } = route;

        return (
          <RestaurantScreen
            key={restaurant.id}
            restaurant={restaurant}
            loadMenu={mockRestaurantCatalog.getMenu}
            cart={cart}
            onBack={goBack}
            onOpenCart={() => open({ name: 'cart' })}
            onAdd={({ item, quantity }, replace) => dispatch({ type: replace ? 'replace' : 'add', restaurant, item, quantity })}
          />
        );
      }
      case 'checkout':
      case 'cart':
        if (route.name === 'checkout' && cart) return <CheckoutScreen cart={cart} onBack={goBack} />;

        return (
          <CartScreen
            cart={cart}
            onBack={goBack}
            onBrowse={() => setRoutes([home])}
            onCheckout={() => open({ name: 'checkout' })}
            onUpdate={(type, itemId) => dispatch({ type, itemId })}
          />
        );
    }
  }

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <StatusBar style="dark" />
      {renderScreen()}
    </SafeAreaProvider>
  );
}
