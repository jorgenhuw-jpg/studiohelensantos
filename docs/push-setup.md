# Push — configuração dos lembretes (Etapa 6)

Guia para ativar o envio real dos lembretes (24h e 2h antes do atendimento) via
Web Push. A assinatura do navegador e o service worker já estão no app.

> Nenhuma chave privada ou segredo deve ser colado neste repositório. Os valores
> abaixo são placeholders: gere os seus e guarde apenas no Supabase/Vercel.

## 1. Instalar a CLI do Supabase (uma vez)

```powershell
npm install -g supabase
```

Confirme com `supabase --version`.

## 2. Vincular o projeto

```powershell
cd "C:\Users\jorgi\OneDrive\Documentos\Apps Jorge Rodrigues\Studio Helen Santos"
supabase login
supabase link --project-ref ixbvejwhqfwucvqtgldy
```

## 3. Gerar as chaves e configurar os secrets

Gere um par VAPID novo (a chave pública vai para o app; a privada fica só no Supabase):

```powershell
node -e "const w=require('web-push'); const k=w.generateVAPIDKeys(); console.log('PUBLIC='+k.publicKey); console.log('PRIVATE='+k.privateKey)"
```

Defina os secrets (substitua pelos valores gerados):

```powershell
supabase secrets set VAPID_PUBLIC_KEY=<CHAVE_PUBLICA_GERADA>
supabase secrets set VAPID_PRIVATE_KEY=<CHAVE_PRIVADA_GERADA>
supabase secrets set VAPID_SUBJECT=mailto:contato@studiohelen.com
supabase secrets set CRON_SECRET=<SEGREDO_ALEATORIO_COM_32_CARACTERES_OU_MAIS>
```

Gere o `CRON_SECRET` com:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

> `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` são fornecidos automaticamente
> pela plataforma para a função. A função agora exige `CRON_SECRET`: sem ele,
> responde `500` e não envia nada.

Se as chaves VAPID forem rotacionadas, as cliente(s) precisam desativar e
reativar as notificações no perfil para assinar novamente com a nova chave
pública. Atualize também `EXPO_PUBLIC_VAPID_PUBLIC_KEY` na Vercel e faça um
redeploy.

## 4. Publicar a Edge Function

```powershell
supabase functions deploy send-reminders
```

A função fica disponível em
`https://ixbvejwhqfwucvqtgldy.supabase.co/functions/v1/send-reminders`.

## 5. Agendar a execução (cron)

1. Abra `database/07_push_cron.sql`.
2. Substitua `<PROJECT_REF>` por `ixbvejwhqfwucvqtgldy` e `<CRON_SECRET>` pelo
   mesmo valor usado no passo 3.
3. Rode o script no SQL Editor do Supabase.

O script grava o segredo no **Supabase Vault** (com o nome `shs_cron_secret`) e
cria o job lendo o valor de lá — o texto do segredo não fica em `cron.job`.
A cada execução do script o segredo é rotacionado no Vault; mantenha o valor da
Edge Function alinhado. A função será chamada a cada 15 minutos.

## 6. Testar

```powershell
curl -X POST https://ixbvejwhqfwucvqtgldy.supabase.co/functions/v1/send-reminders `
  -H "Content-Type: application/json" `
  -H "Authorization: Bearer <SEGREDO_ALEATORIO_COM_32_CARACTERES_OU_MAIS>" `
  -d "{}"
```

O cabeçalho legado `x-cron-secret: <segredo>` ainda funciona temporariamente,
mas o padrão novo é `Authorization: Bearer`.

Resposta esperada: `{ "ok": true, "reminders24h": {...}, "reminders2h": {...} }`.

## Observação

- O navegador precisa ter aceitado as notificações (toggle no perfil da cliente).
- Apenas agendamentos com status `scheduled`/`confirmed` geram lembrete, e cada
  lembrete é enviado uma única vez (colunas `reminder_24h_sent_at` /
  `reminder_2h_sent_at`).
- Alertas imediatos para a administradora (novos agendamentos, confirmações,
  cancelamentos) não estão implementados nesta versão — podem ser adicionados
  via webhooks/Database Webhooks apontando para a mesma função com um payload
  de evento.
