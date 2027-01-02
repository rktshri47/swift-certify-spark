export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string
          created_at: string
          event_id: string | null
          id: string
          metadata: NonNullable<Json>
          organization_id: string | null
          performed_by: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          event_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          organization_id?: string | null
          performed_by?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          event_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          organization_id?: string | null
          performed_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      certificate_templates: {
        Row: {
          background_image_url: string | null
          canvas_schema: NonNullable<Json>
          created_at: string
          event_id: string | null
          id: string
          organization_id: string
          orientation: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          background_image_url?: string | null
          canvas_schema: NonNullable<Json>
          created_at?: string
          event_id?: string | null
          id?: string
          organization_id: string
          orientation?: string
          title: string
          updated_at?: string
        }
        Update: {
          background_image_url?: string | null
          canvas_schema?: NonNullable<Json>
          created_at?: string
          event_id?: string | null
          id?: string
          organization_id?: string
          orientation?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "certificate_templates_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificate_templates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      enterprise_enquiries: {
        Row: {
          branches: number | null
          city: string | null
          contact_name: string
          created_at: string
          email: string
          id: string
          institution_name: string
          message: string | null
          mobile: string
          status: string
          user_id: string | null
          yearly_certificates: number | null
        }
        ComputedFields: never
        Insert: {
          branches?: number | null
          city?: string | null
          contact_name: string
          created_at?: string
          email: string
          id?: string
          institution_name: string
          message?: string | null
          mobile: string
          status?: string
          user_id?: string | null
          yearly_certificates?: number | null
        }
        Update: {
          branches?: number | null
          city?: string | null
          contact_name?: string
          created_at?: string
          email?: string
          id?: string
          institution_name?: string
          message?: string | null
          mobile?: string
          status?: string
          user_id?: string | null
          yearly_certificates?: number | null
        }
        Relationships: []
      }
      event_abstracts: {
        Row: {
          abstract_text: string
          author_affiliation: string | null
          author_email: string
          author_mobile: string
          author_name: string
          co_authors: NonNullable<Json>
          created_at: string
          decided_at: string | null
          decided_by: string | null
          event_id: string
          figure_caption: string | null
          figure_path: string | null
          id: string
          in_souvenir: boolean
          intake_mode: string
          keywords: string[]
          organizer_note: string | null
          participant_id: string | null
          presentation_type: string
          source_file_path: string | null
          source_link: string | null
          status: string
          submission_no: string
          title: string
          track: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          abstract_text: string
          author_affiliation?: string | null
          author_email: string
          author_mobile: string
          author_name: string
          co_authors?: NonNullable<Json>
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          event_id: string
          figure_caption?: string | null
          figure_path?: string | null
          id?: string
          in_souvenir?: boolean
          intake_mode?: string
          keywords?: string[]
          organizer_note?: string | null
          participant_id?: string | null
          presentation_type?: string
          source_file_path?: string | null
          source_link?: string | null
          status?: string
          submission_no: string
          title: string
          track?: string | null
          updated_at?: string
        }
        Update: {
          abstract_text?: string
          author_affiliation?: string | null
          author_email?: string
          author_mobile?: string
          author_name?: string
          co_authors?: NonNullable<Json>
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          event_id?: string
          figure_caption?: string | null
          figure_path?: string | null
          id?: string
          in_souvenir?: boolean
          intake_mode?: string
          keywords?: string[]
          organizer_note?: string | null
          participant_id?: string | null
          presentation_type?: string
          source_file_path?: string | null
          source_link?: string | null
          status?: string
          submission_no?: string
          title?: string
          track?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_abstracts_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_abstracts_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
        ]
      }
      event_groups: {
        Row: {
          created_at: string
          event_id: string
          group_code: string
          id: string
          invite_token: string
          lead_participant_id: string | null
          name: string
          name_key: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          group_code: string
          id?: string
          invite_token?: string
          lead_participant_id?: string | null
          name: string
          name_key?: never
          updated_at?: string
        }
        Update: {
          created_at?: string
          event_id?: string
          group_code?: string
          id?: string
          invite_token?: string
          lead_participant_id?: string | null
          name?: string
          name_key?: never
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_groups_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_groups_lead_participant_id_fkey"
            columns: ["lead_participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
        ]
      }
      event_online_settings: {
        Row: {
          created_at: string
          event_id: string
          join_note: string | null
          meeting_url: string | null
          recording_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          join_note?: string | null
          meeting_url?: string | null
          recording_url?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          event_id?: string
          join_note?: string | null
          meeting_url?: string | null
          recording_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_online_settings_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_paper_settings: {
        Row: {
          allow_ai_upload: boolean
          created_at: string
          deadline: string | null
          enabled: boolean
          event_id: string
          souvenir: NonNullable<Json>
          souvenir_locked_at: string | null
          souvenir_paid_ids: string[]
          souvenir_published: boolean
          souvenir_snapshot: Json | null
          tracks: NonNullable<Json>
          updated_at: string
          word_limit: number
        }
        ComputedFields: never
        Insert: {
          allow_ai_upload?: boolean
          created_at?: string
          deadline?: string | null
          enabled?: boolean
          event_id: string
          souvenir?: NonNullable<Json>
          souvenir_locked_at?: string | null
          souvenir_paid_ids?: string[]
          souvenir_published?: boolean
          souvenir_snapshot?: Json | null
          tracks?: NonNullable<Json>
          updated_at?: string
          word_limit?: number
        }
        Update: {
          allow_ai_upload?: boolean
          created_at?: string
          deadline?: string | null
          enabled?: boolean
          event_id?: string
          souvenir?: NonNullable<Json>
          souvenir_locked_at?: string | null
          souvenir_paid_ids?: string[]
          souvenir_published?: boolean
          souvenir_snapshot?: Json | null
          tracks?: NonNullable<Json>
          updated_at?: string
          word_limit?: number
        }
        Relationships: [
          {
            foreignKeyName: "event_paper_settings_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_payout_settings: {
        Row: {
          event_id: string
          gateway_fee_percent: number | null
          payout_account_id: string | null
          platform_fee_percent: number | null
          request_note: string | null
          requested_at: string | null
          requested_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          gateway_fee_percent?: number | null
          payout_account_id?: string | null
          platform_fee_percent?: number | null
          request_note?: string | null
          requested_at?: string | null
          requested_by?: string | null
          updated_at?: string
        }
        Update: {
          event_id?: string
          gateway_fee_percent?: number | null
          payout_account_id?: string | null
          platform_fee_percent?: number | null
          request_note?: string | null
          requested_at?: string | null
          requested_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_payout_settings_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_payout_settings_payout_account_id_fkey"
            columns: ["payout_account_id"]
            isOneToOne: false
            referencedRelation: "organization_bank_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      event_payouts: {
        Row: {
          amount_inr: number
          created_at: string
          event_id: string
          id: string
          method: string
          note: string | null
          organization_id: string
          paid_on: string
          recorded_by: string | null
          utr: string
        }
        ComputedFields: never
        Insert: {
          amount_inr: number
          created_at?: string
          event_id: string
          id?: string
          method?: string
          note?: string | null
          organization_id: string
          paid_on?: string
          recorded_by?: string | null
          utr: string
        }
        Update: {
          amount_inr?: number
          created_at?: string
          event_id?: string
          id?: string
          method?: string
          note?: string | null
          organization_id?: string
          paid_on?: string
          recorded_by?: string | null
          utr?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_payouts_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_payouts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          allow_spot_payment: boolean
          attachment_pdf_url: string | null
          certificate_only: boolean
          co_hosts: NonNullable<Json>
          created_at: string
          description_bilingual: NonNullable<Json>
          early_bird_until: string | null
          end_date: string
          event_level: string
          event_page_content: NonNullable<Json>
          event_type: Database["public"]["Enums"]["event_type"]
          fee_paid_by: string
          fee_tiers: NonNullable<Json>
          group_lock_at: string | null
          group_max_size: number
          group_switch_allowed: boolean
          groups_enabled: boolean
          hero_image_url: string | null
          id: string
          is_completed: boolean
          is_paid: boolean
          is_published: boolean
          is_registration_open: boolean
          online_fee_on_top: boolean
          organization_id: string
          registration_fee_inr: number
          rules_and_guidelines: string | null
          slug: string
          sponsors: NonNullable<Json>
          start_date: string
          title: string
          updated_at: string
          venue_map_url: string | null
          venue_name: string | null
          virtual_meeting_url: string | null
        }
        ComputedFields: never
        Insert: {
          allow_spot_payment?: boolean
          attachment_pdf_url?: string | null
          certificate_only?: boolean
          co_hosts?: NonNullable<Json>
          created_at?: string
          description_bilingual?: NonNullable<Json>
          early_bird_until?: string | null
          end_date: string
          event_level?: string
          event_page_content?: NonNullable<Json>
          event_type?: Database["public"]["Enums"]["event_type"]
          fee_paid_by?: string
          fee_tiers?: NonNullable<Json>
          group_lock_at?: string | null
          group_max_size?: number
          group_switch_allowed?: boolean
          groups_enabled?: boolean
          hero_image_url?: string | null
          id?: string
          is_completed?: boolean
          is_paid?: boolean
          is_published?: boolean
          is_registration_open?: boolean
          online_fee_on_top?: boolean
          organization_id: string
          registration_fee_inr?: number
          rules_and_guidelines?: string | null
          slug: string
          sponsors?: NonNullable<Json>
          start_date: string
          title: string
          updated_at?: string
          venue_map_url?: string | null
          venue_name?: string | null
          virtual_meeting_url?: string | null
        }
        Update: {
          allow_spot_payment?: boolean
          attachment_pdf_url?: string | null
          certificate_only?: boolean
          co_hosts?: NonNullable<Json>
          created_at?: string
          description_bilingual?: NonNullable<Json>
          early_bird_until?: string | null
          end_date?: string
          event_level?: string
          event_page_content?: NonNullable<Json>
          event_type?: Database["public"]["Enums"]["event_type"]
          fee_paid_by?: string
          fee_tiers?: NonNullable<Json>
          group_lock_at?: string | null
          group_max_size?: number
          group_switch_allowed?: boolean
          groups_enabled?: boolean
          hero_image_url?: string | null
          id?: string
          is_completed?: boolean
          is_paid?: boolean
          is_published?: boolean
          is_registration_open?: boolean
          online_fee_on_top?: boolean
          organization_id?: string
          registration_fee_inr?: number
          rules_and_guidelines?: string | null
          slug?: string
          sponsors?: NonNullable<Json>
          start_date?: string
          title?: string
          updated_at?: string
          venue_map_url?: string | null
          venue_name?: string | null
          virtual_meeting_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_counters: {
        Row: {
          financial_year: string
          last_number: number
        }
        ComputedFields: never
        Insert: {
          financial_year: string
          last_number?: number
        }
        Update: {
          financial_year?: string
          last_number?: number
        }
        Relationships: []
      }
      organization_bank_accounts: {
        Row: {
          account_holder: string
          account_number: string
          archived_at: string | null
          bank_name: string | null
          branch: string | null
          created_at: string
          created_by: string | null
          id: string
          ifsc: string
          is_primary: boolean
          label: string | null
          organization_id: string
          review_note: string | null
          status: string
          updated_at: string
          upi_id: string | null
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          account_holder: string
          account_number: string
          archived_at?: string | null
          bank_name?: string | null
          branch?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          ifsc: string
          is_primary?: boolean
          label?: string | null
          organization_id: string
          review_note?: string | null
          status?: string
          updated_at?: string
          upi_id?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          account_holder?: string
          account_number?: string
          archived_at?: string | null
          bank_name?: string | null
          branch?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          ifsc?: string
          is_primary?: boolean
          label?: string | null
          organization_id?: string
          review_note?: string | null
          status?: string
          updated_at?: string
          upi_id?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organization_bank_accounts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_payout_accounts: {
        Row: {
          account_holder: string
          account_number: string
          bank_name: string | null
          ifsc: string
          organization_id: string
          updated_at: string
          updated_by: string | null
          upi_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_holder: string
          account_number: string
          bank_name?: string | null
          ifsc: string
          organization_id: string
          updated_at?: string
          updated_by?: string | null
          upi_id?: string | null
        }
        Update: {
          account_holder?: string
          account_number?: string
          bank_name?: string | null
          ifsc?: string
          organization_id?: string
          updated_at?: string
          updated_by?: string | null
          upi_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organization_payout_accounts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          billing_address: string | null
          billing_gstin: string | null
          billing_state: string | null
          conference_passes: number
          created_at: string
          custom_certificate_quota: number | null
          custom_rate_per_credit: number | null
          id: string
          is_verified: boolean
          lapsed_tier: Database["public"]["Enums"]["organization_tier"] | null
          logo_url: string | null
          low_balance_notified_at: string | null
          name: string
          paid_event_passes: number
          plan_expires_at: string | null
          plan_started_at: string | null
          preferred_languages: Json | null
          primary_email: string
          primary_mobile: string
          signatories: NonNullable<Json>
          slug: string
          tier: Database["public"]["Enums"]["organization_tier"]
          updated_at: string
          wallet_balance_credits: number
          white_label_domain: string | null
        }
        ComputedFields: never
        Insert: {
          billing_address?: string | null
          billing_gstin?: string | null
          billing_state?: string | null
          conference_passes?: number
          created_at?: string
          custom_certificate_quota?: number | null
          custom_rate_per_credit?: number | null
          id?: string
          is_verified?: boolean
          lapsed_tier?: Database["public"]["Enums"]["organization_tier"] | null
          logo_url?: string | null
          low_balance_notified_at?: string | null
          name: string
          paid_event_passes?: number
          plan_expires_at?: string | null
          plan_started_at?: string | null
          preferred_languages?: Json | null
          primary_email: string
          primary_mobile: string
          signatories?: NonNullable<Json>
          slug: string
          tier?: Database["public"]["Enums"]["organization_tier"]
          updated_at?: string
          wallet_balance_credits?: number
          white_label_domain?: string | null
        }
        Update: {
          billing_address?: string | null
          billing_gstin?: string | null
          billing_state?: string | null
          conference_passes?: number
          created_at?: string
          custom_certificate_quota?: number | null
          custom_rate_per_credit?: number | null
          id?: string
          is_verified?: boolean
          lapsed_tier?: Database["public"]["Enums"]["organization_tier"] | null
          logo_url?: string | null
          low_balance_notified_at?: string | null
          name?: string
          paid_event_passes?: number
          plan_expires_at?: string | null
          plan_started_at?: string | null
          preferred_languages?: Json | null
          primary_email?: string
          primary_mobile?: string
          signatories?: NonNullable<Json>
          slug?: string
          tier?: Database["public"]["Enums"]["organization_tier"]
          updated_at?: string
          wallet_balance_credits?: number
          white_label_domain?: string | null
        }
        Relationships: []
      }
      otp_challenges: {
        Row: {
          attempt_count: number
          consumed_at: string | null
          contact_digest: string
          created_at: string
          email_dispatched: boolean
          event_id: string | null
          expires_at: string
          id: string
          mobile_dispatched: boolean
          otp_digest: string
          purpose: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          consumed_at?: string | null
          contact_digest: string
          created_at?: string
          email_dispatched?: boolean
          event_id?: string | null
          expires_at: string
          id?: string
          mobile_dispatched?: boolean
          otp_digest: string
          purpose: string
          user_id?: string | null
        }
        Update: {
          attempt_count?: number
          consumed_at?: string | null
          contact_digest?: string
          created_at?: string
          email_dispatched?: boolean
          event_id?: string | null
          expires_at?: string
          id?: string
          mobile_dispatched?: boolean
          otp_digest?: string
          purpose?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "otp_challenges_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      participants: {
        Row: {
          amount_paid_inr: number | null
          apaar_id: string | null
          attendance_mode: string | null
          certificate_downloaded_at: string | null
          certificate_enabled: boolean
          certificate_hash_sha256: string | null
          certificate_id: string
          certificate_issued_at: string | null
          certificate_ready_notified_at: string | null
          checkin_operator_id: string | null
          checkin_status: boolean
          checkin_timestamp: string | null
          convenience_fee_inr: number | null
          created_at: string
          designation_or_grade: string | null
          email: string
          event_id: string
          fee_category: string | null
          fee_due_inr: number | null
          feedback_rating: number | null
          feedback_text: string | null
          group_id: string | null
          group_joined_at: string | null
          guardian_name: string | null
          id: string
          is_locked: boolean
          is_spot_registration: boolean
          issued_group_name: string | null
          issued_group_role: string | null
          issued_org_name: string | null
          mobile_number: string
          name_devanagari: string | null
          name_english: string
          organization_or_school: string | null
          participant_role: string
          payment_collected_by: string | null
          payment_mode: string | null
          payment_received_at: string | null
          payment_reference: string | null
          payment_status: string
          pending_order_id: string | null
          photo_url: string | null
          registration_source: string
          role_detail: string | null
          updated_at: string
          user_type: string
          wanted_group_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_paid_inr?: number | null
          apaar_id?: string | null
          attendance_mode?: string | null
          certificate_downloaded_at?: string | null
          certificate_enabled?: boolean
          certificate_hash_sha256?: string | null
          certificate_id: string
          certificate_issued_at?: string | null
          certificate_ready_notified_at?: string | null
          checkin_operator_id?: string | null
          checkin_status?: boolean
          checkin_timestamp?: string | null
          convenience_fee_inr?: number | null
          created_at?: string
          designation_or_grade?: string | null
          email: string
          event_id: string
          fee_category?: string | null
          fee_due_inr?: number | null
          feedback_rating?: number | null
          feedback_text?: string | null
          group_id?: string | null
          group_joined_at?: string | null
          guardian_name?: string | null
          id?: string
          is_locked?: boolean
          is_spot_registration?: boolean
          issued_group_name?: string | null
          issued_group_role?: string | null
          issued_org_name?: string | null
          mobile_number: string
          name_devanagari?: string | null
          name_english: string
          organization_or_school?: string | null
          participant_role?: string
          payment_collected_by?: string | null
          payment_mode?: string | null
          payment_received_at?: string | null
          payment_reference?: string | null
          payment_status?: string
          pending_order_id?: string | null
          photo_url?: string | null
          registration_source?: string
          role_detail?: string | null
          updated_at?: string
          user_type?: string
          wanted_group_id?: string | null
        }
        Update: {
          amount_paid_inr?: number | null
          apaar_id?: string | null
          attendance_mode?: string | null
          certificate_downloaded_at?: string | null
          certificate_enabled?: boolean
          certificate_hash_sha256?: string | null
          certificate_id?: string
          certificate_issued_at?: string | null
          certificate_ready_notified_at?: string | null
          checkin_operator_id?: string | null
          checkin_status?: boolean
          checkin_timestamp?: string | null
          convenience_fee_inr?: number | null
          created_at?: string
          designation_or_grade?: string | null
          email?: string
          event_id?: string
          fee_category?: string | null
          fee_due_inr?: number | null
          feedback_rating?: number | null
          feedback_text?: string | null
          group_id?: string | null
          group_joined_at?: string | null
          guardian_name?: string | null
          id?: string
          is_locked?: boolean
          is_spot_registration?: boolean
          issued_group_name?: string | null
          issued_group_role?: string | null
          issued_org_name?: string | null
          mobile_number?: string
          name_devanagari?: string | null
          name_english?: string
          organization_or_school?: string | null
          participant_role?: string
          payment_collected_by?: string | null
          payment_mode?: string | null
          payment_received_at?: string | null
          payment_reference?: string | null
          payment_status?: string
          pending_order_id?: string | null
          photo_url?: string | null
          registration_source?: string
          role_detail?: string | null
          updated_at?: string
          user_type?: string
          wanted_group_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "participants_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "participants_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "event_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "participants_wanted_group_id_fkey"
            columns: ["wanted_group_id"]
            isOneToOne: false
            referencedRelation: "event_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      pending_registrations: {
        Row: {
          challenge_id: string
          created_at: string
          email: string
          event_id: string
          expires_at: string
          fee_category: string | null
          fee_due_inr: number | null
          id: string
          mobile_number: string
          name_devanagari: string | null
          name_english: string
          organization_or_school: string | null
          resend_count: number
          updated_at: string
          wanted_group_id: string | null
        }
        ComputedFields: never
        Insert: {
          challenge_id: string
          created_at?: string
          email: string
          event_id: string
          expires_at: string
          fee_category?: string | null
          fee_due_inr?: number | null
          id?: string
          mobile_number: string
          name_devanagari?: string | null
          name_english: string
          organization_or_school?: string | null
          resend_count?: number
          updated_at?: string
          wanted_group_id?: string | null
        }
        Update: {
          challenge_id?: string
          created_at?: string
          email?: string
          event_id?: string
          expires_at?: string
          fee_category?: string | null
          fee_due_inr?: number | null
          id?: string
          mobile_number?: string
          name_devanagari?: string | null
          name_english?: string
          organization_or_school?: string | null
          resend_count?: number
          updated_at?: string
          wanted_group_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pending_registrations_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: true
            referencedRelation: "otp_challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_registrations_wanted_group_id_fkey"
            columns: ["wanted_group_id"]
            isOneToOne: false
            referencedRelation: "event_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          abstract_autofill_credits: number
          created_at: string
          credit_recharge_packs: NonNullable<Json>
          credit_to_inr_rate: number
          credits_per_certificate: number
          default_conference_pro_quota: number
          default_enterprise_quota: number
          default_free_tier_monthly_quota: number
          default_gateway_fee_percent: number
          default_institutional_pro_quota: number
          default_languages: NonNullable<Json>
          default_pay_per_event_quota: number
          default_platform_fee_percent: number
          default_welcome_ai_credits: number
          id: string
          price_conference_pro_inr: number
          price_institutional_pro_inr: number
          price_pay_per_event_inr: number
          souvenir_cover_credits: number
          souvenir_credits_per_abstract: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          abstract_autofill_credits?: number
          created_at?: string
          credit_recharge_packs?: NonNullable<Json>
          credit_to_inr_rate?: number
          credits_per_certificate?: number
          default_conference_pro_quota?: number
          default_enterprise_quota?: number
          default_free_tier_monthly_quota?: number
          default_gateway_fee_percent?: number
          default_institutional_pro_quota?: number
          default_languages?: NonNullable<Json>
          default_pay_per_event_quota?: number
          default_platform_fee_percent?: number
          default_welcome_ai_credits?: number
          id?: string
          price_conference_pro_inr?: number
          price_institutional_pro_inr?: number
          price_pay_per_event_inr?: number
          souvenir_cover_credits?: number
          souvenir_credits_per_abstract?: number
          updated_at?: string
        }
        Update: {
          abstract_autofill_credits?: number
          created_at?: string
          credit_recharge_packs?: NonNullable<Json>
          credit_to_inr_rate?: number
          credits_per_certificate?: number
          default_conference_pro_quota?: number
          default_enterprise_quota?: number
          default_free_tier_monthly_quota?: number
          default_gateway_fee_percent?: number
          default_institutional_pro_quota?: number
          default_languages?: NonNullable<Json>
          default_pay_per_event_quota?: number
          default_platform_fee_percent?: number
          default_welcome_ai_credits?: number
          id?: string
          price_conference_pro_inr?: number
          price_institutional_pro_inr?: number
          price_pay_per_event_inr?: number
          souvenir_cover_credits?: number
          souvenir_credits_per_abstract?: number
          updated_at?: string
        }
        Relationships: []
      }
      registration_refunds: {
        Row: {
          amount_paid_inr: number
          cancelled_at: string
          convenience_fee_inr: number | null
          email: string
          event_id: string
          mobile: string
          name: string
          paid_at: string | null
          participant_id: string
          payment_mode: string | null
          payment_reference: string | null
          registration_id: string
        }
        ComputedFields: never
        Insert: {
          amount_paid_inr: number
          cancelled_at?: string
          convenience_fee_inr?: number | null
          email: string
          event_id: string
          mobile: string
          name: string
          paid_at?: string | null
          participant_id: string
          payment_mode?: string | null
          payment_reference?: string | null
          registration_id: string
        }
        Update: {
          amount_paid_inr?: number
          cancelled_at?: string
          convenience_fee_inr?: number | null
          email?: string
          event_id?: string
          mobile?: string
          name?: string
          paid_at?: string | null
          participant_id?: string
          payment_mode?: string | null
          payment_reference?: string | null
          registration_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "registration_refunds_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_contacts: {
        Row: {
          created_at: string
          is_active: boolean
          mobile_number: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          is_active?: boolean
          mobile_number: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          is_active?: boolean
          mobile_number?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      staff_invitations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          organization_id: string
          revoked_at: string | null
          role: Database["public"]["Enums"]["app_role"]
          token_digest: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          organization_id: string
          revoked_at?: string | null
          role: Database["public"]["Enums"]["app_role"]
          token_digest: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          organization_id?: string
          revoked_at?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          token_digest?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_invitations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          organization_id: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          organization_id?: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet_transactions: {
        Row: {
          amount_minor: number | null
          created_at: string
          credits: number
          currency: string | null
          description: string | null
          id: string
          invoice_buyer: Json | null
          invoice_number: string | null
          organization_id: string
          payment_provider: string | null
          provider_reference: string | null
          transaction_type: Database["public"]["Enums"]["wallet_transaction_type"]
        }
        ComputedFields: never
        Insert: {
          amount_minor?: number | null
          created_at?: string
          credits: number
          currency?: string | null
          description?: string | null
          id?: string
          invoice_buyer?: Json | null
          invoice_number?: string | null
          organization_id: string
          payment_provider?: string | null
          provider_reference?: string | null
          transaction_type: Database["public"]["Enums"]["wallet_transaction_type"]
        }
        Update: {
          amount_minor?: number | null
          created_at?: string
          credits?: number
          currency?: string | null
          description?: string | null
          id?: string
          invoice_buyer?: Json | null
          invoice_number?: string | null
          organization_id?: string
          payment_provider?: string | null
          provider_reference?: string | null
          transaction_type?: Database["public"]["Enums"]["wallet_transaction_type"]
        }
        Relationships: [
          {
            foreignKeyName: "wallet_transactions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      adjust_wallet: {
        Args: { _credits: number; _org: string; _reason: string }
        Returns: number
      }
      cancelled_payment_revenue: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount_inr: number
          at: string
          fees_collected: number
        }[]
      }
      create_event_group: {
        Args: { _by_staff?: boolean; _name?: string; _participant: string }
        Returns: Json
      }
      event_participant_counts: {
        Args: { _event_ids: string[] }
        Returns: {
          event_id: string
          registrations: number
        }[]
      }
      event_payment_totals: {
        Args: { _event_id: string }
        Returns: {
          cancelled_collected: number
          cancelled_count: number
          convenience_collected: number
          covered_count: number
          covered_fees: number
          online_collected: number
          online_count: number
        }[]
      }
      event_report_collectors: {
        Args: { _event_id: string; _user_ids: string[] }
        Returns: {
          email: string
          user_id: string
        }[]
      }
      issue_certificate_with_credit: {
        Args: { _hash: string; _issued_at: string; _participant: string }
        Returns: Json
      }
      join_event_group: {
        Args: { _by_staff?: boolean; _group: string; _participant: string }
        Returns: string
      }
      leave_event_group: {
        Args: { _by_staff?: boolean; _participant: string }
        Returns: string
      }
      settle_expired_plans: { Args: { _org?: string }; Returns: number }
      wallet_totals: {
        Args: { _org: string }
        Returns: {
          added: number
          used: number
        }[]
      }
    }
    Enums: {
      app_role: "platform_admin" | "org_admin" | "event_manager" | "volunteer"
      event_type: "in_person" | "virtual" | "hybrid"
      organization_tier:
        | "free_community"
        | "pay_per_event"
        | "institutional_pro"
        | "enterprise"
      wallet_transaction_type: "recharge" | "usage" | "adjustment" | "refund"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["platform_admin", "org_admin", "event_manager", "volunteer"],
      event_type: ["in_person", "virtual", "hybrid"],
      organization_tier: [
        "free_community",
        "pay_per_event",
        "institutional_pro",
        "enterprise",
      ],
      wallet_transaction_type: ["recharge", "usage", "adjustment", "refund"],
    },
  },
} as const
