# Autenticação — configuração no Supabase

Guia para deixar o login da **cliente (Google)** e o login da
**administradora (e-mail/senha)** funcionando no app.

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
   Ative o CAPTCHA no Supabase somente após o deploy com o widget, senão o login
   falha. O widget não aparece em builds nativos.

### Acesso Administrativo

O painel usa **somente e-mail e senha** (Supabase Auth). Não há desbloqueio
biométrico nesta versão: o recurso foi **removido em 16/11/2026** por decisão do
projeto, para simplificar a Etapa 2.

- A sessão continua persistida (AsyncStorage) e renovada automaticamente, então
  a Helen permanece logada até tocar em **Sair**.
- Se a biometria voltar a ser desejada, ela pode ser reintroduzida como melhoria
  da Etapa 6/7 — o histórico está no Git (commits `3217abf`…`1f0dc00`).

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

---

## 6. Problemas comuns

| Sintoma | Causa provável | Solução |
|---|---|---|
| `provider is not enabled` | Provedor desligado no Supabase | Habilite em Authentication > Providers |
| `redirect_uri_mismatch` (Google) | URI do Supabase não cadastrada no Google | Cadastre `https://<ref>.supabase.co/auth/v1/callback` |
| Volta para o login sem sessão | URL de retorno fora da allowlist | Adicione a URL em Authentication > URL Configuration |
| `Esta conta não tem acesso ao painel` | Conta sem `role = 'admin'` | Rode o `update` no SQL Editor |

---

## 7. Arquivos relacionados

- `src/services/auth.ts` — OAuth, callback e login da admin
- `src/services/users.ts` — leitura/criação/atualização do perfil
- `src/store/auth-context.tsx` — sessão, perfil e guards
- `src/components/auth/AuthGate.tsx` — proteção das áreas client/admin
- `app/auth/callback.tsx` — retorno do OAuth
- `app/(auth)/login.tsx`, `app/(auth)/admin-login.tsx`,
  `app/(auth)/complete-profile.tsx`
