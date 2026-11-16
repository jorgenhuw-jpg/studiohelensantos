# Studio Helen Santos — app (Expo + Supabase)

Aplicativo multiplataforma (Android, iOS e PWA instalável) para o salão de estética
feminina **Studio Helen Santos** — depilação e design de sobrancelhas.

> Especificação completa do produto: [`Readme.md`](./Readme.md)
> Banco de dados (scripts SQL): [`database/README.md`](./database/README.md)
> Autenticação (Google/Apple, admin, biometria): [`docs/auth-setup.md`](./docs/auth-setup.md)
> Deploy online (Vercel): [`docs/deploy.md`](./docs/deploy.md)

## Status

- [x] **Etapa 1** — estrutura do projeto + esquema do banco, RLS e seed
- [ ] **Etapa 2** — autenticação e roteamento por perfil
  - Código, telas e guards prontos; **Google habilitado** no Supabase e
    **publicado em produção** em https://studio-helen-santos.vercel.app
  - Falta a validação de ponta a ponta com conta real: Redirect URLs do
    Supabase, login social → completar cadastro → `/client`, login da admin →
    `/admin` e biometria em aparelho físico
    (veja `docs/auth-setup.md` e `docs/deploy.md`).
- [ ] Etapa 3 — motor de horários, cancelamento e multas
- [ ] Etapa 4 — telas da administradora
- [ ] Etapa 5 — telas da cliente
- [ ] Etapa 6 — notificações push + despesas
- [ ] Etapa 7 — dashboard financeiro + PWA/deploy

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
  _layout.tsx                 # AuthProvider + bloqueio biométrico + Stack
  index.tsx                   # decide login / completar cadastro / client / admin
  +not-found.tsx
  (auth)/
    _layout.tsx
    login.tsx                 # Google/Apple (cliente)
    admin-login.tsx           # e-mail/senha + opção de biometria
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
    auth/                     # AuthGate, BiometricLockScreen, ProfileErrorScreen
    brand/                    # BrandMark (cabeçalho tipográfico da marca)
    ui/                       # Button, TextField, Screen, LoadingScreen,
                              # ErrorBanner, PlaceholderScreen
  constants/                  # tema (lilás/dourado) e regras de negócio
  hooks/                      # useAuth
  lib/                        # env, cliente Supabase
  services/                   # auth (OAuth/admin), users (perfil), biometrics
  store/                      # auth-context (sessão, perfil, guards, bloqueio)
  types/                      # tipos do banco e entidades
  utils/                      # CPF, WhatsApp, datas, erros e rotas de perfil

database/                     # SQL versionado (rodar no SQL Editor do Supabase)
  01_schema.sql
  02_rls.sql
  03_seed.sql
  04_storage.sql
  README.md

docs/
  auth-setup.md               # Google, Apple, redirects, admin e biometria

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
- **Biometria nativa** (Face ID / impressão digital) no Android/iOS: após o
  primeiro login, o painel é desbloqueado por biometria ao abrir o app.
- **Fallback seguro no navegador**: sempre e-mail + senha.
- Documentado que o desbloqueio biométrico é local (o Supabase Passkeys ainda é
  experimental) — veja `docs/auth-setup.md`.

**Roteamento por perfil**
- `/` decide: `/login`, `/complete-profile`, `/client` ou `/admin`.
- `AuthGate` protege `/client` (role client + cadastro completo) e `/admin`
  (role admin), redirecionando para a área correta quando necessário.
- Abas provisórias das duas áreas (conteúdo de negócio nas Etapas 4/5/6/7).

## Validação executada

- `npx tsc --noEmit` sem erros.
- `npx expo export --platform web` gerando bundle com sucesso.
- `npx expo-doctor` sem problemas.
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

1. Seguir `docs/auth-setup.md` para habilitar **Google** (e Apple, se houver
   conta Apple Developer) e cadastrar as Redirect URLs no Supabase.
2. Testar o fluxo real: login social → completar cadastro → abas da cliente.
3. Confirmar a Etapa 2 para iniciarmos a **Etapa 3** (motor de horários,
   cancelamento gratuito e multas).
