# Gestão - Pendências

App de acompanhamento de projetos e pendências das contas de Instagram da agência.
Funciona no iPhone, no Android e no computador (PWA: abre pelo link e vira ícone na tela inicial).

- Especificação completa: [`docs/ESPECIFICACAO.md`](docs/ESPECIFICACAO.md)
- Custo: zero (GitHub Pages + Supabase gratuito)

## Como está organizado

| Pasta / arquivo | O que é |
|---|---|
| `index.html`, `css/`, `js/` | O app |
| `js/config.js` | Onde ficam os dados de conexão com o Supabase |
| `vendor/` | Bibliotecas (Supabase e gerador de PDF), sem depender de internet externa |
| `sw.js`, `manifest.webmanifest`, `icons/` | Instalação como app e notificações |
| `supabase/schema.sql` | Banco de dados, permissões, Log imutável e avisos diários |
| `supabase/functions/send-push/` | Envio das notificações para o celular |

## Modo demonstração

Com `js/config.js` vazio, o app abre em **modo demonstração**: sem login, com dados de exemplo
(Bookworm e Banzai) salvos só no aparelho. Em **Ajustes › Entrar como** dá para testar como cada pessoa.

Para rodar no computador: `python3 -m http.server 8000` nesta pasta e abrir `http://localhost:8000`.

## Colocar no ar (passo a passo)

### 1. Supabase (banco, login e tempo real)

1. Crie uma conta gratuita em supabase.com e um projeto novo (região São Paulo).
2. Em **SQL Editor**, cole e rode todo o arquivo `supabase/schema.sql`.
3. No mesmo editor, libere a Karoline como administradora (troque o e-mail):
   ```sql
   insert into public.allowed_emails (email, name, initials, color, is_admin)
   values ('email-da-karoline@exemplo.com', 'Karoline', 'K', '#C8864B', true);
   ```
4. Em **Authentication › URL Configuration**, coloque em *Site URL* e em *Redirect URLs* o endereço do app
   (ex.: `https://neivapedro.github.io/pendencias-vxf-karoline/`).
5. Em **Project Settings › API**, copie a *Project URL* e a *anon public key* para `js/config.js`
   (`SUPABASE_URL` e `SUPABASE_ANON_KEY`). Essas duas podem ficar públicas: quem protege os dados são as regras do banco.
   **Nunca** coloque a `service_role` key no código.

### 2. Notificações no celular

1. Gere as chaves (no computador, com Node instalado): `npx web-push generate-vapid-keys`
2. Coloque a chave **pública** em `js/config.js` (`VAPID_PUBLIC_KEY`).
3. Instale a CLI do Supabase e publique a função:
   ```bash
   supabase login
   supabase link --project-ref SEU_PROJECT_REF
   supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:seu-email PUSH_SECRET=uma-senha-longa-qualquer
   supabase functions deploy send-push --no-verify-jwt
   ```
4. Diga ao banco para onde mandar os avisos (SQL Editor):
   ```sql
   insert into public.private_config (key, value) values
     ('push_function_url', 'https://SEU_PROJECT_REF.supabase.co/functions/v1/send-push'),
     ('push_secret', 'a-mesma-senha-do-PUSH_SECRET');
   ```
5. Cada pessoa ativa em **Ajustes › Avisos no celular**. No iPhone: iOS 16.4+ e app adicionado à Tela de Início.

Os avisos diários (véspera, dia e atraso de prazo; aguardando cliente) rodam às 8h de Brasília.

### 3. GitHub Pages (o link do app)

Em **Settings › Pages** do repositório, escolha *Deploy from a branch*, a branch do app e a pasta `/ (root)`.
O endereço fica `https://neivapedro.github.io/pendencias-vxf-karoline/`.

### 4. Instalar no celular

- **iPhone (Safari):** abrir o link › Compartilhar › *Adicionar à Tela de Início*.
- **Android (Chrome):** abrir o link › menu › *Instalar app*.

### 5. Equipe

A Karoline entra em **Ajustes › Pessoas e acessos**, libera nome e e-mail de cada pessoa e manda o link.
A pessoa toca em **Primeiro acesso**, digita o e-mail e cria a própria senha.

## Observação sobre o plano gratuito do Supabase

O projeto gratuito é pausado após 7 dias sem nenhum acesso. Com uso diário isso não acontece;
se acontecer, basta reativar no painel do Supabase.
