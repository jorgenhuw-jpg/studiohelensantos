# Banco de dados — Studio Helen Santos

Scripts SQL versionados do Supabase (PostgreSQL). Todos são **idempotentes** e podem
ser reexecutados no SQL Editor sem duplicar tabelas, políticas ou seeds.

## Ordem de execução

Em **Supabase > SQL Editor > New query**, execute um arquivo por vez, nesta ordem:

| Ordem | Arquivo | Conteúdo |
|-------|---------|----------|
| 1 | `01_schema.sql` | Tipos (`user_role`, `appointment_status`), 8 tabelas, índices, triggers de `updated_at`, validação de serviços, criação automática de perfil e backfill |
| 2 | `02_rls.sql` | `is_admin()`, guardas de negócio e políticas de RLS de todas as tabelas |
| 3 | `03_seed.sql` | Configuração inicial do salão + os 10 serviços padrão (preços em R$ 0,00) |
| 4 | `04_storage.sql` | Bucket privado `service-images`, leitura autenticada por URL assinada e upload/edição/exclusão somente admin |
| 5 | `05_scheduling.sql` | RPC `get_busy_intervals` (com limite de 62 dias), rate limit de criação de agendamentos, gatilho `apply_appointment_outcome` (falta/conclusão + fidelidade) e RPC `waive_client_fine` |
| 6 | `06_push.sql` | Tabela `push_subscriptions` (Web Push) com RLS por usuário |
| 7 | `07_push_cron.sql` | Colunas de lembrete em `appointments`, extensões pg_cron/pg_net e agendamento da Edge Function com segredo no Vault |
| 8 | `08_loyalty.sql` | Fidelidade configurável (colunas em `salon_settings` e `services`) + tabela `loyalty_redemptions` + gatilho atualizado |
| 9 | `09_loyalty_discount.sql` | Desconto direto no agendamento, total histórico de pontos, aceite das regras e limites de troca |
| 10 | `10_admin_manager.sql` | Hierarquia `admin_manager > admin > client`, níveis do ranking editáveis, ferramenta de teste e log de auditoria |
| 11 | `11_fix_refresh_loyalty_next_min.sql` | Correção do `refresh_loyalty_next_min()` para funcionar com o `pg-safeupdate` do Supabase (salvar/excluir níveis) |
| 12 | `12_loyalty_promotional_packages.sql` | Pacotes promocionais fora do desconto e do crédito de pontos; em agendamento misto, desconto e pontos limitados à parte elegível |
| 13 | `13_service_categories.sql` | Categorias configuráveis (tabela `service_categories`), seed inicial, FK em `services.category`, RLS (leitura autenticada/escrita admin) |
| 14 | `14_reset_operational_data.sql` | **Destrutivo e opcional**: apaga agendamentos, fidelidade, anamneses, bloqueios, despesas, auditoria e push; preserva usuários, serviços, categorias e configuração |
| 15 | `15_promotional_package_validity.sql` | Vigência de pacotes promocionais (`promo_start_date`/`promo_end_date`), validação na escrita e pg_cron diário que desativa pacotes expirados |
| 16 | `16_delete_client.sql` | Exclusão de cadastro de cliente via RPC (Administradora e Admin Manager), com bloqueio de autoexclusão/perfis administrativos e auditoria |
| 17 | `17_date_overrides.sql` | Datas especiais: exceções por data específica que liberam ou fecham o atendimento, com horários próprios, RLS e auditoria |
| 18 | `18_security_hardening.sql` | Endurecimento em banco existente: storage privado, limites de agenda/texto, auditoria ampliada e segredo do cron no Vault |
| 19 | `19_photo_diagnostics.sql` | Flag de diagnóstico das fotos da vitrine, ligado/desligado somente pelo Admin Manager via RPC |
| 20 | `20_fix_audit_row_change.sql` | Hotfix de `audit_row_change()` (coluna `key` inexistente no `jsonb_object_keys`) |
| 21 | `21_admin_push.sql` | Fila `admin_notifications`, trigger de novo agendamento, RPC de claim e cron de 5 min para o Web Push da administração |
| 22 | `22_push_subscription_transfer.sql` | RPC `save_push_subscription`: grava/transfere a inscrição de push do navegador para a conta autenticada (resolve troca de conta no mesmo aparelho) |
| 23 | `23_promo_push.sql` | Histórico de promoções (`promo_campaigns`), RLS de leitura só para a administração e RPC `count_promo_recipients` (clientes com push ativo) |

> **Importante:** o script 18 exige substituir `<CRON_SECRET>` e `<PROJECT_REF>`.
> Ele também rotaciona o segredo do cron no Vault; configure o mesmo valor como
> secret `CRON_SECRET` da Edge Function antes de rodá-lo.
>
> O script 21 exige substituir `<PROJECT_REF>` (ref do projeto). Ele reaproveita o
> `CRON_SECRET` já existente no Vault e não cria segredo novo.

> Os arquivos usam `auth.users`, `storage.buckets` e `storage.objects`, que já existem
> em qualquer projeto Supabase. `gen_random_uuid()` é nativo no PostgreSQL 13+.
> As extensões `pg_cron`, `pg_net` e `supabase_vault` são criadas pelos scripts 7 e 18.

## Passo a passo

1. Crie um projeto em <https://supabase.com/dashboard>.
2. Rode os scripts 1 a 13, o 15, o 16, o 17 e o 18 na ordem acima. O script 14 é
   opcional e destrutivo; em bancos já migrados, execute apenas os scripts 15, 16,
   17, 18, 19, 20, 21, 22 e 23 uma vez (preenchendo os placeholders do 18 e do 21).
3. Crie a conta da administradora em **Authentication > Users > Add user**
   (e-mail + senha) ou faça o primeiro login social dela pelo app.
4. Promova a conta para admin (o trigger cria o perfil como `client`):

   ```sql
   update public.users
   set role = 'admin'
   where email = 'email-da-helen@exemplo.com';

   select id, name, email, role from public.users;
   ```

   A guarda `users_guard_self_update` permite essa alteração no SQL Editor
   (`auth.uid()` é nulo) e bloqueia a mesma ação quando feita por uma cliente logada.

5. Copie **Project URL** e **anon public key** (Project Settings > API) para o `.env`
   da raiz do projeto:

   ```env
   EXPO_PUBLIC_SUPABASE_URL=https://SEU-PROJETO.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=sua-anon-key
   ```

6. Confira o seed:

   ```sql
   select category, name, duration_minutes, price
   from public.services
   order by category, name;

   select count(*) from public.services;      -- 10
   select count(*) from public.salon_settings; -- 1
   ```

## Decisões de modelagem

- **`users.id` espelha `auth.users.id`** (`on delete cascade`). O perfil é criado por
  trigger (`handle_new_auth_user`) com `role = 'client'`; a promoção a admin é manual.
- **CPF único apenas quando preenchido.** A cliente pode existir logo após o login
  social e só depois completar o cadastro (CPF, WhatsApp, nascimento). O CPF é
  armazenado **somente com dígitos** (`^[0-9]{11}$`); a máscara fica na interface.
- **`salon_settings` tem linha única** (índice único em expressão constante).
- **Multa:** `users.pending_fine_amount` é o acumulado pendente;
  `appointments.fine_included` registra quanto foi efetivamente incluído no
  agendamento. `total_price = services_subtotal + fine_included` é validado no banco.
- **Desfecho do agendamento (Etapa 3):** o gatilho `apply_appointment_outcome` só age
  na primeira saída de `scheduled`/`confirmed`. `no_show` soma
  `no_show_fine_amount` à cliente quando `no_show_fine_enabled`; `completed` credita
  1 ponto no cartão de fidelidade e abate do acumulado o `fine_included` do
  agendamento; `canceled` não mexe na multa (multa só nasce de falta).
- **Cancelamento (Etapa 3):** o prazo de `cancellation_free_hours` é aplicado no app
  (`src/utils/scheduling.ts`). Fora do prazo a cliente é orientada a falar com o
  salão; a administradora pode cancelar manualmente. Não existe multa por
  cancelamento tardio — somente por falta.
- **Agenda ocupada:** a RLS só deixa a cliente ler os próprios agendamentos, então a
  RPC `get_busy_intervals(p_from, p_to)` (`security definer`) devolve apenas
  `starts_at` / `ends_at` / `kind` (`appointment` ou `blocked`). É o que alimenta o
  cálculo de horários livres. A constraint `appointments_no_overlap` continua como
  última defesa contra overbooking.
- **Anti-overbooking no banco:** constraint `appointments_no_overlap` (GiST) impede
  dois agendamentos ativos (`scheduled`/`confirmed`) sobrepostos. Premissa: **um único
  profissional/agenda**. Se houver atendimentos paralelos, remova a constraint e
  trate a concorrência por profissional.
- **Serviços do agendamento:** `service_ids` é `uuid[]`; a existência e a ausência de
  duplicados são validadas por trigger (arrays não aceitam FK).
- **Pacotes promocionais:** continuam sendo serviços com
  `is_promotional_package = true`. A vigência usa `promo_start_date` e
  `promo_end_date`; o pacote só aparece quando `is_active` e
  `início <= hoje <= fim`. O pg_cron desativa ao expirar, mas nunca reativa:
  a reutilização é feita editando as datas e ativando manualmente.
- **Cliente não define dinheiro nem status na criação:** o banco recalcula subtotal,
  multa, total e `end_time` a partir dos preços/durações cadastrados
  (`prepare_client_appointment`). Na atualização, só pode confirmar, cancelar ou
  remarcar (remarcação recalcula `end_time`); não altera serviços, valores nem notas.
- **Fotos antes/depois:** bucket privado `service-images`; leitura autenticada por
  URL assinada de curta duração, escrita restrita à admin, limite de 5 MB e apenas
  JPEG/PNG/WebP. O banco guarda caminhos (não URLs assinadas, que expiram).
- **Anamnese e fidelidade:** um registro por cliente (`unique(client_id)`); a ficha é
  editável e o cartão é criado automaticamente junto com o perfil. Cliente lê o
  próprio cartão; somente a admin credita pontos.

## Observações para as próximas etapas

- **Etapa 6 (notificações):** serão necessárias tabelas/rotinas de push e uma Edge
  Function agendada; não fazem parte da Etapa 1.
- **`working_days`:** JSON no formato
  `{ "monday": { "enabled": boolean, "open": "HH:MM", "close": "HH:MM", "break_start": "HH:MM" | null, "break_end": "HH:MM" | null }, ... }`.
  Tipagem em `src/types/database.ts` (`WorkingDays`).
- **`date_overrides`:** exceções por data específica (`AAAA-MM-DD`) gravadas na
  tabela do script 17; `mode = 'open'` libera a data, `mode = 'closed'` fecha a
  data, e os horários da linha prevalecem sobre o dia da semana. A leitura é
  pública para usuários autenticados e a escrita passa pelas RPCs
  `save_date_override` / `delete_date_override` (somente `admin` e
  `admin_manager`, com registro em `admin_audit_log`). Mantido o limite de 60
  dias da janela de agendamento.

## Reset (ambiente de desenvolvimento)

Para recomeçar do zero em um projeto de teste:

```sql
drop table if exists public.promo_campaigns cascade;
drop table if exists public.admin_notifications cascade;
drop table if exists public.push_subscriptions cascade;
drop table if exists public.loyalty_redemptions cascade;
drop table if exists public.loyalty_cards cascade;
drop table if exists public.anamnesis cascade;
drop table if exists public.blocked_slots cascade;
drop table if exists public.expenses cascade;
drop table if exists public.appointments cascade;
drop table if exists public.salon_settings cascade;
drop table if exists public.services cascade;
drop table if exists public.users cascade;

drop function if exists public.handle_new_auth_user() cascade;
drop function if exists public.assert_appointment_services() cascade;
drop function if exists public.prepare_client_appointment() cascade;
drop function if exists public.guard_client_appointment_update() cascade;
drop function if exists public.guard_user_self_update() cascade;
drop function if exists public.set_updated_at() cascade;
drop function if exists public.is_admin() cascade;
drop function if exists public.get_busy_intervals(timestamptz, timestamptz) cascade;
drop function if exists public.apply_appointment_outcome() cascade;
drop function if exists public.waive_client_fine(uuid) cascade;
drop function if exists public.claim_admin_notifications(integer, uuid) cascade;
drop function if exists public.enqueue_admin_notification() cascade;
drop function if exists public.save_push_subscription(text, text, text, text) cascade;
drop function if exists public.count_promo_recipients() cascade;

drop type if exists public.appointment_status;
drop type if exists public.user_role;
```

Depois, rode novamente `01` → `02` → `03` → `04` → `05` → `06` → `07` → `08`.
