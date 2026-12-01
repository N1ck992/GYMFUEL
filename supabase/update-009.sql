-- =====================================================================
-- GYMFUEL CLUB — level perks: Russian is the main language (perks),
-- with optional Azerbaijani (perks_az) and English (perks_en) versions.
-- Members see their language and fall back to Russian.
-- =====================================================================
alter table public.membership_levels
  add column if not exists perks_az text[] not null default '{}',
  add column if not exists perks_en text[] not null default '{}';
grant select (perks_az, perks_en) on public.membership_levels to anon, authenticated;
grant insert (perks_az, perks_en), update (perks_az, perks_en) on public.membership_levels to authenticated;

update public.membership_levels l set perks = v.ru, perks_az = v.az, perks_en = v.en
from (values
  ('bronze', array['Баллы за каждый визит в заведение-партнёр'],
             array['Hər tərəfdaş məkana ziyarətə görə xal'],
             array['Points for every visit to a partner venue']),
  ('silver', array['+10% баллов за каждый визит', 'Предложения только для Silver'],
             array['Hər ziyarətə +10% xal', 'Yalnız Silver üçün təkliflər'],
             array['+10% points on every visit', 'Silver-only offers']),
  ('gold',   array['+25% баллов за каждый визит', 'Эксклюзивные награды', 'Ранний доступ к акциям'],
             array['Hər ziyarətə +25% xal', 'Eksklüziv mükafatlar', 'Aksiyalara erkən giriş'],
             array['+25% points on every visit', 'Exclusive rewards', 'Early access to campaigns']),
  ('elite',  array['+50% баллов за каждый визит', 'Награды только для Elite', 'Первый доступ ко всем новинкам'],
             array['Hər ziyarətə +50% xal', 'Yalnız Elite üçün mükafatlar', 'Bütün yeniliklərə ilk giriş'],
             array['+50% points on every visit', 'Elite-only rewards', 'First access to every drop'])
) as v(code, ru, az, en)
where l.code = v.code
  and l.perks = case v.code
    when 'bronze' then array['Earn points at every partner venue']
    when 'silver' then array['+10% points on every check-in', 'Silver-only offers']
    when 'gold'   then array['+25% points on every check-in', 'Exclusive rewards', 'Early access to campaigns']
    else array['+50% points on every check-in', 'Elite-only rewards', 'First access to every drop'] end;
