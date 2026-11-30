import type { User } from '@supabase/supabase-js';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';

import { AuthLoadingScreen, AuthScreen } from './features/auth/AuthScreen';
import { getStudentDisplayName } from './features/auth/profile';
import { useAuthSession } from './features/auth/useAuthSession';
import { cartReducer, getCartTotals } from './features/cart/cart';
import { CartScreen } from './features/cart/CartScreen';
import { CheckoutScreen } from './features/cart/CheckoutScreen';
import { MyOrdersScreen } from './features/orders/MyOrdersScreen';
import { OrderConfirmationScreen } from './features/orders/OrderConfirmationScreen';
import { acknowledgeOrder, placeStudentOrder } from './features/orders/orders';
import type { OrderAttempt, PickupMinutes, SavedOrder } from './features/orders/orders';
import type { Restaurant } from './features/restaurants/catalog';
import { RestaurantScreen } from './features/restaurants/RestaurantScreen';
import { supabaseRestaurantCatalog } from './features/restaurants/supabase-catalog';
import { WelcomeScreen } from './features/restaurants/WelcomeScreen';

type Route =
  | { name: 'home' }
  | { name: 'restaurant'; restaurant: Restaurant }
  | { name: 'cart' }
  | { name: 'checkout'; pickup: PickupMinutes | null }
  | { name: 'orders' }
  | { name: 'confirmation'; order: SavedOrder; attempt: OrderAttempt };

const home: Route = { name: 'home' };

export default function App() {
  const { loading, session } = useAuthSession();
  const student = session?.user;

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <StatusBar style="dark" />
      {loading ? <AuthLoadingScreen /> : student
        ? <StudentApp key={student.id} student={student} />
        : <AuthScreen />}
    </SafeAreaProvider>
  );
}

function StudentApp({ student }: { student: User }) {
  const [routes, setRoutes] = useState<Route[]>([home]);
  const [cart, dispatch] = useReducer(cartReducer, null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [placingOrder, setPlacingOrder] = useState(false);
  const orderInFlight = useRef(false);
  const route = routes[routes.length - 1];
  const canGoBack = routes.length > 1;

  useEffect(() => {
    const controller = new AbortController();
    void getStudentDisplayName(student.id, controller.signal)
      .then((name) => {
        if (!controller.signal.aborted) setDisplayName(name);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [student.id]);

  function open(nextRoute: Route) {
    setRoutes((stack) => stack[stack.length - 1].name === nextRoute.name ? stack : [...stack, nextRoute]);
  }

  const leaveConfirmation = useCallback(async (viewOrders: boolean) => {
    if (route.name !== 'confirmation') return;
    await acknowledgeOrder(route.attempt).catch(() => undefined);
    setRoutes((stack) => stack[stack.length - 1] === route
      ? viewOrders ? [home, { name: 'orders' }] : [home]
      : stack);
  }, [route]);

  const goBack = useCallback(() => {
    if (orderInFlight.current) return;
    if (route.name === 'confirmation') {
      void leaveConfirmation(false);
      return;
    }
    setRoutes((stack) => stack.length > 1 ? stack.slice(0, -1) : stack);
  }, [leaveConfirmation, route.name]);

  useEffect(() => {
    if (!canGoBack) return;

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack();
      return true;
    });
    return () => subscription.remove();
  }, [canGoBack, goBack]);

  function choosePickup(pickup: PickupMinutes) {
    setRoutes((stack) => stack[stack.length - 1].name === 'checkout'
      ? [...stack.slice(0, -1), { name: 'checkout', pickup }]
      : stack);
  }

  async function submitCheckout(pickup: PickupMinutes) {
    if (orderInFlight.current) return;
    if (!cart) throw new Error('Add food to your cart before placing an order.');

    orderInFlight.current = true;
    setPlacingOrder(true);
    try {
      const { order, attempt } = await placeStudentOrder(student.id, cart, pickup);
      dispatch({ type: 'clear' });
      setRoutes([home, { name: 'confirmation', order, attempt }]);
    } finally {
      orderInFlight.current = false;
      setPlacingOrder(false);
    }
  }

  switch (route.name) {
    case 'home':
      return (
        <WelcomeScreen
          loadRestaurants={supabaseRestaurantCatalog.listRestaurants}
          itemCount={getCartTotals(cart).itemCount}
          displayName={displayName}
          onOpenRestaurant={(restaurant) => open({ name: 'restaurant', restaurant })}
          onOpenCart={() => open({ name: 'cart' })}
          onOpenOrders={() => open({ name: 'orders' })}
        />
      );
    case 'restaurant': {
      const { restaurant } = route;

      return (
        <RestaurantScreen
          key={restaurant.id}
          restaurant={restaurant}
          loadMenu={supabaseRestaurantCatalog.getMenu}
          cart={cart}
          onBack={goBack}
          onOpenCart={() => open({ name: 'cart' })}
          onAdd={({ item, quantity }, replace) => dispatch({ type: replace ? 'replace' : 'add', restaurant, item, quantity })}
        />
      );
    }
    case 'orders':
      return (
        <MyOrdersScreen
          studentId={student.id}
          email={student.email}
          displayName={displayName}
          onDisplayNameChange={setDisplayName}
          onBack={goBack}
        />
      );
    case 'confirmation':
      return <OrderConfirmationScreen order={route.order} onBack={goBack} onViewOrders={() => void leaveConfirmation(true)} />;
    case 'checkout':
    case 'cart':
      if (route.name === 'checkout' && cart) {
        return (
          <CheckoutScreen
            cart={cart}
            pickup={route.pickup}
            submitting={placingOrder}
            onBack={goBack}
            onChoosePickup={choosePickup}
            onPlaceOrder={submitCheckout}
          />
        );
      }

      return (
        <CartScreen
          cart={cart}
          onBack={goBack}
          onBrowse={() => setRoutes([home])}
          onCheckout={() => open({ name: 'checkout', pickup: null })}
          onClear={() => dispatch({ type: 'clear' })}
          onUpdate={(type, itemId) => dispatch({ type, itemId })}
        />
      );
  }
}
