# Segurança — estado após o endurecimento (28/11/2026)

Este documento registra o que mudou no código/banco e o que **precisa ser feito
manualmente** no Supabase/Vercel. Nenhuma credencial deve ser colada neste
repositório.

## 1. Rotação obrigatória de chaves já expostas

Foram removidas chaves VAPID privadas que estavam em `docs/push-setup.md` e
`docs/deploy.md`. Como estavam versionadas, a remoção do arquivo atual **não**
apaga o histórico do Git.

Faça agora:

1. Gere um par VAPID novo (comando em `docs/push-setup.md`, seção 3).
2. Atualize no Supabase: `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY`.
3. Atualize na Vercel: `EXPO_PUBLIC_VAPID_PUBLIC_KEY` e faça um redeploy.
4. Peça às cliente(s) para desativar e reativar as notificações no perfil, para
   assinar novamente com a nova chave pública.
5. Considere revogar/rotacionar também qualquer outro segredo que tenha sido
   colado em documentação ou histórico.

## 2. Edge Function `send-reminders`

- `CRON_SECRET` agora é **obrigatório**. Sem ele a função responde `500` e não
  envia nada.
- O chamador deve enviar `Authorization: Bearer <segredo>`. O cabeçalho legado
  `x-cron-secret` ainda é aceito temporariamente.
- A comparação usa tempo constante e as mensagens de erro são genéricas.
- Há limite em memória de 10 chamadas por IP por minuto por instância.

No Supabase:

```powershell
supabase secrets set CRON_SECRET=<segredo-aleatorio-com-32-caracteres-ou-mais>
supabase functions deploy send-reminders --no-verify-jwt
```

O `--no-verify-jwt` é necessário: o cron envia `Authorization: Bearer
<CRON_SECRET>`, que não é um JWT do Supabase. A própria função valida o segredo
antes de processar qualquer envio.

## 3. Cron com segredo no Vault

`database/07_push_cron.sql` e `database/18_security_hardening.sql` agora gravam
o segredo no **Supabase Vault** (`shs_cron_secret`) e o job lê o valor de lá.
O texto do segredo não fica em `cron.job`.

Antes de rodar os SQL:

- substitua `<CRON_SECRET>` pelo mesmo valor do secret da Edge Function;
- substitua `<PROJECT_REF>` por `ixbvejwhqfwucvqtgldy`;
- use um segredo de no mínimo 32 caracteres (o script valida isso).

Conferência (rode cada `select` separadamente — a CLI mostra apenas o último
resultado quando há vários em um lote):

```sql
select jobid, jobname, schedule, active from cron.job where jobname = 'send-push-reminders';
select name, created_at from vault.decrypted_secrets where name = 'shs_cron_secret';
```

A role usada pela CLI **não consegue ler** `decrypted_secret` do Vault. Guarde o
segredo em um cofre antes de aplicar o script: depois de gravado no Supabase ele
não pode mais ser recuperado daqui.

## 4. OAuth

- `src/lib/supabase.ts` usa `flowType: 'pkce'` e `detectSessionInUrl: false`.
- `app/auth/callback.tsx` aceita somente `code`, limpa a URL e nunca mostra
  mensagens brutas do provedor.
- Tokens em query/hash (`access_token`, `refresh_token`) são rejeitados.

No Supabase (**Authentication > URL Configuration**):

- mantenha apenas as URLs de retorno listadas em `docs/auth-setup.md`;
- remova wildcards amplos de produção como `https://*.vercel.app/**`;
- desligue fluxo implícito/híbrido se essa opção existir no painel;

No Google Cloud, o redirect continua apontando para o callback do Supabase —
não mude.

## 5. Login, cadastro e agendamentos

- O limite real de login/cadastro fica no **Supabase Auth**. Configure rate
  limits no painel; o resfriamento no navegador é apenas auxiliar e pode ser
  burlado.
- CAPTCHA **ativo** neste projeto (provider `turnstile`, confirmado em 11/12/2026).
  O widget do Cloudflare Turnstile aparece na web em `/admin-login`
  (login por senha e passkey) e em `/login` quando há uma chave de acesso
  disponível. O token vai em `signInAdminWithPassword`, `signInAdminWithPasskey`
  e `signInWithPasskey`. A Site Key pública fica em
  `EXPO_PUBLIC_TURNSTILE_SITE_KEY` (Vercel, tipo **Config**); a Secret Key fica
  apenas em **Authentication → Protection** no Supabase.
- Sem o `captchaToken`, o login por senha e a autenticação por passkey falham
  (refresh de sessão e OAuth não são afetados).
- Builds nativos não renderizam o widget. Com o CAPTCHA ligado, o primeiro
  acesso administrativo no app usa **Google** (OAuth não passa pelo CAPTCHA);
  a sessão fica salva no aparelho e a biometria pode ser ativada. E-mail/senha
  no app nativo exige adaptação separada (ex.: Turnstile em WebView) e hoje
  falha com `captcha_failed`.
- `get_busy_intervals` aceita no máximo 62 dias por consulta.
- Uma cliente autenticada pode criar no máximo 10 agendamentos por hora;
  administradoras ficam de fora.

## 6. Fotos antes/depois

- `service-images` agora é **privado**, com limite de 5 MB e apenas
  JPEG/PNG/WebP.
- O banco passa a guardar **caminhos**; o app gera URLs assinadas de 1 hora na
  leitura (`src/services/service-images.ts`).
- URLs públicas antigas são convertidas para caminhos por
  `database/18_security_hardening.sql` — os arquivos permanecem no mesmo bucket.
- Somente a administradora envia/edita/remove fotos.
- A leitura do cliente depende da política `service_images_auth_read`. Ela usa
  `storage.foldername(storage.objects.name)` para achar o serviço pelo primeiro
  nível da pasta; usar `name` solto dentro do subquery resolve para
  `services.name` e quebra a assinatura para clientes.

Depois de rodar o script 18, confira na vitrine se as fotos continuam visíveis
para uma cliente logada.

Se uma foto não abrir, rode `database/19_photo_diagnostics.sql` e ligue o
diagnóstico em **Admin Manager → Diagnóstico de fotos**. Com ele ativo, ao clicar
na foto a vitrine mostra o status HTTP, o tipo/tamanho informados pelo servidor,
erros de CSP e falhas na renovação da URL assinada — sem exibir o token da URL.
A alteração do flag é auditada pelo trigger de `salon_settings`. **Desative o
diagnóstico depois de investigar.**

## 6.1 Aviso de novo agendamento (Web Push)

- A Edge Function `send-admin-push` usa o **mesmo `CRON_SECRET`** da
  `send-reminders`; não há segredo novo.
- O modo `test` aceita apenas o JWT de uma sessão `admin`/`admin_manager` e envia
  somente para os aparelhos do próprio usuário.
- A fila `admin_notifications` tem leitura restrita a `is_admin()` e escrita
  apenas por `service_role`/trigger `security definer`.
- O claim é atômico (`claim_admin_notifications`) para o trigger e o cron não
  duplicarem o envio.
- A notificação nunca bloqueia a criação do agendamento: `pg_net` é assíncrono e
  a chamada fica em bloco de exceção.
- Configuração completa em `docs/admin-push.md`.

## 7. Auditoria

Passam a ser auditados: `salon_settings`, `services`, `blocked_slots`,
`expenses` e `loyalty_redemptions`. O log registra **quais colunas mudaram**,
nunca os valores — evita CPF e observações dentro de `admin_audit_log`.

## 8. Web

- `public/sw.js` cacheia só o shell e assets estáticos. Rotas `/login`,
  `/admin-login` e `/auth/callback` nunca são interceptadas/cacheadas.
- `vercel.json` adiciona CSP, `X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, `Permissions-Policy` e `Cache-Control: no-store` no callback.

Após o deploy, confirme no DevTools que não há erros de CSP no console e que o
login social ainda funciona.

## 9. Dependências

`npm audit` (incluindo dependências de build do Expo) aponta 6 ocorrências
transitivas: `cross-spawn@7.0.6` (crítica), `minimatch@11.0.9`, `node-forge@1.4.3`
e `terser@5.51.2` (moderada). Todas vêm de ferramentas de build/CLI do Expo
(`@expo/cli`, `@expo/image-utils`, `metro-minify-terser`, `@expo/fingerprint`),
não do código empacotado para o usuário final. O `override` de `minimatch`
continua necessário para evitar o downgrade quebrável do Expo; avaliar
`npm audit fix` em uma janela de manutenção antes de subir versões do Expo.
Typecheck, testes e export web passaram com esse conjunto.

## 10. Fora do escopo desta rodada

- Sessão web continua em AsyncStorage/localStorage. Migrar para cookies
  `HttpOnly + Secure + SameSite` exigiria SSR e mudaria a arquitetura PWA.
- A proteção de deployment da Vercel permanece `vercel_authentication`;
  nenhum bypass foi recriado.
- Login Apple e linha do tempo visual (Etapa B) continuam desativados/em
  standby.

## 11. Biometria e passkeys (11/12/2026)

- **Biometria local (nativo):** `expo-local-authentication` + `expo-secure-store`
  libera a sessão já persistida neste aparelho. A preferência é guardada por
  usuário (`studiohelen.biometric-unlock.<uuid>`), não é uma credencial de
  servidor e é oferecida apenas a `admin`/`admin_manager`.
- **Passkeys (web):** usa a API de passkeys do Supabase Auth (WebAuthn) com
  credenciais descobríveis. Exige HTTPS e está **habilitado** no projeto desde
  11/12/2026 (RP ID `studiohelensantos.vercel.app`, origem
  `https://studiohelensantos.vercel.app`; detalhes em `docs/auth-setup.md`).
  O login administrativo por passkey valida o papel e encerra a sessão local se
  a conta não for da administração.
- Nenhum segredo novo é versionado; a configuração de RP/origens fica no painel
  do Supabase.
