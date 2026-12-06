-- =====================================================================
-- Gestão - Pendências — melhorias de dezembro/2026
-- A partir daqui, cada mudança no banco ganha um arquivo NOVO nesta pasta.
-- O GitHub Actions aplica cada arquivo uma única vez (anota em gp_migracoes).
-- Mesmo assim, tudo continua idempotente: pode rodar de novo sem problema.
-- =====================================================================

-- ---------- Foco da semana (estrela que leva o item para o topo do "Hoje") ----------
alter table public.gp_items add column if not exists focus boolean not null default false;

-- ---------- Índices para carregar só o necessário ----------
create index if not exists gp_items_ym on public.gp_items (ym);
create index if not exists gp_items_abertos on public.gp_items (client_id, ym) where deleted_at is null and carried_to is null;
create index if not exists gp_logs_cliente_mes on public.gp_logs (client_id, ym);
create index if not exists gp_logs_item on public.gp_logs (item_id);
create index if not exists gp_comments_item on public.gp_comments (item_id);

-- ---------- Lista de meses de cada cliente (sem baixar os itens) ----------
-- Roda com a permissão de quem chama: cada pessoa só vê os meses dos clientes vinculados a ela.
create or replace function public.gp_months()
returns table (client_id uuid, ym text, total int, done int, open_n int)
language sql stable set search_path = public as $$
  select i.client_id, i.ym,
         count(*) filter (where i.status is not null and i.kind <> 'info' and i.carried_to is null)::int,
         count(*) filter (where i.status = 'ok' and i.kind <> 'info' and i.carried_to is null)::int,
         count(*) filter (where i.status is not null and i.status <> 'ok' and i.kind <> 'info' and i.carried_to is null)::int
  from public.gp_items i
  where i.deleted_at is null
  group by i.client_id, i.ym;
$$;
grant execute on function public.gp_months() to authenticated;

-- ---------- Resumo semanal (toda segunda às 8h de Brasília) ----------
-- Cada pessoa: quantas pendências dela estão atrasadas e quantas vencem até domingo.
-- Administradores: o mesmo, por cliente.
create or replace function public.gp_weekly_digest()
returns void language plpgsql security definer set search_path = public as $$
declare
  p record;
  d date := (now() at time zone 'America/Sao_Paulo')::date;
  fim date;
  n_late int; n_week int;
  linhas text;
  corpo text;
begin
  fim := d + (7 - extract(isodow from d)::int);
  for p in select * from gp_profiles where active and coalesce(prefs->>'weekly', 'true') <> 'false' loop
    -- um resumo por pessoa por dia, no máximo
    if exists (select 1 from gp_notifications where user_id = p.id and kind = 'weekly'
               and (created_at at time zone 'America/Sao_Paulo')::date = d) then
      continue;
    end if;

    select count(*) filter (where i.due_date < d), count(*) filter (where i.due_date between d and fim)
      into n_late, n_week
      from gp_items i join gp_clients c on c.id = i.client_id
     where i.assignee_id = p.id and i.deleted_at is null and i.carried_to is null
       and i.status is not null and i.status <> 'ok' and i.kind <> 'info' and not c.archived
       and public.gp_user_sees(p.id, i.client_id);

    corpo := case
      when n_late + n_week = 0 then 'Nada atrasado nem vencendo esta semana com você.'
      else 'Com você: ' || n_late || ' atrasada' || case when n_late = 1 then '' else 's' end
           || ' e ' || n_week || ' vencendo até domingo.'
    end;

    linhas := null;
    if p.is_admin then
      select string_agg(x.name || ': ' || x.late || ' atrasada' || case when x.late = 1 then '' else 's' end
                        || ', ' || x.week || ' na semana', ' · ' order by x.late desc, x.name)
        into linhas
        from (
          select c.name,
                 count(*) filter (where i.due_date < d) as late,
                 count(*) filter (where i.due_date between d and fim) as week
            from gp_items i join gp_clients c on c.id = i.client_id
           where i.deleted_at is null and i.carried_to is null and i.status is not null and i.status <> 'ok'
             and i.kind <> 'info' and not c.archived
           group by c.name
        ) x
       where x.late + x.week > 0;
    end if;

    if n_late + n_week = 0 and linhas is null then
      continue; -- nada para contar: não manda aviso vazio
    end if;
    if linhas is not null then
      corpo := corpo || ' Por cliente — ' || linhas;
    end if;

    insert into gp_notifications (user_id, kind, title, body)
    values (p.id, 'weekly', 'Resumo da semana', corpo);
  end loop;
end $$;

select cron.unschedule('gp-resumo-semanal') where exists (select 1 from cron.job where jobname = 'gp-resumo-semanal');
select cron.schedule('gp-resumo-semanal', '7 11 * * 1', $$select public.gp_weekly_digest()$$);

-- Faz a API do Supabase reler a estrutura das tabelas
notify pgrst, 'reload schema';
