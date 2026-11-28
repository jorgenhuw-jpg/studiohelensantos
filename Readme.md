# PROJETO: Aplicativo Multiplataforma & PWA (Android, iOS e Web Instalável) — Salão de Estética Feminina (Depilação & Design de Sobrancelhas)

Atue como um Arquiteto de Software e Desenvolvedor Full-Stack Sênior. Vamos construir um aplicativo completo para um salão de estética feminina especializado em **Depilação** e **Design de Sobrancelhas**, utilizando **React Native com Expo (com suporte total a Expo Web / PWA)** no frontend e **Supabase** (PostgreSQL, Auth e Storage) no backend.

**Estratégia de Distribuição Gratuita (PWA + Mobile):**
O projeto deve ser configurado para funcionar perfeitamente tanto para compilação mobile quanto como um **PWA (Progressive Web App)** responsivo hospedado gratuitamente (Vercel/Netlify). Isso permitirá que clientes em **Android e iOS (iPhone)** acessem via link e instalem o app direto na tela inicial do celular ("Adicionar à Tela de Início") com aparência e comportamento de aplicativo nativo (tela cheia, ícone próprio, manifest.json e service workers), sem depender de lojas oficiais ou arquivos APK.

O sistema atende a três perfis: **Cliente (`client`)**, **Administradora/Dona do Salão (`admin`)** e **Admin Manager (`admin_manager`)**.

> **Estado atual (28/11/2026):** aplicação em produção em `https://studiohelensantos.vercel.app`.
> Inclui fidelidade configurável, PWA instalável em Android/iOS e **datas especiais**:
> exceções por data específica que liberam ou fecham o atendimento com horários próprios
> (`database/17_date_overrides.sql`). Login com Apple e autenticação biométrica não
> estão habilitados nesta versão. O endurecimento de segurança (cron no Vault,
> OAuth PKCE, fotos com URLs assinadas, auditoria ampliada e CSP) está descrito
> em `docs/security.md` e no script `database/18_security_hardening.sql`.

---

## 1. BANCO DE DADOS, SEGURANÇA (RLS) E CARGA INICIAL (SEED)

Crie o esquema relacional completo no Supabase contemplando as seguintes tabelas e regras:

1. **`users`:**
   - `id` (UUID, PK), `name` (text), `email` (text), `role` ('client' | 'admin' | 'admin_manager'), `whatsapp` (text), `cpf` (text, **único**), `birth_date` (date), `pending_fine_amount` (numeric, default 0), `created_at`.
2. **`services`:**
   - `id` (UUID, PK), `name` (text), `category` ('Depilação' | 'Sobrancelhas'), `description` (text), `price` (numeric), `duration_minutes` (integer, obrigatório), `return_cycle_days` (integer — dias para lembrete de recompra/retorno), `before_after_images` (array de URLs do Storage), `is_active` (boolean, default true).
3. **`salon_settings`:**
   - `id` (UUID, PK), `working_days` (json/array com horários), `cleaning_interval_minutes` (integer — intervalo entre clientes), `cancellation_free_hours` (integer — antecedência mínima em horas para cancelar sem custo), `no_show_fine_enabled` (boolean), `no_show_fine_amount` (numeric — valor da multa em R$).
4. **`appointments`:**
   - `id` (UUID, PK), `client_id` (FK -> users), `service_ids` (array de FKs), `services_subtotal` (numeric), `fine_included` (numeric), `total_price` (numeric), `start_time` (timestamp), `end_time` (timestamp), `status` ('scheduled' | 'confirmed' | 'completed' | 'canceled' | 'no_show'), `notes` (text).
5. **`expenses` (Despesas e Compras do Salão):**
   - `id` (UUID, PK), `admin_id` (FK -> users), `description` (text), `category` ('Insumos' | 'Aluguel' | 'Equipamentos' | 'Descartáveis' | 'Outros'), `amount` (numeric), `expense_date` (date), `payment_method` (text).
6. **`blocked_slots`:** `id`, `start_time`, `end_time`, `reason`.
7. **`anamnesis`:** `id`, `client_id` (FK -> users), `uses_acids` (boolean), `allergies` (text), `is_pregnant` (boolean), `skin_observations` (text).
8. **`loyalty_cards`:** `id`, `client_id` (FK -> users), `points` (integer, default 0), `total_completed` (integer).
9. **`date_overrides`:** `id`, `date` (date, único), `mode` ('open' | 'closed'), `open_time`, `close_time`, `break_start`, `break_end`, `reason`, `created_by` (FK -> users). Exceções por data específica, criadas no script `database/17_date_overrides.sql`.

### Carga Inicial Obrigatória (Seed de Serviços com Tempos Médios):
Popule a tabela `services` com os seguintes dados padrão:
- **Depilação:** Axilas (20 min), Pernas Completas (60 min), Meia perna (20 min), Coxas (30 min), Íntima completa (30 min), Linha alba (10 min).
- **Sobrancelhas:** Design (20 min), Design + Henna (60 min), Aplicação de Henna (60 min), Depilação do Buço (10 min).

---

## 2. FLUXO DE AUTENTICAÇÃO E PERFIS

- **Clientes (`role: client`):**
  - Login Social com 1 Clique (**Google Sign-In**, compatível tanto com mobile quanto com navegador PWA).
  - **Completar Cadastro (Primeiro Acesso):** Exigir obrigatoriamente: **Nome Completo**, **WhatsApp** (com máscara), **CPF** (com máscara, validação matemática e trava de unicidade no banco) e **Data de Nascimento**.
- **Administradora (`role: admin`):**
  - Login por **E-mail e Senha** no navegador. A autenticação biométrica não está habilitada nesta versão.
- **Roteamento:** Direcionar automaticamente para `ClientTabs` ou `AdminTabs` com base no `role`.

---

## 3. REGRAS DE NEGÓCIO E MÓDULOS

### A. Módulo da Administradora (`AdminTabs`)
1. **Gestão de Serviços, Tempos, Ciclo de Retorno e Fotos:** CRUD completo de serviços com preço, duração em minutos (atalhos de 10 a 60 min), dias de ciclo de retorno e galeria de fotos de *Antes e Depois*.
2. **Configurações do Salão:** Dias/horários de funcionamento, intervalo de higienização, **prazo em horas para cancelamento gratuito**, bloco de **Política de Falta (No-Show)** (ativar/desativar multa e definir valor em R$) e **Datas especiais**: liberar ou fechar datas específicas com horários próprios, sem alterar a grade semanal.
3. **Agenda Inteligente (com Status de Confirmação):** 
   - Visualização dos atendimentos por data (a linha do tempo visual proporcional à minutagem está em standby nesta versão).
   - **Indicador Visual de Confirmação:** Exibir claramente se a cliente já clicou em **"Confirmar Presença"** (badge verde *Confirmado*) ou se está pendente (*Aguardando Confirmação*).
   - Ações no agendamento: **Concluído** (adiciona ponto no fidelidade e abate multa inclusa) ou **Não Compareceu** (gera multa automática se ativado). Inclui botão para **Remover/Perdoar a Multa** manualmente de uma cliente, agendamentos manuais e bloqueios.
4. **Gestão de Compras e Despesas:** Tela para lançar, **editar/alterar** e **excluir** gastos do salão (Descrição, Categoria, Valor, Data, Forma de Pagamento) com filtro mensal.
5. **Dashboard Financeiro e Lucratividade:** Filtros por **Hoje**, **Esta Semana** e **Este Mês** exibindo Faturamento Bruto, Total de Despesas e **Lucro Líquido Real** (`Faturamento - Despesas`), além de gráfico de gastos por categoria e total de atendimentos.
6. **CRM e Anamnese:** Busca de clientes por nome/CPF, visualização de fichas de saúde, status de multas pendentes e atalho direto para WhatsApp.

### B. Módulo da Cliente (`ClientTabs`)
1. **Home:** Saudação, card do próximo agendamento, alerta de multa pendente, card inteligente de **Ciclo de Retorno** (*"Já está na hora de retocar suas sobrancelhas!"*), banner discreto ensinando a instalar o app na tela inicial (caso esteja acessando pelo navegador mobile) e botão "Agendar Horário".
2. **Fluxo de Agendamento:** 
   - **Passo 1:** Seleção múltipla de serviços com visualização das fotos de *Antes e Depois* e barra inferior somando tempo e valor total.
   - **Passo 2:** Escolha de data e horário granular (intervalos de 10 min) sem *overbooking*.
   - **Passo 3:** Resumo transparente exibindo subtotal, tempo total e eventual taxa de falta anterior discriminada (`pending_fine_amount`).
3. **Meus Agendamentos (com Botão de Confirmação):** 
   - Listagem dos próximos agendamentos contendo um botão explícito de **"Confirmar Presença"** (quando o status for `scheduled`). Ao clicar, o status muda para `confirmed` e atualiza a agenda da administradora em tempo real.
   - Botões para **Remarcar** e **Cancelar** (validando dinamicamente se o horário atual respeita o limite de cancelamento gratuito configurado pelo salão).
4. **Ficha de Anamnese e Cartão Fidelidade:** Preenchimento inicial e progresso visual dos pontos. Regras: 1 procedimento elegível = 1 ponto; 1 ponto = R$ 1,00; troca de 1 a 20 pontos (máximo 20); pontos não expiram; termos na versão 1.1; pacotes promocionais não geram desconto nem crédito de pontos.

### C. Alertas Anti-Esquecimento (Web Push & Mobile Push)
- Configurar notificações compatíveis com **Web Push (PWA)** e Mobile Push para disparar lembretes automáticos para a cliente **24 horas** e **2 horas** antes do atendimento (informando horário, serviços e prazo limite de cancelamento sem custo). Alertas imediatos para a admin em novos agendamentos, confirmações ou cancelamentos.

---

## PLANO DE EXECUÇÃO EM 7 ETAPAS (SPRINTS)

Para garantir a qualidade do código, execute o projeto **estritamente em etapas sequenciais**:
- **Etapa 1:** Estrutura de pastas (já configurada para Expo + Expo Web/PWA), esquema completo do Banco de Dados no Supabase (incluindo o status `confirmed`), regras de RLS e Script Seed dos serviços.
- **Etapa 2:** Autenticação (Google + CPF/WhatsApp/Nascimento para clientes; E-mail/Senha para Admin) e Roteamento.
- **Etapa 3:** Motor de cálculo de horários livres, validação de prazo de cancelamento gratuito e lógica de aplicação/isenção de multas.
- **Etapa 4:** Telas do Módulo da Administradora (Serviços/Fotos, Configurações, Agenda Diária com visualização de confirmação e Isenção de Multa).
- **Etapa 5:** Telas do Módulo da Cliente (Home com dica de instalação PWA, Agendamento com Galeria, Botão de **Confirmar Presença**, Remarcação/Cancelamento, Anamnese e Fidelidade).
- **Etapa 6:** Notificações Push (Mobile + Web Push) + Módulo de Compras e Despesas (com criação, **edição** e exclusão).
- **Etapa 7:** Dashboard Financeiro de Lucratividade (Diário/Semanal/Mensal), configuração final do `manifest.json` / Service Worker para instalação PWA e instruções de deploy gratuito (Vercel/Netlify).

**Nota:** este era o plano original de execução. As etapas 1 a 7 foram implementadas; a linha do tempo visual (Etapa B) permanece em standby. Para o estado atual de banco e deploy, consulte `database/README.md`, `SETUP.md` e `docs/deploy.md`.