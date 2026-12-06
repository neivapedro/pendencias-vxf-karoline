-- =====================================================================
-- Gestão - Pendências — banco de dados (Supabase)
-- Fica no mesmo projeto do Diário de Carga, app-dieta e app-nenem.
-- Todas as tabelas e funções começam com gp_ para não misturar com os outros apps.
-- Pode ser rodado mais de uma vez sem problema (idempotente).
-- Aplicado sozinho pelo GitHub Actions (.github/workflows/atualizar-supabase.yml)
-- ou à mão: SQL Editor → New query → colar → Run.
-- =====================================================================

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- ---------- Tabelas ----------
create table if not exists public.gp_allowed_emails (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  name text not null,
  initials text,
  color text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.gp_profiles (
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

create table if not exists public.gp_clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  color text,
  hidden_sections jsonb not null default '[]'::jsonb,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.gp_clients add column if not exists logo text;
alter table public.gp_profiles add column if not exists photo text;
alter table public.gp_clients add column if not exists extra_sections jsonb not null default '[]'::jsonb;
alter table public.gp_clients add column if not exists section_order jsonb;

create table if not exists public.gp_items (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.gp_clients on delete cascade,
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
  assignee_id uuid references public.gp_profiles(id) on delete set null,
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
create index if not exists gp_items_client_ym on public.gp_items (client_id, ym);

create table if not exists public.gp_comments (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.gp_items on delete cascade,
  client_id uuid,
  author_id uuid not null,
  body text not null,
  created_at timestamptz not null default now()
);

-- Log: sem chave estrangeira para sobreviver à exclusão definitiva do item
create table if not exists public.gp_logs (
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
create index if not exists gp_logs_at on public.gp_logs (at desc);

create table if not exists public.gp_notifications (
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
create index if not exists gp_notifications_user on public.gp_notifications (user_id, created_at desc);

create table if not exists public.gp_settings (
  key text primary key,
  value jsonb
);

create table if not exists public.gp_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.gp_profiles(id) on delete cascade,
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

-- Quais clientes cada pessoa vê (pelo e-mail, para dar para vincular antes do primeiro acesso).
-- Administradores (Karoline e Pedro) veem todos; os demais só os clientes vinculados aqui.
create table if not exists public.gp_client_members (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.gp_clients on delete cascade,
  email text not null check (email = lower(email)),
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (client_id, email)
);
create index if not exists gp_client_members_email on public.gp_client_members (email);

-- ---------- Funções de permissão ----------
create or replace function public.gp_is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from gp_profiles where id = auth.uid() and active);
$$;

create or replace function public.gp_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from gp_profiles where id = auth.uid() and active and is_admin);
$$;

-- A pessoa u pode ver o cliente c?
create or replace function public.gp_user_sees(u uuid, c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from gp_profiles p
    where p.id = u and p.active
      and (p.is_admin or exists (select 1 from gp_client_members m where m.client_id = c and m.email = lower(p.email)))
  );
$$;
create or replace function public.gp_can_see(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.gp_user_sees(auth.uid(), c);
$$;

-- ---------- Cadastro: só entra quem a Karoline liberou ----------
-- O projeto é compartilhado com outros apps, então o cadastro NUNCA é bloqueado aqui:
-- quem não foi liberado simplesmente não ganha perfil e não vê nada deste app.
create or replace function public.gp_handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare a public.gp_allowed_emails;
begin
  select * into a from public.gp_allowed_emails where lower(email) = lower(new.email);
  if found then
    insert into public.gp_profiles (id, email, name, initials, color, is_admin)
    values (new.id, lower(new.email), a.name, coalesce(a.initials, upper(left(a.name, 1))), coalesce(a.color, '#C8864B'), a.is_admin)
    on conflict (id) do nothing;
  end if;
  return new;
exception when others then
  return new; -- nunca atrapalha o cadastro dos outros apps
end $$;

drop trigger if exists gp_on_auth_user_created on auth.users;
create trigger gp_on_auth_user_created after insert on auth.users
  for each row execute function public.gp_handle_new_user();

-- Quem já tem conta no projeto (outros apps) e foi liberado: cria o perfil ao entrar.
create or replace function public.gp_entrar() returns public.gp_profiles
language plpgsql security definer set search_path = public as $$
declare a public.gp_allowed_emails; p public.gp_profiles; em text;
begin
  select * into p from public.gp_profiles where id = auth.uid();
  if found then return p; end if;
  select lower(email) into em from auth.users where id = auth.uid();
  select * into a from public.gp_allowed_emails where lower(email) = em;
  if not found then return null; end if;
  insert into public.gp_profiles (id, email, name, initials, color, is_admin)
  values (auth.uid(), em, a.name, coalesce(a.initials, upper(left(a.name, 1))), coalesce(a.color, '#C8864B'), a.is_admin)
  returning * into p;
  return p;
end $$;
grant execute on function public.gp_entrar() to authenticated;

-- Só a administradora muda papel, acesso ou e-mail de alguém
create or replace function public.gp_guard_profiles() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() vazio = alteração feita direto no painel do Supabase (SQL), não pelo app
  if auth.uid() is not null and not public.gp_is_admin() and (new.is_admin is distinct from old.is_admin or new.active is distinct from old.active or new.email is distinct from old.email) then
    raise exception 'Sem permissão';
  end if;
  return new;
end $$;
drop trigger if exists gp_guard_profiles on public.gp_profiles;
create trigger gp_guard_profiles before update on public.gp_profiles for each row execute function public.gp_guard_profiles();

-- Só a administradora exclui (lixeira)
create or replace function public.gp_guard_items() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.gp_is_admin() and (new.deleted_at is distinct from old.deleted_at) then
    raise exception 'Só a administradora pode excluir';
  end if;
  return new;
end $$;
drop trigger if exists gp_guard_items on public.gp_items;
create trigger gp_guard_items before update on public.gp_items for each row execute function public.gp_guard_items();

-- ---------- Segurança por linha (RLS) ----------
alter table public.gp_allowed_emails enable row level security;
alter table public.gp_profiles enable row level security;
alter table public.gp_clients enable row level security;
alter table public.gp_items enable row level security;
alter table public.gp_comments enable row level security;
alter table public.gp_logs enable row level security;
alter table public.gp_notifications enable row level security;
alter table public.gp_settings enable row level security;
alter table public.gp_push_subscriptions enable row level security;

drop policy if exists p_allowed on public.gp_allowed_emails;
create policy p_allowed on public.gp_allowed_emails for all using (public.gp_is_admin()) with check (public.gp_is_admin());

drop policy if exists p_profiles_sel on public.gp_profiles;
create policy p_profiles_sel on public.gp_profiles for select using (public.gp_is_member() or id = auth.uid());
drop policy if exists p_profiles_upd on public.gp_profiles;
create policy p_profiles_upd on public.gp_profiles for update using (id = auth.uid() or public.gp_is_admin());

drop policy if exists p_clients_sel on public.gp_clients;
create policy p_clients_sel on public.gp_clients for select using (public.gp_can_see(id));
drop policy if exists p_clients_ins on public.gp_clients;
create policy p_clients_ins on public.gp_clients for insert with check (public.gp_is_admin());
drop policy if exists p_clients_upd on public.gp_clients;
create policy p_clients_upd on public.gp_clients for update using (public.gp_is_admin());
drop policy if exists p_clients_del on public.gp_clients;
create policy p_clients_del on public.gp_clients for delete using (public.gp_is_admin());

drop policy if exists p_items_sel on public.gp_items;
create policy p_items_sel on public.gp_items for select using (public.gp_can_see(client_id));
drop policy if exists p_items_ins on public.gp_items;
create policy p_items_ins on public.gp_items for insert with check (public.gp_can_see(client_id));
drop policy if exists p_items_upd on public.gp_items;
create policy p_items_upd on public.gp_items for update using (public.gp_can_see(client_id)) with check (public.gp_can_see(client_id));
drop policy if exists p_items_del on public.gp_items;
create policy p_items_del on public.gp_items for delete using (public.gp_is_admin());

drop policy if exists p_comments_sel on public.gp_comments;
create policy p_comments_sel on public.gp_comments for select using (exists (select 1 from public.gp_items i where i.id = item_id and public.gp_can_see(i.client_id)));
drop policy if exists p_comments_ins on public.gp_comments;
create policy p_comments_ins on public.gp_comments for insert with check (author_id = auth.uid() and exists (select 1 from public.gp_items i where i.id = item_id and public.gp_can_see(i.client_id)));
drop policy if exists p_comments_del on public.gp_comments;
create policy p_comments_del on public.gp_comments for delete using (public.gp_is_admin());

-- Log: todos leem, cada um só grava em seu nome, ninguém altera nem apaga
drop policy if exists p_logs_sel on public.gp_logs;
create policy p_logs_sel on public.gp_logs for select using (public.gp_is_admin() or (client_id is not null and public.gp_can_see(client_id)));
drop policy if exists p_logs_ins on public.gp_logs;
create policy p_logs_ins on public.gp_logs for insert with check (public.gp_is_member() and user_id = auth.uid() and (client_id is null or public.gp_can_see(client_id)));

drop policy if exists p_notif_sel on public.gp_notifications;
create policy p_notif_sel on public.gp_notifications for select using (user_id = auth.uid() and (client_id is null or public.gp_can_see(client_id)));
drop policy if exists p_notif_ins on public.gp_notifications;
create policy p_notif_ins on public.gp_notifications for insert with check (public.gp_is_member());
drop policy if exists p_notif_upd on public.gp_notifications;
create policy p_notif_upd on public.gp_notifications for update using (user_id = auth.uid());

drop policy if exists p_settings_sel on public.gp_settings;
create policy p_settings_sel on public.gp_settings for select using (public.gp_is_member());
drop policy if exists p_settings_ins on public.gp_settings;
create policy p_settings_ins on public.gp_settings for insert with check (public.gp_is_admin());
drop policy if exists p_settings_upd on public.gp_settings;
create policy p_settings_upd on public.gp_settings for update using (public.gp_is_admin());

drop policy if exists p_push on public.gp_push_subscriptions;
alter table public.gp_client_members enable row level security;
drop policy if exists p_members_sel on public.gp_client_members;
create policy p_members_sel on public.gp_client_members for select using (public.gp_can_see(client_id));
drop policy if exists p_members_ins on public.gp_client_members;
create policy p_members_ins on public.gp_client_members for insert with check (public.gp_is_admin());
drop policy if exists p_members_upd on public.gp_client_members;
create policy p_members_upd on public.gp_client_members for update using (public.gp_is_admin()) with check (public.gp_is_admin());
drop policy if exists p_members_del on public.gp_client_members;
create policy p_members_del on public.gp_client_members for delete using (public.gp_is_admin());

create policy p_push on public.gp_push_subscriptions for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Aviso de um cliente nunca chega para quem não tem vínculo com ele (descartado em silêncio)
create or replace function public.gp_guard_notifications() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.client_id is not null and not public.gp_user_sees(new.user_id, new.client_id) then
    return null;
  end if;
  return new;
end $$;
drop trigger if exists gp_guard_notifications on public.gp_notifications;
create trigger gp_guard_notifications before insert on public.gp_notifications for each row execute function public.gp_guard_notifications();

-- ---------- Tempo real ----------
do $$
declare t text;
begin
  foreach t in array array['gp_profiles','gp_clients','gp_items','gp_comments','gp_logs','gp_notifications','gp_settings','gp_allowed_emails','gp_client_members'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- ---------- Notificação no celular a cada aviso criado ----------
create or replace function public.gp_push_on_notification() returns trigger
language plpgsql security definer set search_path = public as $$
declare url text; secret text;
begin
  -- Mesmos segredos do Vault já usados pelo app-dieta neste projeto
  select decrypted_secret into url from vault.decrypted_secrets where name = 'app_dieta_projeto_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'app_dieta_cron_secret';
  if url is null or url = '' then return new; end if;
  perform net.http_post(
    url := url || '/functions/v1/gp-enviar-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || coalesce(secret, '')),
    body := jsonb_build_object('user_id', new.user_id, 'title', new.title, 'body', new.body, 'item_id', new.item_id)
  );
  return new;
exception when others then
  return new; -- aviso no celular nunca impede o aviso dentro do app
end $$;
drop trigger if exists gp_push_on_notification on public.gp_notifications;
create trigger gp_push_on_notification after insert on public.gp_notifications
  for each row execute function public.gp_push_on_notification();

-- ---------- Avisos diários (prazos e aguardando cliente) ----------
create or replace function public.gp_alert(p_users uuid[], p_kind text, p_title text, p_body text, p_item uuid, p_client uuid)
returns void language plpgsql security definer set search_path = public as $$
declare u uuid; d date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  foreach u in array p_users loop
    if exists (select 1 from gp_profiles where id = u and active and coalesce(prefs->>p_kind, 'true') <> 'false')
       and (p_client is null or public.gp_user_sees(u, p_client))
       and not exists (select 1 from gp_notifications where user_id = u and item_id = p_item and kind = p_kind and title = p_title
                       and (created_at at time zone 'America/Sao_Paulo')::date = d) then
      insert into gp_notifications (user_id, kind, title, body, item_id, client_id) values (u, p_kind, p_title, p_body, p_item, p_client);
    end if;
  end loop;
end $$;

create or replace function public.gp_daily_alerts() returns void
language plpgsql security definer set search_path = public as $$
declare
  r record;
  d date := (now() at time zone 'America/Sao_Paulo')::date;
  wd int;
  admins uuid[];
  target uuid[];
  age int;
begin
  select coalesce((select (value #>> '{}')::int from gp_settings where key = 'waiting_days'), 2) into wd;
  select coalesce(array_agg(id), '{}') into admins from gp_profiles where is_admin and active;
  for r in
    select i.*, c.name as client_name from gp_items i join gp_clients c on c.id = i.client_id
    where i.deleted_at is null and i.carried_to is null and i.status is not null and i.status <> 'ok' and i.kind <> 'info' and not c.archived
  loop
    target := case when r.assignee_id is not null then array[r.assignee_id] else admins end;
    if r.due_date = d + 1 then
      perform public.gp_alert(target, 'due', r.client_name || ': vence amanhã', '"' || r.title || '"', r.id, r.client_id);
    elsif r.due_date = d then
      perform public.gp_alert(target, 'due', r.client_name || ': vence hoje', '"' || r.title || '"', r.id, r.client_id);
    elsif r.due_date = d - 1 then
      perform public.gp_alert(target || admins, 'due', r.client_name || ': prazo vencido', '"' || r.title || '" venceu ontem', r.id, r.client_id);
    end if;
    age := d - (r.created_at at time zone 'America/Sao_Paulo')::date;
    if r.status = 'cli' and age = wd then
      perform public.gp_alert(target || admins, 'waiting', r.client_name || ': aguardando cliente há ' || age || ' dias', '"' || r.title || '"', r.id, r.client_id);
    end if;
  end loop;
end $$;

-- Todo dia às 8h (horário de Brasília = 11h UTC)
select cron.unschedule('gp-alertas-diarios') where exists (select 1 from cron.job where jobname = 'gp-alertas-diarios');
select cron.schedule('gp-alertas-diarios', '0 11 * * *', $$select public.gp_daily_alerts()$$);

-- Lixeira: apaga de vez itens excluídos há mais de 30 dias (todo dia às 3h de Brasília)
select cron.unschedule('gp-lixeira-30-dias') where exists (select 1 from cron.job where jobname = 'gp-lixeira-30-dias');
select cron.schedule('gp-lixeira-30-dias', '0 6 * * *', $$delete from public.gp_items where deleted_at < now() - interval '30 days'$$);

-- =====================================================================
-- PRIMEIRO ACESSO: o e-mail da Karoline é liberado como administradora em
-- supabase/primeiro_acesso.sql (rodado uma vez, à mão).
-- =====================================================================

-- Meses com inicial maiúscula nos títulos já criados (ex.: "Captação de dezembro" → "Captação de Dezembro")
do $$
declare m text;
begin
  foreach m in array array['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'] loop
    update public.gp_items set title = regexp_replace(title, '\m' || m || '\M', initcap(m), 'g') where title ~ ('\m' || m || '\M');
  end loop;
end $$;

-- Itens duplicados (o mesmo mês criado duas vezes ao mesmo tempo): as cópias idênticas que
-- ninguém mexeu vão para a lixeira (dá para restaurar por 30 dias). Itens com histórico ou
-- comentário nunca são removidos. Pode rodar quantas vezes for preciso.
with grupos as (
  select i.id,
         row_number() over (
           partition by i.client_id, i.ym, i.section, i.kind, i.title, coalesce(i.position, -1),
                        coalesce(i.period_start::text, ''), coalesce(i.carried_from, '')
           order by (exists (select 1 from public.gp_logs l where l.item_id = i.id)
                     or exists (select 1 from public.gp_comments c where c.item_id = i.id)) desc,
                    i.created_at, i.id) as n,
         (exists (select 1 from public.gp_logs l where l.item_id = i.id)
          or exists (select 1 from public.gp_comments c where c.item_id = i.id)) as mexido
  from public.gp_items i
  where i.deleted_at is null
)
update public.gp_items i set deleted_at = now()
from grupos g
where g.id = i.id and g.n > 1 and not g.mexido;

-- Faz a API do Supabase reler a estrutura das tabelas (evita "coluna não encontrada" depois de mudanças)
notify pgrst, 'reload schema';
