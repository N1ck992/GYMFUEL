-- =====================================================================
-- GYMFUEL CLUB — UPDATE 005: sell ON Gold Standard by the jar.
-- 1 jar = 74 portions for 190 ₼. Old 1/5/10-portion packages are hidden
-- (kept for order history). Safe to run more than once.
-- =====================================================================
alter table public.products
  add column if not exists jar_portions int check (jar_portions is null or jar_portions between 1 and 1000);

update public.products set jar_portions = 74 where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';

update public.product_packages set is_active = false
where product_id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1' and not (portions = 74 and price_azn = 190.00);

insert into public.product_packages (product_id, portions, price_azn, label, sort_order, is_active)
select 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 74, 190.00, '', 1, true
where not exists (select 1 from public.product_packages
                  where product_id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1' and portions = 74 and price_azn = 190.00);
update public.product_packages set is_active = true
where product_id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1' and portions = 74 and price_azn = 190.00;
