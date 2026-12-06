// Dados de exemplo do modo demonstração (baseados nos acompanhamentos de WhatsApp).
import { uid, today, addDays, currentYM, ymAdd } from './util.js';
import { DEFAULT_TEMPLATE, buildMonthItems } from './model.js';

export function seedDemo() {
  const t = today();
  const ym = currentYM();
  const prev = ymAdd(ym, -1);
  const iso = (dateStr, h = 10) => new Date(`${dateStr}T${String(h).padStart(2, '0')}:00:00`).toISOString();
  const monthStart = `${ym}-01`;
  const prevStart = `${prev}-01`;

  const P = {
    karol: { id: uid(), name: 'Karoline', email: 'karoline@exemplo.com', initials: 'K', color: '#C8864B', is_admin: true, active: true, prefs: {} },
    victor: { id: uid(), name: 'Victor', email: 'victor@exemplo.com', initials: 'V', color: '#6366F1', is_admin: false, active: true, prefs: {} },
    s1: { id: uid(), name: 'Social Media 1', email: 'social1@exemplo.com', initials: 'S1', color: '#10B981', is_admin: false, active: true, prefs: {} },
    s2: { id: uid(), name: 'Social Media 2', email: 'social2@exemplo.com', initials: 'S2', color: '#E11D48', is_admin: false, active: true, prefs: {} },
  };
  const profiles = Object.values(P).map(p => ({ ...p, created_at: iso(prevStart) }));

  const clients = [
    { id: uid(), name: 'Bookworm', color: '#A855F7', hidden_sections: [12], archived: false, created_at: iso(prevStart) },
    { id: uid(), name: 'Banzai', color: '#14B8A6', hidden_sections: [], archived: false, created_at: iso(prevStart) },
  ];
  const [bw, bz] = clients;
  const items = [];

  function month(c, ymX, start, who, fn) {
    const list = buildMonthItems({ client: c, ym: ymX, template: DEFAULT_TEMPLATE, userId: who, carryFrom: [] });
    list.forEach(i => { i.created_at = iso(start, 9); i.updated_at = iso(start, 9); });
    fn && fn(list);
    items.push(...list);
    return list;
  }
  const find = (list, sec, title) => list.find(i => i.section === sec && i.title.startsWith(title));
  const set = (it, patch, by, when) => { Object.assign(it, patch, { updated_by: by, updated_at: when || it.updated_at }); if (patch.status === 'ok') it.completed_at = when || it.updated_at; };
  const add = (c, ymX, sec, data, by, created) => {
    const it = { id: uid(), client_id: c.id, ym: ymX, section: sec, kind: 'conteudo', status: 'nao', position: 100 + items.length, created_by: by, created_at: iso(created, 11), updated_by: by, updated_at: iso(created, 11), ...data };
    if (it.status === 'ok') it.completed_at = it.updated_at;
    items.push(it); return it;
  };

  // ---------- Mês anterior: quase tudo concluído ----------
  for (const c of clients) {
    month(c, prev, prevStart, P.karol.id, (list) => {
      list.forEach((i, k) => { if (i.status) set(i, { status: 'ok' }, k % 2 ? P.s1.id : P.s2.id, iso(addDays(prevStart, 3 + (k % 20)), 15)); });
    });
  }
  // Pendências do mês anterior que passaram para o mês atual
  const carriedBw = add(bw, prev, 16, { title: 'Organizar os novos clubes do mês', status: 'pend', assignee_id: P.s1.id }, P.karol.id, addDays(prevStart, 10));
  const carriedBz = add(bz, prev, 11, { title: 'Condições de parcelamento', status: 'cli', notes: 'Aguardando informações do cliente.', assignee_id: P.s2.id }, P.s2.id, addDays(prevStart, 18));
  carriedBw.carried_to = ym; carriedBz.carried_to = ym;
  for (const old of [carriedBw, carriedBz]) items.push({ ...old, id: uid(), ym, carried_from: prev, carried_to: null, position: 1000 });

  // ---------- Bookworm: mês atual ----------
  month(bw, ym, monthStart, P.karol.id, (L) => {
    ['Planejamento de feed', 'Planejamento de stories', 'Revisão da gerência', 'Aprovação do cliente'].forEach(tt => set(find(L, 1, tt), { status: 'ok' }, P.s1.id, iso(monthStart, 16)));
    set(find(L, 2, 'Captação de'), { status: 'prod', assignee_id: P.s1.id, due_date: addDays(t, 3) }, P.s1.id);
    ['Criação das artes', 'Revisão ortográfica', 'Revisão da gerência', 'Envio ao cliente'].forEach(tt => { set(find(L, 4, tt), { status: 'ok' }, P.s1.id); set(find(L, 5, tt), { status: 'ok' }, P.s1.id); });
    set(find(L, 4, 'Aprovação do cliente'), { status: 'aprov', assignee_id: P.karol.id, due_date: t }, P.s1.id);
    set(find(L, 5, 'Aprovação do cliente'), { status: 'aprov', assignee_id: P.karol.id, due_date: addDays(t, 1) }, P.s1.id);
    const st = L.filter(i => i.section === 10);
    if (st[0]) set(st[0], { status: 'ok' }, P.s1.id);
    if (st[1]) set(st[1], { status: 'prod', assignee_id: P.s1.id }, P.s1.id);
  });
  add(bw, ym, 6, { title: 'Clube Meninas Céticas', post_date: addDays(t, 2), status: 'cli', notes: 'Aguardando foto.', assignee_id: P.s1.id, due_date: addDays(t, -1) }, P.s1.id, addDays(t, -4));
  add(bw, ym, 6, { title: 'Clube Bons Tempos', post_date: addDays(t, 6), status: 'cli', notes: 'Aguardando foto.', assignee_id: P.s1.id, due_date: addDays(t, 4) }, P.s1.id, addDays(t, -3));
  add(bw, ym, 6, { title: 'Alquimia Proibida', post_date: addDays(t, 12), status: 'nao', assignee_id: P.s1.id, due_date: addDays(t, 9) }, P.s1.id, addDays(t, -1));
  add(bw, ym, 7, { title: 'Edição da captação', record_date: addDays(t, -6), post_date: addDays(t, 4), status: 'prod', assignee_id: P.s2.id, due_date: addDays(t, 2) }, P.s2.id, addDays(t, -6));
  add(bw, ym, 16, { title: 'Repaginar os próximos posts do Clube do Livro', status: 'prod', notes: 'Está muito igual a tudo.', assignee_id: P.s1.id, due_date: addDays(t, 5) }, P.karol.id, addDays(t, -5));
  add(bw, ym, 16, { title: 'Dar uma nova cara aos Stories dos Clubes', status: 'pend', notes: 'Explorar formatos mais dinâmicos e criativos, evitando o uso recorrente de tela preta.', assignee_id: P.s1.id, due_date: addDays(t, -2) }, P.karol.id, addDays(t, -5));
  add(bw, ym, 16, { title: 'Agenda fixada do mês mais criativa', status: 'nao', due_date: null, no_due: true }, P.karol.id, addDays(t, -5));

  // ---------- Banzai: mês atual ----------
  month(bz, ym, monthStart, P.karol.id, (L) => {
    set(find(L, 1, 'Planejamento de feed'), { status: 'ok' }, P.s2.id);
    set(find(L, 1, 'Planejamento de stories'), { status: 'ok' }, P.s2.id);
    set(find(L, 1, 'Revisão da gerência'), { status: 'aprov', assignee_id: P.karol.id, due_date: addDays(t, -1) }, P.s2.id);
    set(find(L, 2, 'Captação de'), { status: 'pend', notes: 'Marcar data com o estúdio.', assignee_id: P.s2.id, due_date: addDays(t, 1) }, P.s2.id);
    set(find(L, 3, 'Roteiros de Reels'), { status: 'prod', assignee_id: P.s2.id }, P.s2.id);
    set(find(L, 3, 'Roteiros de tráfego'), { status: 'pend', assignee_id: P.s2.id }, P.s2.id);
    ['Criação das artes', 'Revisão ortográfica', 'Revisão da gerência', 'Envio ao cliente'].forEach(tt => set(find(L, 4, tt), { status: 'ok' }, P.s2.id));
    set(find(L, 4, 'Aprovação do cliente'), { status: 'aprov' }, P.s2.id);
    set(find(L, 5, 'Criação das artes'), { status: 'prod', assignee_id: P.s2.id, due_date: addDays(t, 2) }, P.s2.id);
    const st = L.filter(i => i.section === 10);
    if (st[0]) set(st[0], { status: 'pend', assignee_id: P.s2.id }, P.s2.id);
    set(find(L, 12, 'Anúncios ativos'), { value: '3' }, P.karol.id);
    set(find(L, 12, 'Criativos pendentes'), { status: 'pend', notes: 'Laser Day + definir os outros criativos do mês conforme a reunião.', assignee_id: P.s2.id, due_date: addDays(t, -3) }, P.s2.id);
    set(find(L, 12, 'Roteiros de anúncios'), { status: 'pend' }, P.s2.id);
    set(find(L, 15, 'Próxima reunião'), { value: addDays(t, 6) }, P.karol.id);
  });
  add(bz, ym, 3, { kind: 'etapa', title: 'Base para depoimento de cliente', status: 'aprov', notes: 'Em aprovação da gerência.', assignee_id: P.karol.id }, P.s2.id, addDays(t, -6));
  add(bz, ym, 3, { kind: 'etapa', title: 'Tatuadores: conte sua história', status: 'pend', assignee_id: P.s2.id, due_date: addDays(t, 3) }, P.s2.id, addDays(t, -6));
  add(bz, ym, 6, { title: 'Reels aromaterapia', record_date: addDays(t, 1), post_date: addDays(t, 4), status: 'nao', assignee_id: P.s2.id, due_date: addDays(t, 1) }, P.s2.id, addDays(t, -4));
  add(bz, ym, 6, { title: 'Reels de fim de ano', record_date: addDays(t, 8), post_date: addDays(t, 14), status: 'nao', assignee_id: P.s2.id, due_date: addDays(t, 8) }, P.s2.id, addDays(t, -4));
  add(bz, ym, 11, { title: 'Desfile', status: 'prod', assignee_id: P.s2.id, due_date: addDays(t, 4) }, P.s2.id, addDays(t, -5));
  const coolGirl = add(bz, ym, 11, { title: 'Cool Girl', status: 'cli', notes: 'Aguardando material do cliente (fotos de piercings da Bianca).', assignee_id: P.s2.id, due_date: addDays(t, 2) }, P.s2.id, addDays(t, -5));
  add(bz, ym, 11, { title: 'Felicidade e autoestima na decisão de fazer tattoo ou piercing', status: 'nao', no_due: true }, P.s2.id, addDays(t, -5));
  add(bz, ym, 16, { title: 'Material da Bianca com exemplos de tatuagens (vídeo Laser Day)', status: 'cli', assignee_id: P.s2.id, due_date: addDays(t, -1) }, P.s2.id, addDays(t, -7));

  // ---------- Comentários, log e notificações ----------
  const comments = [
    { id: uid(), item_id: coolGirl.id, client_id: bz.id, author_id: P.s2.id, body: '@Karoline cobrei a Bianca, ela disse que manda as fotos até amanhã.', created_at: iso(addDays(t, -1), 14) },
    { id: uid(), item_id: coolGirl.id, client_id: bz.id, author_id: P.victor.id, body: 'Se não chegar até amanhã, vamos usar o banco de imagens.', created_at: iso(addDays(t, -1), 17) },
  ];
  const L = (user, c, it, action, field, o, n, when) => ({ id: uid(), at: when, user_id: user, client_id: c.id, item_id: it?.id || null, ym: it?.ym || ym, section: it?.section || null, item_title: it?.title || null, action, field, old_value: o, new_value: n });
  const logs = [
    L(P.karol.id, bw, null, 'iniciou o mês', null, null, '1 pendência(s) vieram do mês anterior', iso(monthStart, 9)),
    L(P.karol.id, bz, null, 'iniciou o mês', null, null, '1 pendência(s) vieram do mês anterior', iso(monthStart, 9)),
    L(P.s2.id, bz, coolGirl, 'criou', null, null, '🟡 Em produção', iso(addDays(t, -5), 11)),
    L(P.s2.id, bz, coolGirl, 'alterou', 'Status', '🟡 Em produção', '🔵 Aguardando cliente', iso(addDays(t, -3), 10)),
    L(P.s2.id, bz, coolGirl, 'comentou', null, null, comments[0].body, comments[0].created_at),
    L(P.victor.id, bz, coolGirl, 'comentou', null, null, comments[1].body, comments[1].created_at),
  ];
  const notifications = [
    { id: uid(), user_id: P.karol.id, actor_id: P.s2.id, kind: 'mention', title: 'Social mencionou você', body: `Banzai · "Cool Girl": ${comments[0].body}`, item_id: coolGirl.id, client_id: bz.id, read: false, created_at: comments[0].created_at },
  ];

  // Quem vê cada cliente (administradores veem todos)
  const link = (p, c) => ({ id: uid(), client_id: c.id, email: p.email, created_at: iso(prevStart) });
  const client_members = [link(P.victor, bw), link(P.victor, bz), link(P.s1, bw), link(P.s2, bz)];
  return { profiles, clients, items, comments, logs, notifications, allowed_emails: [], settings: [], client_members };
}
