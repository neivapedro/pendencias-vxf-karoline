# Gestão - Pendências — Especificação do App de Acompanhamento de Projetos

App de gestão de pendências da agência (contas de Instagram), substituindo o controle feito hoje por WhatsApp.

## 1. Pessoas e permissões

| Pessoa | Papel no dia a dia | No app |
|---|---|---|
| Karoline | Gerente: revisa e confere | Tudo + excluir, cadastrar pessoas/clientes, editar o modelo das 16 seções, configurações |
| Victor | Dono: acompanha status e comenta | Ver, criar, editar, comentar |
| Sociais | Alimentam as contas | Ver, criar, editar, comentar |

- O app **não mostra hierarquia** (sem cargos/selos). Só os botões de excluir e de configurações aparecem apenas para a administradora.
- Toda ação mostra a **bolinha com a inicial** de quem fez. Tocar mostra nome completo, ação, data e hora.
- Cadastro: a Karoline libera nome + e-mail no app. A pessoa abre o link, digita o e-mail e cria a própria senha no primeiro acesso (e-mail não liberado não entra). Há "esqueci minha senha" e remoção de acesso.

## 2. Estrutura

**Cliente → Mês → 16 seções → itens**

| # | Seção | Tipo de item |
|---|---|---|
| 01 | Planejamento | Etapas fixas |
| 02 | Captação de conteúdo | Etapas + campo de data |
| 03 | Roteiros | Etapas |
| 04 | Canva — Feed | Etapas (criação → revisão ortográfica → revisão da gerência → envio → aprovação → ajustes) |
| 05 | Canva — Stories | Etapas (idem) |
| 06 | Feed — conteúdos a gravar | Lista: data de gravação, data de postagem, tema, status |
| 07 | Feed — vídeos em edição | Lista |
| 08 | Feed — vídeos em aprovação | Etapas |
| 09 | Feed — postagens | Etapas |
| 10 | Stories | Períodos semanais gerados automaticamente |
| 11 | Demandas extras para incluir | Lista |
| 12 | Tráfego pago | Campo (anúncios ativos) + etapas |
| 13 | Pendências com o cliente | Automática (tudo que está 🔵) + itens próprios |
| 14 | Relatório de métricas | Etapas |
| 15 | Reuniões e alinhamentos | Campos de data/texto |
| 16 | Outras pendências | Lista |

- As seções 06 a 09 ficam separadas.
- Por cliente, é possível ocultar seções e incluir itens extras.
- Prazo pedido ao criar, com opção "sem prazo".
- Cada item mostra "aberto há X dias" (desde a inclusão no sistema).

## 3. Status

🟢 Concluído · 🟡 Em produção · 🟠 Aguardando aprovação · 🔴 Pendente · 🔵 Aguardando cliente · ⚪ Não iniciado

Pendência = item que não está 🟢. Selos de prazo: "vence hoje" e "atrasado".
Itens 🔵 mostram "aguardando cliente há X dias" a partir do **2º dia** (ajustável).

## 4. Telas

1. **Hoje** — atrasados, vencem hoje, próximos dias, aguardando cliente, meus itens.
2. **Clientes** — cartão por cliente (cor, contagem, saúde verde/amarelo/vermelho) → mês atual com seletor de meses.
3. **Calendário** — mês e semana; prazos, postagens, gravações, captações, reuniões; cor por cliente; filtro.
4. **Log** — quem, o quê, quando, valor anterior → novo. Imutável. Filtros por cliente, pessoa e período.
5. **Relatórios** — PDF e texto para WhatsApp.

Mais: botão "+" de pendência rápida, busca global, notificações, ajustes.

## 5. Mês a mês

- Virada do mês com um toque: o mês nasce do modelo; o que ficou aberto entra com selo "veio de novembro".
- Resumo do mês: abertas, concluídas, que passaram para o mês seguinte, tempo médio de resolução.
- Concluídas ficam no mês em que foram concluídas.

## 6. Notificações (no app e no celular)

- Próxima etapa: o responsável é avisado quando a anterior fica 🟢.
- A Karoline é avisada quando algo vai para 🟠.
- Prazo: 1 dia antes, no dia e quando atrasa.
- 🔵 parado há X dias.
- Menção com @ em comentário.
- Atribuição de responsável.
- Cada pessoa liga/desliga o que quer receber.

## 7. Relatórios

| Saída | Conteúdo | Para |
|---|---|---|
| PDF completo | Indicadores, gráfico de status, todas as seções, observações, responsáveis, atrasados | Victor / interno |
| PDF do cliente | Visual limpo: entregue, em andamento, depende do cliente | Cliente |
| Texto WhatsApp | Formato atual com emojis e seções | Qualquer um |

Por cliente ou todos. Botão Compartilhar abre o menu do celular (WhatsApp, e-mail, Drive…).

## 8. Também na primeira versão

Importar texto do WhatsApp · Lixeira (30 dias) · Cópia de segurança · Tema claro/escuro.

**Segunda versão:** upload de anexos (no início só links) e pendências recorrentes.

## 9. Tecnologia (custo zero)

- PWA (iPhone, Android, web) hospedado no GitHub Pages (repositório público, sem dados no código).
- Supabase gratuito: login por e-mail, banco, tempo real, avisos diários agendados.
- Web Push para notificações (iOS 16.4+ com o app na tela inicial).
- PDF gerado no próprio aparelho.

## 10. Identidade

Nome: **Gestão - Pendências**. Paleta marrom com visual de dashboard:

| Uso | Escuro (principal) | Claro |
|---|---|---|
| Fundo | `#1C1714` | `#FAF7F2` |
| Cartões | `#2A221D` | `#FFFFFF` |
| Destaque | `#C8864B` | `#B87333` |
| Texto | `#F5EDE3` | `#2A1F18` |
