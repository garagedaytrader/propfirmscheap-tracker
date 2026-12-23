create table if not exists users (
  id text primary key,
  email text not null,
  password_hash text not null,
  display_name text,
  created_at timestamptz not null default now()
);

create unique index if not exists users_email_lower_idx on users (lower(email));

create table if not exists sessions (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists sessions_user_id_idx on sessions (user_id);
create index if not exists sessions_expires_at_idx on sessions (expires_at);

create table if not exists firms (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create unique index if not exists firms_user_name_lower_idx on firms (user_id, lower(name));
create index if not exists firms_user_id_idx on firms (user_id);

create table if not exists entries (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  firm_id text not null references firms(id) on delete cascade,
  kind text not null check (kind in ('expense', 'withdrawal')),
  category text,
  amount_cents integer not null check (amount_cents > 0),
  occurred_on date not null,
  note text,
  is_lump_sum boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists entries_user_date_idx on entries (user_id, occurred_on);
create index if not exists entries_firm_id_idx on entries (firm_id);
create index if not exists entries_user_firm_idx on entries (user_id, firm_id);
