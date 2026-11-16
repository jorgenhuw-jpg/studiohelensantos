# Autenticação — configuração no Supabase

Guia para deixar o login da **cliente (Google/Apple)** e o login da
**administradora (e-mail/senha + biometria)** funcionando no app.

Projeto Supabase deste app: `https://ixbvejwhqfwucvqtgldy.supabase.co`

---

## 1. URLs de redirecionamento do app

O app usa estas URLs de retorno:

| Ambiente | URL de retorno |
|---|---|
| Web (dev) | `http://localhost:8081/auth/callback` |
| Web (produção) | `https://SEU-DOMINIO.com/auth/callback` |
| Build nativo (scheme do app) | `studiohelen://auth/callback` |
| Expo Go (desenvolvimento) | `exp://SEU-IP:8081/--/auth/callback` |

No painel: **Authentication > URL Configuration**.

- **Site URL**: use a URL principal. Em desenvolvimento:
  `http://localhost:8081`. Em produção, o domínio da Vercel/Netlify.
- **Redirect URLs** (adicione todas, uma por linha):
  ```
  http://localhost:8081/auth/callback
  http://localhost:8081/**
  studiohelen://auth/callback
  exp://**
  https://SEU-DOMINIO.com/auth/callback
  ```

> `exp://**` é necessário para testar o OAuth pelo **Expo Go**. Em build
> standalone, o retorno é `studiohelen://auth/callback` (definido em
> `app.json > scheme`).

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

## 3. Apple

> Requer conta **Apple Developer Program** (paga). Sem ela, o botão Apple
> exibirá erro de provedor não habilitado — o login Google continua funcionando.

### 3.1 Apple Developer

1. Em <https://developer.apple.com/account>, crie um **App ID** com a
   capability **Sign in with Apple** (ex.: `com.studiohelen.santos`).
2. Crie uma **Services ID** (ex.: `com.studiohelen.santos.web`) e configure:
   - **Domains and Subdomains**: `ixbvejwhqfwucvqtgldy.supabase.co`
   - **Return URLs**:
     `https://ixbvejwhqfwucvqtgldy.supabase.co/auth/v1/callback`
3. Crie uma **Key** com **Sign in with Apple** habilitado e baixe o arquivo
   `.p8` (guarde-o; só pode ser baixado uma vez).
4. Anote: **Team ID**, **Key ID**, **Services ID** e o conteúdo do `.p8`.

### 3.2 Supabase

1. **Authentication > Providers > Apple**: habilite.
2. Preencha **Services ID**, **Team ID**, **Key ID** e cole a chave `.p8`.
3. Salve.

---

## 4. Login da administradora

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

### Como funciona a biometria

- **Android/iOS (app instalado)**: depois do primeiro login por e-mail/senha,
  o app guarda apenas uma **preferência local** (SecureStore) de que o painel
  deve ser desbloqueado com Face ID / impressão digital. A sessão do Supabase
  continua persistida; a biometria protege o acesso ao app naquele aparelho.
- **Navegador/PWA**: o acesso é sempre por **e-mail e senha** (fallback
  seguro). A opção de biometria não aparece no web.
- **Limitação conhecida**: não é um passkey WebAuthn verificado pelo servidor.
  O Supabase tem suporte a **passkeys ainda experimental** e exigiria plugins
  nativos + configuração de Relying Party; foi deliberadamente adiado para não
  comprometer a estabilidade desta etapa. O desbloqueio biométrico local já
  atende ao fluxo "acesso rápido e protegido" no celular.

---

## 5. Fluxo implementado

```
Abrir app
  │
  ├─ Sessão existente?
  │    ├─ Não → /login (Google/Apple) ou /admin-login (e-mail/senha)
  │    └─ Sim → carrega perfil
  │
  ├─ role = admin
  │    ├─ biometria ativada no aparelho → tela de bloqueio (Face ID/digital)
  │    └─ senão → /admin (AdminTabs)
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

## 6. Teste rápido

1. `npm run web`
2. Abra `http://localhost:8081/login`.
3. Clique em **Continuar com Google** → escolha a conta → deve voltar para
   `/auth/callback` e cair em `/complete-profile` (primeiro acesso) ou
   `/client`.
4. Preencha o cadastro e confirme o redirecionamento para as abas da cliente.
5. Abra `http://localhost:8081/admin-login`, entre com a conta da Helen e
   confirme o redirecionamento para `/admin`.
6. No celular (app instalado), saia e abra novamente: o painel deve pedir
   biometria.

---

## 7. Problemas comuns

| Sintoma | Causa provável | Solução |
|---|---|---|
| `provider is not enabled` | Provedor desligado no Supabase | Habilite em Authentication > Providers |
| `redirect_uri_mismatch` (Google) | URI do Supabase não cadastrada no Google | Cadastre `https://<ref>.supabase.co/auth/v1/callback` |
| Volta para o login sem sessão | URL de retorno fora da allowlist | Adicione a URL em Authentication > URL Configuration |
| `Esta conta não tem acesso ao painel` | Conta sem `role = 'admin'` | Rode o `update` no SQL Editor |
| Biometria não aparece no celular | Aparelho sem digital/Face ID cadastrado ou Expo Go | Configure a biometria no sistema e use build nativo |
| Login Apple falha só no Android/web | Services ID/return URL incorretos | Revise a configuração Apple |

---

## 8. Arquivos relacionados

- `src/services/auth.ts` — OAuth, callback e login da admin
- `src/services/users.ts` — leitura/criação/atualização do perfil
- `src/services/biometrics.ts` — suporte, preferência e desbloqueio local
- `src/store/auth-context.tsx` — sessão, perfil, bloqueio e guards
- `src/components/auth/AuthGate.tsx` — proteção das áreas client/admin
- `app/auth/callback.tsx` — retorno do OAuth
- `app/(auth)/login.tsx`, `app/(auth)/admin-login.tsx`,
  `app/(auth)/complete-profile.tsx`
