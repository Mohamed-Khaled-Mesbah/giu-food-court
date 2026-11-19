import type { ImageSourcePropType } from 'react-native';

export type Restaurant = {
  id: string;
  name: string;
  description: string;
  symbol: string;
  accent: string;
};

export type MenuItem = {
  id: string;
  name: string;
  description: string;
  pricePiastres: number;
  image: ImageSourcePropType;
};

export type MenuCategory = {
  id: string;
  name: string;
  items: readonly MenuItem[];
};

export interface RestaurantCatalog {
  listRestaurants(): Promise<readonly Restaurant[]>;
  getMenu(restaurantId: string): Promise<readonly MenuCategory[]>;
}
