import type { ImageSourcePropType } from 'react-native';

export type Restaurant = {
  id: string;
  name: string;
  description: string;
  symbol: string;
  accent: string;
  isAcceptingOrders: boolean;
};

export type MenuItem = {
  id: string;
  name: string;
  description: string;
  pricePiastres: number;
  isAvailable: boolean;
  image?: ImageSourcePropType;
};

export type MenuCategory = {
  id: string;
  name: string;
  items: readonly MenuItem[];
};

export interface RestaurantCatalog {
  listRestaurants(signal: AbortSignal): Promise<readonly Restaurant[]>;
  getMenu(restaurantId: string, signal: AbortSignal): Promise<readonly MenuCategory[]>;
}
