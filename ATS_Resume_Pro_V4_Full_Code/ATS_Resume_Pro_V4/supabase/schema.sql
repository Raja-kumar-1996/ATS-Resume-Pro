-- Run in Supabase SQL Editor.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  free_downloads_used integer not null default 0 check (free_downloads_used >= 0),
  created_at timestamptz not null default now()
);
create table if not exists public.user_subscriptions (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  razorpay_subscription_id text unique not null,
  status text not null default 'created',
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
alter table public.user_subscriptions enable row level security;
drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile" on public.profiles for select to authenticated using (auth.uid() = id);
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
drop policy if exists "Users read own subscription" on public.user_subscriptions;
create policy "Users read own subscription" on public.user_subscriptions for select to authenticated using (auth.uid() = user_id);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''));
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

-- Atomically authorizes a download: first 5 lifetime downloads free; active premium is unlimited.
create or replace function public.claim_resume_download()
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); used integer; premium boolean;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  select exists (
    select 1 from public.user_subscriptions
    where user_id = uid and status = 'active'
      and (current_period_end is null or current_period_end > now())
  ) into premium;
  insert into public.profiles(id, full_name, free_downloads_used)
  values(uid, '', 0) on conflict(id) do nothing;
  select free_downloads_used into used from public.profiles where id = uid for update;
  if premium then return jsonb_build_object('allowed', true, 'premium', true, 'free_downloads_used', used); end if;
  if used >= 5 then return jsonb_build_object('allowed', false, 'premium', false, 'free_downloads_used', used); end if;
  update public.profiles set free_downloads_used = free_downloads_used + 1 where id = uid returning free_downloads_used into used;
  return jsonb_build_object('allowed', true, 'premium', false, 'free_downloads_used', used);
end; $$;
revoke all on function public.claim_resume_download() from public;
grant execute on function public.claim_resume_download() to authenticated;
