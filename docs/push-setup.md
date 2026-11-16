# Push — configuração dos lembretes (Etapa 6)

Guia para ativar o envio real dos lembretes (24h e 2h antes do atendimento) via
Web Push. A assinatura do navegador e o service worker já estão no app.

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

## 3. Configurar os secrets da Edge Function

```powershell
supabase secrets set VAPID_PUBLIC_KEY=BAxToSw9HP2QseXGvl3ABN-haMVdeGMIvzKfsgqhCmLY6znBV-I7wcB_9X7Daipnb_7lgDup8N4K1sjmj5ugkpo
supabase secrets set VAPID_PRIVATE_KEY=vAQ3VfsZSLhXEcZDsGFZuxDjlyGCwMo8fnqh-SA2dIY
supabase secrets set VAPID_SUBJECT=mailto:contato@studiohelen.com
supabase secrets set CRON_SECRET=um-segredo-longo-e-aleatorio
```

> `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` são fornecidos automaticamente
> pela plataforma para a função.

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

A função será chamada a cada 15 minutos.

## 6. Testar

```powershell
curl -X POST https://ixbvejwhqfwucvqtgldy.supabase.co/functions/v1/send-reminders `
  -H "Content-Type: application/json" `
  -H "x-cron-secret: um-segredo-longo-e-aleatorio" `
  -d "{}"
```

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
- Login Apple permanece em standby (requer conta Apple Developer).
