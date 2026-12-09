/**
 * Tipagem do banco Supabase (Etapa 1).
 *
 * Espelha exatamente o esquema criado em `database/01_schema.sql`.
 * Quando o projeto Supabase estiver criado, estes tipos podem ser regerados com:
 *   npx supabase gen types typescript --project-id <PROJECT_ID> > src/types/database.ts
 * (mantendo o alias `Database` exportado).
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          name: string;
          email: string;
          role: Database['public']['Enums']['user_role'];
          whatsapp: string | null;
          cpf: string | null;
          birth_date: string | null;
          pending_fine_amount: number;
          loyalty_terms_accepted_at: string | null;
          loyalty_terms_version: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          name?: string;
          email: string;
          role?: Database['public']['Enums']['user_role'];
          whatsapp?: string | null;
          cpf?: string | null;
          birth_date?: string | null;
          pending_fine_amount?: number;
          loyalty_terms_accepted_at?: string | null;
          loyalty_terms_version?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          email?: string;
          role?: Database['public']['Enums']['user_role'];
          whatsapp?: string | null;
          cpf?: string | null;
          birth_date?: string | null;
          pending_fine_amount?: number;
          loyalty_terms_accepted_at?: string | null;
          loyalty_terms_version?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      services: {
        Row: {
          id: string;
          name: string;
          category: string;
          description: string | null;
          price: number;
          duration_minutes: number;
          return_cycle_days: number | null;
          before_after_images: string[];
          is_active: boolean;
           loyalty_points: number;
          is_promotional_package: boolean;
          promo_start_date: string | null;
          promo_end_date: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          category: string;
          description?: string | null;
          price?: number;
          duration_minutes: number;
          return_cycle_days?: number | null;
          before_after_images?: string[];
          is_active?: boolean;
           loyalty_points?: number;
          is_promotional_package?: boolean;
          promo_start_date?: string | null;
          promo_end_date?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          category?: string;
          description?: string | null;
          price?: number;
          duration_minutes?: number;
          return_cycle_days?: number | null;
          before_after_images?: string[];
          is_active?: boolean;
           loyalty_points?: number;
          is_promotional_package?: boolean;
          promo_start_date?: string | null;
          promo_end_date?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      service_categories: {
        Row: {
          id: string;
          name: string;
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      salon_settings: {
        Row: {
          id: string;
          working_days: Json;
          cleaning_interval_minutes: number;
          cancellation_free_hours: number;
          no_show_fine_enabled: boolean;
          no_show_fine_amount: number;
           loyalty_enabled: boolean;
           loyalty_points_per_visit: number;
           loyalty_reward_threshold: number;
           loyalty_points_per_real: number;
           loyalty_redeem_max_points: number;
          photo_diagnostics_enabled: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          working_days?: Json;
          cleaning_interval_minutes?: number;
          cancellation_free_hours?: number;
          no_show_fine_enabled?: boolean;
          no_show_fine_amount?: number;
           loyalty_enabled?: boolean;
           loyalty_points_per_visit?: number;
           loyalty_reward_threshold?: number;
           loyalty_points_per_real?: number;
           loyalty_redeem_max_points?: number;
          photo_diagnostics_enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          working_days?: Json;
          cleaning_interval_minutes?: number;
          cancellation_free_hours?: number;
          no_show_fine_enabled?: boolean;
          no_show_fine_amount?: number;
           loyalty_enabled?: boolean;
           loyalty_points_per_visit?: number;
           loyalty_reward_threshold?: number;
           loyalty_points_per_real?: number;
           loyalty_redeem_max_points?: number;
          photo_diagnostics_enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      appointments: {
        Row: {
          id: string;
          client_id: string;
          service_ids: string[];
          services_subtotal: number;
          fine_included: number;
          discount_amount: number;
          total_price: number;
          start_time: string;
          end_time: string;
          status: Database['public']['Enums']['appointment_status'];
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          service_ids?: string[];
          services_subtotal?: number;
          fine_included?: number;
          discount_amount?: number;
          total_price?: number;
          start_time: string;
          end_time: string;
          status?: Database['public']['Enums']['appointment_status'];
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          client_id?: string;
          service_ids?: string[];
          services_subtotal?: number;
          fine_included?: number;
          discount_amount?: number;
          total_price?: number;
          start_time?: string;
          end_time?: string;
          status?: Database['public']['Enums']['appointment_status'];
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'appointments_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      expenses: {
        Row: {
          id: string;
          admin_id: string;
          description: string;
          category: string;
          amount: number;
          expense_date: string;
          payment_method: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          admin_id: string;
          description: string;
          category: string;
          amount: number;
          expense_date?: string;
          payment_method?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          admin_id?: string;
          description?: string;
          category?: string;
          amount?: number;
          expense_date?: string;
          payment_method?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'expenses_admin_id_fkey';
            columns: ['admin_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      blocked_slots: {
        Row: {
          id: string;
          start_time: string;
          end_time: string;
          reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          start_time: string;
          end_time: string;
          reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          start_time?: string;
          end_time?: string;
          reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      /** Exceções de agenda por data específica — database/17_date_overrides.sql */
      date_overrides: {
        Row: {
          id: string;
          date: string;
          mode: Database['public']['Enums']['date_override_mode'];
          open_time: string;
          close_time: string;
          break_start: string | null;
          break_end: string | null;
          reason: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          date: string;
          mode?: Database['public']['Enums']['date_override_mode'];
          open_time: string;
          close_time: string;
          break_start?: string | null;
          break_end?: string | null;
          reason?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          date?: string;
          mode?: Database['public']['Enums']['date_override_mode'];
          open_time?: string;
          close_time?: string;
          break_start?: string | null;
          break_end?: string | null;
          reason?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'date_overrides_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      anamnesis: {
        Row: {
          id: string;
          client_id: string;
          uses_acids: boolean;
          allergies: string | null;
          is_pregnant: boolean;
          skin_observations: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          uses_acids?: boolean;
          allergies?: string | null;
          is_pregnant?: boolean;
          skin_observations?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          client_id?: string;
          uses_acids?: boolean;
          allergies?: string | null;
          is_pregnant?: boolean;
          skin_observations?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'anamnesis_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: true;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      loyalty_cards: {
        Row: {
          id: string;
          client_id: string;
          points: number;
          total_points_earned: number;
          total_completed: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          points?: number;
          total_points_earned?: number;
          total_completed?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          client_id?: string;
          points?: number;
          total_points_earned?: number;
          total_completed?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'loyalty_cards_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: true;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      push_subscriptions: {
        Row: {
          id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          user_agent: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          user_agent?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          endpoint?: string;
          p256dh?: string;
          auth?: string;
          user_agent?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'push_subscriptions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      admin_notifications: {
        Row: {
          id: string;
          appointment_id: string;
          status: 'pending' | 'processing' | 'sent' | 'failed';
          attempts: number;
          last_error: string | null;
          created_at: string;
          processing_started_at: string | null;
          processed_at: string | null;
        };
        Insert: {
          id?: string;
          appointment_id: string;
          status?: 'pending' | 'processing' | 'sent' | 'failed';
          attempts?: number;
          last_error?: string | null;
          created_at?: string;
          processing_started_at?: string | null;
          processed_at?: string | null;
        };
        Update: {
          id?: string;
          appointment_id?: string;
          status?: 'pending' | 'processing' | 'sent' | 'failed';
          attempts?: number;
          last_error?: string | null;
          created_at?: string;
          processing_started_at?: string | null;
          processed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'admin_notifications_appointment_id_fkey';
            columns: ['appointment_id'];
            isOneToOne: true;
            referencedRelation: 'appointments';
            referencedColumns: ['id'];
          },
        ];
      };
      promo_campaigns: {
        Row: {
          id: string;
          created_by: string;
          title: string;
          body: string;
          url: string;
          recipients: number;
          sent: number;
          failed: number;
          removed: number;
          status: 'sending' | 'sent' | 'partial' | 'failed';
          last_error: string | null;
          created_at: string;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          created_by: string;
          title: string;
          body: string;
          url?: string;
          recipients?: number;
          sent?: number;
          failed?: number;
          removed?: number;
          status?: 'sending' | 'sent' | 'partial' | 'failed';
          last_error?: string | null;
          created_at?: string;
          completed_at?: string | null;
        };
        Update: {
          id?: string;
          created_by?: string;
          title?: string;
          body?: string;
          url?: string;
          recipients?: number;
          sent?: number;
          failed?: number;
          removed?: number;
          status?: 'sending' | 'sent' | 'partial' | 'failed';
          last_error?: string | null;
          created_at?: string;
          completed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'promo_campaigns_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      loyalty_redemptions: {
        Row: {
          id: string;
          client_id: string;
          points_spent: number;
          reward_description: string;
          status: 'pending' | 'approved' | 'rejected';
          admin_notes: string | null;
          created_at: string;
          updated_at: string;
          resolved_at: string | null;
          resolved_by: string | null;
        };
        Insert: {
          id?: string;
          client_id: string;
          points_spent: number;
          reward_description: string;
          status?: 'pending' | 'approved' | 'rejected';
          admin_notes?: string | null;
          created_at?: string;
          updated_at?: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
        };
        Update: {
          id?: string;
          client_id?: string;
          points_spent?: number;
          reward_description?: string;
          status?: 'pending' | 'approved' | 'rejected';
          admin_notes?: string | null;
          created_at?: string;
          updated_at?: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'loyalty_redemptions_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      /** Níveis do ranking editáveis pelo Admin Manager — database/10_admin_manager.sql */
      loyalty_levels: {
        Row: {
          min_points: number;
          max_points: number | null;
          name: string;
          color: string;
          soft_color: string;
          next_min: number | null;
        };
        Insert: {
          min_points: number;
          max_points?: number | null;
          name: string;
          color: string;
          soft_color: string;
          next_min?: number | null;
        };
        Update: {
          min_points?: number;
          max_points?: number | null;
          name?: string;
          color?: string;
          soft_color?: string;
          next_min?: number | null;
        };
        Relationships: [];
      };
      /** Registro das ações privilegiadas — database/10_admin_manager.sql */
      admin_audit_log: {
        Row: {
          id: number;
          actor_id: string | null;
          actor_email: string | null;
          action: string;
          target_type: string | null;
          target_id: string | null;
          details: Json;
          created_at: string;
        };
        Insert: {
          id?: number;
          actor_id?: string | null;
          actor_email?: string | null;
          action: string;
          target_type?: string | null;
          target_id?: string | null;
          details?: Json;
          created_at?: string;
        };
        Update: {
          id?: number;
          actor_id?: string | null;
          actor_email?: string | null;
          action?: string;
          target_type?: string | null;
          target_id?: string | null;
          details?: Json;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      is_admin: {
        Args: never;
        Returns: boolean;
      };
      /** Agenda ocupada (somente horários) — database/05_scheduling.sql */
      get_busy_intervals: {
        Args: { p_from: string; p_to: string };
        Returns: { starts_at: string; ends_at: string; kind: string }[];
      };
      /** Isenção manual de multa (admin) — database/05_scheduling.sql */
      waive_client_fine: {
        Args: { p_client_id: string };
        Returns: undefined;
      };
      /** Aceite persistente das regras de fidelidade — database/09_loyalty_discount.sql */
      accept_loyalty_terms: {
        Args: { p_version: string };
        Returns: undefined;
      };
      /** Admin Manager (nível mais alto) — database/10_admin_manager.sql */
      is_manager: {
        Args: never;
        Returns: boolean;
      };
      /** Diagnóstico de fotos — database/19_photo_diagnostics.sql */
      set_photo_diagnostics_enabled: {
        Args: { p_enabled: boolean };
        Returns: boolean;
      };
      /** Inscrição/transferência de Web Push — database/22_push_subscription_transfer.sql */
      save_push_subscription: {
        Args: {
          p_endpoint: string;
          p_p256dh: string;
          p_auth: string;
          p_user_agent?: string | null;
        };
        Returns: string;
      };
      /** Contagem de clientes com push ativo — database/23_promo_push.sql */
      count_promo_recipients: {
        Args: never;
        Returns: number;
      };
      set_user_role: {
        Args: { p_user_id: string; p_role: Database['public']['Enums']['user_role'] };
        Returns: undefined;
      };
      set_test_loyalty_points: {
        Args: { p_client_id: string; p_points: number; p_total_earned: number };
        Returns: undefined;
      };
      save_loyalty_level: {
        Args: {
          p_min_points: number;
          p_max_points: number | null;
          p_name: string;
          p_color: string;
          p_soft_color: string;
          p_next_min: number | null;
        };
        Returns: undefined;
      };
      delete_loyalty_level: {
        Args: { p_min_points: number };
        Returns: undefined;
      };
      record_admin_action: {
        Args: {
          p_action: string;
          p_target_type?: string | null;
          p_target_id?: string | null;
          p_details?: Json;
        };
        Returns: undefined;
      };
      /** Exclusão de cadastro de cliente — database/16_delete_client.sql */
      delete_client: {
        Args: { p_client_id: string };
        Returns: undefined;
      };
      /** Datas especiais — database/17_date_overrides.sql */
      save_date_override: {
        Args: {
          p_date: string;
          p_mode: Database['public']['Enums']['date_override_mode'];
          p_open: string;
          p_close: string;
          p_break_start: string | null;
          p_break_end: string | null;
          p_reason: string | null;
        };
        Returns: Database['public']['Tables']['date_overrides']['Row'];
      };
      delete_date_override: {
        Args: { p_date: string };
        Returns: undefined;
      };
    };
    Enums: {
      user_role: 'client' | 'admin' | 'admin_manager';
      date_override_mode: 'open' | 'closed';
      appointment_status:
        | 'scheduled'
        | 'confirmed'
        | 'completed'
        | 'canceled'
        | 'no_show';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}

/* ---------- Aliases de conveniência para o restante do app ---------- */

type PublicSchema = Database['public'];
type Tables = PublicSchema['Tables'];

export type UserRole = PublicSchema['Enums']['user_role'];
export type AppointmentStatus = PublicSchema['Enums']['appointment_status'];

export type User = Tables['users']['Row'];
export type UserInsert = Tables['users']['Insert'];
export type UserUpdate = Tables['users']['Update'];

export type Service = Tables['services']['Row'];
export type ServiceInsert = Tables['services']['Insert'];
export type ServiceUpdate = Tables['services']['Update'];

export type SalonSettings = Tables['salon_settings']['Row'];
export type SalonSettingsUpdate = Tables['salon_settings']['Update'];

export type Appointment = Tables['appointments']['Row'];
export type AppointmentInsert = Tables['appointments']['Insert'];
export type AppointmentUpdate = Tables['appointments']['Update'];

export type Expense = Tables['expenses']['Row'];
export type ExpenseInsert = Tables['expenses']['Insert'];
export type ExpenseUpdate = Tables['expenses']['Update'];

export type BlockedSlot = Tables['blocked_slots']['Row'];
export type BlockedSlotInsert = Tables['blocked_slots']['Insert'];
export type BlockedSlotUpdate = Tables['blocked_slots']['Update'];

export type DateOverride = Tables['date_overrides']['Row'];
export type DateOverrideInsert = Tables['date_overrides']['Insert'];
export type DateOverrideUpdate = Tables['date_overrides']['Update'];
export type DateOverrideMode = PublicSchema['Enums']['date_override_mode'];

export type Anamnesis = Tables['anamnesis']['Row'];
export type AnamnesisInsert = Tables['anamnesis']['Insert'];
export type AnamnesisUpdate = Tables['anamnesis']['Update'];

export type LoyaltyCard = Tables['loyalty_cards']['Row'];
export type LoyaltyCardUpdate = Tables['loyalty_cards']['Update'];

export type LoyaltyRedemption = Tables['loyalty_redemptions']['Row'];
export type LoyaltyRedemptionInsert = Tables['loyalty_redemptions']['Insert'];
export type LoyaltyRedemptionUpdate = Tables['loyalty_redemptions']['Update'];

/** Nível do ranking vindo do banco (configurável pelo Admin Manager). */
export type LoyaltyLevelRow = Tables['loyalty_levels']['Row'];
export type AdminAuditLog = Tables['admin_audit_log']['Row'];

export type PushSubscription = Tables['push_subscriptions']['Row'];
export type PushSubscriptionInsert = Tables['push_subscriptions']['Insert'];
export type PromoCampaign = Tables['promo_campaigns']['Row'];

/* ---------- Categorias (tabela configurável service_categories) ---------- */

export type ServiceCategoryRow = Tables['service_categories']['Row'];
export type ServiceCategoryInsert = Tables['service_categories']['Insert'];
export type ServiceCategoryUpdate = Tables['service_categories']['Update'];

/** Nome da categoria. A lista válida vem do banco; constante é só fallback. */
export type ServiceCategory = string;

export type ExpenseCategory =
  | 'Insumos'
  | 'Aluguel'
  | 'Equipamentos'
  | 'Descartáveis'
  | 'Outros';

/* ---------- Estrutura de `salon_settings.working_days` ---------- */

export type WeekDay =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

export interface WorkingDay {
  enabled: boolean;
  /** Formato "HH:MM" (24h). */
  open: string;
  /** Formato "HH:MM" (24h). */
  close: string;
  break_start: string | null;
  break_end: string | null;
}

export type WorkingDays = Record<WeekDay, WorkingDay>;
