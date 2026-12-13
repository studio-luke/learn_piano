-- ChordOven account schema. Run once in the Supabase dashboard: SQL Editor → New query → paste → Run.
-- Safe to re-run: every object is dropped and recreated (profiles data is kept).
-- Roles: everyone signs up as 'student'. The site owner is made 'admin' by hand (see the last block).
-- Adding a sign-up field later: see "회원가입 항목 추가" in docs/supabase-setup.md — new columns go in the
-- "added fields" block below; once members exist, add them nullable so existing members are not broken.

-- ---------- profiles: one row per account ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 20),
  full_name text not null check (char_length(full_name) between 1 and 50),   -- seen only by the member and the admin
  preferred_lang text not null check (preferred_lang in ('ko', 'en', 'ja', 'zh')),
  role text not null default 'student' check (role in ('student', 'admin')),
  settings jsonb,                                  -- practice settings, synced from the trainer
  age14_confirmed boolean not null default false,  -- "I am 14 or older" checked at sign-up
  terms_version text,                              -- version of terms/privacy policy agreed to at sign-up
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- added fields ----------
-- For a profiles table created by an earlier version of this file. Fields added while there are no members
-- can be required right away (set not null); once members exist, add new columns nullable — see the guide.
-- 2026-10-27, no members yet: full name and preferred language, both required
alter table public.profiles add column if not exists full_name text check (char_length(full_name) between 1 and 50);
alter table public.profiles add column if not exists preferred_lang text check (preferred_lang in ('ko', 'en', 'ja', 'zh'));
alter table public.profiles alter column full_name set not null;
alter table public.profiles alter column preferred_lang set not null;
-- sign-up source ("가입 경로", 2026-12-06): asked of new members only, so nullable (older members have none).
-- The site makes it required for new sign-ups; the DB only checks the value, so a page cached from before still signs up.
-- Not in the browser's update grant: set once at sign-up (handle_new_user / complete_signup) and never changed.
alter table public.profiles add column if not exists signup_source text check (signup_source in ('friend', 'teacher', 'search', 'sns', 'other'));
alter table public.profiles add column if not exists signup_source_other text check (char_length(signup_source_other) <= 50);
-- 2026-10-27: account deletion grace period — null means active, a time means "asked to leave at"
alter table public.profiles add column if not exists deleted_at timestamptz;
-- 2026-11-07: profile photo (optional). null = no photo (the site shows the nickname's first letter).
-- The photo itself is the file avatars/<user id>.jpg in Storage (below); this number only changes when a new photo
-- is saved, so browsers do not keep showing the old one. A number, not a URL, so nobody can point it at another site.
alter table public.profiles add column if not exists avatar_version bigint;
-- 2026-11-08: practice settings of 코드 추론하기 (/trainer/chords-name/), kept apart from the random-chord trainer's
-- because the two pages offer different options (settings = 랜덤 코드 연습, name_settings = 코드 추론하기)
alter table public.profiles add column if not exists name_settings jsonb;
-- 2026-11-10: the member said "this is really my name" for a full name that does not look like a usual Korean name
-- (rare syllable or no Korean surname — checked in the browser, src/assets/js/account/names.js). Shown to the admin
-- so a joke name confirmed this way is easy to find; cleared when the admin changes the name.
alter table public.profiles add column if not exists name_confirmed boolean not null default false;
-- 2026-11-10: member ID (#K7M3Q9TX) — a random 8-character code, one per member and never reused, shown in the account
-- sidebar so a teacher can find the student. Random (not 1, 2, 3 …) so the member count does not show and codes
-- cannot be guessed. Letters and digits without 0 O 1 I. Set by the profiles_member_code trigger below; members who
-- joined before this get one when this file runs. The browser can read its own code but never change it.
alter table public.profiles add column if not exists member_code text;

alter table public.profiles enable row level security;

-- admin check that does not trip over the profiles policies themselves
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

drop policy if exists "profiles: read own, admin reads all" on public.profiles;
create policy "profiles: read own, admin reads all" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- the browser may read profiles and change only these columns — never role, consent fields or the full name
-- (the full name is set once at sign-up and after that only the admin changes it — admin_set_full_name, 2026-11-10)
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (nickname, settings, name_settings, preferred_lang, avatar_version) on public.profiles to authenticated;

-- ---------- full name format (2026-11-10) ----------
-- The same "hard" rules as the sign-up screen (src/assets/js/account/names.js checkName — keep the two in step;
-- tests/db.test.js compares them): one script only (Hangul / Latin / Han·kana), no digits or symbols, no letter three
-- times in a row; Hangul 2–5 syllables; Latin two words or more, 4 letters or more, no keyboard runs (qwer, asdf …);
-- Han·kana 2–10 characters. The "soft" rules (rare syllables, Korean surname) are checked only in the browser,
-- because the member may confirm that an unusual name is really theirs.
create or replace function public.name_hard_ok(p text)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  n text := regexp_replace(btrim(coalesce(p, '')), '\s+', ' ', 'g');
begin
  if n = '' or char_length(n) > 50 or lower(n) ~ '(.)\1\1' then
    return false;
  end if;
  if n ~ '^[가-힣 ]+$' then
    return char_length(replace(n, ' ', '')) between 2 and 5;
  end if;
  if n ~ '^[A-Za-zÀ-ÖØ-öø-ÿ'' -]+$' then
    return n ~ ' ' and char_length(regexp_replace(n, '[^A-Za-zÀ-ÖØ-öø-ÿ]', '', 'g')) >= 4
      and lower(n) !~ 'qwer|asdf|zxcv|hjkl|uiop|rewq|fdsa|vcxz|lkjh|poiu';
  end if;
  if n ~ '^[\u3040-\u30ff\u3400-\u9fff\u00b7 ]+$' then
    return char_length(regexp_replace(n, '[ ·・]', '', 'g')) between 2 and 10;
  end if;
  return false;
end;
$$;

-- checked when a finished profile gets a new full name (sign-up, social sign-in completed, admin edit).
-- Social sign-in starts with a placeholder name until the "complete" screen, so unfinished profiles are skipped;
-- members who joined before this rule keep their name until it is changed.
create or replace function public.check_full_name()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.age14_confirmed and (tg_op = 'INSERT' or new.full_name is distinct from old.full_name or not old.age14_confirmed)
     and not public.name_hard_ok(new.full_name) then
    raise exception 'invalid_full_name';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_check_name on public.profiles;
create trigger profiles_check_name before insert or update on public.profiles
  for each row execute function public.check_full_name();

-- who may change a member's full name: the admin for now. When a teacher role is added, add it here
-- (and limit it to that teacher's students).
create or replace function public.can_edit_names(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin();
$$;
revoke execute on function public.can_edit_names(uuid) from public, anon;
grant execute on function public.can_edit_names(uuid) to authenticated;

create or replace function public.admin_set_full_name(p_user uuid, p_full_name text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_edit_names(p_user) then
    raise exception 'not allowed';
  end if;
  update public.profiles set full_name = regexp_replace(btrim(p_full_name), '\s+', ' ', 'g'), name_confirmed = false
    where id = p_user;
end;
$$;
revoke execute on function public.admin_set_full_name(uuid, text) from public, anon;
grant execute on function public.admin_set_full_name(uuid, text) to authenticated;

-- a member whose full name is still empty (a required field added after they joined) fills it in once
create or replace function public.set_my_full_name(p_full_name text, p_name_confirmed boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  update public.profiles set full_name = btrim(p_full_name), name_confirmed = coalesce(p_name_confirmed, false)
    where id = auth.uid() and btrim(full_name) = '';
  if not found then
    raise exception 'full_name_locked';
  end if;
end;
$$;
revoke execute on function public.set_my_full_name(text, boolean) from public, anon;
grant execute on function public.set_my_full_name(text, boolean) to authenticated;

-- ---------- member ID (2026-11-10) ----------
create or replace function public.new_member_code()
returns text language plpgsql volatile set search_path = '' as $$
declare
  abc constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';   -- 32 characters: no 0 O 1 I
  b bytea;
  code text;
begin
  loop
    b := extensions.gen_random_bytes(8);
    code := '';
    for i in 0..7 loop
      code := code || substr(abc, get_byte(b, i) % 32 + 1, 1);
    end loop;
    exit when not exists (select 1 from public.profiles where member_code = code);
  end loop;
  return code;
end;
$$;
revoke execute on function public.new_member_code() from public, anon, authenticated;

create or replace function public.assign_member_code()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.member_code is null then
    new.member_code := public.new_member_code();
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_member_code on public.profiles;
create trigger profiles_member_code before insert on public.profiles
  for each row execute function public.assign_member_code();

-- members who joined before member IDs: one each (one row at a time so every code is checked against the others)
do $$
declare r record;
begin
  for r in select id from public.profiles where member_code is null loop
    update public.profiles set member_code = public.new_member_code() where id = r.id;
  end loop;
end;
$$;
create unique index if not exists profiles_member_code_key on public.profiles (member_code);
alter table public.profiles alter column member_code set not null;

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---------- profile photos (Storage bucket "avatars") ----------
-- Public bucket: anyone with the address can see a photo (the address contains the random user id).
-- Each member can write only their own file, avatars/<user id>.jpg. The site shrinks photos to 256×256 JPEG,
-- so 200 KB is plenty. On account deletion the site removes the file before marking the account.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 204800, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 204800, allowed_mime_types = array['image/jpeg'];

drop policy if exists "avatars: read own" on storage.objects;
create policy "avatars: read own" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and name = (select auth.uid())::text || '.jpg');
drop policy if exists "avatars: add own" on storage.objects;
create policy "avatars: add own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and name = (select auth.uid())::text || '.jpg');
drop policy if exists "avatars: replace own" on storage.objects;
create policy "avatars: replace own" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and name = (select auth.uid())::text || '.jpg')
  with check (bucket_id = 'avatars' and name = (select auth.uid())::text || '.jpg');
drop policy if exists "avatars: remove own" on storage.objects;
create policy "avatars: remove own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and name = (select auth.uid())::text || '.jpg');

-- ---------- identity question: removed 2026-12-06 ----------
-- The "forgot password" question (2026-11-07) is gone: Supabase's own reset endpoint can be called with the
-- public key, so the question never stopped reset mails. Its spec lives in the operator notes. Drops are idempotent.
drop function if exists public.check_reset_answer(text, text);
drop function if exists public.reset_question(text);
drop function if exists public.recovery_decoy(text);
drop function if exists public.recovery_target(text);
drop function if exists public.set_recovery(text, text, text);
drop function if exists public.my_recovery();
drop function if exists public.recovery_key(text);
drop function if exists public.norm_answer(text);
drop function if exists public.recovery_presets();
drop table if exists public.recovery_attempts, public.recovery, public.app_secrets;

-- ---------- sign-up: create the profile, enforce age and consent ----------
-- Sign-up sends nickname / full_name / preferred_lang / age14 / terms_version / signup_source(_other) as user metadata (src/account.js).
-- A sign-up without the 14+ confirmation or without agreeing to the terms is rejected here,
-- so skipping the checkboxes in the browser does not get around it.
-- Social sign-in (Google, Kakao, …) cannot send these fields, so for those the profile starts without consent
-- (age14_confirmed false, terms_version null, provider name, placeholder language). The site then shows the
-- "complete" screen and complete_signup() below records the consent; until then nothing is recorded.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  nick text;
begin
  if coalesce(new.raw_app_meta_data ->> 'provider', 'email') <> 'email' then
    nick := left(coalesce(nullif(trim(coalesce(meta ->> 'nickname', meta ->> 'name', meta ->> 'full_name', meta ->> 'user_name', meta ->> 'preferred_username')), ''),
                          nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'member'), 20);
    insert into public.profiles (id, nickname, full_name, preferred_lang, age14_confirmed, terms_version)
    values (new.id, nick, left(coalesce(nullif(trim(coalesce(meta ->> 'full_name', meta ->> 'name')), ''), nick), 50), 'en', false, null);
    return new;
  end if;
  if coalesce((meta ->> 'age14')::boolean, false) is not true then
    raise exception 'age14_required';
  end if;
  if coalesce(meta ->> 'terms_version', '') = '' then
    raise exception 'terms_required';
  end if;
  if coalesce(trim(meta ->> 'full_name'), '') = '' then
    raise exception 'full_name_required';
  end if;
  if coalesce(meta ->> 'preferred_lang', '') not in ('ko', 'en', 'ja', 'zh') then
    raise exception 'preferred_lang_required';
  end if;
  insert into public.profiles (id, nickname, full_name, preferred_lang, age14_confirmed, terms_version, name_confirmed,
    signup_source, signup_source_other)
  values (
    new.id,
    left(coalesce(nullif(trim(meta ->> 'nickname'), ''), split_part(new.email, '@', 1)), 20),
    left(trim(meta ->> 'full_name'), 50),
    meta ->> 'preferred_lang',
    true,
    meta ->> 'terms_version',
    coalesce((meta ->> 'name_confirmed')::boolean, false),
    nullif(meta ->> 'signup_source', ''),
    case when meta ->> 'signup_source' = 'other' then left(nullif(trim(meta ->> 'signup_source_other'), ''), 50) end
  );
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- social sign-in, first time: the member confirms name / nickname / language and agrees on the "complete" screen.
-- Consent columns are not in the browser's update grant, so they change only here (same checks as handle_new_user).
-- Only once: after that the full name is locked (2026-11-10).
drop function if exists public.complete_signup(text, text, text, boolean, text);   -- before p_name_confirmed
drop function if exists public.complete_signup(text, text, text, boolean, text, boolean);   -- before p_signup_source (2026-12-06)
create or replace function public.complete_signup(p_full_name text, p_nickname text, p_lang text, p_age14 boolean, p_terms_version text,
  p_name_confirmed boolean default false, p_signup_source text default null, p_signup_source_other text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if (select age14_confirmed from public.profiles where id = auth.uid()) then
    raise exception 'already_completed';
  end if;
  if p_age14 is not true then
    raise exception 'age14_required';
  end if;
  if coalesce(p_terms_version, '') = '' then
    raise exception 'terms_required';
  end if;
  if coalesce(trim(p_full_name), '') = '' then
    raise exception 'full_name_required';
  end if;
  if coalesce(p_lang, '') not in ('ko', 'en', 'ja', 'zh') then
    raise exception 'preferred_lang_required';
  end if;
  update public.profiles
    set full_name = left(trim(p_full_name), 50),
        nickname = left(coalesce(nullif(trim(p_nickname), ''), nickname), 20),
        preferred_lang = p_lang, age14_confirmed = true, terms_version = p_terms_version,
        name_confirmed = coalesce(p_name_confirmed, false),
        signup_source = nullif(p_signup_source, ''),
        signup_source_other = case when p_signup_source = 'other' then left(nullif(trim(p_signup_source_other), ''), 50) end
    where id = auth.uid();
end;
$$;
revoke execute on function public.complete_signup(text, text, text, boolean, text, boolean, text, text) from public, anon;
grant execute on function public.complete_signup(text, text, text, boolean, text, boolean, text, text) to authenticated;

-- ---------- keep the auth email language in step with the profile ----------
-- Supabase's email templates (docs/supabase-email-templates.md) pick the language from the user metadata
-- (.Data.preferred_lang), which is only written at sign-up. When the site changes profiles.preferred_lang
-- (language menu while logged in), copy it into the metadata so the next password-reset email uses it.
create or replace function public.sync_lang_to_auth()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update auth.users
    set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('preferred_lang', new.preferred_lang)
    where id = new.id;
  return new;
end;
$$;
revoke execute on function public.sync_lang_to_auth() from public, anon, authenticated;

drop trigger if exists profiles_sync_lang on public.profiles;
create trigger profiles_sync_lang after update of preferred_lang on public.profiles
  for each row when (old.preferred_lang is distinct from new.preferred_lang)
  execute function public.sync_lang_to_auth();

-- one-time catch-up for members who changed the language before this trigger existed (safe to run again)
update auth.users u
  set raw_user_meta_data = coalesce(u.raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('preferred_lang', p.preferred_lang)
  from public.profiles p
  where p.id = u.id and u.raw_user_meta_data ->> 'preferred_lang' is distinct from p.preferred_lang;

-- ---------- account deletion (회원 탈퇴) with a 7-day grace period ----------
-- Leaving only marks the profile (deleted_at). Logging in within 7 days offers to restore the account;
-- after that the hourly cron job below deletes the auth user, which also deletes the profile (on delete cascade).
-- deleted_at is not in the browser's update grant, so it changes only through these functions.
drop function if exists public.delete_own_account();   -- old immediate deletion

create or replace function public.request_account_deletion()
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  marked timestamptz;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  update public.profiles set deleted_at = coalesce(deleted_at, now()) where id = auth.uid()
    returning deleted_at into marked;
  return marked + interval '7 days';   -- when the account will be gone
end;
$$;
revoke execute on function public.request_account_deletion() from public, anon;
grant execute on function public.request_account_deletion() to authenticated;

create or replace function public.restore_account()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  update public.profiles set deleted_at = null where id = auth.uid();
end;
$$;
revoke execute on function public.restore_account() from public, anon;
grant execute on function public.restore_account() to authenticated;

create or replace function public.purge_deleted_accounts()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  delete from auth.users
    where id in (select id from public.profiles where deleted_at <= now() - interval '7 days');
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.purge_deleted_accounts() from public, anon, authenticated;

-- hourly purge (pg_cron; on Supabase it can also be turned on under Integrations → Cron)
create extension if not exists pg_cron with schema pg_catalog;
select cron.unschedule(jobid) from cron.job where jobname = 'purge-deleted-accounts';
select cron.schedule('purge-deleted-accounts', '17 * * * *', 'select public.purge_deleted_accounts()');

-- ---------- unfinished sign-ups (2026-12-06) ----------
-- Fake addresses can pile up accounts that never finish signing up. One day after sign-up, remove:
--   · email sign-ups whose address was never confirmed (the confirmation link itself expires after 24 hours)
--   · social sign-ins that never agreed on the "complete" screen (profile still without age14 / terms)
-- Nothing else hangs off these accounts yet (no records before consent), so deleting auth.users is enough
-- (profiles cascades). The period also appears in the privacy policy — change both together.
create or replace function public.purge_unfinished_signups()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  delete from auth.users u
    where u.created_at <= now() - interval '1 day'
      and ((coalesce(u.raw_app_meta_data ->> 'provider', 'email') = 'email' and u.email_confirmed_at is null)
           or exists (select 1 from public.profiles p where p.id = u.id and not p.age14_confirmed));
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.purge_unfinished_signups() from public, anon, authenticated;
select cron.unschedule(jobid) from cron.job where jobname = 'purge-unfinished-signups';
select cron.schedule('purge-unfinished-signups', '47 * * * *', 'select public.purge_unfinished_signups()');

-- ---------- practice records (연습 기록, 2026-11-05) ----------
-- practice_log: one row per question (date only, no time). practice_stats: running totals per account.
-- review_queue: questions missed on the first try, for 틀린 문제 다시 풀기 — a question leaves the queue after
-- it is answered right on the first try twice in review mode.
-- The browser only reads these (own rows; the admin reads all). Every write goes through record_attempt(),
-- which adds 1 to the totals in the database, so two devices practising at once never overwrite each other.
-- All three tables hang off profiles with on delete cascade, so the account purge removes them too.
create table if not exists public.practice_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,                     -- the student's local date
  quality text not null,                 -- chord type id from src/engine.js (M7, dom7, m7b5 …) or 7alt
  symbol text not null,                  -- the chord as asked, e.g. C7(♭9)
  first_try boolean not null,            -- right on the first 채점 (정답); false = 오답 or 정답 확인
  review boolean not null default false  -- asked in 틀린 문제 다시 풀기
);
create index if not exists practice_log_user_day on public.practice_log (user_id, day);
-- 2026-11-06, timer: ms from the question appearing to the right answer (capped at 5 minutes).
-- Members exist, so nullable — and null is normal anyway: timer off, 정답 확인, or skipped after a miss.
alter table public.practice_log add column if not exists duration_ms integer check (duration_ms between 0 and 300000);

-- 2026-11-06, timer sessions: one row each time the timer is turned on, with the practice settings at that moment
-- (the timer needs 5+ chord types and, with option B, all seven white keys — so nobody times a narrow set of easy chords).
-- Settings are locked while the timer runs, so one session = one set of settings. Timed records point to their session.
create table if not exists public.timer_sessions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz,                  -- null: still on, or the page was closed with the timer on
  settings jsonb not null                -- { types: [...], optB, bases: [pitch classes], optC, cMax, optD, optE, review }
);
-- 2026-11-06: questions that vanished without a result while being timed (timer turned off mid-question,
-- connection lost, page closed) — shown on the teacher's page, to spot dodging hard questions
alter table public.timer_sessions add column if not exists abandoned integer not null default 0;
create index if not exists timer_sessions_user on public.timer_sessions (user_id, started_at);
alter table public.practice_log add column if not exists timer_session bigint references public.timer_sessions (id) on delete set null;

-- 2026-11-08: two practices share these tables. mode = which page the question came from:
--   'play' 랜덤 코드 연습 (/trainer/chords/ — see the chord, press the keys; every row before this date)
--   'name' 코드 추론하기 (/trainer/chords-name/ — see the keys and the staff, type the chord name)
-- hinted = the 힌트 button was used (코드 추론하기 only for now; false for every older row). A hinted right answer
-- still counts as right and its time counts in the averages (user decision) — the flag is there to be shown.
alter table public.practice_log add column if not exists mode text not null default 'play' check (mode in ('play', 'name'));
alter table public.practice_log add column if not exists hinted boolean not null default false;
create index if not exists practice_log_user_mode_day on public.practice_log (user_id, mode, day);
-- 2026-11-09: the first wrong answer the student gave (null on right answers and on records from before this).
--   랜덤 코드 연습 'play': the pressed keys as MIDI numbers, low to high ("48,52,55" — A0–C8 = 21–108 since the
--   88-key MIDI input mode, 2026-11-09); 코드 추론하기 'name': the typed text.
--   청음 'ear_*' (2026-12-06): one slot = the typed / pressed answer; melody·progression = "clean/total · #pos expected→answer, …"
--   '' = wrong without submitting anything (정답 확인, skipped with the timer on, 5 minutes idle)
alter table public.practice_log add column if not exists answer text;
alter table public.timer_sessions add column if not exists mode text not null default 'play' check (mode in ('play', 'name'));

-- running totals per account and practice (mode, see practice_log) — 머리글 정답/시도·연속 are counted per practice
create table if not exists public.practice_stats (
  user_id uuid not null references public.profiles (id) on delete cascade,
  mode text not null default 'play' check (mode in ('play', 'name')),
  total integer not null default 0,
  first_correct integer not null default 0,
  streak integer not null default 0,
  best_streak integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, mode)
);

create table if not exists public.review_queue (
  user_id uuid not null references public.profiles (id) on delete cascade,
  mode text not null default 'play' check (mode in ('play', 'name')),   -- each practice has its own 틀린 문제 list
  symbol text not null,
  quality text not null,
  spec jsonb not null,                   -- what the trainer needs to ask the same question again
  hits smallint not null default 0,      -- first-try right answers in review mode
  added_at timestamptz not null default now(),
  primary key (user_id, mode, symbol)
);

-- 2026-11-08: tables made before the mode column — add it (every existing row is 'play') and widen the key
alter table public.practice_stats add column if not exists mode text not null default 'play' check (mode in ('play', 'name'));
alter table public.review_queue add column if not exists mode text not null default 'play' check (mode in ('play', 'name'));
do $$ begin
  if (select array_length(conkey, 1) from pg_constraint where conrelid = 'public.practice_stats'::regclass and contype = 'p') = 1 then
    alter table public.practice_stats drop constraint practice_stats_pkey;
    alter table public.practice_stats add constraint practice_stats_pkey primary key (user_id, mode);
  end if;
  if (select array_length(conkey, 1) from pg_constraint where conrelid = 'public.review_queue'::regclass and contype = 'p') = 2 then
    alter table public.review_queue drop constraint review_queue_pkey;
    alter table public.review_queue add constraint review_queue_pkey primary key (user_id, mode, symbol);
  end if;
end $$;

-- 2026-12-06, 청음 연습 records: one mode per level — 'ear_note1' … 'ear_chord4' (the ?mode of /trainer/ear/ with 'ear_' in front).
-- No timer for them, so timer_sessions keeps 'play' / 'name' / 'name2'. 틀린 문제 다시 풀기 (2026-12-06): review_queue takes every level —
-- spec is the whole question (key, notes, voicing, rhythm) so it plays the same again, up to 32 KB (record_attempt — jsonb is about twice the JSON text).
create or replace function public.is_practice_mode(m text)
returns boolean language sql immutable set search_path = '' as $$
  select m in ('play', 'name', 'name2', 'ear_note1', 'ear_note2', 'ear_note3', 'ear_chord1', 'ear_chord2', 'ear_chord3', 'ear_chord4');
$$;
-- which rows a stats tab covers: one practice, 'all' every practice, 'ear' every 청음 level,
-- 'name_all' both 코드 추론하기 tabs ('name' 오른손만 + 'name2' 양손, 2026-12-06)
create or replace function public.mode_in(p_mode text, m text)
returns boolean language sql immutable set search_path = '' as $$
  select p_mode = 'all' or m = p_mode or (p_mode = 'ear' and m like 'ear\_%') or (p_mode = 'name_all' and m in ('name', 'name2'));
$$;
-- practices whose symbol is a chord name, so the 코드 종류 · 베이스 · 텐션 tables can read it
-- (청음 코드 ①② record the chord they played; the other 청음 levels record notes or a progression)
create or replace function public.chord_mode(m text)
returns boolean language sql immutable set search_path = '' as $$
  select m in ('play', 'name', 'name2', 'ear_chord1', 'ear_chord2');
$$;
alter table public.practice_log drop constraint if exists practice_log_mode_check;
alter table public.practice_log add constraint practice_log_mode_check check (public.is_practice_mode(mode));
alter table public.practice_stats drop constraint if exists practice_stats_mode_check;
alter table public.practice_stats add constraint practice_stats_mode_check check (public.is_practice_mode(mode));
-- 2026-12-06, 코드 추론하기 양손 탭 'name2' (/trainer/chords-name/?mode=both — left-hand bass + right-hand chord, may be a
-- slash chord "C/E"; the old 'name' is now the 오른손만 tab). It has a timer and a 틀린 문제 list like 'name'.
alter table public.timer_sessions drop constraint if exists timer_sessions_mode_check;
alter table public.timer_sessions add constraint timer_sessions_mode_check check (mode in ('play', 'name', 'name2'));
alter table public.review_queue drop constraint if exists review_queue_mode_check;
alter table public.review_queue add constraint review_queue_mode_check check (public.is_practice_mode(mode));

-- 2026-11-10: add9 chords are now written with parentheses — Cadd9 → C(add9), Cmadd9 → Cm(add9), C-add9 → C-(add9)
-- (the part in parentheses is shown small and raised, like a tension). Rename the old records so each chord keeps one name
-- in the stats and the 틀린 문제 list. Safe to run again: only names that still end in a bare "add9" change.
-- Run once more after the site is deployed, to catch records the old site wrote in between.
update public.practice_log set symbol = regexp_replace(symbol, 'add9$', '(add9)')
  where quality in ('add9', 'madd9') and symbol ~ 'add9$' and symbol !~ '\(add9\)$';
-- 틀린 문제 list: the key includes the name, so if the new name is already listed, drop the old row first
delete from public.review_queue o
  where o.quality in ('add9', 'madd9') and o.symbol ~ 'add9$' and o.symbol !~ '\(add9\)$'
    and exists (select 1 from public.review_queue n where n.user_id = o.user_id and n.mode = o.mode
                  and n.symbol = regexp_replace(o.symbol, 'add9$', '(add9)'));
-- spec (how the page asks it again): head "madd9", items [] → head "m", items ["add9"] (engine.js rebuild also does this)
update public.review_queue set symbol = regexp_replace(symbol, 'add9$', '(add9)'),
  spec = case when spec ->> 'head' ~ 'add9$' and coalesce(jsonb_array_length(spec -> 'items'), 0) = 0
    then spec || jsonb_build_object('head', regexp_replace(spec ->> 'head', 'add9$', ''), 'items', jsonb_build_array('add9'))
    else spec end
  where quality in ('add9', 'madd9') and symbol ~ 'add9$' and symbol !~ '\(add9\)$';

alter table public.practice_log enable row level security;
alter table public.timer_sessions enable row level security;
alter table public.practice_stats enable row level security;
alter table public.review_queue enable row level security;

drop policy if exists "practice_log: read own, admin reads all" on public.practice_log;
create policy "practice_log: read own, admin reads all" on public.practice_log
  for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "timer_sessions: read own, admin reads all" on public.timer_sessions;
create policy "timer_sessions: read own, admin reads all" on public.timer_sessions
  for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "practice_stats: read own, admin reads all" on public.practice_stats;
create policy "practice_stats: read own, admin reads all" on public.practice_stats
  for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "review_queue: read own, admin reads all" on public.review_queue;
create policy "review_queue: read own, admin reads all" on public.review_queue
  for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));

-- Supabase grants new tables to anon/authenticated by default: take that back, then allow reading only
revoke all on public.practice_log, public.practice_stats, public.review_queue, public.timer_sessions from anon, authenticated;
grant select on public.practice_log, public.practice_stats, public.review_queue, public.timer_sessions to authenticated;

-- one finished question. p_day is the student's local date (accepted within a day of the server's).
-- More than 1,000 questions a day are ignored, so a script cannot pile up records.
drop function if exists public.record_attempt(text, text, boolean, date, boolean, jsonb);            -- before p_ms
drop function if exists public.record_attempt(text, text, boolean, date, boolean, jsonb, integer);   -- before p_session
drop function if exists public.record_attempt(text, text, boolean, date, boolean, jsonb, integer, bigint);   -- before p_mode / p_hint
drop function if exists public.record_attempt(text, text, boolean, date, boolean, jsonb, integer, bigint, text, boolean);   -- before p_answer
-- p_ms / p_session: time and timer session when the timer was on. A time is kept only with the user's own session
-- that is still on (or ended in the last 2 minutes — the last record may arrive after the timer was turned off).
-- p_mode: which practice ('play' 랜덤 코드 연습 / 'name' 코드 추론하기, 2026-11-08); the timer session must be of the same
-- practice ('ear_…' 청음 연습 levels, 2026-12-06 — their symbol may be a melody or progression, up to 200 characters).
-- p_hint: the 힌트 button was used. p_answer (2026-11-09): the first wrong answer (see practice_log.answer) —
-- a value that doesn't look right is dropped (kept as null), the question itself is still recorded.
create or replace function public.record_attempt(p_quality text, p_symbol text, p_first boolean, p_day date,
  p_review boolean default false, p_spec jsonb default null, p_ms integer default null, p_session bigint default null,
  p_mode text default 'play', p_hint boolean default false, p_answer text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sess bigint;
  ans text := p_answer;
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  if not exists (select 1 from public.profiles where id = uid and deleted_at is null and terms_version is not null and age14_confirmed) then
    return;   -- leaving (7-day grace period), or a social sign-in that has not agreed yet: nothing is recorded
  end if;
  -- the time counts only with the user's own timer session, and (outside 틀린 문제 다시 풀기) only for a question
  -- the session's settings could have asked — so a doctored page cannot time easy chords outside the saved settings
  if not coalesce(public.is_practice_mode(p_mode), false) then
    raise exception 'bad mode';
  end if;
  select id into sess from public.timer_sessions
    where id = p_session and user_id = uid and mode = p_mode and (ended_at is null or ended_at > now() - interval '2 minutes')
      and (coalesce(p_review, false) or public.fits_settings(settings, p_quality, p_symbol, p_mode));
  if p_day is null or p_day not between current_date - 1 and current_date + 1 then
    raise exception 'bad day';
  end if;
  if p_first is null or coalesce(p_quality, '') !~ '^[A-Za-z0-9]{1,8}$' or char_length(coalesce(p_symbol, '')) not between 1 and (case when p_mode like 'ear\_%' then 300 else 40 end)
     or (p_spec is not null and pg_column_size(p_spec) > (case when p_mode like 'ear\_%' then 32000 else 800 end)) or (p_ms is not null and p_ms not between 0 and 300000) then
    raise exception 'bad record';
  end if;
  if (select count(*) from public.practice_log where user_id = uid and day = p_day) >= 1000 then
    return;
  end if;
  -- the answer: only on wrong answers; at most 40 characters (청음 200 — 틀린 칸마다 "#자리 정답→입력", ear/record.js, 2026-12-06); keys must be A0–C8 (21–108 — 88-key MIDI input mode,
  -- 2026-11-09; was C3–C5), at most 10 keys (the site does not submit more — 2026-11-09; 10 keys always fit in 40 characters)
  if p_first or char_length(coalesce(ans, '')) > (case when p_mode like 'ear\_%' then 200 else 40 end)
     or (p_mode = 'play' and ans <> '' and (ans !~ '^[0-9]{2,3}(,[0-9]{2,3}){0,9}$'
         or exists (select 1 from unnest(string_to_array(ans, ',')) k where k::int not between 21 and 108))) then
    ans := null;
  end if;

  insert into public.practice_log (user_id, day, quality, symbol, first_try, review, duration_ms, timer_session, mode, hinted, answer)
    values (uid, p_day, p_quality, p_symbol, p_first, coalesce(p_review, false), case when sess is null then null else p_ms end, sess,
      p_mode, coalesce(p_hint, false), ans);

  insert into public.practice_stats as s (user_id, mode, total, first_correct, streak, best_streak)
    values (uid, p_mode, 1, p_first::int, p_first::int, p_first::int)
  on conflict (user_id, mode) do update set
    total = s.total + 1,
    first_correct = s.first_correct + p_first::int,
    streak = case when p_first then s.streak + 1 else 0 end,
    best_streak = greatest(s.best_streak, case when p_first then s.streak + 1 else 0 end),
    updated_at = now();

  if coalesce(p_review, false) then
    if p_first then
      update public.review_queue set hits = hits + 1 where user_id = uid and mode = p_mode and symbol = p_symbol;
      delete from public.review_queue where user_id = uid and mode = p_mode and symbol = p_symbol and hits >= 2;
    end if;
  elsif not p_first and p_spec is not null then
    insert into public.review_queue (user_id, mode, symbol, quality, spec) values (uid, p_mode, p_symbol, p_quality, p_spec)
    on conflict (user_id, mode, symbol) do update set spec = excluded.spec, hits = 0, added_at = now();
  end if;
end;
$$;
revoke execute on function public.record_attempt(text, text, boolean, date, boolean, jsonb, integer, bigint, text, boolean, text) from public, anon;
grant execute on function public.record_attempt(text, text, boolean, date, boolean, jsonb, integer, bigint, text, boolean, text) to authenticated;

-- timer on: checks the rule (5+ chord types; with option B, 7+ roots — user decision 2026-11-06) and opens a session.
-- A session left open (page closed with the timer on) is closed first.
drop function if exists public.start_timer_session(jsonb);   -- before p_mode (2026-11-08)
-- p_mode: which practice the timer is for ('play' / 'name' / 'name2'). Turning a timer on closes any open session of any practice.
create or replace function public.start_timer_session(p_settings jsonb, p_mode text default 'play')
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sid bigint;
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  if coalesce(p_mode, '') not in ('play', 'name', 'name2') then
    raise exception 'bad mode';
  end if;
  if p_settings is null or jsonb_typeof(p_settings -> 'types') <> 'array' or pg_column_size(p_settings) > 2000 then
    raise exception 'bad settings';
  end if;
  if jsonb_array_length(p_settings -> 'types') < 5 then
    raise exception 'timer needs 5 chord types';
  end if;
  if coalesce((p_settings ->> 'optB')::boolean, false)
     and (jsonb_typeof(p_settings -> 'bases') <> 'array' or jsonb_array_length(p_settings -> 'bases') < 7) then
    raise exception 'timer needs 7 roots';
  end if;
  update public.timer_sessions set ended_at = now() where user_id = uid and ended_at is null;
  insert into public.timer_sessions (user_id, settings, mode) values (uid, p_settings, p_mode) returning id into sid;
  return sid;
end;
$$;
revoke execute on function public.start_timer_session(jsonb, text) from public, anon;
grant execute on function public.start_timer_session(jsonb, text) to authenticated;

-- timer off (or page closed): end time and how many timed questions were abandoned
drop function if exists public.end_timer_session(bigint);   -- before p_abandoned
create or replace function public.end_timer_session(p_session bigint, p_abandoned integer default 0)
returns void language sql security definer set search_path = '' as $$
  update public.timer_sessions set ended_at = now(), abandoned = abandoned + least(greatest(coalesce(p_abandoned, 0), 0), 1000)
  where id = p_session and user_id = auth.uid() and ended_at is null;
$$;
revoke execute on function public.end_timer_session(bigint, integer) from public, anon;
grant execute on function public.end_timer_session(bigint, integer) to authenticated;

-- the root (베이스) of a chord as asked: its leading note name, e.g. 'F♯' of 'F♯m7(♭5)'
create or replace function public.chord_root(symbol text)
returns text language sql immutable set search_path = '' as $$
  select substring(symbol from '^[A-G](?:𝄫|𝄪|♭|♯)?');
$$;

-- the tensions of a chord as asked (텐션 통계): what is written in the parentheses — C7(♭9,13) → {♭9, 13} — plus the
-- number in the name of a tension chord (M9 m9 9 → 9, M13 13 → 13, m11 → 11) and 'alt' for 7alt.
-- Not tensions: the ♭5 of m7(♭5), the ♯5 of M7(♯5) (= augM7) and the 9 of 6(9) and m6(9) (m69 added 2026-11-08).
create or replace function public.chord_tensions(quality text, symbol text)
returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(x), '{}') from (
    select unnest(case quality when '7alt' then array['alt'] when 'M9' then array['9'] when 'm9' then array['9']
      when 'dom9' then array['9'] when 'M13' then array['13'] when 'dom13' then array['13'] when 'm11' then array['11']
      else '{}'::text[] end) as x
    union all
    select trim(t) from unnest(string_to_array(substring(symbol from '\(([^)]*)\)$'), ',')) as t
    where not (quality = 'm7b5' and trim(t) = '♭5') and not (quality = 'augM7' and trim(t) = '♯5') and quality not in ('69', 'm69', 'add9', 'madd9')
  ) s where x <> '';
$$;

-- the pitch class (0 = C … 11 = B) of a chord's root, e.g. 6 for 'F♯m7' and 'G♭7'
create or replace function public.chord_root_pc(symbol text)
returns integer language sql immutable set search_path = '' as $$
  select ((case substr(symbol, 1, 1) when 'C' then 0 when 'D' then 2 when 'E' then 4 when 'F' then 5 when 'G' then 7
      when 'A' then 9 when 'B' then 11 end)
    + case substr(public.chord_root(symbol), 2) when '♯' then 1 when '♭' then -1 when '𝄪' then 2 when '𝄫' then -2 else 0 end + 12) % 12;
$$;

-- could the practice settings of a timer session have asked this question?
-- chord type chosen; root among the chosen ones (option B); tensions only with option C and at most cMax of them
-- (tension chords and 7alt count their own number); C♭ E♯ A♯ D♯ G♯ B♯ F♭ roots only with option E.
-- 코드 추론하기 (p_mode 'name', 2026-11-08): with option E off it still spells some black-key roots the other way
-- (D♭m → C♯m, so the staff needs no F♭), so C♯ D♯ G♭ G♯ A♯ are allowed there too ('name2' the same, 2026-12-06).
-- A slash chord ("C/E", 'name2' only) needs the session's slash option; its root is the chord's, not the bass.
drop function if exists public.fits_settings(jsonb, text, text);   -- before p_mode
create or replace function public.fits_settings(st jsonb, quality text, symbol text, p_mode text default 'play')
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(
    (st -> 'types') ? (case when quality = '7alt' then 'dom7' else quality end)
    and (not coalesce((st ->> 'optB')::boolean, false) or (st -> 'bases') @> jsonb_build_array(public.chord_root_pc(symbol)))
    and (case when quality = '7alt' then coalesce((st ->> 'optC')::boolean, false)
         else cardinality(public.chord_tensions(quality, symbol)) - (case when quality in ('M9', 'm9', 'dom9', 'M13', 'dom13', 'm11') then 1 else 0 end)
           <= (case when coalesce((st ->> 'optC')::boolean, false) then coalesce((st ->> 'cMax')::int, 1) else 0 end) end)
    and (coalesce((st ->> 'optE')::boolean, false) or public.chord_root(symbol) in ('C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B')
         or (p_mode in ('name', 'name2') and public.chord_root(symbol) in ('C♯', 'D♯', 'G♭', 'G♯', 'A♯')))
    and (position('/' in symbol) = 0 or coalesce((st ->> 'slash')::boolean, false)),
    false);
$$;

-- statistics for the 마이페이지 / 학생 통계 page: totals (all time), and per chord type, per root and per day over
-- the chosen range: '7d', '30d', '1y' (per month) or 'custom' (p_from..p_to, per month when longer than 62 days —
-- the same rule as src/stats.js). firstDay = the first practice day, the earliest date the calendar allows;
-- practiceDays = every date with practice (all time), marked with a dot on that calendar.
-- A student may ask only for their own; the admin for anyone.
-- the dates a stats range covers (practice_summary and wrong_answers — the same rule as src/assets/js/stats/data.js period):
-- '7d' / '30d' up to today, '1y' = this month and the 11 before, 'custom' = p_from..p_to (either order, not past today)
create or replace function public.stats_range(p_range text, p_today date, p_from date, p_to date, out since date, out until date)
language plpgsql immutable set search_path = '' as $$
begin
  until := p_today;
  if p_range = 'custom' and p_from is not null and p_to is not null then
    since := least(p_from, p_to);
    until := least(greatest(p_from, p_to), p_today);
  else
    since := case p_range when '7d' then p_today - 6 when '30d' then p_today - 29
      else (date_trunc('month', p_today) - interval '11 months')::date end;
  end if;
end;
$$;

drop function if exists public.all_totals(uuid);   -- before p_mode (2026-12-06)
-- 전체 통계 (2026-11-09): totals over every practice ('ear': every 청음 level, 2026-12-06). total / first add up; the streaks are counted again from the log in
-- answer order (practice_log.id), because two separate per-practice streaks can't simply be added
create or replace function public.all_totals(p_user uuid, p_mode text default 'all')
returns jsonb language sql stable security definer set search_path = '' as $$
  with seq as (
    select first_try, count(*) filter (where not first_try) over (order by id) as g   -- g = misses so far = which run of right answers
    from public.practice_log where user_id = p_user and public.mode_in(p_mode, mode)),
  runs as (select g, count(*) filter (where first_try) as len from seq group by g)
  select case when exists (select 1 from public.practice_stats where user_id = p_user and public.mode_in(p_mode, mode)) then jsonb_build_object(
    'total', (select sum(total) from public.practice_stats where user_id = p_user and public.mode_in(p_mode, mode)),
    'first', (select sum(first_correct) from public.practice_stats where user_id = p_user and public.mode_in(p_mode, mode)),
    'streak', coalesce((select len from runs order by g desc limit 1), 0),
    'best', coalesce((select max(len) from runs), 0)) end;
$$;
revoke execute on function public.all_totals(uuid, text) from public, anon, authenticated;   -- only practice_summary calls it

drop function if exists public.practice_summary(uuid, text, date);   -- before the custom range was added
drop function if exists public.practice_summary(uuid, text, date, date, date);   -- before p_mode (2026-11-08)
-- p_mode: which practice ('play' 랜덤 코드 연습 / 'name' 코드 추론하기 / 'ear_…' 청음 연습 levels / 'all' every practice /
-- 'ear' every 청음 level — 2026-11-09, ear 2026-12-06) — shown on separate tabs
create or replace function public.practice_summary(p_user uuid, p_range text, p_today date,
  p_from date default null, p_to date default null, p_mode text default 'play')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := p_today;
  since date;
  until date;
  monthly boolean;
begin
  if auth.uid() is null or (p_user <> auth.uid() and not public.is_admin()) then
    raise exception 'not allowed';
  end if;
  if not coalesce(p_mode in ('all', 'ear', 'name_all') or public.is_practice_mode(p_mode), false) then
    raise exception 'bad mode';
  end if;
  if today is null or today not between current_date - 1 and current_date + 1 then
    today := current_date;
  end if;
  select r.since, r.until into since, until from public.stats_range(p_range, today, p_from, p_to) r;
  monthly := p_range = '1y' or (p_range = 'custom' and until - since > 62);
  return jsonb_build_object(
    'since', since,
    'until', until,
    'firstDay', (select min(day) from public.practice_log where user_id = p_user and public.mode_in(p_mode, mode)),
    'practiceDays', coalesce((select jsonb_agg(d order by d) from (
      select distinct day as d from public.practice_log where user_id = p_user and public.mode_in(p_mode, mode)) pd), '[]'::jsonb),
    'totals', case when p_mode in ('all', 'ear', 'name_all') then public.all_totals(p_user, p_mode) else (select jsonb_build_object('total', total, 'first', first_correct, 'streak', streak, 'best', best_streak)
      from public.practice_stats where user_id = p_user and mode = p_mode) end,
    -- average time per question (all time), over the questions that have a time
    -- review (틀린 문제 다시 풀기) times are kept but left out of every average: those few questions repeat
    'time', (select jsonb_build_object('ms', round(avg(duration_ms) filter (where not review)), 't', count(duration_ms) filter (where not review))
      from public.practice_log where user_id = p_user and public.mode_in(p_mode, mode)),
    -- per row: n questions, ok right first try, ms average time, t questions with a time
    -- 'm' (청음 전체 단계 탭 'ear'만, 2026-12-06): 그 줄의 단계(mode) — 화면이 단계마다 따로 표를 그림. 다른 탭은 null(묶지 않음)
    'byQuality', coalesce((select jsonb_agg(jsonb_build_object('q', quality, 'm', m, 'n', n, 'ok', ok, 'ms', ms, 't', tc)) from (
      select quality, case when p_mode = 'ear' then mode end as m, count(*) as n, count(*) filter (where first_try) as ok, round(avg(duration_ms) filter (where not review)) as ms, count(duration_ms) filter (where not review) as tc
      from public.practice_log where user_id = p_user and public.mode_in(p_mode, mode) and (p_mode <> 'all' or public.chord_mode(mode))
        and day between since and until group by 1, 2) x), '[]'::jsonb),
    'byRoot', coalesce((select jsonb_agg(jsonb_build_object('r', r, 'm', m, 'n', n, 'ok', ok, 'ms', ms, 't', tc)) from (
      select public.chord_root(symbol) as r, case when p_mode = 'ear' then mode end as m, count(*) as n, count(*) filter (where first_try) as ok, round(avg(duration_ms) filter (where not review)) as ms, count(duration_ms) filter (where not review) as tc
      from public.practice_log where user_id = p_user and public.mode_in(p_mode, mode) and public.chord_mode(mode) and day between since and until group by 1, 2) x), '[]'::jsonb),
    -- per chord type and tension (M7's 9 apart from m7's 9); src/stats.js folds M9 / 13 … into their seventh chord
    'byTension', coalesce((select jsonb_agg(jsonb_build_object('q', quality, 'x', x, 'm', m, 'n', n, 'ok', ok, 'ms', ms, 't', tc)) from (
      select quality, x, case when p_mode = 'ear' then mode end as m, count(*) as n, count(*) filter (where first_try) as ok, round(avg(duration_ms) filter (where not review)) as ms, count(duration_ms) filter (where not review) as tc
      from public.practice_log, unnest(public.chord_tensions(quality, symbol)) as x
      where user_id = p_user and public.mode_in(p_mode, mode) and public.chord_mode(mode) and day between since and until group by 1, 2, 3) x), '[]'::jsonb),
    'byDay', coalesce((select jsonb_agg(jsonb_build_object('d', d, 'n', n, 'ok', ok) order by d) from (
      select case when monthly then date_trunc('month', day)::date else day end as d,
        count(*) as n, count(*) filter (where first_try) as ok
      from public.practice_log where user_id = p_user and public.mode_in(p_mode, mode) and day between since and until group by 1) y), '[]'::jsonb),
    -- 최근 푼 문제 (청음 탭만, 2026-12-06): 고른 기간 안에서 단계마다 최근 20개 — 표가 없는 단계(멜로디·진행)에서 문제·입력한 답을 보여 줌
    'recent', case when p_mode like 'ear%' then coalesce((select jsonb_agg(jsonb_build_object('d', day, 'symbol', symbol, 'q', quality, 'first', first_try, 'mode', mode, 'answer', answer) order by id desc) from (
      select id, day, symbol, quality, first_try, mode, answer, row_number() over (partition by mode order by id desc) as k
      from public.practice_log where user_id = p_user and public.mode_in(p_mode, mode) and day between since and until) r where k <= 20), '[]'::jsonb) else '[]'::jsonb end,
    -- mode: which practice the wrong question belongs to (the 전체 통계 tab lists the two practices apart)
    'review', coalesce((select jsonb_agg(jsonb_build_object('symbol', symbol, 'q', quality, 'hits', hits, 'mode', mode) order by added_at)
      from public.review_queue where user_id = p_user and public.mode_in(p_mode, mode)), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.practice_summary(uuid, text, date, date, date, text) from public, anon;
grant execute on function public.practice_summary(uuid, text, date, date, date, text) to authenticated;

-- extra numbers for the teacher's view of one student (admin only): all-time results per chord type,
-- per root and per tension (for 약점), practice habits, and the 50 latest questions
drop function if exists public.student_overview(uuid, date);   -- before p_mode (2026-11-08)
create or replace function public.student_overview(p_user uuid, p_today date, p_mode text default 'play')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := p_today;
begin
  if not public.is_admin() then
    raise exception 'not allowed';
  end if;
  if not coalesce(p_mode in ('all', 'ear', 'name_all') or public.is_practice_mode(p_mode), false) then
    raise exception 'bad mode';
  end if;
  if today is null or today not between current_date - 1 and current_date + 1 then
    today := current_date;
  end if;
  return jsonb_build_object(
    'nickname', (select nickname from public.profiles where id = p_user),
    'full_name', (select full_name from public.profiles where id = p_user),
    'name_confirmed', (select name_confirmed from public.profiles where id = p_user),
    'email', (select email from auth.users where id = p_user),   -- 2026-12-12: teacher view shows the student's email
    'joined', (select created_at from public.profiles where id = p_user),
    'sessions', (select count(*) from public.timer_sessions where user_id = p_user and public.mode_in(p_mode, mode)),
    'abandoned', (select coalesce(sum(abandoned), 0) from public.timer_sessions where user_id = p_user and public.mode_in(p_mode, mode)),
    'byQuality', coalesce((select jsonb_agg(jsonb_build_object('q', quality, 'n', n, 'ok', ok)) from (
      select quality, count(*) as n, count(*) filter (where first_try) as ok
      from public.practice_log where user_id = p_user and public.mode_in(p_mode, mode) and (p_mode not in ('all', 'ear', 'name_all') or public.chord_mode(mode))
      group by quality) x), '[]'::jsonb),
    'byRoot', coalesce((select jsonb_agg(jsonb_build_object('r', r, 'n', n, 'ok', ok)) from (
      select public.chord_root(symbol) as r, count(*) as n, count(*) filter (where first_try) as ok
      from public.practice_log where user_id = p_user and public.mode_in(p_mode, mode) and public.chord_mode(mode) group by 1) x), '[]'::jsonb),
    'byTension', coalesce((select jsonb_agg(jsonb_build_object('q', quality, 'x', x, 'n', n, 'ok', ok)) from (
      select quality, x, count(*) as n, count(*) filter (where first_try) as ok
      from public.practice_log, unnest(public.chord_tensions(quality, symbol)) as x
      where user_id = p_user and public.mode_in(p_mode, mode) and public.chord_mode(mode) group by quality, x) x), '[]'::jsonb),
    'days', (select count(distinct day) from public.practice_log where user_id = p_user and public.mode_in(p_mode, mode)),
    'lastDay', (select max(day) from public.practice_log where user_id = p_user and public.mode_in(p_mode, mode)),
    'week', coalesce((select jsonb_agg(jsonb_build_object('d', day, 'n', n) order by day) from (
      select day, count(*) as n from public.practice_log
      where user_id = p_user and public.mode_in(p_mode, mode) and day between today - 6 and today group by day) w), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(jsonb_build_object('d', day, 'symbol', symbol, 'q', quality, 'first', first_try, 'review', review, 'ms', duration_ms, 'hint', hinted, 'mode', mode, 'answer', answer) order by id desc) from (
      select id, day, symbol, quality, first_try, review, duration_ms, hinted, mode, answer from public.practice_log
      where user_id = p_user and public.mode_in(p_mode, mode) order by id desc limit 50) r), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.student_overview(uuid, date, text) from public, anon;
grant execute on function public.student_overview(uuid, date, text) to authenticated;

-- 오답 목록 (2026-11-09): the wrong answers behind one row of the 코드 종류 / 베이스 / 텐션 tables, newest 50, with what
-- the student answered. Same range and mode as practice_summary. Which row:
--   p_quals: chord types (null = any) — a tension row passes every type folded into it (M7 row of "9": M7, M9, M13)
--   p_root: root pitch class 0–11 (null = any) — a 베이스 row joins C♯ and D♭ (chord_root_pc)
--   p_tension: one tension as chord_tensions() names it (null = any)
-- total = how many wrong answers match (the list shows at most 50). A student may ask only for their own; the admin for anyone.
create or replace function public.wrong_answers(p_user uuid, p_range text, p_today date, p_from date, p_to date, p_mode text,
  p_quals text[] default null, p_root integer default null, p_tension text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := p_today;
  since date;
  until date;
begin
  if auth.uid() is null or (p_user <> auth.uid() and not public.is_admin()) then
    raise exception 'not allowed';
  end if;
  if not coalesce(p_mode in ('all', 'ear', 'name_all') or public.is_practice_mode(p_mode), false) then
    raise exception 'bad mode';
  end if;
  if today is null or today not between current_date - 1 and current_date + 1 then
    today := current_date;
  end if;
  select r.since, r.until into since, until from public.stats_range(p_range, today, p_from, p_to) r;
  return (
    with w as (
      select id, day, symbol, quality, review, hinted, mode, answer from public.practice_log
      where user_id = p_user and public.mode_in(p_mode, mode) and not first_try and day between since and until
        and (p_mode not in ('all', 'ear', 'name_all') or public.chord_mode(mode))
        and (p_quals is null or quality = any(p_quals))
        and (p_root is null or public.chord_root_pc(symbol) = p_root)
        and (p_tension is null or p_tension = any(public.chord_tensions(quality, symbol))))
    select jsonb_build_object('total', (select count(*) from w),
      'items', coalesce((select jsonb_agg(jsonb_build_object('d', day, 'symbol', symbol, 'q', quality, 'review', review,
        'hint', hinted, 'mode', mode, 'answer', answer) order by id desc) from (select * from w order by id desc limit 50) x), '[]'::jsonb)));
end;
$$;
revoke execute on function public.wrong_answers(uuid, text, date, date, date, text, text[], integer, text) from public, anon;
grant execute on function public.wrong_answers(uuid, text, date, date, date, text, text[], integer, text) to authenticated;

-- the admin's student list (empty for everyone else)
-- p_mode: which practice's numbers ('play' / 'name', 2026-11-08; 'all' both added up, 2026-11-09)
drop function if exists public.student_list();   -- before p_mode
drop function if exists public.student_list(text);   -- the result gained name_confirmed (2026-11-10)
create or replace function public.student_list(p_mode text default 'play')
returns table (id uuid, nickname text, full_name text, name_confirmed boolean, total integer, first_correct integer, last_day date)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nickname, p.full_name, p.name_confirmed, coalesce(s.total, 0)::integer, coalesce(s.first_correct, 0)::integer,
    (select max(l.day) from public.practice_log l where l.user_id = p.id and public.mode_in(p_mode, l.mode))
  from public.profiles p left join (
    -- 'all': the two practices added up (2026-11-09)
    select x.user_id, sum(x.total) as total, sum(x.first_correct) as first_correct from public.practice_stats x
    where public.mode_in(p_mode, x.mode) group by x.user_id) s on s.user_id = p.id
  where public.is_admin() and p.role = 'student' and p.deleted_at is null
  order by p.nickname;
$$;
revoke execute on function public.student_list(text) from public, anon;
grant execute on function public.student_list(text) to authenticated;

-- ---------- feedback (2026-12-13) ----------
-- the [<practice> 피드백 보내기] button at the bottom of every practice page (common/feedback.js). Members and guests both send;
-- guests may leave an e-mail (contact). Only the admin reads it (feedback_list, the 접수된 피드백 page teacher/feedback).
-- Writes only through submit_feedback, which checks lengths and caps the volume: 10 a day per member, 500 a day from all guests
-- together (no IP is stored, so guests can't be told apart — the browser also stops a guest after 10 a day on that device).
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid references public.profiles(id) on delete cascade,   -- null = guest; deleted with the account like other records
  contact text check (contact is null or length(contact) <= 254),   -- guest's optional e-mail (members: auth.users e-mail)
  body text not null check (length(body) between 1 and 2000),
  page text not null,        -- route, e.g. 'trainer/ear/'
  mode text,                 -- tab (?mode=)
  lang text,
  device text,               -- 'pc' | 'mobile'
  settings text              -- the page's 출제 설정 share link(s) at the time, space-separated
);
create index if not exists feedback_user_day on public.feedback (user_id, created_at);
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;

create or replace function public.submit_feedback(p_body text, p_page text, p_mode text default null, p_contact text default null,
  p_lang text default null, p_device text default null, p_settings text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  b text := btrim(coalesce(p_body, ''));
  cap integer := case when auth.uid() is null then 500 else 10 end;   -- (a CASE inside IF … THEN would cut at its own THEN)
begin
  if length(b) < 1 or length(b) > 2000 then raise exception 'feedback: body length'; end if;
  if p_page is null or p_page !~ '^[a-z0-9/_-]{1,60}$' then raise exception 'feedback: bad page'; end if;
  if (select count(*) from public.feedback f where f.user_id is not distinct from uid and f.created_at > now() - interval '1 day') >= cap then
    raise exception 'feedback: daily limit';
  end if;
  insert into public.feedback (user_id, contact, body, page, mode, lang, device, settings) values (
    uid,
    case when uid is null then nullif(left(btrim(coalesce(p_contact, '')), 254), '') end,
    b, p_page,
    case when p_mode ~ '^[a-z0-9_]{1,20}$' then p_mode end,
    case when p_lang in ('ko', 'en', 'ja', 'zh') then p_lang end,
    case when p_device in ('pc', 'mobile') then p_device end,
    left(p_settings, 1000));
end $$;
revoke execute on function public.submit_feedback(text, text, text, text, text, text, text) from public;
grant execute on function public.submit_feedback(text, text, text, text, text, text, text) to anon, authenticated;

-- admin only: newest first. contact = the member's sign-in e-mail, or what the guest typed (null = none)
create or replace function public.feedback_list()
returns table (id bigint, created_at timestamptz, contact text, nickname text, body text, page text, mode text, lang text, device text, settings text)
language sql stable security definer set search_path = '' as $$
  select f.id, f.created_at, coalesce(u.email, f.contact), p.nickname, f.body, f.page, f.mode, f.lang, f.device, f.settings
  from public.feedback f left join public.profiles p on p.id = f.user_id left join auth.users u on u.id = f.user_id
  where public.is_admin()
  order by f.id desc limit 500;
$$;
revoke execute on function public.feedback_list() from public, anon;
grant execute on function public.feedback_list() to authenticated;

-- ---------- make the site owner admin (run separately, after signing up with your own e-mail) ----------
-- update public.profiles set role = 'admin'
--   where id = (select id from auth.users where email = 'YOUR-EMAIL@example.com');
