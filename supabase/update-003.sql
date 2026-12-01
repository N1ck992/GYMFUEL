-- =====================================================================
-- GYMFUEL CLUB — UPDATE 003: branded demo protein jars with images.
-- Renames the two demo whey products, adds jar images and hides the
-- demo vegan product (kept, not deleted, so past orders stay intact).
-- Safe to run more than once. Supabase → SQL Editor → Run.
-- =====================================================================
update public.products set
  name = 'Optimum Nutrition Gold Standard 100% Whey',
  description = '2.27 kg (5 lb) jar · 24 g protein per serving. Shaken at the bar with water or milk.',
  image_url = '/products/whey-gold.svg', sort_order = 1, is_active = true
where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';

update public.products set
  name = 'Dymatize ISO100 Whey Isolate',
  description = '2.27 kg (5 lb) jar · 25 g protein per serving, hydrolyzed whey isolate. Shaken at the bar with water or milk.',
  image_url = '/products/isolate-blue.svg', sort_order = 2, is_active = true, available_all_venues = true
where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2';

update public.products set is_active = false where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3';
