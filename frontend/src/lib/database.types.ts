/**
 * Supabase Database types — keep in sync with supabase/migrations/.
 * Regenerate later with: npx supabase gen types typescript --local
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type SubscriptionPlan = "day" | "monthly" | "yearly";

export type SubscriptionStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "canceled"
  | "expired";

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          locale: "en" | "bn";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          locale?: "en" | "bn";
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          display_name?: string | null;
          locale?: "en" | "bn";
          updated_at?: string;
        };
        Relationships: [];
      };
      subscriptions: {
        Row: {
          id: string;
          user_id: string;
          plan: SubscriptionPlan;
          status: SubscriptionStatus;
          current_period_start: string;
          current_period_end: string;
          cancel_at_period_end: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          plan: SubscriptionPlan;
          status?: SubscriptionStatus;
          current_period_start: string;
          current_period_end: string;
          cancel_at_period_end?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          plan?: SubscriptionPlan;
          status?: SubscriptionStatus;
          current_period_start?: string;
          current_period_end?: string;
          cancel_at_period_end?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      bkash_agreements: {
        Row: {
          id: string;
          user_id: string;
          agreement_id: string;
          payer_reference: string | null;
          status: "pending" | "completed" | "cancelled" | "failed";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          agreement_id: string;
          payer_reference?: string | null;
          status?: "pending" | "completed" | "cancelled" | "failed";
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          payer_reference?: string | null;
          status?: "pending" | "completed" | "cancelled" | "failed";
          updated_at?: string;
        };
        Relationships: [];
      };
      saved_dossiers: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          notes: string;
          source_urls: string[];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          notes?: string;
          source_urls?: string[];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          notes?: string;
          source_urls?: string[];
          updated_at?: string;
        };
        Relationships: [];
      };
      custom_alerts: {
        Row: {
          id: string;
          user_id: string;
          label: string;
          query: string;
          is_enabled: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          label: string;
          query: string;
          is_enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          label?: string;
          query?: string;
          is_enabled?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      story_follows: {
        Row: {
          id: string;
          user_id: string;
          cluster_slug: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          cluster_slug: string;
          created_at?: string;
        };
        Update: {
          user_id?: string;
          cluster_slug?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      story_read_events: {
        Row: {
          id: string;
          user_id: string | null;
          cluster_slug: string;
          read_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          cluster_slug: string;
          read_at?: string;
        };
        Update: {
          cluster_slug?: string;
          read_at?: string;
        };
        Relationships: [];
      };
      article_click_events: {
        Row: {
          id: string;
          user_id: string | null;
          cluster_slug: string;
          article_url: string;
          source_id: string | null;
          clicked_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          cluster_slug: string;
          article_url: string;
          source_id?: string | null;
          clicked_at?: string;
        };
        Update: {
          cluster_slug?: string;
          article_url?: string;
          source_id?: string | null;
          clicked_at?: string;
        };
        Relationships: [];
      };
      promo_codes: {
        Row: {
          id: string;
          code: string;
          label: string;
          percent_off: number;
          max_redemptions: number | null;
          redemption_count: number;
          allowed_plans: SubscriptionPlan[] | null;
          valid_from: string | null;
          valid_until: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          label?: string;
          percent_off: number;
          max_redemptions?: number | null;
          redemption_count?: number;
          allowed_plans?: SubscriptionPlan[] | null;
          valid_from?: string | null;
          valid_until?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          label?: string;
          percent_off?: number;
          max_redemptions?: number | null;
          redemption_count?: number;
          allowed_plans?: SubscriptionPlan[] | null;
          valid_from?: string | null;
          valid_until?: string | null;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      promo_code_redemptions: {
        Row: {
          id: string;
          promo_code_id: string;
          user_id: string;
          checkout_reference: string | null;
          payment_transaction_id: string | null;
          redeemed_at: string;
        };
        Insert: {
          id?: string;
          promo_code_id: string;
          user_id: string;
          checkout_reference?: string | null;
          payment_transaction_id?: string | null;
          redeemed_at?: string;
        };
        Update: {
          checkout_reference?: string | null;
          payment_transaction_id?: string | null;
          redeemed_at?: string;
        };
        Relationships: [];
      };
      payment_transactions: {
        Row: {
          id: string;
          user_id: string;
          subscription_id: string | null;
          provider: string;
          provider_trx_id: string | null;
          checkout_reference: string | null;
          amount_bdt: number;
          currency: string;
          status: "pending" | "completed" | "failed" | "refunded";
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          subscription_id?: string | null;
          provider?: string;
          provider_trx_id?: string | null;
          checkout_reference?: string | null;
          amount_bdt: number;
          currency?: string;
          status: "pending" | "completed" | "failed" | "refunded";
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          subscription_id?: string | null;
          provider_trx_id?: string | null;
          checkout_reference?: string | null;
          amount_bdt?: number;
          status?: "pending" | "completed" | "failed" | "refunded";
          metadata?: Json;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      subscription_plan: SubscriptionPlan;
      subscription_status: SubscriptionStatus;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

/** Subscription fields used for Pro entitlement (RLS: read own row only). */
export type SubscriptionEntitlementRow = Pick<
  Database["public"]["Tables"]["subscriptions"]["Row"],
  "status" | "current_period_end"
>;
