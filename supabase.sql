create table kv (path text primary key, ver text not null, body text not null);
alter table kv enable row level security;
