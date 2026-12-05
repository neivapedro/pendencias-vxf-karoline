// Configuração do app Gestão - Pendências.
// Usa o mesmo projeto Supabase do Diário de Carga, app-dieta e app-nenem
// (tabelas com prefixo gp_). Estes valores são públicos por natureza: a chave
// publicável e a chave VAPID pública podem ficar no código. Os dados são
// protegidos pelas regras (RLS) de cada tabela.
//
// ONLINE = false → MODO DEMONSTRAÇÃO: sem login, dados de exemplo só neste aparelho.
// ONLINE = true  → login por e-mail e dados sincronizados entre todos.
// Também dá para forçar a demonstração abrindo o link com ?demo
export const CONFIG = {
  ONLINE: false,
  SUPABASE_URL: 'https://dqxpiyjdwwrcwkcuuyys.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_C3h222kH6rRIV1K7p2TNIA_TWNTU3h3',
  VAPID_PUBLIC_KEY: 'BP0ONir-WP30mDUG7_gsYN_EAw0J-p_WSyBVZ4l51bBukAqn-_rGmlvoke_ruLmNX350OsXPn7l4cuEhpB1K2Qk',
  APP_NAME: 'Gestão - Pendências',
};

export const DEMO = !CONFIG.ONLINE || new URLSearchParams(location.search).has('demo');
