# Aviso de novo agendamento (Web Push) — administração

Notificação gratuita para os aparelhos da administração sempre que um
agendamento é criado — pela cliente ou pela própria administradora. Não usa
WhatsApp e não tem custo por mensagem.

> Nenhuma chave privada ou segredo deve ser colado neste repositório. Os valores
> abaixo são placeholders.

## Como funciona

```
Cliente/admin cria agendamento
        │
        ▼
INSERT em appointments
        │
        ▼ (trigger AFTER INSERT, assíncrono)
public.enqueue_admin_notification()
        │  grava na fila admin_notifications
        │  e chama pg_net http_post
        ▼
Edge Function send-admin-push  (modo process)
        │  claim atômico da fila (evita duplicidade)
        ▼
Web Push (VAPID) → todos os aparelhos inscritos de admin/admin_manager
```

- A reserva **nunca** falha por causa da notificação: o `pg_net` é assíncrono e
  a chamada fica dentro de um bloco de exceção.
- A fila `admin_notifications` tem **1 linha por agendamento** (idempotência).
- Um cron a cada 5 minutos reprocessa a fila — cobre falhas do aviso imediato e
  linhas presas em `processing`.
- Entregas são **at-least-once**: em caso raro de queda no meio do envio, o
  mesmo aviso pode chegar duas vezes.

## Pré-requisitos

Já configurados pelo `docs/push-setup.md`:

- secrets `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` e `CRON_SECRET`;
- segredo `shs_cron_secret` no Supabase Vault (criado por `07_push_cron.sql` ou
  `18_security_hardening.sql`);
- `EXPO_PUBLIC_VAPID_PUBLIC_KEY` na Vercel.

## 1. Publicar a Edge Function

```powershell
supabase functions deploy send-admin-push --no-verify-jwt
```

O `--no-verify-jwt` é necessário porque o cron envia
`Authorization: Bearer <CRON_SECRET>`, que não é um JWT do Supabase. A própria
função valida o segredo (modo `process`) ou o JWT + papel (modo `test`).

A função fica em:
`https://ixbvejwhqfwucvqtgldy.supabase.co/functions/v1/send-admin-push`.

Ela usa os mesmos secrets da `send-reminders`; não é preciso criar outro.

## 2. Rodar as migrações

1. Abra `database/21_admin_push.sql`.
2. Substitua `<PROJECT_REF>` por `ixbvejwhqfwucvqtgldy`.
3. Rode no SQL Editor do Supabase.
4. Rode também `database/22_push_subscription_transfer.sql` (não tem placeholders).

O script 21 cria:

- tabela `admin_notifications` (fila + log), com RLS de leitura só para admin;
- RPC `claim_admin_notifications` (claim atômico usado pela função);
- trigger `appointments_notify_admin` em `appointments`;
- job `send-admin-push` a cada 5 minutos, lendo o segredo do Vault.

O script 22 cria a RPC `save_push_subscription`, que grava/transfere a inscrição
do navegador para a conta autenticada. Sem ela, ativar as notificações em um
aparelho que já estava inscrito em outra conta falha na RLS.

Conferência:

```sql
select jobid, jobname, schedule, active from cron.job where jobname = 'send-admin-push';
select status, count(*) from public.admin_notifications group by status;
```

## 3. Ativar no aparelho da administradora

No app: **Admin Manager → Notificações** ou **Configurações → Notificações →
Avisar novos agendamentos**. A tela vale para as contas `admin` e
`admin_manager`; cada aparelho precisa ser ativado separadamente.

- Todos os aparelhos inscritos recebem o aviso de **qualquer** agendamento novo,
  criado pela cliente ou pela administradora.
- Autorize a permissão de notificação quando o navegador pedir.
- Use **Enviar notificação de teste** para confirmar (o teste vai só para os
  aparelhos do próprio usuário logado).
- Repita em cada aparelho que deve receber os avisos (celular, tablet, desktop).
- **iPhone/iPad:** instale o PWA na tela de início (iOS 16.4+) antes de ativar.

## Testes por linha de comando

Modo `process` (mesmo segredo do cron):

```powershell
curl -X POST https://ixbvejwhqfwucvqtgldy.supabase.co/functions/v1/send-admin-push `
  -H "Content-Type: application/json" `
  -H "Authorization: Bearer <CRON_SECRET>" `
  -d "{\"mode\":\"process\"}"
```

Resposta esperada: `{ "ok": true, "processed": ..., "sent": ..., "failed": ... }`.

Modo `test` exige o **access token da sessão** (não o `CRON_SECRET`) e só envia
para os aparelhos do próprio usuário:

```powershell
curl -X POST https://ixbvejwhqfwucvqtgldy.supabase.co/functions/v1/send-admin-push `
  -H "Content-Type: application/json" `
  -H "Authorization: Bearer <ACCESS_TOKEN_DO_ADMIN>" `
  -d "{\"mode\":\"test\"}"
```

## Solução de problemas

| Sintoma | Causa provável |
| --- | --- |
| Função responde `401` no modo `process` | `CRON_SECRET` da função diferente do valor no Vault (`shs_cron_secret`). |
| Função responde `403` no modo `test` | A conta não é `admin` nem `admin_manager`. |
| `sent: 0` / "Nenhuma inscrição ativa" | Nenhum aparelho ativou as notificações, ou a inscrição foi removida (404/410). |
| Notificação não aparece no iPhone | PWA não instalado na tela de início ou iOS anterior ao 16.4. |
| Agendamento criado mas nada na fila | Migração 21 não rodou ou trigger `appointments_notify_admin` ausente. |
| "Não foi possível salvar a inscrição" ao ativar | Migração 22 não rodou, ou o aparelho já estava inscrito em outra conta (a RPC agora transfere para admin/manager). |
| "Este aparelho já está inscrito em outra conta" | Um cliente tentou ativar em um aparelho cujo endpoint pertence a outra conta. Desative nessa conta ou entre com uma conta `admin`/`admin_manager`. |
| Fila parada em `pending` | Job `send-admin-push` inativo ou função não publicada. |
| Fila parada em `processing` | Função caiu no meio; o claim a cada 5 min devolve para `failed` após 10 min. |
