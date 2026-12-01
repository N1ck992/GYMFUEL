-- Servings in one jar of a product (e.g. 74 for a 2.29 kg ON Gold Standard).
-- Lets the app show balances as jars ("2 jars · 148 portions") and packages as "1 jar".
alter table public.products
  add column if not exists jar_portions int check (jar_portions is null or jar_portions between 1 and 1000);
