-- ============================================================================
-- ATENÇÃO: SCRIPT DESTRUTIVO — RESET OPERACIONAL
-- ============================================================================
-- Executar UMA VEZ no SQL Editor do Supabase, somente após:
--   1) ter gerado o backup (snapshot) das tabelas afetadas;
--   2) ter confirmado explicitamente a execução com o usuário responsável.
--
-- PRESERVA:
--   • public.users e auth.users (contas, papéis, aceite das regras, senhas);
--   • public.services (preços, fotos, flag de pacote promocional);
--   • public.service_categories (inclusive a categoria "Pacotes Promocionais");
--   • public.salon_settings e public.loyalty_levels (configuração do app);
--   • arquivos no bucket service-images.
--
-- APAGA:
--   • todos os agendamentos (scheduled/confirmed/completed/canceled/no_show);
--   • cartões e resgates de fidelidade;
--   • anamneses, bloqueios de agenda, despesas;
--   • log de auditoria, inscrições de push e fila de avisos da administração
--     (clientes e administração deverão reativar as notificações no app após o
--     reset).
--
-- ZERA:
--   • users.pending_fine_amount.
--
-- Observação: não existem triggers AFTER DELETE em public.appointments. Os
-- gatilhos de crédito/devolução de pontos reagem apenas a UPDATE de status,
-- então apagar os registros não gera efeito colateral na fidelidade.
-- ============================================================================

begin;

  delete from public.admin_notifications;
  delete from public.appointments;
  delete from public.loyalty_redemptions;
  delete from public.loyalty_cards;
  delete from public.anamnesis;
  delete from public.blocked_slots;
  delete from public.expenses;
  delete from public.admin_audit_log;
  delete from public.push_subscriptions;

  update public.users
     set pending_fine_amount = 0;

  -- O log usa identity; reinicia a numeração para a sequência limpa.
  alter table public.admin_audit_log alter column id restart with 1;

commit;

-- ----------------------------------------------------------------------------
-- Conferência pós-reset (todos devem retornar 0, exceto as preservadas)
-- ----------------------------------------------------------------------------
select
  (select count(*) from public.appointments)      as appointments,
  (select count(*) from public.loyalty_cards)     as loyalty_cards,
  (select count(*) from public.loyalty_redemptions) as redemptions,
  (select count(*) from public.anamnesis)         as anamnesis,
  (select count(*) from public.blocked_slots)     as blocked_slots,
  (select count(*) from public.expenses)          as expenses,
  (select count(*) from public.admin_audit_log)   as audit_log,
  (select count(*) from public.admin_notifications) as admin_notifications,
  (select count(*) from public.push_subscriptions) as push_subscriptions,
  (select count(*) from public.users)             as users_preservados,
  (select count(*) from public.services)          as services_preservados,
  (select count(*) from public.service_categories) as categories_preservadas;
