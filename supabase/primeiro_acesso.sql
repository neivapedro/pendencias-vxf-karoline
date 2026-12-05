-- Rode uma vez no SQL Editor (troque o e-mail).
-- Libera a Karoline como administradora do Gestão - Pendências.
insert into public.gp_allowed_emails (email, name, initials, color, is_admin)
values (lower('EMAIL-DA-KAROLINE@exemplo.com'), 'Karoline', 'K', '#C8864B', true)
on conflict (email) do update set is_admin = true;
