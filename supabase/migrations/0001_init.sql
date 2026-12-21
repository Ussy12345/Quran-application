-- Quran Hifz AI: initial schema, RLS, helper functions.
-- Run with:  supabase db push   (or paste into the Supabase SQL editor)

create extension if not exists pgcrypto;

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- ===================== USER MANAGEMENT =====================
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique check (username is null or username ~ '^[a-zA-Z0-9_.]{3,30}$'),
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();

create table public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'light' check (theme in ('light','dark')),
  lang text not null default 'en' check (lang in ('en','ar')),
  reciter_name text not null default 'Mishary Rashid Alafasy',
  arabic_font_scale numeric not null default 1 check (arabic_font_scale between 0.5 and 3),
  translation_id integer,
  show_translation boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.user_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text,
  platform text,
  last_seen_at timestamptz not null default now()
);
create index on public.user_devices(user_id);

create table public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free','premium','teacher')),
  status text not null default 'active' check (status in ('active','past_due','canceled','expired')),
  provider text,
  provider_ref text,
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);
create trigger subscriptions_updated before update on public.subscriptions for each row execute function public.set_updated_at();

create table public.plan_limits (
  plan text primary key check (plan in ('free','premium','teacher')),
  ai_sessions_per_day integer not null check (ai_sessions_per_day >= 0)
);
insert into public.plan_limits values ('free', 5), ('premium', 100), ('teacher', 100);

-- ===================== QURAN REFERENCE DATA =====================
create table public.quran_sources (
  id serial primary key,
  name text not null,
  url text,
  script_edition text,
  verse_numbering text,
  license_note text
);
create table public.mushaf_editions (
  id serial primary key,
  name text not null,
  pages integer not null,
  source_id integer references public.quran_sources(id)
);
create table public.reciters (
  id serial primary key,
  name text not null,
  provider_reciter_id integer,
  source_id integer references public.quran_sources(id)
);
create table public.audio_catalog (
  id serial primary key,
  reciter_id integer not null references public.reciters(id) on delete cascade,
  surah integer not null check (surah between 1 and 114),
  provider_ref text,
  license_note text
);
insert into public.quran_sources (name, url, script_edition, verse_numbering, license_note) values
 ('Quran.com / Quran Foundation Content API', 'https://api-docs.quran.foundation/', 'Uthmani (Hafs)', 'Hafs, 6236 verses', 'Verify attribution, caching and offline terms before launch'),
 ('Tanzil Project (verification copy)', 'https://tanzil.net/docs/Text_License', 'Uthmani (Hafs)', 'Hafs, 6236 verses', 'Tanzil text licence: unchanged text with attribution');
insert into public.mushaf_editions (name, pages, source_id) values ('Madinah Mushaf (604 pages)', 604, 1);

-- ===================== READING =====================
create table public.reading_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  surah integer not null check (surah between 1 and 114),
  ayah integer not null check (ayah >= 1),
  page integer not null check (page between 1 and 604),
  mode text not null default 'mushaf' check (mode in ('mushaf','flexible')),
  updated_at timestamptz not null default now()
);
create table public.user_bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  surah integer not null check (surah between 1 and 114),
  ayah integer not null check (ayah >= 1),
  page integer check (page between 1 and 604),
  note text,
  created_at timestamptz not null default now(),
  unique (user_id, surah, ayah)
);
create table public.reading_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  surah integer check (surah between 1 and 114),
  page integer not null check (page between 1 and 604),
  read_at timestamptz not null default now()
);
create index on public.reading_history(user_id, read_at desc);

-- ===================== MEMORIZATION =====================
create table public.memorization_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  surah integer not null check (surah between 1 and 114),
  from_ayah integer not null check (from_ayah >= 1),
  to_ayah integer not null,
  status text not null default 'learning' check (status in ('learning','memorized','needs_practice')),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (to_ayah >= from_ayah),
  unique (user_id, surah, from_ayah, to_ayah)
);
create index on public.memorization_items(user_id);

create table public.revision_schedule (
  item_id uuid primary key references public.memorization_items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  ease numeric not null default 2.3,
  interval_days integer not null default 0,
  repetitions integer not null default 0,
  lapses integer not null default 0,
  due_at timestamptz,
  last_reviewed_at timestamptz,
  updated_at timestamptz not null default now()
);
create index on public.revision_schedule(user_id, due_at);

create table public.revision_history (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.memorization_items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reviewed_at timestamptz not null default now(),
  rating smallint not null check (rating between 0 and 3),
  source text not null default 'self' check (source in ('self','exam','ai')),
  ai_score numeric check (ai_score is null or (ai_score between 0 and 1))
);
create index on public.revision_history(user_id, reviewed_at desc);

create table public.learning_goals (
  user_id uuid primary key references auth.users(id) on delete cascade,
  daily_pages integer not null default 1 check (daily_pages between 1 and 50),
  daily_hifz_ayahs integer not null default 5 check (daily_hifz_ayahs between 1 and 200)
);

-- ===================== RECITATION =====================
create table public.recitation_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  surah integer not null check (surah between 1 and 114),
  from_ayah integer not null check (from_ayah >= 1),
  to_ayah integer not null,
  started_at timestamptz not null default now(),
  duration_seconds numeric,
  status text not null default 'completed',
  overall_confidence numeric check (overall_confidence is null or (overall_confidence between 0 and 1)),
  overall_tier text check (overall_tier in ('high','medium','low')),
  reference_verified boolean not null default false,
  check (to_ayah >= from_ayah)
);
create index on public.recitation_sessions(user_id, started_at desc);

create table public.recitation_findings (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.recitation_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  ayah integer not null,
  word_index integer not null,
  kind text not null check (kind in ('missing','substituted','extra','repeated','order')),
  expected text,
  heard text,
  confidence numeric not null check (confidence between 0 and 1),
  tier text not null check (tier in ('high','medium','low'))
);
create index on public.recitation_findings(session_id);

create table public.pronunciation_assessments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.recitation_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'not_validated' check (status in ('not_validated','validated')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table public.ai_feedback (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references public.recitation_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  helpful boolean,
  comment text,
  created_at timestamptz not null default now()
);

-- ===================== TEACHERS (future) =====================
create table public.teacher_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  bio text,
  verified boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.teacher_students (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','active','revoked')),
  created_at timestamptz not null default now(),
  unique (teacher_id, student_id),
  check (teacher_id <> student_id)
);
create table public.assigned_passages (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  surah integer not null check (surah between 1 and 114),
  from_ayah integer not null check (from_ayah >= 1),
  to_ayah integer not null,
  due_date date,
  note text,
  status text not null default 'assigned' check (status in ('assigned','done','cancelled')),
  created_at timestamptz not null default now(),
  check (to_ayah >= from_ayah)
);
create table public.teacher_reviews (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid references public.assigned_passages(id) on delete cascade,
  teacher_id uuid not null references auth.users(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  comment text,
  rating smallint check (rating between 1 and 5),
  created_at timestamptz not null default now()
);

-- ===================== FUNCTIONS =====================
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
    values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)));
  insert into public.user_preferences (user_id) values (new.id);
  insert into public.learning_goals (user_id) values (new.id);
  insert into public.subscriptions (user_id, plan, status) values (new.id, 'free', 'active');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.is_teacher_of(student uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.teacher_students ts
    where ts.teacher_id = auth.uid() and ts.student_id = student and ts.status = 'active');
$$;

-- Server-side plan limit for AI assessment. The AI service and the app both call this with the user's JWT.
create or replace function public.can_start_ai_assessment() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null
    and (select count(*) from public.recitation_sessions rs
          where rs.user_id = auth.uid()
            and rs.started_at >= date_trunc('day', now() at time zone 'utc'))
        < (select pl.ai_sessions_per_day from public.plan_limits pl
            where pl.plan = coalesce(
              (select s.plan from public.subscriptions s
                where s.user_id = auth.uid() and s.status = 'active'
                  and (s.current_period_end is null or s.current_period_end > now())), 'free'));
$$;
revoke all on function public.can_start_ai_assessment() from public, anon;
grant execute on function public.can_start_ai_assessment() to authenticated;

-- ===================== ROW LEVEL SECURITY =====================
alter table public.profiles enable row level security;
create policy "profiles: own" on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array[
    'user_preferences','user_devices','reading_progress','user_bookmarks','reading_history',
    'memorization_items','revision_schedule','revision_history','learning_goals',
    'recitation_sessions','recitation_findings','pronunciation_assessments','ai_feedback'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "%s: own" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t, t);
  end loop;
end $$;

-- Subscriptions: users may only READ. Writes come from the backend with the service role.
alter table public.subscriptions enable row level security;
create policy "subscriptions: read own" on public.subscriptions for select using (user_id = auth.uid());

alter table public.plan_limits enable row level security;
create policy "plan_limits: read" on public.plan_limits for select to authenticated using (true);

-- Reference data: readable by everyone, writable only via migrations / service role.
do $$
declare t text;
begin
  foreach t in array array['quran_sources','mushaf_editions','reciters','audio_catalog'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "%s: read" on public.%I for select using (true)', t, t);
  end loop;
end $$;

-- Teachers: read-only access to an ACTIVE student's learning records.
create policy "teacher reads student items" on public.memorization_items for select using (public.is_teacher_of(user_id));
create policy "teacher reads student schedule" on public.revision_schedule for select using (public.is_teacher_of(user_id));
create policy "teacher reads student revisions" on public.revision_history for select using (public.is_teacher_of(user_id));
create policy "teacher reads student progress" on public.reading_progress for select using (public.is_teacher_of(user_id));

alter table public.teacher_profiles enable row level security;
create policy "teacher_profiles: own" on public.teacher_profiles for all using (user_id = auth.uid()) with check (user_id = auth.uid());
alter table public.teacher_students enable row level security;
create policy "teacher_students: parties read" on public.teacher_students for select using (teacher_id = auth.uid() or student_id = auth.uid());
create policy "teacher_students: teacher invites" on public.teacher_students for insert with check (teacher_id = auth.uid() and status = 'pending');
create policy "teacher_students: student decides" on public.teacher_students for update using (student_id = auth.uid()) with check (student_id = auth.uid());
create policy "teacher_students: either deletes" on public.teacher_students for delete using (teacher_id = auth.uid() or student_id = auth.uid());
alter table public.assigned_passages enable row level security;
create policy "assigned: parties read" on public.assigned_passages for select using (teacher_id = auth.uid() or student_id = auth.uid());
create policy "assigned: teacher writes" on public.assigned_passages for all using (teacher_id = auth.uid() and public.is_teacher_of(student_id)) with check (teacher_id = auth.uid() and public.is_teacher_of(student_id));
alter table public.teacher_reviews enable row level security;
create policy "reviews: parties read" on public.teacher_reviews for select using (teacher_id = auth.uid() or student_id = auth.uid());
create policy "reviews: teacher writes" on public.teacher_reviews for all using (teacher_id = auth.uid() and public.is_teacher_of(student_id)) with check (teacher_id = auth.uid() and public.is_teacher_of(student_id));

-- ===================== STORAGE (profile pictures) =====================
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true) on conflict (id) do nothing;
create policy "avatars: public read" on storage.objects for select using (bucket_id = 'avatars');
create policy "avatars: insert own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars: update own folder" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars: delete own folder" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
