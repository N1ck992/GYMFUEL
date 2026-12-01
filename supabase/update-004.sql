-- =====================================================================
-- GYMFUEL CLUB — UPDATE 004: real ON Gold Standard photo, single product.
-- Hides every other product (kept, not deleted, so orders stay intact).
-- Safe to run more than once.
-- =====================================================================
update public.products set
  name = 'Optimum Nutrition Gold Standard 100% Whey',
  description = 'Double Rich Chocolate · 2.29 kg (5.05 lb) jar, 74 servings · 24 g protein per serving. Shaken at the bar with water or milk.',
  image_url = '/products/on-gold-standard-whey.webp', is_active = true, sort_order = 1
where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';

update public.products set is_active = false where id <> 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
