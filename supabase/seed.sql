-- =====================================================================
-- GYMFUEL CLUB — default configuration + demo data
-- Safe to run once on a fresh database (after migrations).
-- =====================================================================

insert into public.platform_settings (id) values (true) on conflict (id) do nothing;

insert into public.membership_levels (code, name, min_points, points_multiplier, color, perks, perks_az, perks_en) values
  ('bronze', 'Bronze', 0,    1.00, '#C98B5A', array['Баллы за каждый визит в заведение-партнёр'], array['Hər tərəfdaş məkana ziyarətə görə xal'], array['Points for every visit to a partner venue']),
  ('silver', 'Silver', 100,  1.10, '#C9D1D6', array['+10% баллов за каждый визит', 'Предложения только для Silver'], array['Hər ziyarətə +10% xal', 'Yalnız Silver üçün təkliflər'], array['+10% points on every visit', 'Silver-only offers']),
  ('gold',   'Gold',   500,  1.25, '#F2C14E', array['+25% баллов за каждый визит', 'Эксклюзивные награды', 'Ранний доступ к акциям'], array['Hər ziyarətə +25% xal', 'Eksklüziv mükafatlar', 'Aksiyalara erkən giriş'], array['+25% points on every visit', 'Exclusive rewards', 'Early access to campaigns']),
  ('elite',  'Elite',  1000, 1.50, '#C6FF45', array['+50% баллов за каждый визит', 'Награды только для Elite', 'Первый доступ ко всем новинкам'], array['Hər ziyarətə +50% xal', 'Yalnız Elite üçün mükafatlar', 'Bütün yeniliklərə ilk giriş'], array['+50% points on every visit', 'Elite-only rewards', 'First access to every drop'])
on conflict (code) do nothing;

-- Demo venues (Baku). Their QR codes are generated automatically by trigger.
insert into public.venues (id, name, category, description, address, city, phone, opening_hours, latitude, longitude) values
  ('11111111-1111-4111-8111-111111111111', 'FUEL BAR Nizami', 'fitness_bar',
   'Protein shakes, cold-pressed juices and post-workout bowls. Home of the GYMFUEL free shake.',
   '28 Nizami St', 'Baku', '+994 12 555 01 01', 'Mon–Sun 08:00–23:00', 40.3777, 49.8436),
  ('22222222-2222-4222-8222-222222222222', 'IRON DISTRICT Gym', 'gym',
   'Strength-first gym with competition racks, deadlift platforms and a recovery zone.',
   '15 Khagani St', 'Baku', '+994 12 555 02 02', 'Mon–Sat 06:00–00:00, Sun 08:00–22:00', 40.3752, 49.8509),
  ('33333333-3333-4333-8333-333333333333', 'PULSE Fitness Club', 'fitness_club',
   'Premium fitness club with group classes, pool and performance coaching.',
   '90 Neftchilar Ave', 'Baku', '+994 12 555 03 03', 'Daily 07:00–23:00', 40.3689, 49.8370),
  ('44444444-4444-4444-8444-444444444444', 'STACKED Nutrition', 'supplement_store',
   'Sports nutrition store: proteins, creatine, electrolytes and expert advice.',
   '5 Rashid Behbudov St', 'Baku', '+994 12 555 04 04', 'Mon–Sun 10:00–21:00', 40.3801, 49.8473)
on conflict (id) do nothing;

-- First campaign: FREE PROTEIN SHAKE
insert into public.campaigns (id, name, description, starts_at, ends_at, per_user_limit,
                              first_platform_checkin_only, is_active) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'FREE PROTEIN SHAKE',
   'Complete your first check-in at a participating fitness bar and receive a free protein shake.',
   now() - interval '1 day', null, 1, true, true)
on conflict (id) do nothing;
insert into public.campaign_venues (campaign_id, venue_id) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111')
on conflict do nothing;

insert into public.rewards (id, title, description, reward_type, unlock_method, campaign_id,
                            eligibility_note, valid_days, per_user_limit) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'FREE PROTEIN SHAKE',
   'One signature protein shake of your choice. Show your reward QR code at the bar.',
   'free_product', 'checkin', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'New members only · first check-in at a participating fitness bar', 7, 1)
on conflict (id) do nothing;

-- Welcome campaign at the gym: 100 bonus points on the first visit
insert into public.campaigns (id, name, description, starts_at, per_user_limit, first_venue_visit_only, is_active) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'IRON WELCOME',
   'Visit IRON DISTRICT for the first time and get 100 bonus points.', now() - interval '1 day', 1, true, true)
on conflict (id) do nothing;
insert into public.campaign_venues (campaign_id, venue_id) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', '22222222-2222-4222-8222-222222222222')
on conflict do nothing;
insert into public.rewards (id, title, description, reward_type, unlock_method, campaign_id, bonus_points,
                            eligibility_note) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', '100 BONUS POINTS',
   'Instant 100 points on your first visit to IRON DISTRICT.', 'bonus_points', 'checkin',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 100, 'First visit to IRON DISTRICT')
on conflict (id) do nothing;

-- Points catalog
insert into public.rewards (id, title, description, reward_type, unlock_method, points_cost, venue_id,
                            min_level, valid_days, per_user_limit, total_quantity, eligibility_note) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3', 'FREE CREATINE SAMPLE',
   'A 5-serving creatine monohydrate sample pack.', 'sample', 'points', 50,
   '44444444-4444-4444-8444-444444444444', null, 14, 1, 500, 'Redeem at STACKED Nutrition'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4', 'FREE ELECTROLYTE DRINK AFTER YOUR WORKOUT',
   'An ice-cold electrolyte drink, on us.', 'special_offer', 'points', 80,
   '11111111-1111-4111-8111-111111111111', null, 7, 3, null, 'Redeem at FUEL BAR Nizami'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb5', '20% OFF YOUR NEXT PURCHASE',
   '20% off any single purchase in store.', 'discount', 'points', 150,
   '44444444-4444-4444-8444-444444444444', 'silver', 30, 2, null, 'Silver level and above')
on conflict (id) do nothing;

-- =====================================================================
-- Commerce demo catalog: protein products, packages, credits, venue menus
-- =====================================================================
insert into public.products (id, name, description, image_url, available_all_venues, sort_order) values
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'Optimum Nutrition Gold Standard 100% Whey',
   'Double Rich Chocolate · 2.29 kg (5.05 lb) jar, 74 servings · 24 g protein per serving. Shaken at the bar with water or milk.', '/products/on-gold-standard-whey.webp', true, 1),
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc2', 'Dymatize ISO100 Whey Isolate',
   '2.27 kg (5 lb) jar · 25 g protein per serving, hydrolyzed whey isolate. Shaken at the bar with water or milk.', '/products/isolate-blue.svg', true, 2)
on conflict (id) do nothing;
insert into public.product_packages (product_id, portions, price_azn, label, sort_order)
select p.id, x.portions, x.price, x.label, x.sort
from public.products p
cross join (values (1, 6.00, '', 1), (5, 27.00, '-10%', 2), (10, 50.00, '-17%', 3)) as x(portions, price, label, sort)
where p.id in ('cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2')
  and not exists (select 1 from public.product_packages pp where pp.product_id = p.id);

insert into public.credit_packages (credits, bonus_credits, price_azn, label, sort_order)
select * from (values (10, 0, 10.00, '', 1), (50, 5, 50.00, '+5', 2), (100, 15, 100.00, '+15', 3)) as x
where not exists (select 1 from public.credit_packages);

insert into public.venue_items (venue_id, name, price_credits, sort_order)
select v, n, c, s from (values
  ('11111111-1111-4111-8111-111111111111'::uuid, 'Protein bar', 4, 1),
  ('11111111-1111-4111-8111-111111111111'::uuid, 'Water 0.5 L', 1, 2),
  ('11111111-1111-4111-8111-111111111111'::uuid, 'Electrolyte drink', 3, 3),
  ('22222222-2222-4222-8222-222222222222'::uuid, 'Pre-workout shot', 5, 1),
  ('22222222-2222-4222-8222-222222222222'::uuid, 'Towel rental', 2, 2)
) as x(v, n, c, s)
where not exists (select 1 from public.venue_items);

insert into public.trainers (venue_id, name, specialty, bio, sort_order)
select v, n, sp, b, s from (values
  ('22222222-2222-4222-8222-222222222222'::uuid, 'Rauf Mammadov', 'Powerlifting · Strength', 'National-level powerlifter. 8 years coaching squat, bench and deadlift technique.', 1),
  ('22222222-2222-4222-8222-222222222222'::uuid, 'Leyla Hasanova', 'Functional training', 'Functional and mobility coach. Small-group sessions every morning.', 2),
  ('33333333-3333-4333-8333-333333333333'::uuid, 'Elvin Aliyev', 'Bodybuilding · Nutrition', 'IFBB competitor. Hypertrophy programs and nutrition plans.', 1),
  ('33333333-3333-4333-8333-333333333333'::uuid, 'Nigar Guliyeva', 'Yoga · Pilates', 'Certified yoga and pilates instructor.', 2)
) as x(v, n, sp, b, s)
where not exists (select 1 from public.trainers);

-- Shop starts with a single product; the isolate stays as an inactive example.
update public.products set is_active = false where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2';

-- ON Gold Standard is sold by the jar: 1 jar = 74 portions for 190 ₼.
update public.products set jar_portions = 74 where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
update public.product_packages set is_active = false where product_id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
insert into public.product_packages (product_id, portions, price_azn, label, sort_order, is_active)
values ('cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 74, 190.00, '', 1, true);
