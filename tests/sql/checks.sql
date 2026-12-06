-- Conferências do banco (qualquer falha interrompe com erro).
\set ON_ERROR_STOP 1
grant usage on schema public, auth to authenticated;
grant all on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- Pessoas: A = administradora, S = social media vinculada só ao cliente C1
insert into public.gp_allowed_emails (email, name, initials, is_admin) values ('a@x.com', 'Admin', 'A', true), ('s@x.com', 'Social Um', 'S', false);
insert into auth.users values ('00000000-0000-0000-0000-00000000000a', 'a@x.com'), ('00000000-0000-0000-0000-00000000000b', 's@x.com');
-- cadastro de quem NÃO foi liberado nunca é bloqueado (projeto compartilhado)
insert into auth.users values ('00000000-0000-0000-0000-00000000000c', 'z@x.com');
do $$ begin assert (select count(*) from public.gp_profiles) = 2, 'perfis criados só para liberados'; end $$;

insert into public.gp_clients (id, name) values ('00000000-0000-0000-0000-0000000000c1', 'Cliente Um'), ('00000000-0000-0000-0000-0000000000c2', 'Cliente Dois');
insert into public.gp_client_members (client_id, email) values ('00000000-0000-0000-0000-0000000000c1', 's@x.com');

-- itens: C1 tem dezembro (1 atrasado da S, 1 vencendo na semana da S, 1 concluído); C2 tem novembro
insert into public.gp_items (id, client_id, ym, section, kind, title, status, due_date, assignee_id, created_at) values
 ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000c1', '2026-12', 16, 'etapa', 'Atrasado', 'pend', (now() at time zone 'America/Sao_Paulo')::date - 2, '00000000-0000-0000-0000-00000000000b', now() - interval '5 days'),
 ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000c1', '2026-12', 16, 'etapa', 'Vence hoje', 'prod', (now() at time zone 'America/Sao_Paulo')::date, '00000000-0000-0000-0000-00000000000b', now()),
 ('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000c1', '2026-12', 16, 'etapa', 'Feito', 'ok', null, null, now()),
 ('00000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-0000000000c2', '2026-11', 16, 'etapa', 'Outro cliente', 'pend', (now() at time zone 'America/Sao_Paulo')::date - 1, null, now());

-- coluna nova
do $$ begin assert (select focus from public.gp_items where id = '00000000-0000-0000-0000-0000000000f1') = false, 'focus nasce falso'; end $$;

-- ---------- Social media ----------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  assert (select count(*) from public.gp_months()) = 1, 'S vê só os meses do cliente vinculado';
  assert (select total from public.gp_months()) = 3, 'contagem do mês';
  assert (select done from public.gp_months()) = 1, 'concluídos do mês';
  assert (select count(*) from public.gp_items) = 3, 'S não vê itens do outro cliente';
end $$;

-- gravação repetida (fila offline reenviando o mesmo registro): o banco recusa a cópia pela chave
-- (o app trata "já existe" como enviado com sucesso, então nada duplica)
insert into public.gp_items (id, client_id, ym, section, kind, title, status) values ('00000000-0000-0000-0000-0000000000f9', '00000000-0000-0000-0000-0000000000c1', '2026-12', 16, 'etapa', 'Offline', 'pend');
insert into public.gp_logs (id, user_id, action) values ('00000000-0000-0000-0000-0000000001a1', auth.uid(), 'alterou');
insert into public.gp_comments (id, item_id, client_id, author_id, body) values ('00000000-0000-0000-0000-0000000002a1', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000c1', auth.uid(), 'oi');
insert into public.gp_notifications (id, user_id, kind, title, client_id) values ('00000000-0000-0000-0000-0000000003a1', '00000000-0000-0000-0000-00000000000a', 'mention', 't', '00000000-0000-0000-0000-0000000000c1');
do $$ begin
  begin
    insert into public.gp_logs (id, user_id, action) values ('00000000-0000-0000-0000-0000000001a1', auth.uid(), 'alterou');
    raise exception 'log repetido entrou';
  exception when unique_violation then null;
  end;
  begin
    insert into public.gp_items (id, client_id, ym, section, kind, title, status) values ('00000000-0000-0000-0000-0000000000f9', '00000000-0000-0000-0000-0000000000c1', '2026-12', 16, 'etapa', 'Offline', 'pend');
    raise exception 'item repetido entrou';
  exception when unique_violation then null;
  end;
end $$;

-- S não grava no cliente que não vê
do $$ begin
  begin
    insert into public.gp_items (client_id, ym, section, kind, title) values ('00000000-0000-0000-0000-0000000000c2', '2026-12', 16, 'etapa', 'x');
    raise exception 'S gravou em cliente sem vínculo';
  exception when insufficient_privilege then null;
  end;
end $$;

-- atualização condicional (aviso de edição simultânea): só grava se ninguém mexeu antes
do $$ declare n int; begin
  update public.gp_items set focus = true, updated_at = now() where id = '00000000-0000-0000-0000-0000000000f1' and updated_at = '2000-01-01T00:00:00Z';
  get diagnostics n = row_count; assert n = 0, 'condicional com data antiga não grava';
end $$;
-- S marca foco
update public.gp_items set focus = true where id = '00000000-0000-0000-0000-0000000000f1';
reset role;

do $$ begin
  assert (select count(*) from public.gp_items where id = '00000000-0000-0000-0000-0000000000f9') = 1, 'sem duplicar';
  assert (select count(*) from public.gp_logs where id = '00000000-0000-0000-0000-0000000001a1') = 1, 'log sem duplicar';
  assert (select focus from public.gp_items where id = '00000000-0000-0000-0000-0000000000f1'), 'foco salvo';
end $$;

-- ---------- Administradora ----------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin assert (select count(*) from public.gp_months()) = 2, 'admin vê os meses de todos'; end $$;
reset role;

-- ---------- Resumo semanal ----------
delete from public.gp_notifications;
select public.gp_weekly_digest();
select public.gp_weekly_digest(); -- de novo no mesmo dia: não repete
do $$ declare b text; begin
  assert (select count(*) from public.gp_notifications where kind = 'weekly') = 2, 'um resumo por pessoa';
  select body into b from public.gp_notifications where kind = 'weekly' and user_id = '00000000-0000-0000-0000-00000000000b';
  assert b like 'Com você: 1 atrasada e 1 vencendo até domingo.%', 'resumo da S: ' || b;
  assert b not like '%Por cliente%', 'S não recebe o resumo por cliente';
  select body into b from public.gp_notifications where kind = 'weekly' and user_id = '00000000-0000-0000-0000-00000000000a';
  assert b like '%Cliente Um: 1 atrasada, 1 na semana%' and b like '%Cliente Dois: 1 atrasada, 0 na semana%', 'resumo da admin: ' || b;
end $$;
-- quem desligou o resumo não recebe
delete from public.gp_notifications;
update public.gp_profiles set prefs = '{"weekly": false}' where id = '00000000-0000-0000-0000-00000000000b';
select public.gp_weekly_digest();
do $$ begin assert (select count(*) from public.gp_notifications where user_id = '00000000-0000-0000-0000-00000000000b') = 0, 'preferência respeitada'; end $$;

do $$ begin assert exists (select 1 from cron.job where jobname = 'gp-resumo-semanal'), 'agendamento do resumo'; end $$;
\echo 'checks ok'
