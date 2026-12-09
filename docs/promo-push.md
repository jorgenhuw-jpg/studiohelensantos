# Promoções por Web Push — administração

Notificação promocional gratuita enviada pela administração (`admin` e
`admin_manager`) para as clientes que ativaram o Web Push no aparelho. O envio
abre o app direto na página de agendamento.

> Nenhuma chave privada ou segredo deve ser colado neste repositório. O envio
> usa os secrets já configurados no Supabase.

## Como funciona

```
Administração escreve a promoção
        │  (tela /admin/promotions)
        ▼
Edge Function send-promo-push   (modo test | send)
        │  valida o JWT e o papel no servidor
        │  aplica limites de 2 min / 5 por dia
        ▼
Web Push (VAPID) → clientes com inscrição ativa
        │
        ▼
promo_campaigns (histórico + contadores)
```

- A promoção **só** alcança clientes com inscrição de push ativa. Não usa
  WhatsApp, Telegram ou e-mail.
- O link é fixo em `/client/booking` (não é campo livre), o que evita phishing.
- A chave privada VAPID fica apenas nos secrets da Edge Function; o navegador
  recebe só a chave pública.
- A entrega é **at-least-once** e os contadores indicam o envio ao serviço de
  push, não a leitura pela cliente.

## Pré-requisitos

- Web Push já configurado (`docs/push-setup.md`): secrets `VAPID_PUBLIC_KEY`,
  `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` e `EXPO_PUBLIC_VAPID_PUBLIC_KEY`.
- Migração `database/23_promo_push.sql` aplicada.
- Edge Function `send-promo-push` publicada.

## 1. Rodar a migração

Abra `database/23_promo_push.sql` no SQL Editor do Supabase e execute. O script
não tem placeholders e é idempotente. Ele cria:

- tabela `promo_campaigns` (histórico e auditoria), com leitura apenas para
  `admin` / `admin_manager`;
- RPC `count_promo_recipients()`, que conta as clientes distintas com push
  ativo (restrita à administração).

A escrita na tabela é feita somente pela Edge Function com `service_role`.

Conferência:

```sql
select count(*) from public.promo_campaigns;
select public.count_promo_recipients();
```

## 2. Publicar a Edge Function

```powershell
supabase functions deploy send-promo-push --remote=ixbvejwhqfwucvqtgldy --no-verify-jwt --use-api --yes
```

A função fica em:
`https://ixbvejwhqfwucvqtgldy.supabase.co/functions/v1/send-promo-push`.

Ela valida o access token da sessão com `supabase.auth.getUser()` e confere no
banco se o papel é `admin` ou `admin_manager`. Não confie apenas no botão
escondido: a checagem acontece no servidor.

## 3. Acessar a tela

A tela é compartilhada pelos dois papéis:

- **Admin Manager → Promoções**;
- **Configurações → Promoções** (administradora).

A rota é `/admin/promotions` e fica dentro do `AuthGate` de
`app/admin/_layout.tsx`.

A tela mostra:

- quantas clientes têm notificações ativas;
- a lista de todas as clientes, com filtros **Todas / Ativas / Inativas** e o
  status de notificação de cada uma;
- título e mensagem com prévia da notificação;
- **Enviar teste para este aparelho** (vai só para os aparelhos do próprio
  usuário logado);
- **Enviar para N cliente(s)**, com confirmação;
- histórico com data, status e contadores (`sent`, `failed`, `removed`).

## 4. Limites e segurança

- Título: até **60** caracteres.
- Mensagem: até **180** caracteres.
- Link fixo: `/client/booking`.
- **1 envio a cada 2 minutos** por conta.
- **5 envios por dia** por conta (dia UTC).
- Inscrições que respondem `404`/`410` (aparelho desinstalado ou permissão
  revogada) são removidas automaticamente.
- Cliente pode desativar as notificações em **Perfil → Notificações**.
- O histórico é somente leitura pelo app; não há policy de escrita para
  `authenticated`.

## 5. Teste recomendado

1. Abra a tela no aparelho da administração com push ativo.
2. Escreva um título e uma mensagem.
3. Use **Enviar teste para este aparelho** e confirme a notificação.
4. Toque na notificação e verifique se abre `/client/booking`.
5. Só então faça um envio real para as clientes inscritas.
6. Confira o histórico e os contadores em `promo_campaigns`.

## 6. Ampliar o alcance

O Web Push depende do opt-in da cliente. Para aumentar a base:

- O app da cliente mostra o convite **“Receba promoções exclusivas — ative as
  notificações”** na tela inicial, com opção **Agora não** (dispensa persistida
  no aparelho).
- **iPhone/iPad:** é necessário instalar o PWA na tela de início (iOS 16.4+).
- A permissão pode ser revogada a qualquer momento nas configurações do
  navegador; nesse caso a inscrição deixa de receber.
- Ao abrir o app, a inscrição é conferida: se a chave VAPID mudou (rotação), a
  inscrição antiga é removida do navegador e do banco e uma nova é criada
  automaticamente, desde que a permissão continue concedida.

## Modelo de dados

`public.promo_campaigns`:

| Coluna | Uso |
| --- | --- |
| `created_by` | conta `admin` / `admin_manager` que enviou |
| `title`, `body` | conteúdo da notificação |
| `url` | destino fixo `/client/booking` |
| `recipients` | inscrições consideradas no envio |
| `sent` | envios aceitos pelo serviço de push |
| `failed` | falhas de entrega |
| `removed` | inscrições inválidas removidas (404/410) |
| `status` | `sending`, `sent`, `partial` ou `failed` |
| `last_error` | último erro relevante, quando houver |
| `created_at`, `completed_at` | início e fim do processamento |

## Solução de problemas

| Sintoma | Causa provável |
| --- | --- |
| `403` ao enviar | A conta não é `admin` nem `admin_manager`. |
| `429` "Aguarde 2 minutos" | Já houve um envio nos últimos 2 minutos por esta conta. |
| `429` "Limite diário atingido" | 5 envios já feitos hoje (UTC). |
| "Nenhuma cliente com notificações ativas" | Nenhuma cliente ativou o Web Push; incentive o convite no app. |
| `sent` menor que `recipients` | Alguns aparelhos falharam; veja `last_error` no histórico. |
| `last_error` com `HTTP 403` | Inscrição antiga após troca da chave VAPID. Peça para a cliente reabrir o app (a renovação é automática) ou desativar/reativar as notificações no perfil. |
| Notificação não abre a página | O service worker (`sw.js`) precisa estar registrado e atualizado. |
| iPhone não recebe | PWA não instalado na tela de início ou iOS anterior ao 16.4. |
| Tela sem histórico | Migração 23 não aplicada ou RLS bloqueando a leitura fora da administração. |
| Função responde erro de configuração | Secrets VAPID ausentes na Edge Function. |
