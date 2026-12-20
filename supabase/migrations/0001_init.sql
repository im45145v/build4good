create table public.users (
  id uuid primary key references auth.users on delete cascade,
  email text,
  name text,
  github_username text,
  avatar_url text,
  created_at timestamptz default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.users (id, email, name, github_username, avatar_url)
  values (
    new.id,
    new.email,
    new.raw_user_meta_data->>'name',
    new.raw_user_meta_data->>'github_username',
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do update
    set email = excluded.email,
        name = excluded.name,
        github_username = excluded.github_username,
        avatar_url = excluded.avatar_url;
  return new;
end;
$$;

create trigger handle_new_user
  after insert on auth.users
  for each row execute function public.handle_new_user();
