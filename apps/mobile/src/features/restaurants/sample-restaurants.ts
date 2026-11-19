import chickenFreekeh from '../../../assets/menu/chicken-freekeh.jpg';
import chickenShawarma from '../../../assets/menu/chicken-shawarma.jpg';
import chickpeaTahini from '../../../assets/menu/chickpea-tahini.jpg';
import chocolateCroissant from '../../../assets/menu/chocolate-croissant.jpg';
import cucumberFeta from '../../../assets/menu/cucumber-feta.jpg';
import flatWhite from '../../../assets/menu/flat-white.jpg';
import icedLatte from '../../../assets/menu/iced-latte.jpg';
import paprikaFries from '../../../assets/menu/paprika-fries.jpg';
import taameyaWrap from '../../../assets/menu/taameya-wrap.jpg';
import type { MenuCategory, Restaurant, RestaurantCatalog } from './catalog';

// Fictional restaurants, menus and prices bundled for the local preview.
const sampleRestaurants: readonly Restaurant[] = [
  {
    id: 'courtyard-grill',
    name: 'Courtyard Grill',
    description: 'Grilled wraps and seasoned fries',
    symbol: '🌯',
    accent: '#F9E2CB',
  },
  {
    id: 'green-fork',
    name: 'Green Fork',
    description: 'Grain bowls and crisp salads',
    symbol: '🥗',
    accent: '#E1EDD8',
  },
  {
    id: 'study-break-cafe',
    name: 'Study Break Café',
    description: 'Coffee, pastries, and study snacks',
    symbol: '☕',
    accent: '#F4E3D5',
  },
];

const sampleMenus: ReadonlyMap<string, readonly MenuCategory[]> = new Map([
  ['courtyard-grill', [
    {
      id: 'wraps',
      name: 'Wraps',
      items: [
        {
          id: 'chicken-shawarma',
          name: 'Chicken Shawarma Wrap',
          description: 'Grilled spiced chicken, garlic toum and pickles in toasted flatbread.',
          pricePiastres: 12500,
          image: chickenShawarma,
        },
        {
          id: 'taameya-wrap',
          name: 'Taameya Wrap',
          description: 'Egyptian fava bean falafel with tomato, parsley and tahini.',
          pricePiastres: 7500,
          image: taameyaWrap,
        },
      ],
    },
    {
      id: 'sides',
      name: 'Sides',
      items: [
        {
          id: 'paprika-fries',
          name: 'Paprika Fries',
          description: 'Crisp golden fries tossed with smoked paprika and sea salt.',
          pricePiastres: 4750,
          image: paprikaFries,
        },
      ],
    },
  ]],
  ['green-fork', [
    {
      id: 'grain-bowls',
      name: 'Grain bowls',
      items: [
        {
          id: 'chicken-freekeh',
          name: 'Chicken & Freekeh Bowl',
          description: 'Lemon-herb chicken, smoky freekeh and roasted carrots.',
          pricePiastres: 16500,
          image: chickenFreekeh,
        },
        {
          id: 'chickpea-tahini',
          name: 'Chickpea & Tahini Bowl',
          description: 'Roasted chickpeas, brown rice and grilled vegetables with lemon tahini.',
          pricePiastres: 13950,
          image: chickpeaTahini,
        },
      ],
    },
    {
      id: 'salads',
      name: 'Salads',
      items: [
        {
          id: 'cucumber-feta',
          name: 'Cucumber & Feta Salad',
          description: 'Chopped cucumber, tomato, mint and feta with lemon dressing.',
          pricePiastres: 9500,
          image: cucumberFeta,
        },
      ],
    },
  ]],
  ['study-break-cafe', [
    {
      id: 'coffee',
      name: 'Coffee',
      items: [
        {
          id: 'iced-latte',
          name: 'Iced Latte',
          description: 'Double espresso poured over cold milk and ice.',
          pricePiastres: 8500,
          image: icedLatte,
        },
        {
          id: 'flat-white',
          name: 'Flat White',
          description: 'Double ristretto with silky steamed milk.',
          pricePiastres: 8000,
          image: flatWhite,
        },
      ],
    },
    {
      id: 'pastries',
      name: 'Pastries',
      items: [
        {
          id: 'chocolate-croissant',
          name: 'Chocolate Croissant',
          description: 'Buttery, flaky pastry filled with dark chocolate.',
          pricePiastres: 6750,
          image: chocolateCroissant,
        },
      ],
    },
  ]],
]);

function waitForMockCatalog() {
  return new Promise<void>((resolve) => setTimeout(resolve, 300));
}

export const mockRestaurantCatalog: RestaurantCatalog = {
  async listRestaurants() {
    await waitForMockCatalog();
    return sampleRestaurants;
  },
  async getMenu(restaurantId) {
    await waitForMockCatalog();
    const menu = sampleMenus.get(restaurantId);

    if (!menu) {
      throw new Error('Restaurant menu not found');
    }

    return menu;
  },
};
