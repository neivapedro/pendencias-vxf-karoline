# Gestão - Pendências

App de acompanhamento de projetos e pendências das contas de Instagram da agência.
Funciona no iPhone, no Android e no computador (PWA: abre pelo link e vira ícone na tela inicial).

- Especificação completa: [`docs/ESPECIFICACAO.md`](docs/ESPECIFICACAO.md)
- Custo: zero (GitHub Pages + projeto Supabase gratuito já existente)

## Como está organizado

| Pasta / arquivo | O que é |
|---|---|
| `index.html`, `css/`, `js/` | O app |
| `js/config.js` | Onde ficam os dados de conexão com o Supabase |
| `vendor/` | Bibliotecas (Supabase e gerador de PDF), sem depender de internet externa |
| `sw.js`, `manifest.webmanifest`, `icons/` | Instalação como app e notificações |
| `supabase/migrations/` | Banco de dados, permissões, Log imutável e avisos diários |
| `supabase/primeiro_acesso.sql` | Libera a Karoline como administradora |
| `supabase/functions/gp-enviar-push/` | Envio das notificações para o celular |
| `.github/workflows/atualizar-supabase.yml` | Aplica o banco e publica a função sozinho |

## Modo demonstração

Com `ONLINE: false` em `js/config.js` (ou abrindo o link com `?demo`), o app abre em **modo demonstração**:
sem login, com dados de exemplo (Bookworm e Banzai) salvos só no aparelho. Em **Ajustes › Entrar como** dá para testar como cada pessoa.

Para rodar no computador: `python3 -m http.server 8000` nesta pasta e abrir `http://localhost:8000`.

## Supabase

Usa o **mesmo projeto** do Diário de Carga, app-dieta e app-nenem (`dqxpiyjdwwrcwkcuuyys`), seguindo o mesmo padrão:

- Tabelas e funções com prefixo `gp_`, protegidas por RLS. Quem não foi liberado pela Karoline não vê nada deste app.
- O cadastro nunca é bloqueado (para não atrapalhar os outros apps). Quem já tem conta no projeto entra com a mesma senha.
- Notificações reutilizam as chaves VAPID e o `CRON_SECRET` já configurados para o app-dieta, além dos segredos do Vault `app_dieta_projeto_url` e `app_dieta_cron_secret`.
- O workflow **Atualizar Supabase** aplica `supabase/migrations/` e publica a função `gp-enviar-push` sozinho. Ele precisa do segredo `SUPABASE_ACCESS_TOKEN` neste repositório.
- O "manter acordado" do app-dieta já mantém o projeto ativo.

### Ligar o app (uma vez)

1. Repositório › **Settings › Secrets and variables › Actions** › *New repository secret*: `SUPABASE_ACCESS_TOKEN` (o mesmo token do app-dieta, ou um novo em supabase.com/dashboard/account/tokens).
2. **Actions › Atualizar Supabase › Run workflow**. Isso cria as tabelas e publica a função.
3. **SQL Editor** do Supabase: rode `supabase/primeiro_acesso.sql` com o e-mail da Karoline.
4. **Authentication › URL Configuration › Redirect URLs**: adicione `https://neivapedro.github.io/pendencias-vxf-karoline/`.
5. Em `js/config.js`, troque `ONLINE: false` para `ONLINE: true`.

### GitHub Pages (o link do app)

**Settings › Pages** › *Deploy from a branch* › escolha a branch do app e a pasta `/ (root)`.
Endereço: `https://neivapedro.github.io/pendencias-vxf-karoline/`

### Instalar no celular

- **iPhone (Safari):** abrir o link › Compartilhar › *Adicionar à Tela de Início*. Notificações: iOS 16.4+ e app aberto pela Tela de Início.
- **Android (Chrome):** abrir o link › menu › *Instalar app*.

### Equipe

A Karoline entra em **Ajustes › Pessoas e acessos**, libera nome e e-mail de cada pessoa e manda o link.
A pessoa toca em **Primeiro acesso**, digita o e-mail e cria a própria senha.
Os avisos diários (véspera, dia e atraso de prazo; aguardando cliente) chegam às 8h de Brasília.
