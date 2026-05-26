-- ============================================================
-- PrepDrishti Database Schema
-- Run this in: supabase.com → your project → SQL Editor → Run
-- ============================================================

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- ============================================================
-- TABLE 1: users
-- ============================================================
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  name text,
  avatar_url text,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  exam_year integer,
  weak_papers text[] default '{}',
  streak integer default 0,
  last_active_date date,
  created_at timestamptz default now()
);

-- ============================================================
-- TABLE 2: articles
-- ============================================================
create table if not exists public.articles (
  id uuid primary key default uuid_generate_v4(),
  title text not null,
  body text not null,
  summary text,
  source text not null,
  source_url text,
  published_at date not null,
  relevance_score numeric(3,1) check (relevance_score between 0 and 10),
  gs_paper text check (gs_paper in ('GS1','GS2','GS3','GS4')),
  topic text,
  subtopic text,
  syllabus_keywords text[] default '{}',
  why_relevant text,
  status text not null default 'pending_review'
    check (status in ('pending_review','approved','rejected','published')),
  created_at timestamptz default now()
);

-- ============================================================
-- TABLE 3: questions
-- ============================================================
create table if not exists public.questions (
  id uuid primary key default uuid_generate_v4(),
  article_id uuid references public.articles(id) on delete cascade,
  question_text text not null,
  option_a text not null,
  option_b text not null,
  option_c text not null,
  option_d text not null,
  correct_option text not null check (correct_option in ('a','b','c','d')),
  explanation text not null,
  difficulty text not null default 'medium'
    check (difficulty in ('easy','medium','hard')),
  question_type text default 'statement'
    check (question_type in ('statement','assertion_reason','direct','match')),
  reviewer_status text not null default 'pending'
    check (reviewer_status in ('pending','approved','edited','rejected')),
  reviewer_note text,
  qa_passed boolean default false,
  qa_flags text[] default '{}',
  times_answered integer default 0,
  times_correct integer default 0,
  created_at timestamptz default now()
);

-- ============================================================
-- TABLE 4: user_answers
-- ============================================================
create table if not exists public.user_answers (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references public.users(id) on delete cascade,
  question_id uuid references public.questions(id) on delete cascade,
  article_id uuid references public.articles(id),
  selected_option text not null check (selected_option in ('a','b','c','d')),
  is_correct boolean not null,
  time_taken_seconds integer,
  answered_at timestamptz default now(),
  unique(user_id, question_id)
);

-- ============================================================
-- TABLE 5: subscriptions
-- ============================================================
create table if not exists public.subscriptions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references public.users(id) on delete cascade,
  razorpay_subscription_id text unique,
  razorpay_payment_id text,
  plan text not null default 'pro',
  status text not null default 'active'
    check (status in ('active','cancelled','expired','paused')),
  amount integer not null default 29900,
  start_date date not null default current_date,
  end_date date,
  created_at timestamptz default now()
);

-- ============================================================
-- TABLE 6: daily_goals
-- ============================================================
create table if not exists public.daily_goals (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references public.users(id) on delete cascade,
  date date not null default current_date,
  articles_read integer default 0,
  questions_answered integer default 0,
  questions_correct integer default 0,
  goal_articles integer default 3,
  goal_questions integer default 10,
  goal_met boolean default false,
  created_at timestamptz default now(),
  unique(user_id, date)
);

-- ============================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================
alter table public.users enable row level security;
alter table public.articles enable row level security;
alter table public.questions enable row level security;
alter table public.user_answers enable row level security;
alter table public.subscriptions enable row level security;
alter table public.daily_goals enable row level security;

-- Users can only read/update their own profile
create policy "users_own_profile" on public.users
  for all using (auth.uid() = id);

-- Published articles visible to all logged-in users
create policy "articles_published_visible" on public.articles
  for select using (
    status = 'published' or
    auth.uid() in (select id from public.users where plan = 'pro')
  );

-- Approved questions visible to logged-in users
create policy "questions_approved_visible" on public.questions
  for select using (reviewer_status = 'approved');

-- Users see only their own answers
create policy "user_answers_own" on public.user_answers
  for all using (auth.uid() = user_id);

-- Users see only their own subscriptions
create policy "subscriptions_own" on public.subscriptions
  for select using (auth.uid() = user_id);

-- Users see only their own daily goals
create policy "daily_goals_own" on public.daily_goals
  for all using (auth.uid() = user_id);

-- ============================================================
-- INDEXES for performance
-- ============================================================
create index idx_articles_published_at on public.articles(published_at desc);
create index idx_articles_status on public.articles(status);
create index idx_articles_gs_paper on public.articles(gs_paper);
create index idx_questions_article_id on public.questions(article_id);
create index idx_questions_reviewer_status on public.questions(reviewer_status);
create index idx_user_answers_user_id on public.user_answers(user_id);
create index idx_user_answers_question_id on public.user_answers(question_id);
create index idx_daily_goals_user_date on public.daily_goals(user_id, date desc);

-- ============================================================
-- FUNCTION: auto-create user profile on signup
-- ============================================================
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.users (id, email, name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)),
    new.raw_user_meta_data->>'avatar_url'
  );
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ============================================================
-- DONE. Your database is ready.
-- ============================================================
