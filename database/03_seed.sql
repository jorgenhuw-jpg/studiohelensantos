-- ============================================================================
-- STUDIO HELEN SANTOS — 03. CARGA INICIAL (SEED)
-- Programador Jorge Rodrigues - 15/11/2026.
-- Executar depois de 02_rls.sql.
-- Preços iniciam em R$ 0,00 (placeholder) e são ajustados na tela de Serviços
-- (Etapa 4). As durações seguem a especificação do projeto.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Configuração inicial do salão (apenas se ainda não existir)
-- Terça a sábado, 09:00–19:00, intervalo 12:00–13:00.
-- Domingo e segunda fechados. Ajustável em Configurações (Etapa 4).
-- ----------------------------------------------------------------------------
insert into public.salon_settings (
  working_days,
  cleaning_interval_minutes,
  cancellation_free_hours,
  no_show_fine_enabled,
  no_show_fine_amount
)
select
  '{
    "monday":    { "enabled": false, "open": "09:00", "close": "19:00", "break_start": null,    "break_end": null },
    "tuesday":   { "enabled": true,  "open": "09:00", "close": "19:00", "break_start": "12:00", "break_end": "13:00" },
    "wednesday": { "enabled": true,  "open": "09:00", "close": "19:00", "break_start": "12:00", "break_end": "13:00" },
    "thursday":  { "enabled": true,  "open": "09:00", "close": "19:00", "break_start": "12:00", "break_end": "13:00" },
    "friday":    { "enabled": true,  "open": "09:00", "close": "19:00", "break_start": "12:00", "break_end": "13:00" },
    "saturday":  { "enabled": true,  "open": "09:00", "close": "19:00", "break_start": "12:00", "break_end": "13:00" },
    "sunday":    { "enabled": false, "open": "09:00", "close": "19:00", "break_start": null,    "break_end": null }
  }'::jsonb,
  10,    -- intervalo de higienização entre clientes (min)
  24,    -- antecedência mínima para cancelar sem custo (horas)
  false, -- multa por falta desativada por padrão
  0
where not exists (select 1 from public.salon_settings);

-- ----------------------------------------------------------------------------
-- Serviços padrão (preços = 0 até o ajuste na Etapa 4)
-- O ciclo de retorno é uma sugestão inicial de mercado, editável pela admin.
-- ----------------------------------------------------------------------------
insert into public.services (
  name,
  category,
  description,
  price,
  duration_minutes,
  return_cycle_days,
  before_after_images,
  is_active
)
values
  -- Depilação
  ('Axilas', 'Depilação',
   'Depilação com cera quente das axilas.', 0, 20, 21, '{}', true),
  ('Pernas Completas', 'Depilação',
   'Depilação completa das pernas (canela e coxa).', 0, 60, 30, '{}', true),
  ('Meia perna', 'Depilação',
   'Depilação da canela ou da coxa.', 0, 20, 21, '{}', true),
  ('Coxas', 'Depilação',
   'Depilação das coxas.', 0, 30, 30, '{}', true),
  ('Íntima completa', 'Depilação',
   'Depilação íntima completa.', 0, 30, 30, '{}', true),
  ('Linha alba', 'Depilação',
   'Depilação da linha alba abdominal.', 0, 10, 21, '{}', true),

  -- Sobrancelhas
  ('Design', 'Sobrancelhas',
   'Design de sobrancelhas com pinça/cera.', 0, 20, 21, '{}', true),
  ('Design + Henna', 'Sobrancelhas',
   'Design de sobrancelhas com aplicação de henna.', 0, 60, 30, '{}', true),
  ('Aplicação de Henna', 'Sobrancelhas',
   'Aplicação de henna nas sobrancelhas.', 0, 60, 30, '{}', true),
  ('Depilação do Buço', 'Sobrancelhas',
   'Depilação do buço com cera.', 0, 10, 21, '{}', true)
on conflict (category, name) do nothing;

-- ----------------------------------------------------------------------------
-- Conferência rápida
-- ----------------------------------------------------------------------------
-- select category, name, duration_minutes, price from public.services order by category, name;
-- select count(*) as total_servicos from public.services;             -- esperado: 10
-- select count(*) as configuracoes from public.salon_settings;        -- esperado: 1