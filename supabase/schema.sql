-- =====================================================================
-- Gestão - Pendências — banco de dados (Supabase)
-- Rode este arquivo inteiro no SQL Editor do Supabase, uma única vez.
-- Depois rode o bloco "PRIMEIRO ACESSO" no final com o e-mail da Karoline.
-- =====================================================================

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- ---------- Tabelas ----------
create table if not exists public.allowed_emails (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  name text not null,
  initials text,
  color text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text,
  name text not null,
  initials text,
  color text,
  is_admin boolean not null default false,
  active boolean not null default true,
  prefs jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  color text,
  hidden_sections jsonb not null default '[]'::jsonb,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients on delete cascade,
  ym text not null,
  section int not null,
  kind text not null,
  title text not null,
  status text,
  input_type text,
  value text,
  due_date date,
  no_due boolean not null default false,
  record_date date,
  post_date date,
  period_start date,
  period_end date,
  assignee_id uuid references public.profiles(id) on delete set null,
  notes text,
  link text,
  position double precision not null default 0,
  carried_from text,
  carried_to text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_by uuid,
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  status_since timestamptz,
  deleted_at timestamptz,
  deleted_by uuid
);
create index if not exists items_client_ym on public.items (client_id, ym);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items on delete cascade,
  client_id uuid,
  author_id uuid not null,
  body text not null,
  created_at timestamptz not null default now()
);

-- Log: sem chave estrangeira para sobreviver à exclusão definitiva do item
create table if not exists public.logs (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  user_id uuid not null,
  client_id uuid,
  item_id uuid,
  ym text,
  section int,
  item_title text,
  action text not null,
  field text,
  old_value text,
  new_value text
);
create index if not exists logs_at on public.logs (at desc);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  actor_id uuid,
  kind text not null,
  title text not null,
  body text,
  item_id uuid,
  client_id uuid,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user on public.notifications (user_id, created_at desc);

create table if not exists public.settings (
  key text primary key,
  value jsonb
);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

-- Configurações privadas (endereço e segredo do envio de push). Ninguém do app lê.
create table if not exists public.private_config (
  key text primary key,
  value text
);

-- ---------- Funções de permissão ----------
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and active);
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and active and is_admin);
$$;

-- ---------- Cadastro: só entra quem a Karoline liberou ----------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare a public.allowed_emails;
begin
  select * into a from public.allowed_emails where lower(email) = lower(new.email);
  if not found then
    raise exception 'E-mail não liberado';
  end if;
  insert into public.profiles (id, email, name, initials, color, is_admin)
  values (new.id, lower(new.email), a.name, coalesce(a.initials, upper(left(a.name, 1))), coalesce(a.color, '#C8864B'), a.is_admin)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Só a administradora muda papel, acesso ou e-mail de alguém
create or replace function public.guard_profiles() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() and (new.is_admin is distinct from old.is_admin or new.active is distinct from old.active or new.email is distinct from old.email) then
    raise exception 'Sem permissão';
  end if;
  return new;
end $$;
drop trigger if exists guard_profiles on public.profiles;
create trigger guard_profiles before update on public.profiles for each row execute function public.guard_profiles();

-- Só a administradora exclui (lixeira)
create or replace function public.guard_items() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() and (new.deleted_at is distinct from old.deleted_at) then
    raise exception 'Só a administradora pode excluir';
  end if;
  return new;
end $$;
drop trigger if exists guard_items on public.items;
create trigger guard_items before update on public.items for each row execute function public.guard_items();

-- ---------- Segurança por linha (RLS) ----------
alter table public.allowed_emails enable row level security;
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.items enable row level security;
alter table public.comments enable row level security;
alter table public.logs enable row level security;
alter table public.notifications enable row level security;
alter table public.settings enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.private_config enable row level security;

drop policy if exists p_allowed on public.allowed_emails;
create policy p_allowed on public.allowed_emails for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists p_profiles_sel on public.profiles;
create policy p_profiles_sel on public.profiles for select using (public.is_member() or id = auth.uid());
drop policy if exists p_profiles_upd on public.profiles;
create policy p_profiles_upd on public.profiles for update using (id = auth.uid() or public.is_admin());

drop policy if exists p_clients_sel on public.clients;
create policy p_clients_sel on public.clients for select using (public.is_member());
drop policy if exists p_clients_ins on public.clients;
create policy p_clients_ins on public.clients for insert with check (public.is_admin());
drop policy if exists p_clients_upd on public.clients;
create policy p_clients_upd on public.clients for update using (public.is_admin());
drop policy if exists p_clients_del on public.clients;
create policy p_clients_del on public.clients for delete using (public.is_admin());

drop policy if exists p_items_sel on public.items;
create policy p_items_sel on public.items for select using (public.is_member());
drop policy if exists p_items_ins on public.items;
create policy p_items_ins on public.items for insert with check (public.is_member());
drop policy if exists p_items_upd on public.items;
create policy p_items_upd on public.items for update using (public.is_member());
drop policy if exists p_items_del on public.items;
create policy p_items_del on public.items for delete using (public.is_admin());

drop policy if exists p_comments_sel on public.comments;
create policy p_comments_sel on public.comments for select using (public.is_member());
drop policy if exists p_comments_ins on public.comments;
create policy p_comments_ins on public.comments for insert with check (public.is_member() and author_id = auth.uid());
drop policy if exists p_comments_del on public.comments;
create policy p_comments_del on public.comments for delete using (public.is_admin());

-- Log: todos leem, cada um só grava em seu nome, ninguém altera nem apaga
drop policy if exists p_logs_sel on public.logs;
create policy p_logs_sel on public.logs for select using (public.is_member());
drop policy if exists p_logs_ins on public.logs;
create policy p_logs_ins on public.logs for insert with check (public.is_member() and user_id = auth.uid());

drop policy if exists p_notif_sel on public.notifications;
create policy p_notif_sel on public.notifications for select using (user_id = auth.uid());
drop policy if exists p_notif_ins on public.notifications;
create policy p_notif_ins on public.notifications for insert with check (public.is_member());
drop policy if exists p_notif_upd on public.notifications;
create policy p_notif_upd on public.notifications for update using (user_id = auth.uid());

drop policy if exists p_settings_sel on public.settings;
create policy p_settings_sel on public.settings for select using (public.is_member());
drop policy if exists p_settings_ins on public.settings;
create policy p_settings_ins on public.settings for insert with check (public.is_admin());
drop policy if exists p_settings_upd on public.settings;
create policy p_settings_upd on public.settings for update using (public.is_admin());

drop policy if exists p_push on public.push_subscriptions;
create policy p_push on public.push_subscriptions for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- Tempo real ----------
do $$
declare t text;
begin
  foreach t in array array['profiles','clients','items','comments','logs','notifications','settings','allowed_emails'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- ---------- Notificação no celular a cada aviso criado ----------
create or replace function public.push_on_notification() returns trigger
language plpgsql security definer set search_path = public as $$
declare url text; secret text;
begin
  select value into url from public.private_config where key = 'push_function_url';
  select value into secret from public.private_config where key = 'push_secret';
  if url is null or url = '' then return new; end if;
  perform net.http_post(
    url := url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', coalesce(secret, '')),
    body := jsonb_build_object('user_id', new.user_id, 'title', new.title, 'body', new.body, 'item_id', new.item_id)
  );
  return new;
end $$;
drop trigger if exists push_on_notification on public.notifications;
create trigger push_on_notification after insert on public.notifications
  for each row execute function public.push_on_notification();

-- ---------- Avisos diários (prazos e aguardando cliente) ----------
create or replace function public.alert(p_users uuid[], p_kind text, p_title text, p_body text, p_item uuid, p_client uuid)
returns void language plpgsql security definer set search_path = public as $$
declare u uuid; d date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  foreach u in array p_users loop
    if exists (select 1 from profiles where id = u and active and coalesce(prefs->>p_kind, 'true') <> 'false')
       and not exists (select 1 from notifications where user_id = u and item_id = p_item and kind = p_kind and title = p_title
                       and (created_at at time zone 'America/Sao_Paulo')::date = d) then
      insert into notifications (user_id, kind, title, body, item_id, client_id) values (u, p_kind, p_title, p_body, p_item, p_client);
    end if;
  end loop;
end $$;

create or replace function public.daily_alerts() returns void
language plpgsql security definer set search_path = public as $$
declare
  r record;
  d date := (now() at time zone 'America/Sao_Paulo')::date;
  wd int;
  admins uuid[];
  target uuid[];
  age int;
begin
  select coalesce((select (value #>> '{}')::int from settings where key = 'waiting_days'), 2) into wd;
  select coalesce(array_agg(id), '{}') into admins from profiles where is_admin and active;
  for r in
    select i.*, c.name as client_name from items i join clients c on c.id = i.client_id
    where i.deleted_at is null and i.carried_to is null and i.status is not null and i.status <> 'ok' and i.kind <> 'info' and not c.archived
  loop
    target := case when r.assignee_id is not null then array[r.assignee_id] else admins end;
    if r.due_date = d + 1 then
      perform public.alert(target, 'due', r.client_name || ': vence amanhã', '"' || r.title || '"', r.id, r.client_id);
    elsif r.due_date = d then
      perform public.alert(target, 'due', r.client_name || ': vence hoje', '"' || r.title || '"', r.id, r.client_id);
    elsif r.due_date = d - 1 then
      perform public.alert(target || admins, 'due', r.client_name || ': prazo vencido', '"' || r.title || '" venceu ontem', r.id, r.client_id);
    end if;
    age := d - (r.created_at at time zone 'America/Sao_Paulo')::date;
    if r.status = 'cli' and age = wd then
      perform public.alert(target || admins, 'waiting', r.client_name || ': aguardando cliente há ' || age || ' dias', '"' || r.title || '"', r.id, r.client_id);
    end if;
  end loop;
end $$;

-- Todo dia às 8h (horário de Brasília = 11h UTC)
select cron.unschedule('alertas-diarios') where exists (select 1 from cron.job where jobname = 'alertas-diarios');
select cron.schedule('alertas-diarios', '0 11 * * *', $$select public.daily_alerts()$$);

-- Lixeira: apaga de vez itens excluídos há mais de 30 dias (todo dia às 3h de Brasília)
select cron.unschedule('lixeira-30-dias') where exists (select 1 from cron.job where jobname = 'lixeira-30-dias');
select cron.schedule('lixeira-30-dias', '0 6 * * *', $$delete from public.items where deleted_at < now() - interval '30 days'$$);

-- =====================================================================
-- PRIMEIRO ACESSO — troque nome e e-mail e rode este bloco
-- =====================================================================
-- insert into public.allowed_emails (email, name, initials, color, is_admin)
-- values ('email-da-karoline@exemplo.com', 'Karoline', 'K', '#C8864B', true);
