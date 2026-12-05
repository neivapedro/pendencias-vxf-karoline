// Configuração do app Gestão - Pendências.
// Enquanto SUPABASE_URL estiver vazio, o app roda em MODO DEMONSTRAÇÃO:
// os dados ficam só neste aparelho e não há login.
// Depois de criar o projeto no Supabase, preencha os três campos abaixo
// (a "anon key" e a chave pública VAPID podem ficar públicas; nunca coloque
// aqui a service_role key nem a chave privada VAPID).
export const CONFIG = {
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',
  VAPID_PUBLIC_KEY: '',
  APP_NAME: 'Gestão - Pendências',
};

export const DEMO = !CONFIG.SUPABASE_URL;
