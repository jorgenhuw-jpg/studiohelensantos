# Autenticação — configuração no Supabase

Guia para deixar o login da **cliente (Google/passkey)** e o login da
**administradora (e-mail/senha, biometria no app e passkey na web)**
funcionando no app.

Projeto Supabase deste app: `https://ixbvejwhqfwucvqtgldy.supabase.co`

---

## 1. URLs de redirecionamento do app

O app usa estas URLs de retorno:

| Ambiente | URL de retorno |
|---|---|
| Web (dev) | `http://localhost:8081/auth/callback` |
| Web (produção) | `https://studiohelensantos.vercel.app/auth/callback` |
| Build nativo (scheme do app) | `studiohelen://auth/callback` |
| Expo Go (desenvolvimento) | `exp://SEU-IP:8081/--/auth/callback` |

No painel: **Authentication > URL Configuration**.

- **Site URL**: use a URL principal. Em desenvolvimento:
  `http://localhost:8081`. Em produção:
  `https://studiohelensantos.vercel.app`.
- **Redirect URLs** (adicione todas, uma por linha):
  ```
  http://localhost:8081/auth/callback
  studiohelen://auth/callback
  exp://**
  https://studiohelensantos.vercel.app/auth/callback
  ```

> Não mantenha `https://*.vercel.app/**` nem wildcards de produção: qualquer
> deploy de preview poderia receber o código de autorização. `exp://**` é
> necessário para testar no **Expo Go**; em build standalone o retorno é
> `studiohelen://auth/callback` (definido em `app.json > scheme`).
>
> O app usa **PKCE** (`flowType: 'pkce'`). Se o provedor/Supabase tiver a opção
> de fluxo implícito/híbrido, deixe-a desligada: tokens em query/hash são
> rejeitados pelo callback.

---

## 2. Google

### 2.1 Google Cloud Console

1. Acesse <https://console.cloud.google.com/> e crie/selecione um projeto.
2. **APIs e serviços > Tela de consentimento OAuth**:
   - Tipo: **Externo**.
   - Preencha nome do app, e-mail de suporte e dados do desenvolvedor.
   - Em **Escopos**, adicione `.../auth/userinfo.email` e
     `.../auth/userinfo.profile`.
   - Em **Usuários de teste**, adicione o e-mail da Helen enquanto o app
     estiver em modo de teste (ou publique o app).
3. **APIs e serviços > Credenciais > Criar credenciais > ID do cliente OAuth**:
   - Tipo: **Aplicativo da Web**.
   - **Origens JavaScript autorizadas**:
     ```
     http://localhost:8081
     https://SEU-DOMINIO.com
     ```
   - **URIs de redirecionamento autorizados** (importante: é a URL do
     **Supabase**, não a do app):
     ```
     https://ixbvejwhqfwucvqtgldy.supabase.co/auth/v1/callback
     ```
4. Copie **Client ID** e **Client Secret**.

### 2.2 Supabase

1. **Authentication > Providers > Google**: habilite.
2. Cole **Client ID** e **Client Secret**.
3. Salve (**Save**).

---

## 3. Login da administradora

1. **Authentication > Users > Add user > Create new user**.
2. Informe e-mail e senha da Helen e marque **Auto Confirm User**.
3. O trigger do banco cria o perfil em `public.users` como `client`.
   Promova para admin no **SQL Editor**:

   ```sql
   update public.users
   set role = 'admin'
   where email = 'EMAIL-DA-HELEN';

   select id, name, email, role from public.users;
   ```

4. O app bloqueia o login administrativo de contas que não tenham
   `role = 'admin'` (a sessão é encerrada e uma mensagem é exibida).
5. Na web, o login administrativo usa Cloudflare Turnstile: a Site Key pública
   fica em `EXPO_PUBLIC_TURNSTILE_SITE_KEY` e o token é enviado ao Supabase.
   O CAPTCHA **está ativo** neste projeto (provider `turnstile`). O widget não
   aparece em builds nativos, então o login administrativo nativo por
   e-mail/senha não funciona enquanto o CAPTCHA estiver ligado. Por isso o
   primeiro acesso no app nativo é feito com **Google** (o OAuth não passa pelo
   CAPTCHA): a sessão fica salva no aparelho e a biometria pode ser ativada.
   Contas sem identidade Google (ex.: `admin_manager` criada só com e-mail)
   precisam vincular uma conta Google no painel ou usar o PWA.

### Acesso Administrativo

Na web o painel aceita **e-mail e senha** e **passkeys**. No app nativo, o
**primeiro acesso é com Google**; depois disso, `admin` e `admin_manager` podem
ativar o **desbloqueio biométrico**. Na web/PWA, qualquer conta pode cadastrar
**passkeys** (chaves de acesso).

**Biometria — app nativo (Android/iOS)**

- Primeiro acesso no aparelho: **Continuar com Google** na tela de login
  administrativo. O Google não exige CAPTCHA e cria a sessão local.
- Opcional, disponível para `admin` e `admin_manager`. Pode ser ativada na tela
  de login administrativo ou em **Configurações → Segurança**.
- É um **desbloqueio local**: reaproveita a sessão já persistida no aparelho e
  não substitui a autenticação no Supabase.
- O bloqueio acontece **uma vez ao abrir o app** (cold start). Voltar de outro
  aplicativo não pede a biometria novamente.
- Se a validação falhar/cancelar, a tela oferece **Entrar com e-mail e senha**,
  que encerra a sessão local e volta ao login.
- Exige sensor e digital/rosto cadastrados. Só funciona em build real
  (EAS/dev build/APK); o Expo Web não tem acesso ao sensor.

**Passkeys (WebAuthn) — web/PWA**

- Botão **Entrar com chave de acesso** em `/admin-login` (administração) e
  `/login` (clientes). O cadastro e a remoção ficam em
  **Configurações → Segurança** (admin) e **Meu perfil** (cliente).
- Já habilitado neste projeto em **Authentication → Passkeys**:
  - **RP Display Name:** `Studio Helen Santos`
  - **RP ID:** `studiohelensantos.vercel.app`
  - **Origem permitida:** `https://studiohelensantos.vercel.app`
- WebAuthn exige que a origem pertença ao RP ID. Por isso `localhost` **não**
  funciona junto do RP ID de produção: para testar em desenvolvimento, troque
  temporariamente o **RP ID** para `localhost` e a origem para
  `http://localhost:8081` (não dá para manter os dois ao mesmo tempo).
- Exige HTTPS (ou localhost) e navegador compatível: Chrome no Android, Safari
  no iPhone/iPad 16.4+ com o app instalado na tela de início, etc.
- O cadastro exige usuário autenticado com e-mail confirmado. O login por
  passkey identifica a conta sem pedir e-mail e, no acesso administrativo, o
  papel é validado antes de abrir o painel.
- Se o CAPTCHA do Supabase estiver ativo (é o caso hoje: `turnstile`), o
  Turnstile também é exigido na autenticação por passkey; o app já envia esse
  token nas duas telas de login.
- A sessão continua persistida (AsyncStorage) e renovada automaticamente.

> As passkeys estão habilitadas neste projeto. Se forem desligadas no painel, o
> botão de chave de acesso exibe uma mensagem amigável e o login por
> senha/Google segue funcionando normalmente.

---

## 4. Fluxo implementado

```
Abrir app
  │
  ├─ Sessão existente?
  │    ├─ Não → /login (Google) ou /admin-login (e-mail/senha)
  │    └─ Sim → carrega perfil
  │
  ├─ role = admin
  │    └─ /admin (AdminTabs)
  │
  └─ role = client
       ├─ perfil incompleto → /complete-profile
       │    (Nome completo, WhatsApp, CPF com validação, nascimento)
       └─ completo → /client (ClientTabs)
```

- CPF é validado matematicamente no app (`src/utils/cpf.ts`) e tem
  **unicidade garantida no banco** (índice `users_cpf_unique`).
- WhatsApp e CPF são gravados **somente com dígitos**; a máscara fica na UI.
- O perfil é criado automaticamente pelo trigger `handle_new_auth_user`.
- Se o usuário já tem conta mas foi criado antes do trigger, o app usa
  `ensureProfile` para criar o perfil no primeiro acesso.

---

## 5. Teste rápido

1. `npm run web`
2. Abra `http://localhost:8081/login`.
3. Clique em **Continuar com Google** → escolha a conta → deve voltar para
   `/auth/callback` e cair em `/complete-profile` (primeiro acesso) ou
   `/client`.
4. Preencha o cadastro e confirme o redirecionamento para as abas da cliente.
5. Abra `http://localhost:8081/admin-login`, entre com a conta da Helen e
   confirme o redirecionamento para `/admin`.
6. **Passkeys (web):** entre logada e cadastre uma chave em **Meu perfil**
   (cliente) ou **Configurações → Segurança** (admin). Depois saia e use
   **Entrar com chave de acesso** na tela de login.
7. **Biometria (nativo):** em um build real (EAS/dev build/APK), toque em
   **Continuar com Google** no login administrativo (primeiro acesso), ative o
   desbloqueio em **Configurações → Segurança**, feche o app e abra de novo —
   deve pedir a digital/rosto antes de mostrar o painel.

---

## 6. Problemas comuns

| Sintoma | Causa provável | Solução |
|---|---|---|
| `provider is not enabled` | Provedor desligado no Supabase | Habilite em Authentication > Providers |
| `redirect_uri_mismatch` (Google) | URI do Supabase não cadastrada no Google | Cadastre `https://<ref>.supabase.co/auth/v1/callback` |
| Volta para o login sem sessão | URL de retorno fora da allowlist | Adicione a URL em Authentication > URL Configuration |
| `Esta conta não tem acesso ao painel` | Conta sem `role = 'admin'` | Rode o `update` no SQL Editor |
| `Passkeys não estão habilitadas` | Recurso desligado no Supabase | Ative em Authentication > Passkeys e configure RP ID/origens |
| Passkey não aparece no iPhone | Safari fora do app instalado ou iOS < 16.4 | Instale o PWA na tela de início e atualize o sistema |
| Biometria indisponível no app | Expo Web, aparelho sem sensor ou sem digital/rosto cadastrado | Teste em build real e cadastre a biometria no celular |

---

## 7. Arquivos relacionados

- `src/services/auth.ts` — OAuth, callback, login da admin e login admin por passkey
- `src/services/biometrics.ts` — biometria local (nativo)
- `src/services/passkeys.ts` — cadastro/login/listagem/remoção de passkeys (web)
- `src/services/users.ts` — leitura/criação/atualização do perfil
- `src/store/auth-context.tsx` — sessão, perfil, guards e desbloqueio biométrico
- `src/components/auth/AuthGate.tsx` — proteção das áreas client/admin
- `src/components/auth/BiometricLockScreen.tsx` — tela de desbloqueio nativa
- `src/components/auth/PasskeyManager.tsx` — gestão de passkeys na web
- `app/auth/callback.tsx` — retorno do OAuth
- `app/(auth)/login.tsx`, `app/(auth)/admin-login.tsx`,
  `app/(auth)/complete-profile.tsx`
