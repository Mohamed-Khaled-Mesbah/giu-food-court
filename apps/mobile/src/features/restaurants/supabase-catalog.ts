import type { ImageSourcePropType } from 'react-native';

import chickenFreekeh from '../../../assets/menu/chicken-freekeh.jpg';
import chickenShawarma from '../../../assets/menu/chicken-shawarma.jpg';
import chickpeaTahini from '../../../assets/menu/chickpea-tahini.jpg';
import chocolateCroissant from '../../../assets/menu/chocolate-croissant.jpg';
import cucumberFeta from '../../../assets/menu/cucumber-feta.jpg';
import flatWhite from '../../../assets/menu/flat-white.jpg';
import icedLatte from '../../../assets/menu/iced-latte.jpg';
import paprikaFries from '../../../assets/menu/paprika-fries.jpg';
import taameyaWrap from '../../../assets/menu/taameya-wrap.jpg';
import { getSupabaseClient } from '../../lib/supabase';
import type { MenuCategory, MenuItem, Restaurant, RestaurantCatalog } from './catalog';

const menuImages: ReadonlyMap<string, ImageSourcePropType> = new Map([
  ['menu/chicken-freekeh.jpg', chickenFreekeh],
  ['menu/chicken-shawarma.jpg', chickenShawarma],
  ['menu/chickpea-tahini.jpg', chickpeaTahini],
  ['menu/chocolate-croissant.jpg', chocolateCroissant],
  ['menu/cucumber-feta.jpg', cucumberFeta],
  ['menu/flat-white.jpg', flatWhite],
  ['menu/iced-latte.jpg', icedLatte],
  ['menu/paprika-fries.jpg', paprikaFries],
  ['menu/taameya-wrap.jpg', taameyaWrap],
]);

function resolveMenuImage(imagePath: string | null): ImageSourcePropType | undefined {
  if (!imagePath) return undefined;
  const bundled = menuImages.get(imagePath);
  if (bundled) return bundled;
  if (imagePath.startsWith('https://')) return { uri: imagePath };
  return undefined;
}

type RestaurantRow = Pick<Restaurant, 'id' | 'name' | 'description' | 'symbol' | 'accent'> & {
  is_accepting_orders: boolean;
};

type MenuItemRow = Pick<MenuItem, 'id' | 'name' | 'description'> & {
  price_piastres: number;
  is_available: boolean;
  image_path: string | null;
};

type MenuCategoryRow = Pick<MenuCategory, 'id' | 'name'> & { menu_items: MenuItemRow[] };

export const supabaseRestaurantCatalog: RestaurantCatalog = {
  async listRestaurants(signal) {
    const { data, error } = await getSupabaseClient()
      .from('restaurants')
      .select('id,name,description,symbol,accent,is_accepting_orders')
      .eq('is_active', true)
      .order('sort_order')
      .order('id')
      .abortSignal(signal)
      .retry(false)
      .overrideTypes<RestaurantRow[], { merge: false }>();

    if (error) throw error;
    return data.map(({ is_accepting_orders, ...restaurant }) => ({
      ...restaurant,
      isAcceptingOrders: is_accepting_orders,
    }));
  },

  async getMenu(restaurantId, signal) {
    const { data, error } = await getSupabaseClient()
      .from('menu_categories')
      .select('id,name,menu_items!inner(id,name,description,price_piastres,is_available,image_path)')
      .eq('restaurant_id', restaurantId)
      .eq('is_active', true)
      .eq('menu_items.is_active', true)
      .order('sort_order')
      .order('id')
      .order('sort_order', { referencedTable: 'menu_items' })
      .order('id', { referencedTable: 'menu_items' })
      .abortSignal(signal)
      .retry(false)
      .overrideTypes<MenuCategoryRow[], { merge: false }>();

    if (error) throw error;

    return data.map(({ id, name, menu_items }) => ({
      id,
      name,
      items: menu_items.map(({ id, name, description, price_piastres, is_available, image_path }) => ({
        id,
        name,
        description,
        pricePiastres: price_piastres,
        isAvailable: is_available,
        image: resolveMenuImage(image_path),
      })),
    }));
  },
};
