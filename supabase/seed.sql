-- Fictional development data copied from apps/mobile/src/features/restaurants/sample-restaurants.ts.
-- Run the entire file as one query in the GIU Food Court development project.
-- Prices are in EGP piastres. Image paths refer to the mobile app's bundled assets.
-- Stable fixture IDs make reruns insert-only. A slug collision with a different ID rolls back the seed.

begin;

insert into public.restaurants (id, slug, name, description, symbol, accent, sort_order, is_active, is_accepting_orders)
values
  ('f1000000-0000-4000-8000-000000000001', 'courtyard-grill', 'Courtyard Grill',
    'Grilled wraps and seasoned fries', '🌯', '#F9E2CB', 1, true, true),
  ('f1000000-0000-4000-8000-000000000002', 'green-fork', 'Green Fork',
    'Grain bowls and crisp salads', '🥗', '#E1EDD8', 2, true, true),
  ('f1000000-0000-4000-8000-000000000003', 'study-break-cafe', 'Study Break Café',
    'Coffee, pastries, and study snacks', '☕', '#F4E3D5', 3, true, true)
on conflict (id) do nothing;

insert into public.menu_categories (id, restaurant_id, slug, name, sort_order, is_active)
values
  ('f2000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-000000000001', 'wraps', 'Wraps', 1, true),
  ('f2000000-0000-4000-8000-000000000002', 'f1000000-0000-4000-8000-000000000001', 'sides', 'Sides', 2, true),
  ('f2000000-0000-4000-8000-000000000003', 'f1000000-0000-4000-8000-000000000002', 'grain-bowls', 'Grain bowls', 1, true),
  ('f2000000-0000-4000-8000-000000000004', 'f1000000-0000-4000-8000-000000000002', 'salads', 'Salads', 2, true),
  ('f2000000-0000-4000-8000-000000000005', 'f1000000-0000-4000-8000-000000000003', 'coffee', 'Coffee', 1, true),
  ('f2000000-0000-4000-8000-000000000006', 'f1000000-0000-4000-8000-000000000003', 'pastries', 'Pastries', 2, true)
on conflict (id) do nothing;

insert into public.menu_items (
  id, restaurant_id, category_id, slug, name, description, image_path, price_piastres, sort_order, is_active, is_available
)
values
  ('f3000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-000000000001', 'f2000000-0000-4000-8000-000000000001',
    'chicken-shawarma', 'Chicken Shawarma Wrap', 'Grilled spiced chicken, garlic toum and pickles in toasted flatbread.',
    'menu/chicken-shawarma.jpg', 12500, 1, true, true),
  ('f3000000-0000-4000-8000-000000000002', 'f1000000-0000-4000-8000-000000000001', 'f2000000-0000-4000-8000-000000000001',
    'taameya-wrap', 'Taameya Wrap', 'Egyptian fava bean falafel with tomato, parsley and tahini.',
    'menu/taameya-wrap.jpg', 7500, 2, true, true),
  ('f3000000-0000-4000-8000-000000000003', 'f1000000-0000-4000-8000-000000000001', 'f2000000-0000-4000-8000-000000000002',
    'paprika-fries', 'Paprika Fries', 'Crisp golden fries tossed with smoked paprika and sea salt.',
    'menu/paprika-fries.jpg', 4750, 1, true, true),
  ('f3000000-0000-4000-8000-000000000004', 'f1000000-0000-4000-8000-000000000002', 'f2000000-0000-4000-8000-000000000003',
    'chicken-freekeh', 'Chicken & Freekeh Bowl', 'Lemon-herb chicken, smoky freekeh and roasted carrots.',
    'menu/chicken-freekeh.jpg', 16500, 1, true, true),
  ('f3000000-0000-4000-8000-000000000005', 'f1000000-0000-4000-8000-000000000002', 'f2000000-0000-4000-8000-000000000003',
    'chickpea-tahini', 'Chickpea & Tahini Bowl', 'Roasted chickpeas, brown rice and grilled vegetables with lemon tahini.',
    'menu/chickpea-tahini.jpg', 13950, 2, true, true),
  ('f3000000-0000-4000-8000-000000000006', 'f1000000-0000-4000-8000-000000000002', 'f2000000-0000-4000-8000-000000000004',
    'cucumber-feta', 'Cucumber & Feta Salad', 'Chopped cucumber, tomato, mint and feta with lemon dressing.',
    'menu/cucumber-feta.jpg', 9500, 1, true, true),
  ('f3000000-0000-4000-8000-000000000007', 'f1000000-0000-4000-8000-000000000003', 'f2000000-0000-4000-8000-000000000005',
    'iced-latte', 'Iced Latte', 'Double espresso poured over cold milk and ice.',
    'menu/iced-latte.jpg', 8500, 1, true, true),
  ('f3000000-0000-4000-8000-000000000008', 'f1000000-0000-4000-8000-000000000003', 'f2000000-0000-4000-8000-000000000005',
    'flat-white', 'Flat White', 'Double ristretto with silky steamed milk.',
    'menu/flat-white.jpg', 8000, 2, true, true),
  ('f3000000-0000-4000-8000-000000000009', 'f1000000-0000-4000-8000-000000000003', 'f2000000-0000-4000-8000-000000000006',
    'chocolate-croissant', 'Chocolate Croissant', 'Buttery, flaky pastry filled with dark chocolate.',
    'menu/chocolate-croissant.jpg', 6750, 1, true, true)
on conflict (id) do nothing;

commit;
