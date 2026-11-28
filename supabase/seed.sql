-- =====================================================================
-- GYMFUEL CLUB — default configuration + demo data
-- Safe to run once on a fresh database (after migrations).
-- =====================================================================

insert into public.platform_settings (id) values (true) on conflict (id) do nothing;

insert into public.membership_levels (code, name, min_points, points_multiplier, color, perks) values
  ('bronze', 'Bronze', 0,    1.00, '#C98B5A', array['Earn points at every partner venue']),
  ('silver', 'Silver', 100,  1.10, '#C9D1D6', array['+10% points on every check-in', 'Silver-only offers']),
  ('gold',   'Gold',   500,  1.25, '#F2C14E', array['+25% points on every check-in', 'Exclusive rewards', 'Early access to campaigns']),
  ('elite',  'Elite',  1000, 1.50, '#C6FF45', array['+50% points on every check-in', 'Elite-only rewards', 'First access to every drop'])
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
