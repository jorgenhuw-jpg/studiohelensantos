# Deploy online (Vercel)

Guia para publicar a versão web/PWA do Studio Helen Santos na Vercel, com deploy
automático a cada `git push`.

---

## Como funciona

| Item | Valor |
| --- | --- |
| URL de produção | https://studio-helen-santos.vercel.app |
| Projeto Vercel | `studio-helen-santos` (escopo `shs-3a8b`) |
| Build | `npm run web:export` (`expo export --platform web`) |
| Saída | `dist/` |
| Modo de renderização | SPA (`web.output: "single"`), com rewrite para `index.html` |
| Configuração | `vercel.json` na raiz do projeto |
| Node | `22.x` (definido em `engines` no `package.json`) |

O `vercel.json` já contém o rewrite necessário para as rotas do expo-router
(`/login`, `/admin-login`, `/auth/callback`, `/client/*`, `/admin/*`) funcionarem
ao abrir o link direto ou após o retorno do OAuth.

---

## 1. Variáveis de ambiente na Vercel

As variáveis `EXPO_PUBLIC_*` são **gravadas no bundle durante o build**. Por isso
elas precisam existir na Vercel, não só no `.env` local.

Em **Project → Settings → Environment Variables**, adicione:

| Nome | Valor | Ambientes |
| --- | --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | `https://ixbvejwhqfwucvqtgldy.supabase.co` | Production, Preview, Development |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | `sb_publishable_...` (o mesmo do `.env`) | Production, Preview, Development |
| `EXPO_PUBLIC_VAPID_PUBLIC_KEY` | chave pública VAPID (ver `.env.example`) | Production, Preview, Development |

> A chave publishable é segura para o cliente (é o equivalente à anon key).
> Nunca coloque a `service_role` aqui.

Depois de salvar, é necessário **Redeploy** para o build pegar as variáveis.

---

## 2. URLs de redirecionamento no Supabase

Em **Authentication → URL Configuration**, adicione a URL publicada:

```
https://studio-helen-santos.vercel.app/auth/callback
https://studio-helen-santos.vercel.app/**
https://*.vercel.app/**
```

- A primeira é o destino exato do retorno do Google.
- A segunda permite outras rotas do app.
- A terceira cobre os *preview deployments* da Vercel (cada push gera uma URL
  `*-git-*.vercel.app`).

Em **Site URL**, use `https://studio-helen-santos.vercel.app`.

> O redirect URI cadastrado no Google Cloud **não muda**: continua apontando para
> o Supabase (`https://ixbvejwhqfwucvqtgldy.supabase.co/auth/v1/callback`).
> Quem fala com o Google é o Supabase, não o app.

---

## 3. Deploy automático (GitHub → Vercel)

1. Criar o repositório no GitHub (privado).
2. `git remote add origin https://github.com/USUARIO/studio-helen-santos.git`
3. `git push -u origin main`
4. Na Vercel: **Add New → Project → Import Git Repository** e escolher o repo.
5. Framework Preset: **Other**. Build/Output já vêm do `vercel.json`.
6. Adicionar as variáveis de ambiente (passo 1) antes de clicar em **Deploy**.
7. Em **Settings → Git → Production Branch**, confirmar `main`.

A partir daí, cada `git push` na `main` publica em produção; cada push em outra
branch gera um preview.

---

## 4. Deploy manual (sem GitHub)

Para publicar direto da máquina:

```powershell
npx vercel --prod
```

Na primeira vez ele pede login e a criação/link do projeto. O `.env` local **não**
é lido pela Vercel — as variáveis precisam estar configuradas no projeto (passo 1).

---

## 5. Teste após publicar

1. Abrir `https://studio-helen-santos.vercel.app/login`
2. **Continuar com Google** → deve ir para `accounts.google.com`
3. Voltar para `https://studio-helen-santos.vercel.app/auth/callback`
4. Primeiro acesso → `/complete-profile`; já cadastrado → `/client`
5. No celular: abrir a mesma URL e usar **Adicionar à tela inicial** (PWA)

---

## 7. Web Push (notificações)

O app registra um service worker (`/sw.js`) e pede permissão de notificação
no perfil da cliente. A chave pública VAPID precisa estar configurada na Vercel
(`EXPO_PUBLIC_VAPID_PUBLIC_KEY`); a chave **privada** nunca vai para o app —
ela é usada apenas por uma Edge Function agendada (cron) no Supabase que
dispara os lembretes 24h e 2h antes do atendimento.

Chave privada VAPID (guardar em **Supabase → Project Settings → Edge Functions
→ Secrets** como `VAPID_PRIVATE_KEY`, nunca no repositório):

```
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQg0h6MpYotdZNOmiS7lnUtWzqRvQKZe-EiutxD8CdVcwyhRANCAATlRG-elBCu40GWT3UcAre6B9StHdP-rd5zFns02lyYm4U-sRVc2D5gI_XsE9Gwt28-9KcI7szK1Cr18f3sFvmY
```

A tabela `push_subscriptions` precisa existir no Supabase (rode
`database/06_push.sql`).

---


| Sintoma | Causa |
| --- | --- |
| `Missing EXPO_PUBLIC_SUPABASE_URL` no console | Variáveis não configuradas na Vercel, ou faltou Redeploy |
| Tela branca em `/login` | Rewrite ausente/alterado no `vercel.json` |
| `redirect_uri_mismatch` | URL da Vercel não está nas Redirect URLs do Supabase |
| Volta para `/login` em vez de `/complete-profile` | Sessão não persistiu: conferir `detectSessionInUrl` e cookies do navegador |
| Build falha por versão de Node | Conferir `engines.node` (`22.x`) |
