-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Only the admin emails below can add, edit or delete. Everyone can read.
-- To allow another admin later, add their email to the lists below (and create their user in Authentication).

create table if not exists public.coins (
  id uuid primary key default gen_random_uuid(),
  page text not null check (page in ('graded','raw')),
  name text not null,
  country text,
  year int,
  metal text,
  grade text,
  note text,
  photo text,
  created_at timestamptz not null default now()
);

alter table public.coins enable row level security;

drop policy if exists "Anyone can read coins" on public.coins;
drop policy if exists "Admin can insert coins" on public.coins;
drop policy if exists "Admin can update coins" on public.coins;
drop policy if exists "Admin can delete coins" on public.coins;

create policy "Anyone can read coins" on public.coins for select using (true);
create policy "Admin can insert coins" on public.coins for insert to authenticated
  with check ((auth.jwt() ->> 'email') in ('cheezymady24@gmail.com'));
create policy "Admin can update coins" on public.coins for update to authenticated
  using ((auth.jwt() ->> 'email') in ('cheezymady24@gmail.com'))
  with check ((auth.jwt() ->> 'email') in ('cheezymady24@gmail.com'));
create policy "Admin can delete coins" on public.coins for delete to authenticated
  using ((auth.jwt() ->> 'email') in ('cheezymady24@gmail.com'));

-- Table access (RLS policies above still decide who can do what)
grant usage on schema public to anon, authenticated;
grant select on public.coins to anon, authenticated;
grant insert, update, delete on public.coins to authenticated;

-- Photo storage (public bucket: anyone can view, only the admin can change)
insert into storage.buckets (id, name, public) values ('coin-photos', 'coin-photos', true)
  on conflict (id) do nothing;

drop policy if exists "Anyone can view coin photos" on storage.objects;
drop policy if exists "Admin can upload coin photos" on storage.objects;
drop policy if exists "Admin can update coin photos" on storage.objects;
drop policy if exists "Admin can delete coin photos" on storage.objects;

create policy "Anyone can view coin photos" on storage.objects for select using (bucket_id = 'coin-photos');
create policy "Admin can upload coin photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'coin-photos' and (auth.jwt() ->> 'email') in ('cheezymady24@gmail.com'));
create policy "Admin can update coin photos" on storage.objects for update to authenticated
  using (bucket_id = 'coin-photos' and (auth.jwt() ->> 'email') in ('cheezymady24@gmail.com'));
create policy "Admin can delete coin photos" on storage.objects for delete to authenticated
  using (bucket_id = 'coin-photos' and (auth.jwt() ->> 'email') in ('cheezymady24@gmail.com'));

-- Site settings (the chosen color theme). Anyone can read; only admins can change.
create table if not exists public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.settings enable row level security;
drop policy if exists "Anyone can read settings" on public.settings;
drop policy if exists "Admin can insert settings" on public.settings;
drop policy if exists "Admin can update settings" on public.settings;
drop policy if exists "Admin can delete settings" on public.settings;
create policy "Anyone can read settings" on public.settings for select using (true);
create policy "Admin can insert settings" on public.settings for insert to authenticated
  with check ((auth.jwt() ->> 'email') in ('cheezymady24@gmail.com'));
create policy "Admin can update settings" on public.settings for update to authenticated
  using ((auth.jwt() ->> 'email') in ('cheezymady24@gmail.com'))
  with check ((auth.jwt() ->> 'email') in ('cheezymady24@gmail.com'));
create policy "Admin can delete settings" on public.settings for delete to authenticated
  using ((auth.jwt() ->> 'email') in ('cheezymady24@gmail.com'));
grant select on public.settings to anon, authenticated;
grant insert, update, delete on public.settings to authenticated;

-- Prices are admin-only: a separate table the public cannot read (the coins table is public).
create table if not exists public.coin_prices (
  coin_id uuid primary key references public.coins(id) on delete cascade,
  paid numeric,
  est_sell numeric
);
alter table public.coin_prices enable row level security;
drop policy if exists "Admins read prices" on public.coin_prices;
drop policy if exists "Admins insert prices" on public.coin_prices;
drop policy if exists "Admins update prices" on public.coin_prices;
drop policy if exists "Admins delete prices" on public.coin_prices;
create policy "Admins read prices" on public.coin_prices for select to authenticated using ((auth.jwt() ->> 'email') in ('cheezymady24@gmail.com'));
create policy "Admins insert prices" on public.coin_prices for insert to authenticated with check ((auth.jwt() ->> 'email') in ('cheezymady24@gmail.com'));
create policy "Admins update prices" on public.coin_prices for update to authenticated using ((auth.jwt() ->> 'email') in ('cheezymady24@gmail.com')) with check ((auth.jwt() ->> 'email') in ('cheezymady24@gmail.com'));
create policy "Admins delete prices" on public.coin_prices for delete to authenticated using ((auth.jwt() ->> 'email') in ('cheezymady24@gmail.com'));
grant select, insert, update, delete on public.coin_prices to authenticated;
revoke all on public.coin_prices from anon;
