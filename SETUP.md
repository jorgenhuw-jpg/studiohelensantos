# Studio Helen Santos — app (Expo + Supabase)

Aplicativo multiplataforma (Android, iOS e PWA instalável) para o salão de estética
feminina **Studio Helen Santos** — depilação e design de sobrancelhas.

> Especificação completa do produto: [`Readme.md`](./Readme.md)
> Banco de dados (scripts SQL): [`database/README.md`](./database/README.md)
> Autenticação (Google/Apple, admin): [`docs/auth-setup.md`](./docs/auth-setup.md)
> Deploy online (Vercel): [`docs/deploy.md`](./docs/deploy.md)

## Status

- [x] **Etapa 1** — estrutura do projeto + esquema do banco, RLS e seed
- [x] **Etapa 2** — autenticação e roteamento por perfil
  - Validado com conta real em produção (https://studio-helen-santos.vercel.app):
    Redirect URLs, login Google → completar cadastro → `/client` e login da
    administradora → `/admin`
  - **Biometria removida** por decisão do projeto: o painel é acessado apenas
    com e-mail e senha (veja `docs/auth-setup.md`)
- [x] **Etapa 3** — motor de horários, cancelamento e multas
  - Motor puro em `src/utils/scheduling.ts` com **22 testes** (`npm test`)
  - `database/05_scheduling.sql`: RPC de agenda ocupada, gatilho de desfecho
    (falta/conclusão/fidelidade) e isenção de multa
- [x] **Etapa 4** — telas da administradora
  - Agenda diária, serviços/fotos, configurações, clientes/anamnese
- [x] **Etapa 5** — telas da cliente
  - Home, fluxo de agendamento em 3 passos, meus agendamentos, anamnese e
    fidelidade
- [x] **Etapa 6** — notificações push + despesas
  - Despesas (CRUD + filtro mensal) e Web Push (assinatura + service worker)
- [x] **Etapa 7** — dashboard financeiro + PWA/deploy
  - Dashboard (diário/semanal/mensal), manifest, service worker, deploy docs
- [ ] (backend) Edge Function de envio de push (cron) — fora do escopo das 7 etapas de tela

## Stack

- **Expo SDK 58** + **React Native 0.88** + **expo-router** (rotas por arquivo)
- **Expo Web / PWA** (`web.output: single`, instalável na tela inicial)
- **Supabase** (PostgreSQL, Auth, Storage)
- TypeScript estrito

## Como rodar

Pré-requisito: Node.js 20+ (testado com Node 24) e o app **Expo Go** no celular,
ou um emulador Android/iOS.

```bash
npm install
cp .env.example .env   # preencha URL e anon key do Supabase
npm run web            # navegador (PWA)
npm start              # QR code para Android/iOS
```

Scripts úteis:

| Comando | O que faz |
|---------|-----------|
| `npm run web` | Expo Web (PWA em modo dev) |
| `npm start` | Servidor Expo + QR code |
| `npm run typecheck` | TypeScript sem emitir arquivos |
| `npm test` | Testes do motor de horários (`tsx --test`) |
| `npm run web:export` | Gera build web de produção em `dist/` |

> O cliente Supabase é criado de forma *lazy* (`getSupabase()` em
> `src/lib/supabase.ts`) e só exige as variáveis do `.env` quando efetivamente
> usado. A partir da Etapa 2, login e perfil usam esse cliente.

### Versão online (produção)

**https://studio-helen-santos.vercel.app** — deploy na Vercel a partir de
`npm run web:export`. Antes de usar, as Redirect URLs do Supabase precisam
incluir esse domínio. Passo a passo em [`docs/deploy.md`](./docs/deploy.md).

## Estrutura de pastas

```
app/                          # rotas (expo-router)
  _layout.tsx                 # AuthProvider + Stack
  index.tsx                   # decide login / completar cadastro / client / admin
  +not-found.tsx
  (auth)/
    _layout.tsx
    login.tsx                 # Google/Apple (cliente)
    admin-login.tsx           # e-mail/senha da administradora
    complete-profile.tsx      # Nome, WhatsApp, CPF e nascimento
  auth/
    callback.tsx              # retorno do OAuth
  client/
    _layout.tsx               # AuthGate role=client
    (tabs)/                   # Início, Agendamentos, Fidelidade, Perfil
  admin/
    _layout.tsx               # AuthGate role=admin
    (tabs)/                   # Agenda, Serviços, Despesas, Clientes, Dashboard

src/
  components/
    auth/                     # AuthGate, ProfileErrorScreen
    brand/                    # BrandMark (cabeçalho tipográfico da marca)
    ui/                       # Button, TextField, Screen, LoadingScreen,
                              # ErrorBanner, PlaceholderScreen
  constants/                  # tema (lilás/dourado) e regras de negócio
  hooks/                      # useAuth
  lib/                        # env, cliente Supabase
  services/                   # auth (OAuth/admin), users (perfil), scheduling
  store/                      # auth-context (sessão, perfil e guards)
  types/                      # tipos do banco e entidades
  utils/                      # CPF, WhatsApp, datas, erros, rotas e motor de horários

database/                     # SQL versionado (rodar no SQL Editor do Supabase)
  01_schema.sql
  02_rls.sql
  03_seed.sql
  04_storage.sql
  05_scheduling.sql
  README.md

tests/                        # testes automatizados do motor (npm test)

docs/
  auth-setup.md               # Google, Apple, redirects e acesso da admin
  deploy.md                   # Vercel, variáveis e Redirect URLs

assets/                       # ícones, splash, favicon
img/                          # logos da marca
public/                       # arquivos estáticos do PWA (manifest/SW na Etapa 7)
```

## O que a Etapa 1 entregou

- Projeto Expo criado do zero com Expo Router, TypeScript e Web/PWA configurados.
- Tema visual base (`src/constants/theme.ts`) e constantes de negócio
  (`src/constants/business.ts`).
- Tipagem completa do banco em `src/types/database.ts` (tabelas, enums,
  `working_days`) e aliases de entidades.
- Cliente Supabase *lazy* com sessão persistida (AsyncStorage) e auto-refresh
  controlado pelo `AppState` no mobile.
- Banco completo: 8 tabelas, enums, índices, trigger de `updated_at`, criação
  automática de perfil, validação de serviços, anti-overbooking, guardas de
  segurança, RLS por perfil, seed dos 10 serviços e bucket de fotos.

## O que a Etapa 2 entregou

**Login da cliente (Google e Apple)**
- Botões sociais na tela `/login`, funcionando no app nativo (WebBrowser) e no
  navegador/PWA (redirecionamento).
- Retorno tratado em `/auth/callback` (código PKCE e tokens implícitos).
- Sessão persistida em AsyncStorage com renovação automática.

**Completar cadastro (primeiro acesso)**
- Formulário obrigatório com **Nome completo**, **WhatsApp com máscara**,
  **CPF com máscara + validação matemática** e **Data de nascimento**.
- CPF gravado só com dígitos e **único no banco** (índice `users_cpf_unique`);
  duplicidade vira mensagem amigável no campo.
- Cliente sem cadastro completo é sempre direcionada para
  `/complete-profile` antes de acessar as abas.

**Login da administradora**
- `/admin-login` com e-mail e senha (Supabase Auth).
- Contas que não sejam `role = 'admin'` são desconectadas com mensagem clara.
- Sessão persistida com renovação automática; encerra apenas pelo botão de sair.
- Biometria **não** faz parte desta versão (recurso removido por decisão do
  projeto) — o painel é acessado sempre por e-mail e senha.

**Roteamento por perfil**
- `/` decide: `/login`, `/complete-profile`, `/client` ou `/admin`.
- `AuthGate` protege `/client` (role client + cadastro completo) e `/admin`
  (role admin), redirecionando para a área correta quando necessário.
- Abas provisórias das duas áreas (conteúdo de negócio nas Etapas 4/5/6/7).

## O que a Etapa 3 entregou

**Motor de horários (sem telas, conforme a especificação)**
- `src/utils/scheduling.ts` — funções puras: grade de horários, fuso do salão,
  prazo de cancelamento e resumo de preços/duração/multa.
- `src/services/scheduling.ts` — camada Supabase: configuração do salão, agenda
  ocupada, horários livres, criação/cancelamento/conclusão de agendamento,
  falta e isenção de multa.

**Regras implementadas**
- Grade de **10 em 10 min** entre abertura e fechamento, respeitando pausa,
  duração dos serviços, `cleaning_interval_minutes`, bloqueios e o que já está
  agendado (sem overbooking).
- Serviço + higienização precisam caber antes do fechamento
  (`último início = fechamento − duração − limpeza`).
- Agendamentos no mesmo dia escondem horários passados.
- **Cancelamento gratuito** até `cancellation_free_hours` de antecedência.
  Fora do prazo a cliente é bloqueada com orientação para falar com o salão;
  a administradora pode cancelar manualmente (`asAdmin`).
- **Multa somente por falta:** `no_show` soma `no_show_fine_amount` (se
  `no_show_fine_enabled`) ao acumulado da cliente; o próximo agendamento já
  nasce com o valor em `fine_included`/`total_price`.
- **Conclusão** credita 1 ponto de fidelidade e abate a multa incluída.
  A administradora pode **perdoar a multa** (`waive_client_fine`).
- **Fuso fixo do salão** (`SALON_UTC_OFFSET_MINUTES = -180`), já que o Brasil
  não usa horário de verão, evitando divergência entre app e banco.

**Banco (`database/05_scheduling.sql`)**
- `get_busy_intervals(p_from, p_to)` — RPC `security definer` que devolve só
  horários ocupados (`appointment`/`blocked`), sem dados de outras clientes.
- `apply_appointment_outcome` — gatilho de desfecho do agendamento (falta,
  conclusão e fidelidade), agindo só na primeira transição.
- `waive_client_fine(p_client_id)` — isenção manual restrita à admin.

## O que a Etapa 4 entregou

**Agenda diária (`app/admin/(tabs)/index.tsx`)**
- Navegação por dia (anterior/próximo, atalhos de -1…+3 dias e "Hoje/Amanhã").
- Resumo do dia: atendimentos, confirmados e valor previsto.
- Linha do tempo com barra proporcional à duração, status (Aguardando confirmação,
  Confirmado, Concluído, Cancelado, Não compareceu) e valor.
- Ações: Confirmar presença, Concluir (credita fidelidade), Não compareceu (gera
  multa se ativado), Cancelar (força mesmo fora do prazo).
- Perdão de multa por cliente, com confirmação.
- Agendamento manual (cliente + serviços + data/horário livre + observações) e
  bloqueio de horário (início/fim/motivo), com exclusão de bloqueio.

**Serviços (`app/admin/(tabs)/services.tsx`)**
- Listagem filtrável por categoria e inativos, com preço, duração, ciclo de
  retorno e fotos.
- Cadastro/edição com preço (máscara), duração (atalhos de 10 a 60 min),
  ciclo de retorno, descrição, ativo/inativo.
- Upload e remoção de fotos de antes e depois no bucket `service-images`,
  com pré-visualização antes de salvar.
- Exclusão bloqueada quando o serviço já foi usado em agendamentos
  (orientação para desativar).

**Configurações (`app/admin/settings.tsx`)**
- Dias/horários de funcionamento com pausa por dia.
- Intervalo de higienização e prazo de cancelamento gratuito.
- Política de falta: ativar/desativar multa e definir valor.
- Acesso pela engrenagem da Agenda (rota `/admin/settings`).

**Clientes (`app/admin/(tabs)/clients.tsx`)**
- Busca por nome/CPF/WhatsApp, total de multas pendentes.
- Detalhe: dados, fidelidade, anamnese editável, histórico de agendamentos.
- Atalho para WhatsApp e perdão de multa.

**Utilitários e testes**
- `src/utils/currency.ts`, `date.ts`, `text.ts`, `base64.ts`,
  `settings.ts`, `service.ts`, `validation.ts`.
- `tests/admin-utils.test.ts` — **17 testes** adicionais
  (moeda, fuso, máscaras, anamnese de configurações, serviço e base64).

## O que a Etapa 5 entregou

**Home da cliente (`app/client/(tabs)/index.tsx`)**
- Saudação, alerta de multa pendente, card do próximo agendamento.
- Card inteligente de ciclo de retorno ("Hora de retocar").
- Banner de instalação do PWA (web, fora do modo standalone) com captura de
  `beforeinstallprompt`.
- Botão "Agendar horário".

**Fluxo de agendamento (`app/client/booking.tsx`)**
- Passo 1: seleção múltipla de serviços com galeria de fotos antes/depois.
- Passo 2: data e horários livres (grade de 10 min, sem overbooking).
- Passo 3: resumo transparente (subtotal, duração, multa anterior, total).
- Criação do agendamento com feedback e redirecionamento.

**Meus agendamentos (`app/client/(tabs)/appointments.tsx`)**
- Listagem com status, serviços, valor e multa incluída.
- Confirmar presença (scheduled → confirmed).
- Remarcar (nova data/horário livre, respeitando disponibilidade).
- Cancelar com validação do prazo gratuito; fora do prazo, orientação para
  falar com o salão.

**Fidelidade e anamnese (`app/client/(tabs)/loyalty.tsx`)**
- Cartão de pontos com progresso visual e total de atendimentos.
- Ficha de anamnese editável (ácidos, gestante, alergias, observações).

**Utilitários**
- `src/utils/return-cycle.ts` + `tests/return-cycle.test.ts` (4 testes).

## O que a Etapa 6 entregou

**Despesas (`app/admin/(tabs)/expenses.tsx`)**
- Listagem por mês com totalizador.
- Navegação entre meses.
- Lançamento/edição com descrição, categoria, valor (máscara), data e forma
  de pagamento.
- Exclusão com confirmação.

**Web Push (fundação)**
- `database/06_push.sql` — tabela `push_subscriptions` com RLS por usuário.
- `public/sw.js` — service worker com `push` e `notificationclick`.
- `src/services/push.ts` e `src/utils/push.ts` — registro do service worker,
  pedido de permissão, inscrição no PushManager e persistência no Supabase.
- Toggle de notificações no perfil da cliente (web).
- Chave pública VAPID em `EXPO_PUBLIC_VAPID_PUBLIC_KEY` (`.env.example`).

**Pendente para entrega real dos lembretes**
- A chave privada VAPID já foi gerada (ver `.env.example`/SETUP.md).
- Falta criar a Edge Function agendada (cron) que consulta agendamentos das
  próximas 24h/2h e dispara as notificações via Web Push / Expo Push.
  Isso será tratado na Etapa 7 (ou em uma etapa dedicada de backend).

## O que a Etapa 7 entregou

**Dashboard financeiro (`app/admin/(tabs)/dashboard.tsx`)**
- Filtros Hoje / Esta semana / Este mês.
- Faturamento bruto, despesas, lucro líquido real, atendimentos concluídos.
- Gráfico de gastos por categoria (barras).
- Atalhos para configurações e sair.

**PWA (`public/manifest.json`, `app/+html.tsx`, `public/sw.js`)**
- Manifest com display standalone, cores do tema e ícones.
- Injeção do manifest e apple-touch-icon no documento.
- Service worker com push e notificationclick.
- Registro automático do service worker no web.

**Deploy**
- `docs/deploy.md` atualizado com variável `EXPO_PUBLIC_VAPID_PUBLIC_KEY`,
  chave privada VAPID (para Edge Function futura) e tabela `push_subscriptions`.
- Variável configurada na Vercel (production/preview/development).

## Validação executada

- `npx tsc --noEmit` sem erros.
- `npx expo export --platform web` gerando bundle com sucesso.
- `npx expo-doctor` sem problemas.
- `npm test` — **44/44** passando.
- Telas renderizadas no navegador sem erros no console.
- Manifest publicado em `/manifest.json` e service worker em `/sw.js`.
- `database/06_push.sql` disponível (rodar no Supabase para ativar push).
- Telas renderizadas no navegador (login, painel da administradora) sem erros
  no console.
- `database/05_scheduling.sql` executado no Supabase real pelo usuário.
- Login (Google/Apple), painel da administradora e completar cadastro
  renderizados no navegador.
- Guards testados: `/`, `/client` e `/complete-profile` sem sessão →
  `/login`; `/admin` sem sessão → `/admin-login`; `/auth/callback` sem código
  → mensagem amigável.
- Login da admin exercitado contra o Supabase real (erro de credenciais
  traduzido para “E-mail ou senha incorretos.”).
- Os 4 scripts SQL executados em um PostgreSQL 17 real (PGlite/WASM) com stubs de
  `auth`/`storage`: 24 verificações passaram, incluindo RLS entre clientes,
  bloqueio de escalada de privilégio, recálculo de valores/duração, multa
  automática, anti-overbooking e serviço inativo oculto.

## Próximo passo

Todas as 7 etapas de tela foram concluídas. Pendências de backend/infra:
1. Rodar `database/06_push.sql` no Supabase (tabela de inscrições push).
2. Criar a Edge Function agendada (cron) que envia os lembretes 24h/2h antes
   (usa a chave privada VAPID guardada em Secrets).
3. (Opcional) Configurar login Apple (requer conta Apple Developer).
