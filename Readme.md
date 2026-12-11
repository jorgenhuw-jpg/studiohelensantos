# Studio Helen Santos — Aplicativo multiplataforma e PWA

Aplicativo do salão de estética feminina **Studio Helen Santos** — depilação e
design de sobrancelhas — construído com **Expo / React Native**, exportado
também como **PWA instalável** e usando **Supabase** (PostgreSQL, Auth, Storage e
Edge Functions).

| Item | Valor |
| --- | --- |
| Produção | <https://studiohelensantos.vercel.app> |
| Repositório | <https://github.com/jorgenhuw-jpg/studiohelensantos> |
| README atualizado em | 10/12/2026 |

---

## 1. Estado atual

O aplicativo está em produção com as etapas 1 a 7 concluídas e com os recursos de
notificação, promoções e administração avançada já publicados.

- [x] **Etapa 1** — estrutura Expo + PWA, banco de dados, RLS e seed
- [x] **Etapa 2** — autenticação (Google para clientes, e-mail/senha para a
      administração), completar cadastro e roteamento por perfil
- [x] **Etapa 3** — motor de horários, cancelamento, multas e fidelidade
- [x] **Etapa 4** — telas da administração (agenda, serviços/fotos,
      configurações, categorias, clientes/anamnese, despesas)
- [x] **Etapa 5** — telas da cliente (home, agendamento em 3 passos,
      agendamentos, fidelidade e anamnese, perfil)
- [x] **Etapa 6** — Web Push (inscrição, service worker, lembretes 24h/2h) e
      despesas
- [x] **Etapa 7** — dashboard financeiro, PWA e deploy na Vercel
- [x] **Pós-etapas** — hierarquia `admin_manager`, níveis de fidelidade
      editáveis, log de auditoria, datas especiais, diagnóstico de fotos,
      aviso de novo agendamento, transferência de inscrição de push e
      **promoções por Web Push**
- [x] **Biometria no app nativo** (admin/admin_manager) e **passkeys no PWA**
      (login e cadastro para administração e clientes)
- [ ] Login com Apple e linha do tempo visual — **não habilitados** nesta versão
      (em standby por decisão do projeto)

### Últimas atualizações (11/12/2026)

- **Desbloqueio biométrico** no app nativo para `admin` e `admin_manager`, uma
  vez ao abrir o aplicativo, com fallback por e-mail e senha.
- **Primeiro acesso no app nativo** agora é feito com **Google** (o CAPTCHA do
  Supabase só vale para senha/OTP/passkey, então o OAuth funciona no aparelho).
- **Passkeys (WebAuthn)** no PWA: entrar sem senha e cadastrar/remover chaves de
  acesso em Configurações (admin) e Meu perfil (cliente).
- Passkeys **habilitadas no Supabase** (`studiohelensantos.vercel.app`).
- Login administrativo por passkey valida o papel antes de abrir o painel.
- **Fluxo validado no app:** Google → painel → ativação do desbloqueio
  biométrico no aparelho.

### Últimas atualizações (09–10/12/2026)

- Envio real de **promoções por Web Push** para as clientes com notificações
  ativas, com histórico e limites (`/admin/promotions`).
- Lista de **todas as clientes** na tela de promoções, com filtros
  **Todas / Ativas / Inativas** e o status de notificação de cada uma.
- Renovação automática da inscrição de push quando a chave VAPID muda.
- Tratamento de **sessão expirada (401)** no envio: renova a sessão uma vez e,
  se necessário, limpa a sessão local e pede novo login.
- **Sair da conta** agora encerra somente o aparelho atual; o logout em um
  aparelho não derruba mais as sessões dos outros.

---

## 2. Stack

| Camada | Tecnologia |
| --- | --- |
| App | Expo SDK 58, React Native 0.88, React 19, expo-router (rotas por arquivo) |
| Web/PWA | Expo Web (`web.output: "single"`), manifest e service worker próprios |
| Linguagem | TypeScript estrito |
| Backend | Supabase — PostgreSQL, Auth, Storage e Edge Functions (Deno) |
| Push | Web Push com VAPID (`web-push` nas Edge Functions) |
| Deploy | Vercel (frontend) e Supabase (banco + funções) |
| Testes | `tsx --test` (testes de utilitários e regras de negócio) |

---

## 3. Perfis e permissões

| Papel | Acesso |
| --- | --- |
| `client` | App da cliente: agendamentos, fidelidade, anamnese e perfil |
| `admin` | Painel administrativo completo, exceto ferramentas exclusivas do Manager |
| `admin_manager` | Herda todo o acesso de `admin` + gestão de papéis, níveis de fidelidade, testes, diagnóstico de fotos e auditoria |

A hierarquia é aplicada no banco (`is_admin()` / `is_manager()`) e nas rotas do
app (`AuthGate` em `app/admin/_layout.tsx` e `app/client/_layout.tsx`).

---

## 4. Funcionalidades

### 4.1 Cliente

- **Home:** saudação, próximo agendamento, alerta de multa pendente, card de
  ciclo de retorno, convite para ativar promoções e banner de instalação do PWA.
- **Agendamento em 3 passos:** seleção múltipla de serviços com fotos de antes e
  depois, data/horário em grade de 10 minutos sem overbooking e resumo com
  subtotal, duração, multa anterior e total.
- **Meus agendamentos:** confirmar presença, remarcar e cancelar respeitando o
  prazo de cancelamento gratuito configurado pelo salão.
- **Fidelidade e anamnese:** cartão de pontos, progresso e ficha de saúde
  editável. Regras: 1 procedimento elegível = 1 ponto; 1 ponto = R$ 1,00;
  troca de 1 a 20 pontos; pontos não expiram; termos na versão 1.1.
- **Perfil:** dados cadastrais, ativação/desativação de notificações Web Push e
  saída da conta (somente neste aparelho).
- **Instalação do PWA:** página `/instalar` com instruções para Android e iOS.

### 4.2 Administração (`admin`)

- **Agenda diária:** navegação por dia, resumo do dia, confirmação de
  presença, conclusão (credita fidelidade e abate multa incluída), falta
  (gera multa quando ativada), cancelamento manual, agendamento manual,
  bloqueios de horário e perdão de multa.
- **Serviços:** CRUD com preço, duração (atalhos de 10 a 60 min), ciclo de
  retorno, descrição, ativo/inativo, pacote promocional com vigência e galeria
  de fotos antes/depois no bucket privado `service-images`.
- **Categorias:** categorias configuráveis no banco para os serviços.
- **Clientes (CRM):** busca por nome/CPF/WhatsApp, ficha de anamnese,
  histórico, multas pendentes, atalho para WhatsApp e exclusão de cadastro.
- **Despesas:** CRUD com filtro mensal e totalizador.
- **Dashboard financeiro:** Hoje / Esta semana / Este mês, faturamento bruto,
  despesas, lucro líquido, atendimentos e gráfico de gastos por categoria.
- **Configurações:** dias/horários com pausa, intervalo de higienização, prazo
  de cancelamento gratuito, política de falta, datas especiais e acesso às
  notificações e promoções.

### 4.3 Admin Manager (`admin_manager`)

Tudo o que `admin` acessa, mais **Ferramentas do Manager** (`/admin/manager`):

- **Usuários e acessos:** alteração de papéis (`client` / `admin` /
  `admin_manager`).
- **Níveis do ranking:** criação, edição e exclusão das faixas de fidelidade.
- **Ferramentas de teste:** ajuste de pontos de fidelidade de uma cliente.
- **Diagnóstico de fotos:** liga/desliga o diagnóstico controlado da vitrine.
- **Notificações:** ativação do aviso de novos agendamentos nos aparelhos.
- **Promoções:** acesso à tela de envio.
- **Log de auditoria:** ações privilegiadas registradas no banco.

### 4.4 Notificações e promoções (Web Push)

Todo o envio é gratuito e usa **Web Push (VAPID)**; não há WhatsApp, Telegram
ou e-mail.

| Recurso | Origem | Público |
| --- | --- | --- |
| Lembrete 24h e 2h antes | Edge Function `send-reminders` (cron de 15 min) | Cliente do agendamento |
| Novo agendamento | Edge Function `send-admin-push` (fila + cron de 5 min) | Aparelhos de `admin`/`admin_manager` |
| Promoção | Edge Function `send-promo-push` (tela `/admin/promotions`) | Clientes com push ativo |

**Promoções — regras atuais:**

- Título de até **60** caracteres e mensagem de até **180**.
- Link fixo em `/client/booking` (não é campo livre).
- **1 envio a cada 2 minutos** e **5 envios por dia** por conta (dia UTC).
- Tela mostra quantas clientes têm push ativo, a lista completa com filtros
  **Todas / Ativas / Inativas** e o histórico com status e contadores.
- Inscrições inválidas (`404`/`410`) são removidas automaticamente.
- A inscrição é renovada automaticamente quando a chave VAPID muda, desde que a
  permissão continue concedida.
- **iPhone/iPad:** é necessário instalar o PWA na tela de início (iOS 16.4+).

---

## 5. Estrutura do projeto

```text
app/                              # rotas (expo-router)
  _layout.tsx                     # AuthProvider + Stack + bloqueio biométrico
  index.tsx                       # decide login / cadastro / client / admin
  instalar.tsx                    # instruções de instalação do PWA
  +html.tsx                       # documento web (manifest, ícones, SW)
  +not-found.tsx
  (auth)/
    login.tsx                     # Google + passkey (cliente)
    admin-login.tsx               # Google (nativo), senha + biometria e passkey (web)
    complete-profile.tsx          # nome, WhatsApp, CPF e nascimento
  auth/callback.tsx               # retorno do OAuth (PKCE)
  client/
    _layout.tsx                   # AuthGate role=client
    booking.tsx                   # agendamento em 3 passos
    loyalty-terms.tsx             # termos da fidelidade
    (tabs)/                       # Início, Agendamentos, Fidelidade, Perfil
  admin/
    _layout.tsx                   # AuthGate admin/admin_manager
    settings.tsx                  # configurações do salão
    notifications.tsx             # aviso de novos agendamentos
    promotions.tsx                # envio de promoções + lista de clientes
    (tabs)/                       # Agenda, Serviços, Categorias, Despesas,
                                  # Clientes, Dashboard
    manager/                      # ferramentas exclusivas do admin_manager
      index.tsx                   # hub de ferramentas
      users.tsx                   # papéis e acessos
      levels.tsx                  # níveis do ranking
      tests.tsx                   # pontos de teste
      diagnostics.tsx             # diagnóstico de fotos
      notifications.tsx           # push da administração
      audit.tsx                   # log de auditoria

src/
  components/
    auth/                         # AuthGate, Turnstile, biometria, passkeys
    admin/                        # modais e componentes do painel
    booking/                      # componentes do fluxo de agendamento
    brand/                        # identidade visual
    push/                         # componentes de notificação
    ui/                           # Button, TextField, Card, Screen, Badge, etc.
  constants/                      # tema e regras de negócio
  hooks/                          # useAuth
  lib/                            # env e cliente Supabase (lazy)
  services/                       # acesso ao Supabase (auth, agenda, fidelidade,
                                  # admin, manager, push, promoções, etc.)
  store/                          # auth-context (sessão, perfil e guards)
  types/                          # tipos do banco e entidades
  utils/                          # CPF, telefone, datas, moeda, validações,
                                  # motor de horários, push e promoções

database/                         # SQL versionado (01 a 23) + README próprio
supabase/functions/               # Edge Functions (Deno)
  send-reminders/                 # lembretes 24h/2h
  send-admin-push/                # aviso de novo agendamento
  send-promo-push/                # promoções
tests/                            # testes automatizados (npm test)
public/                           # manifest, service worker, ícones e QR
docs/                             # autenticação, deploy, push, segurança
assets/                           # ícones e splash
img/                              # logos da marca
```

---

## 6. Banco de dados

O banco tem **16 tabelas** e é criado pelos scripts idempotentes de
`database/` (detalhes em [`database/README.md`](./database/README.md)):

- **Núcleo:** `users`, `services`, `salon_settings`, `appointments`, `expenses`,
  `blocked_slots`, `anamnesis`, `loyalty_cards`
- **Fidelidade e administração:** `loyalty_redemptions`, `loyalty_levels`,
  `admin_audit_log`, `service_categories`
- **Notificações:** `push_subscriptions`, `admin_notifications`,
  `promo_campaigns`
- **Agenda especial:** `date_overrides`

Scripts principais:

| Grupo | Scripts |
| --- | --- |
| Base | `01_schema.sql`, `02_rls.sql`, `03_seed.sql`, `04_storage.sql` |
| Agenda | `05_scheduling.sql`, `17_date_overrides.sql` |
| Push | `06_push.sql`, `07_push_cron.sql`, `21_admin_push.sql`, `22_push_subscription_transfer.sql`, `23_promo_push.sql` |
| Fidelidade | `08_loyalty.sql`, `09_loyalty_discount.sql`, `10_admin_manager.sql`, `11_fix_refresh_loyalty_next_min.sql`, `12_loyalty_promotional_packages.sql` |
| Catálogo | `13_service_categories.sql`, `15_promotional_package_validity.sql` |
| Operação | `14_reset_operational_data.sql` (destrutivo/opcional), `16_delete_client.sql` |
| Segurança | `18_security_hardening.sql`, `19_photo_diagnostics.sql`, `20_fix_audit_row_change.sql` |

### Regras de negócio principais

- **Agenda:** grade de 10 minutos, janela de 60 dias, pausa e intervalo de
  higienização respeitados; `appointments_no_overlap` impede overbooking.
- **Cancelamento:** gratuito até `cancellation_free_hours`; fora do prazo, a
  cliente fala com o salão e a administração pode cancelar manualmente.
- **Multa:** somente por falta (`no_show`), quando `no_show_fine_enabled`.
  A conclusão credita 1 ponto e abate a multa incluída; a administração pode
  perdoar a multa.
- **Fidelidade:** 1 ponto por procedimento elegível, 1 ponto = R$ 1,00, troca
  de 1 a 20 pontos, sem expiração, termos 1.1. Pacotes promocionais não geram
  desconto nem pontos.
- **Pacotes promocionais:** só aparecem quando ativos e dentro da vigência; o
  cron diário desativa pacotes expirados, mas nunca reativa.
- **Datas especiais:** exceções por data (`open`/`closed`) com horários
  próprios, sem alterar a grade semanal.
- **Fotos:** bucket privado, leitura por URLs assinadas de curta duração,
  escrita somente da administração.
- **Privacidade da agenda:** a cliente vê apenas os próprios agendamentos; a
  RPC `get_busy_intervals` devolve somente horários ocupados.

---

## 7. Configuração local

Pré-requisitos: **Node.js 22.x** e um projeto Supabase configurado.

```bash
npm install
cp .env.example .env    # preencha as variáveis abaixo
npm run web             # PWA em modo desenvolvimento
npm start               # Expo + QR code (Android/iOS)
```

Variáveis públicas (embutidas no bundle):

| Variável | Uso |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | URL do projeto Supabase |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | chave anon/publishable do Supabase |
| `EXPO_PUBLIC_VAPID_PUBLIC_KEY` | chave **pública** VAPID do Web Push |
| `EXPO_PUBLIC_TURNSTILE_SITE_KEY` | Site Key pública do Cloudflare Turnstile (opcional; exigida no login por senha/passkey da web quando o CAPTCHA está ativo) |

> Segredos (chave privada VAPID, `CRON_SECRET` e `service_role`) ficam **somente**
> no Supabase. Nunca coloque esses valores no repositório, no `.env` versionado
> ou em documentação.

### Scripts

| Comando | O que faz |
| --- | --- |
| `npm run web` | Expo Web (PWA em desenvolvimento) |
| `npm start` | Servidor Expo + QR code |
| `npm run typecheck` | TypeScript sem emitir arquivos |
| `npm test` | Testes automatizados (`tsx --test`) |
| `npm run web:export` | Build web de produção em `dist/` |

---

## 8. Edge Functions e secrets

| Função | Disparo | Secrets |
| --- | --- | --- |
| `send-reminders` | Cron a cada 15 min | `VAPID_*`, `CRON_SECRET`, `SUPABASE_*` |
| `send-admin-push` | Trigger + cron de 5 min | `VAPID_*`, `CRON_SECRET`, `SUPABASE_*` |
| `send-promo-push` | Tela de promoções | `VAPID_*`, `SUPABASE_*` |

- `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` são fornecidos pela plataforma.
- `CRON_SECRET` é gravado no **Supabase Vault** (`shs_cron_secret`) e usado
  pelos jobs do `pg_cron`.
- As funções de cron são publicadas com `--no-verify-jwt` porque o segredo do
  cron não é um JWT; cada função valida o próprio segredo antes de enviar.
- `send-promo-push` valida o **JWT da sessão** e confere no banco se o papel é
  `admin` ou `admin_manager`.

Guias: [`docs/push-setup.md`](./docs/push-setup.md),
[`docs/admin-push.md`](./docs/admin-push.md) e
[`docs/promo-push.md`](./docs/promo-push.md).

---

## 9. Deploy

- **Frontend/PWA:** Vercel, build `npm run web:export` e saída `dist/`.
  Produção: <https://studiohelensantos.vercel.app>.
- **Banco e funções:** Supabase (projeto `ixbvejwhqfwucvqtgldy`).
- As variáveis `EXPO_PUBLIC_*` precisam existir na Vercel; após alterá-las, faça
  um novo deploy.
- O guia completo (variáveis, Redirect URLs do Supabase/Google e testes) está em
  [`docs/deploy.md`](./docs/deploy.md).

---

## 10. Segurança

- RLS em todas as tabelas, com helpers `is_admin()` e `is_manager()`.
- OAuth com PKCE; o callback aceita apenas `code` e rejeita tokens na URL.
- Cloudflare Turnstile no login administrativo da web.
- Bucket de fotos privado, com URLs assinadas e limite de tamanho/tipo.
- Auditoria de ações privilegiadas sem gravar valores sensíveis (CPF etc.).
- Headers de segurança e CSP configurados em `vercel.json`.
- Rate limits de agenda e de criação de agendamentos no banco.
- Dependências revisadas com `npm audit` e `override` de `minimatch` para
  evitar o downgrade quebrável sugerido pelo Expo.

Detalhes e passos manuais: [`docs/security.md`](./docs/security.md).

---

## 11. Testes e validação

Estado atual da suíte:

- **91 testes** em `npm test`, cobrindo moeda, datas/fuso, máscaras, CPF,
  configurações, serviços, fidelidade, agendamento, retorno, promoções e
  validações.
- `npm run typecheck` sem erros.
- `npm run web:export` gerando o bundle de produção.

---

## 12. Documentação relacionada

| Arquivo | Conteúdo |
| --- | --- |
| [`SETUP.md`](./SETUP.md) | Como rodar, histórico das etapas e pendências |
| [`database/README.md`](./database/README.md) | Ordem dos scripts SQL, modelagem e reset |
| [`docs/auth-setup.md`](./docs/auth-setup.md) | Google, Redirect URLs e login da administração |
| [`docs/deploy.md`](./docs/deploy.md) | Vercel, variáveis e Redirect URLs |
| [`docs/push-setup.md`](./docs/push-setup.md) | VAPID, secrets e cron dos lembretes |
| [`docs/admin-push.md`](./docs/admin-push.md) | Aviso de novo agendamento |
| [`docs/promo-push.md`](./docs/promo-push.md) | Promoções por Web Push, limites e solução de problemas |
| [`docs/security.md`](./docs/security.md) | Endurecimento de segurança e passos manuais |

---

## 13. Limitações e observações

- **Notificações são Web Push:** funcionam no navegador/PWA instalado. No
  iPhone/iPad é obrigatório instalar o app na tela de início (iOS 16.4+).
- **Push exige opt-in:** a cliente só recebe após permitir as notificações; a
  permissão pode ser revogada a qualquer momento no navegador.
- **Login com Apple** não está habilitado nesta versão.
- **Biometria** é exclusiva do app nativo (build real) e funciona como
  desbloqueio local; **passkeys** funcionam apenas no PWA em HTTPS e já estão
  habilitadas no Supabase (veja `docs/auth-setup.md`).
- **Primeiro acesso administrativo no app** é via Google, porque o CAPTCHA do
  Supabase não funciona no nativo. Contas sem identidade Google (ex.:
  `admin_manager` só com e-mail) devem usar o PWA ou vincular um Google.
- **Linha do tempo visual proporcional à duração** permanece em standby; a
  agenda diária e o restante do fluxo estão funcionais.
- A sessão web usa `localStorage` (via AsyncStorage), conforme decisão de
  arquitetura PWA documentada em `docs/security.md`.
