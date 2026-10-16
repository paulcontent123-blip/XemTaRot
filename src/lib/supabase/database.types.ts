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
      academy_courses: {
        Row: {
          cover_url: string | null
          created_at: string
          description: string
          icon: string
          id: string
          is_active: boolean
          name: string
          price: number
          sort_order: number
          teacher: string
        }
        Insert: {
          cover_url?: string | null
          created_at?: string
          description: string
          icon?: string
          id?: string
          is_active?: boolean
          name: string
          price?: number
          sort_order?: number
          teacher: string
        }
        Update: {
          cover_url?: string | null
          created_at?: string
          description?: string
          icon?: string
          id?: string
          is_active?: boolean
          name?: string
          price?: number
          sort_order?: number
          teacher?: string
        }
        Relationships: []
      }
      advisors: {
        Row: {
          cert: string
          color_from: string
          color_to: string
          created_at: string
          icon: string
          id: string
          is_active: boolean
          name: string
          photo_url: string | null
          role_title: string
          sort_order: number
          specialties: string
          years: number
        }
        Insert: {
          cert?: string
          color_from?: string
          color_to?: string
          created_at?: string
          icon?: string
          id?: string
          is_active?: boolean
          name: string
          photo_url?: string | null
          role_title: string
          sort_order?: number
          specialties?: string
          years?: number
        }
        Update: {
          cert?: string
          color_from?: string
          color_to?: string
          created_at?: string
          icon?: string
          id?: string
          is_active?: boolean
          name?: string
          photo_url?: string | null
          role_title?: string
          sort_order?: number
          specialties?: string
          years?: number
        }
        Relationships: []
      }
      affiliate_clicks: {
        Row: {
          created_at: string
          id: string
          reader_slug: string
        }
        Insert: {
          created_at?: string
          id?: string
          reader_slug: string
        }
        Update: {
          created_at?: string
          id?: string
          reader_slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "affiliate_clicks_reader_slug_fkey"
            columns: ["reader_slug"]
            isOneToOne: false
            referencedRelation: "readers"
            referencedColumns: ["slug"]
          },
        ]
      }
      ai_chats: {
        Row: {
          answer: string | null
          cards: Json
          created_at: string
          id: string
          ip_hash: string | null
          model: string | null
          question: string
          subject: string
          user_id: string | null
        }
        Insert: {
          answer?: string | null
          cards: Json
          created_at?: string
          id?: string
          ip_hash?: string | null
          model?: string | null
          question: string
          subject: string
          user_id?: string | null
        }
        Update: {
          answer?: string | null
          cards?: Json
          created_at?: string
          id?: string
          ip_hash?: string | null
          model?: string | null
          question?: string
          subject?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_chats_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage: {
        Row: {
          count: number
          subject: string
          usage_date: string
        }
        Insert: {
          count?: number
          subject: string
          usage_date: string
        }
        Update: {
          count?: number
          subject?: string
          usage_date?: string
        }
        Relationships: []
      }
      announcements: {
        Row: {
          created_at: string
          href: string | null
          id: string
          is_active: boolean
          sort_order: number
          text: string
        }
        Insert: {
          created_at?: string
          href?: string | null
          id?: string
          is_active?: boolean
          sort_order?: number
          text: string
        }
        Update: {
          created_at?: string
          href?: string | null
          id?: string
          is_active?: boolean
          sort_order?: number
          text?: string
        }
        Relationships: []
      }
      app_secrets: {
        Row: {
          key: string
          value: string
        }
        Insert: {
          key: string
          value: string
        }
        Update: {
          key?: string
          value?: string
        }
        Relationships: []
      }
      booked_slots: {
        Row: {
          booking_id: string
          reader_slug: string
          slot_date: string
          slot_time: string
        }
        Insert: {
          booking_id: string
          reader_slug: string
          slot_date: string
          slot_time: string
        }
        Update: {
          booking_id?: string
          reader_slug?: string
          slot_date?: string
          slot_time?: string
        }
        Relationships: [
          {
            foreignKeyName: "booked_slots_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booked_slots_reader_slug_fkey"
            columns: ["reader_slug"]
            isOneToOne: false
            referencedRelation: "readers"
            referencedColumns: ["slug"]
          },
        ]
      }
      booking_feedback: {
        Row: {
          admin_reply: string | null
          booking_id: string | null
          category: string
          content: string
          created_at: string
          id: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          admin_reply?: string | null
          booking_id?: string | null
          category: string
          content: string
          created_at?: string
          id?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_reply?: string | null
          booking_id?: string | null
          category?: string
          content?: string
          created_at?: string
          id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_feedback_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_feedback_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_plans: {
        Row: {
          duration_min: number
          features: string[]
          icon: string
          is_active: boolean
          is_hot: boolean
          name: string
          original_price: number | null
          price: number
          slug: string
          sort_order: number
          time_label: string
        }
        Insert: {
          duration_min?: number
          features?: string[]
          icon: string
          is_active?: boolean
          is_hot?: boolean
          name: string
          original_price?: number | null
          price: number
          slug: string
          sort_order?: number
          time_label: string
        }
        Update: {
          duration_min?: number
          features?: string[]
          icon?: string
          is_active?: boolean
          is_hot?: boolean
          name?: string
          original_price?: number | null
          price?: number
          slug?: string
          sort_order?: number
          time_label?: string
        }
        Relationships: []
      }
      bookings: {
        Row: {
          admin_note: string | null
          amount: number
          created_at: string
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string
          plan_slug: string
          reader_slug: string
          ref_slug: string | null
          reschedule_count: number
          session_date: string
          session_time: string
          status: string
          topic: string | null
          updated_at: string
          user_id: string | null
          voucher_gift_id: string | null
        }
        Insert: {
          admin_note?: string | null
          amount: number
          created_at?: string
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone: string
          plan_slug: string
          reader_slug: string
          ref_slug?: string | null
          reschedule_count?: number
          session_date: string
          session_time: string
          status?: string
          topic?: string | null
          updated_at?: string
          user_id?: string | null
          voucher_gift_id?: string | null
        }
        Update: {
          admin_note?: string | null
          amount?: number
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string
          plan_slug?: string
          reader_slug?: string
          ref_slug?: string | null
          reschedule_count?: number
          session_date?: string
          session_time?: string
          status?: string
          topic?: string | null
          updated_at?: string
          user_id?: string | null
          voucher_gift_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bookings_plan_slug_fkey"
            columns: ["plan_slug"]
            isOneToOne: false
            referencedRelation: "booking_plans"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "bookings_reader_slug_fkey"
            columns: ["reader_slug"]
            isOneToOne: false
            referencedRelation: "readers"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "bookings_ref_slug_fkey"
            columns: ["ref_slug"]
            isOneToOne: false
            referencedRelation: "readers"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "bookings_topic_fkey"
            columns: ["topic"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "bookings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_voucher_gift_id_fkey"
            columns: ["voucher_gift_id"]
            isOneToOne: false
            referencedRelation: "gifts"
            referencedColumns: ["id"]
          },
        ]
      }
      card_meanings: {
        Row: {
          card_slug: string
          content: string
          orientation: string
          topic: string
          updated_at: string
        }
        Insert: {
          card_slug: string
          content: string
          orientation: string
          topic: string
          updated_at?: string
        }
        Update: {
          card_slug?: string
          content?: string
          orientation?: string
          topic?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_meanings_card_slug_fkey"
            columns: ["card_slug"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "card_meanings_topic_fkey"
            columns: ["topic"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["key"]
          },
        ]
      }
      cards: {
        Row: {
          arcana: string
          image_url: string | null
          keywords_reversed: string[]
          keywords_upright: string[]
          name_en: string
          name_vi: string
          number: number
          slug: string
          sort_order: number
          suit: string | null
          summary: string | null
          updated_at: string
        }
        Insert: {
          arcana: string
          image_url?: string | null
          keywords_reversed?: string[]
          keywords_upright?: string[]
          name_en: string
          name_vi: string
          number: number
          slug: string
          sort_order: number
          suit?: string | null
          summary?: string | null
          updated_at?: string
        }
        Update: {
          arcana?: string
          image_url?: string | null
          keywords_reversed?: string[]
          keywords_upright?: string[]
          name_en?: string
          name_vi?: string
          number?: number
          slug?: string
          sort_order?: number
          suit?: string | null
          summary?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cards_suit_fkey"
            columns: ["suit"]
            isOneToOne: false
            referencedRelation: "suits"
            referencedColumns: ["key"]
          },
        ]
      }
      categories: {
        Row: {
          description: string | null
          icon: string
          name: string
          slug: string
        }
        Insert: {
          description?: string | null
          icon?: string
          name: string
          slug: string
        }
        Update: {
          description?: string | null
          icon?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      consult_knowledge: {
        Row: {
          advice: string | null
          card_slugs: string[]
          created_at: string
          id: string
          norm: string
          question_summary: string
          session_id: string
          situation: string | null
          topic: string | null
        }
        Insert: {
          advice?: string | null
          card_slugs?: string[]
          created_at?: string
          id?: string
          norm: string
          question_summary: string
          session_id: string
          situation?: string | null
          topic?: string | null
        }
        Update: {
          advice?: string | null
          card_slugs?: string[]
          created_at?: string
          id?: string
          norm?: string
          question_summary?: string
          session_id?: string
          situation?: string | null
          topic?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "consult_knowledge_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "consult_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      consult_messages: {
        Row: {
          cards: Json | null
          content: string
          created_at: string
          id: number
          kind: string
          role: string
          session_id: string
        }
        Insert: {
          cards?: Json | null
          content: string
          created_at?: string
          id?: never
          kind: string
          role: string
          session_id: string
        }
        Update: {
          cards?: Json | null
          content?: string
          created_at?: string
          id?: never
          kind?: string
          role?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "consult_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "consult_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      consult_sessions: {
        Row: {
          busy_at: string | null
          cards: Json
          closed_at: string | null
          created_at: string
          ends_at: string | null
          id: string
          intake_used: number
          max_minutes: number
          max_questions: number
          payment_id: string | null
          questions_used: number
          started_at: string | null
          summary: string | null
          summary_at: string | null
          summary_tries: number
          title: string | null
          topic: string | null
          user_id: string
        }
        Insert: {
          busy_at?: string | null
          cards?: Json
          closed_at?: string | null
          created_at?: string
          ends_at?: string | null
          id?: string
          intake_used?: number
          max_minutes: number
          max_questions: number
          payment_id?: string | null
          questions_used?: number
          started_at?: string | null
          summary?: string | null
          summary_at?: string | null
          summary_tries?: number
          title?: string | null
          topic?: string | null
          user_id: string
        }
        Update: {
          busy_at?: string | null
          cards?: Json
          closed_at?: string | null
          created_at?: string
          ends_at?: string | null
          id?: string
          intake_used?: number
          max_minutes?: number
          max_questions?: number
          payment_id?: string | null
          questions_used?: number
          started_at?: string | null
          summary?: string | null
          summary_at?: string | null
          summary_tries?: number
          title?: string | null
          topic?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "consult_sessions_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consult_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      council_stats: {
        Row: {
          id: string
          label: string
          sort_order: number
          value: string
        }
        Insert: {
          id?: string
          label: string
          sort_order?: number
          value: string
        }
        Update: {
          id?: string
          label?: string
          sort_order?: number
          value?: string
        }
        Relationships: []
      }
      gift_packages: {
        Row: {
          booking_plan_slug: string
          description: string
          icon: string
          id: string
          is_active: boolean
          name: string
          price: number
          price_label: string
          ribbon: string | null
          sessions: number
          slug: string
          sort_order: number
          valid_days: number
        }
        Insert: {
          booking_plan_slug: string
          description: string
          icon: string
          id?: string
          is_active?: boolean
          name: string
          price: number
          price_label: string
          ribbon?: string | null
          sessions?: number
          slug: string
          sort_order?: number
          valid_days?: number
        }
        Update: {
          booking_plan_slug?: string
          description?: string
          icon?: string
          id?: string
          is_active?: boolean
          name?: string
          price?: number
          price_label?: string
          ribbon?: string | null
          sessions?: number
          slug?: string
          sort_order?: number
          valid_days?: number
        }
        Relationships: [
          {
            foreignKeyName: "gift_packages_booking_plan_slug_fkey"
            columns: ["booking_plan_slug"]
            isOneToOne: false
            referencedRelation: "booking_plans"
            referencedColumns: ["slug"]
          },
        ]
      }
      gifts: {
        Row: {
          admin_note: string | null
          amount: number
          booking_plan_slug: string | null
          created_at: string
          email_error: string | null
          email_sent_at: string | null
          expires_at: string | null
          id: string
          message: string | null
          package_slug: string
          recipient_email: string | null
          recipient_name: string | null
          recipient_zalo: string | null
          sender_name: string
          sender_phone: string
          sent_at: string | null
          sessions_total: number | null
          sessions_used: number
          status: string
          updated_at: string
          user_id: string | null
          voucher_code: string | null
          zalo_error: string | null
          zalo_sent_at: string | null
        }
        Insert: {
          admin_note?: string | null
          amount: number
          booking_plan_slug?: string | null
          created_at?: string
          email_error?: string | null
          email_sent_at?: string | null
          expires_at?: string | null
          id?: string
          message?: string | null
          package_slug: string
          recipient_email?: string | null
          recipient_name?: string | null
          recipient_zalo?: string | null
          sender_name: string
          sender_phone: string
          sent_at?: string | null
          sessions_total?: number | null
          sessions_used?: number
          status?: string
          updated_at?: string
          user_id?: string | null
          voucher_code?: string | null
          zalo_error?: string | null
          zalo_sent_at?: string | null
        }
        Update: {
          admin_note?: string | null
          amount?: number
          booking_plan_slug?: string | null
          created_at?: string
          email_error?: string | null
          email_sent_at?: string | null
          expires_at?: string | null
          id?: string
          message?: string | null
          package_slug?: string
          recipient_email?: string | null
          recipient_name?: string | null
          recipient_zalo?: string | null
          sender_name?: string
          sender_phone?: string
          sent_at?: string | null
          sessions_total?: number | null
          sessions_used?: number
          status?: string
          updated_at?: string
          user_id?: string | null
          voucher_code?: string | null
          zalo_error?: string | null
          zalo_sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gifts_booking_plan_slug_fkey"
            columns: ["booking_plan_slug"]
            isOneToOne: false
            referencedRelation: "booking_plans"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "gifts_package_slug_fkey"
            columns: ["package_slug"]
            isOneToOne: false
            referencedRelation: "gift_packages"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "gifts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          created_at: string
          id: string
          note: string | null
          payload: Json
          status: string
          type: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          note?: string | null
          payload: Json
          status?: string
          type: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          note?: string | null
          payload?: Json
          status?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      login_attempts: {
        Row: {
          attempted_at: string
          email: string
          id: number
        }
        Insert: {
          attempted_at?: string
          email: string
          id?: never
        }
        Update: {
          attempted_at?: string
          email?: string
          id?: never
        }
        Relationships: []
      }
      momo_wallets: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          note: string | null
          owner_name: string
          phone: string
          qr_url: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          note?: string | null
          owner_name: string
          phone: string
          qr_url?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          note?: string | null
          owner_name?: string
          phone?: string
          qr_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      partners: {
        Row: {
          id: string
          is_active: boolean
          label: string
          sort_order: number
          url: string | null
        }
        Insert: {
          id?: string
          is_active?: boolean
          label: string
          sort_order?: number
          url?: string | null
        }
        Update: {
          id?: string
          is_active?: boolean
          label?: string
          sort_order?: number
          url?: string | null
        }
        Relationships: []
      }
      partnership_hubs: {
        Row: {
          button_label: string
          description: string
          features: string[]
          icon: string
          is_active: boolean
          key: string
          sort_order: number
          title: string
        }
        Insert: {
          button_label: string
          description: string
          features?: string[]
          icon: string
          is_active?: boolean
          key: string
          sort_order?: number
          title: string
        }
        Update: {
          button_label?: string
          description?: string
          features?: string[]
          icon?: string
          is_active?: boolean
          key?: string
          sort_order?: number
          title?: string
        }
        Relationships: []
      }
      password_resets: {
        Row: {
          attempts: number
          email: string
          expires_at: string
          last_sent_at: string
          otp_hash: string
          send_count: number
          window_start: string
        }
        Insert: {
          attempts?: number
          email: string
          expires_at: string
          last_sent_at?: string
          otp_hash: string
          send_count?: number
          window_start?: string
        }
        Update: {
          attempts?: number
          email?: string
          expires_at?: string
          last_sent_at?: string
          otp_hash?: string
          send_count?: number
          window_start?: string
        }
        Relationships: []
      }
      payment_accounts: {
        Row: {
          account_name: string
          account_no: string
          bank_code: string
          bank_name: string
          created_at: string
          id: string
          is_active: boolean
          updated_at: string
        }
        Insert: {
          account_name: string
          account_no: string
          bank_code: string
          bank_name: string
          created_at?: string
          id?: string
          is_active?: boolean
          updated_at?: string
        }
        Update: {
          account_name?: string
          account_no?: string
          bank_code?: string
          bank_name?: string
          created_at?: string
          id?: string
          is_active?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          account_id: string | null
          admin_note: string | null
          admin_reminded_at: string | null
          amount: number
          code: string
          created_at: string
          customer_confirmed_at: string | null
          id: string
          item_slug: string | null
          kind: string
          method: string
          paid_at: string | null
          payer_name: string | null
          payer_phone: string | null
          refund_note: string | null
          refunded_at: string | null
          reject_reason: string | null
          rejected_at: string | null
          status: string
          target_id: string | null
          title: string
          updated_at: string
          user_id: string | null
          wallet_id: string | null
        }
        Insert: {
          account_id?: string | null
          admin_note?: string | null
          admin_reminded_at?: string | null
          amount: number
          code: string
          created_at?: string
          customer_confirmed_at?: string | null
          id?: string
          item_slug?: string | null
          kind: string
          method: string
          paid_at?: string | null
          payer_name?: string | null
          payer_phone?: string | null
          refund_note?: string | null
          refunded_at?: string | null
          reject_reason?: string | null
          rejected_at?: string | null
          status?: string
          target_id?: string | null
          title: string
          updated_at?: string
          user_id?: string | null
          wallet_id?: string | null
        }
        Update: {
          account_id?: string | null
          admin_note?: string | null
          admin_reminded_at?: string | null
          amount?: number
          code?: string
          created_at?: string
          customer_confirmed_at?: string | null
          id?: string
          item_slug?: string | null
          kind?: string
          method?: string
          paid_at?: string | null
          payer_name?: string | null
          payer_phone?: string | null
          refund_note?: string | null
          refunded_at?: string | null
          reject_reason?: string | null
          rejected_at?: string | null
          status?: string
          target_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string | null
          wallet_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "payment_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "momo_wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      pending_registrations: {
        Row: {
          attempts: number
          created_at: string
          display_name: string | null
          email: string
          expires_at: string
          last_sent_at: string
          otp_hash: string
          password_hash: string
          send_count: number
          window_start: string
        }
        Insert: {
          attempts?: number
          created_at?: string
          display_name?: string | null
          email: string
          expires_at: string
          last_sent_at?: string
          otp_hash: string
          password_hash: string
          send_count?: number
          window_start?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          display_name?: string | null
          email?: string
          expires_at?: string
          last_sent_at?: string
          otp_hash?: string
          password_hash?: string
          send_count?: number
          window_start?: string
        }
        Relationships: []
      }
      plans: {
        Row: {
          ai_daily_limit: number | null
          features: string[]
          is_active: boolean
          is_default: boolean
          name: string
          original_price: number | null
          period: string | null
          price: number
          slug: string
          sort_order: number
        }
        Insert: {
          ai_daily_limit?: number | null
          features?: string[]
          is_active?: boolean
          is_default?: boolean
          name: string
          original_price?: number | null
          period?: string | null
          price?: number
          slug: string
          sort_order?: number
        }
        Update: {
          ai_daily_limit?: number | null
          features?: string[]
          is_active?: boolean
          is_default?: boolean
          name?: string
          original_price?: number | null
          period?: string | null
          price?: number
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      posts: {
        Row: {
          category_slug: string | null
          content: string
          content_format: string
          cover_url: string | null
          created_at: string
          excerpt: string | null
          id: string
          meta_description: string | null
          meta_title: string | null
          published_at: string | null
          related_card_slugs: string[]
          slug: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          category_slug?: string | null
          content?: string
          content_format?: string
          cover_url?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          meta_description?: string | null
          meta_title?: string | null
          published_at?: string | null
          related_card_slugs?: string[]
          slug: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          category_slug?: string | null
          content?: string
          content_format?: string
          cover_url?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          meta_description?: string | null
          meta_title?: string | null
          published_at?: string | null
          related_card_slugs?: string[]
          slug?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_category_slug_fkey"
            columns: ["category_slug"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["slug"]
          },
        ]
      }
      rate_events: {
        Row: {
          at: string
          key: string
        }
        Insert: {
          at?: string
          key: string
        }
        Update: {
          at?: string
          key?: string
        }
        Relationships: []
      }
      reader_ratings: {
        Row: {
          author: string
          booking_id: string
          comment: string | null
          created_at: string
          id: string
          is_visible: boolean
          needs_review: boolean
          reader_no_show: boolean
          reader_slug: string
          stars: number
          user_id: string | null
        }
        Insert: {
          author: string
          booking_id: string
          comment?: string | null
          created_at?: string
          id?: string
          is_visible?: boolean
          needs_review?: boolean
          reader_no_show?: boolean
          reader_slug: string
          stars: number
          user_id?: string | null
        }
        Update: {
          author?: string
          booking_id?: string
          comment?: string | null
          created_at?: string
          id?: string
          is_visible?: boolean
          needs_review?: boolean
          reader_no_show?: boolean
          reader_slug?: string
          stars?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reader_ratings_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reader_ratings_reader_slug_fkey"
            columns: ["reader_slug"]
            isOneToOne: false
            referencedRelation: "readers"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "reader_ratings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      reader_reviews: {
        Row: {
          content: string
          id: string
          reader_slug: string
          sort_order: number
        }
        Insert: {
          content: string
          id?: string
          reader_slug: string
          sort_order?: number
        }
        Update: {
          content?: string
          id?: string
          reader_slug?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "reader_reviews_reader_slug_fkey"
            columns: ["reader_slug"]
            isOneToOne: false
            referencedRelation: "readers"
            referencedColumns: ["slug"]
          },
        ]
      }
      readers: {
        Row: {
          base_count: number
          base_rating: number
          created_at: string
          energy: string | null
          experience_label: string
          icon: string
          is_active: boolean
          name: string
          rating: number
          review_count: number
          slug: string
          sort_order: number
          specialties: string[]
          stars: number
          tagline: string | null
        }
        Insert: {
          base_count?: number
          base_rating?: number
          created_at?: string
          energy?: string | null
          experience_label: string
          icon?: string
          is_active?: boolean
          name: string
          rating?: number
          review_count?: number
          slug: string
          sort_order?: number
          specialties?: string[]
          stars?: number
          tagline?: string | null
        }
        Update: {
          base_count?: number
          base_rating?: number
          created_at?: string
          energy?: string | null
          experience_label?: string
          icon?: string
          is_active?: boolean
          name?: string
          rating?: number
          review_count?: number
          slug?: string
          sort_order?: number
          specialties?: string[]
          stars?: number
          tagline?: string | null
        }
        Relationships: []
      }
      readings: {
        Row: {
          cards: Json
          created_at: string
          id: string
          spread: string
          topic: string
          user_id: string | null
        }
        Insert: {
          cards: Json
          created_at?: string
          id: string
          spread: string
          topic: string
          user_id?: string | null
        }
        Update: {
          cards?: Json
          created_at?: string
          id?: string
          spread?: string
          topic?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "readings_spread_fkey"
            columns: ["spread"]
            isOneToOne: false
            referencedRelation: "spreads"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "readings_topic_fkey"
            columns: ["topic"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "readings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      site_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          value: string
        }
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      spread_positions: {
        Row: {
          crossing: boolean
          grid_col: number | null
          grid_row: number | null
          meaning: string
          name: string
          position_no: number
          spread_slug: string
        }
        Insert: {
          crossing?: boolean
          grid_col?: number | null
          grid_row?: number | null
          meaning: string
          name: string
          position_no: number
          spread_slug: string
        }
        Update: {
          crossing?: boolean
          grid_col?: number | null
          grid_row?: number | null
          meaning?: string
          name?: string
          position_no?: number
          spread_slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "spread_positions_spread_slug_fkey"
            columns: ["spread_slug"]
            isOneToOne: false
            referencedRelation: "spreads"
            referencedColumns: ["slug"]
          },
        ]
      }
      spreads: {
        Row: {
          description: string
          grid_cols: number | null
          grid_rows: number | null
          h1: string
          is_default: boolean
          is_premium: boolean
          layout: string
          menu_label: string
          meta_description: string
          name: string
          slug: string
          sort_order: number
        }
        Insert: {
          description: string
          grid_cols?: number | null
          grid_rows?: number | null
          h1: string
          is_default?: boolean
          is_premium?: boolean
          layout?: string
          menu_label: string
          meta_description: string
          name: string
          slug: string
          sort_order: number
        }
        Update: {
          description?: string
          grid_cols?: number | null
          grid_rows?: number | null
          h1?: string
          is_default?: boolean
          is_premium?: boolean
          layout?: string
          menu_label?: string
          meta_description?: string
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      suits: {
        Row: {
          element: string
          key: string
          name_en: string
          name_vi: string
          sort_order: number
          theme: string
        }
        Insert: {
          element: string
          key: string
          name_en: string
          name_vi: string
          sort_order: number
          theme: string
        }
        Update: {
          element?: string
          key?: string
          name_en?: string
          name_vi?: string
          sort_order?: number
          theme?: string
        }
        Relationships: []
      }
      testimonials: {
        Row: {
          author: string
          content: string
          id: string
          is_active: boolean
          sort_order: number
          stars: number
          topic_label: string | null
        }
        Insert: {
          author: string
          content: string
          id?: string
          is_active?: boolean
          sort_order?: number
          stars?: number
          topic_label?: string | null
        }
        Update: {
          author?: string
          content?: string
          id?: string
          is_active?: boolean
          sort_order?: number
          stars?: number
          topic_label?: string | null
        }
        Relationships: []
      }
      topics: {
        Row: {
          advice: string
          default_spread_slug: string
          full_name: string
          h1: string
          icon: string
          intro: string
          is_default: boolean
          is_premium: boolean
          key: string
          meta_description: string
          meta_title: string
          name: string
          short_description: string
          slug: string
          sort_order: number
        }
        Insert: {
          advice: string
          default_spread_slug: string
          full_name?: string
          h1: string
          icon?: string
          intro: string
          is_default?: boolean
          is_premium?: boolean
          key: string
          meta_description: string
          meta_title: string
          name: string
          short_description?: string
          slug: string
          sort_order: number
        }
        Update: {
          advice?: string
          default_spread_slug?: string
          full_name?: string
          h1?: string
          icon?: string
          intro?: string
          is_default?: boolean
          is_premium?: boolean
          key?: string
          meta_description?: string
          meta_title?: string
          name?: string
          short_description?: string
          slug?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "topics_default_spread_slug_fkey"
            columns: ["default_spread_slug"]
            isOneToOne: false
            referencedRelation: "spreads"
            referencedColumns: ["slug"]
          },
        ]
      }
      user_plans: {
        Row: {
          activated_at: string | null
          created_at: string
          expires_at: string | null
          id: string
          payment_id: string | null
          plan_slug: string
          remaining: string
          source: string
          status: string
          user_id: string
        }
        Insert: {
          activated_at?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          payment_id?: string | null
          plan_slug: string
          remaining: string
          source?: string
          status: string
          user_id: string
        }
        Update: {
          activated_at?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          payment_id?: string | null
          plan_slug?: string
          remaining?: string
          source?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_plans_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_plans_plan_slug_fkey"
            columns: ["plan_slug"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "user_plans_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_sessions: {
        Row: {
          created_at: string
          expires_at: string
          token_hash: string
          user_id: string
        }
        Insert: {
          created_at?: string
          expires_at: string
          token_hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          token_hash?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          created_at: string
          display_name: string | null
          email: string
          email_verified_at: string | null
          expiry_reminded_for: string | null
          id: string
          is_active: boolean
          last_login_at: string | null
          password_hash: string
          plan_expires_at: string | null
          plan_slug: string
          role: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          email: string
          email_verified_at?: string | null
          expiry_reminded_for?: string | null
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          password_hash: string
          plan_expires_at?: string | null
          plan_slug?: string
          role?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          email?: string
          email_verified_at?: string | null
          expiry_reminded_for?: string | null
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          password_hash?: string
          plan_expires_at?: string | null
          plan_slug?: string
          role?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "users_plan_slug_fkey"
            columns: ["plan_slug"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["slug"]
          },
        ]
      }
      zalo_tokens: {
        Row: {
          access_token: string
          expires_at: string
          id: boolean
          refresh_token: string
          updated_at: string
        }
        Insert: {
          access_token: string
          expires_at: string
          id?: boolean
          refresh_token: string
          updated_at?: string
        }
        Update: {
          access_token?: string
          expires_at?: string
          id?: boolean
          refresh_token?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _ai_subject: {
        Args: { p_anon: string; p_token: string }
        Returns: Record<string, unknown>
      }
      _booking_ended: { Args: { p_id: string }; Returns: boolean }
      _booking_hold_expired: { Args: { p_booking: string }; Returns: boolean }
      _consult_json: {
        Args: { s: Database["public"]["Tables"]["consult_sessions"]["Row"] }
        Returns: Json
      }
      _consult_norm: { Args: { p_text: string }; Returns: string }
      _consult_owned: {
        Args: { p_id: string; p_token: string }
        Returns: {
          busy_at: string | null
          cards: Json
          closed_at: string | null
          created_at: string
          ends_at: string | null
          id: string
          intake_used: number
          max_minutes: number
          max_questions: number
          payment_id: string | null
          questions_used: number
          started_at: string | null
          summary: string | null
          summary_at: string | null
          summary_tries: number
          title: string | null
          topic: string | null
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "consult_sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      _consult_state: {
        Args: { s: Database["public"]["Tables"]["consult_sessions"]["Row"] }
        Returns: string
      }
      _create_session: { Args: { p_user_id: string }; Returns: string }
      _effective_plan: { Args: { p_user: string }; Returns: string }
      _gift_issue: { Args: { p_id: string }; Returns: string }
      _hash_password: { Args: { p_password: string }; Returns: string }
      _hash_token: { Args: { p_token: string }; Returns: string }
      _new_otp: { Args: never; Returns: string }
      _norm_voucher: { Args: { p_code: string }; Returns: string }
      _otp_hash: { Args: { p_code: string; p_email: string }; Returns: string }
      _partner_statuses: { Args: { p_type: string }; Returns: string[] }
      _payment_mark_paid: {
        Args: { p_id: string; p_note: string }
        Returns: Json
      }
      _plan_sync: { Args: { p_user: string }; Returns: undefined }
      _reader_recalc: { Args: { p_slug: string }; Returns: undefined }
      _release_expired_slot: {
        Args: { p_date: string; p_reader: string; p_time: string }
        Returns: string
      }
      _require_admin: { Args: { p_token: string }; Returns: undefined }
      _require_staff: { Args: { p_token: string }; Returns: undefined }
      _server_ok: { Args: { p_secret: string }; Returns: boolean }
      _setting_int: {
        Args: { p_default: number; p_key: string }
        Returns: number
      }
      admin_advisor_delete: {
        Args: { p_id: string; p_token: string }
        Returns: undefined
      }
      admin_advisor_list: { Args: { p_token: string }; Returns: Json }
      admin_advisor_save: {
        Args: {
          p_active: boolean
          p_cert: string
          p_from: string
          p_icon: string
          p_id: string
          p_name: string
          p_photo: string
          p_role: string
          p_sort: number
          p_specialties: string
          p_to: string
          p_token: string
          p_years: number
        }
        Returns: Json
      }
      admin_affiliate_stats: { Args: { p_token: string }; Returns: Json }
      admin_ai_stats: { Args: { p_token: string }; Returns: Json }
      admin_booking_delete: {
        Args: { p_id: string; p_token: string }
        Returns: undefined
      }
      admin_booking_get: {
        Args: { p_id: string; p_token: string }
        Returns: Json
      }
      admin_booking_list: {
        Args: {
          p_limit: number
          p_offset: number
          p_q: string
          p_status: string
          p_token: string
        }
        Returns: Json
      }
      admin_booking_plan_update: {
        Args: {
          p_features: string[]
          p_is_active: boolean
          p_is_hot: boolean
          p_name: string
          p_original_price: number
          p_price: number
          p_slug: string
          p_time_label: string
          p_token: string
        }
        Returns: undefined
      }
      admin_booking_plans: { Args: { p_token: string }; Returns: Json }
      admin_booking_update: {
        Args: {
          p_id: string
          p_note: string
          p_status: string
          p_token: string
        }
        Returns: Json
      }
      admin_card_set_image: {
        Args: { p_slug: string; p_token: string; p_url: string }
        Returns: undefined
      }
      admin_category_delete: {
        Args: { p_slug: string; p_token: string }
        Returns: undefined
      }
      admin_category_save: {
        Args: {
          p_description: string
          p_icon: string
          p_name: string
          p_slug: string
          p_token: string
        }
        Returns: undefined
      }
      admin_council_stat_save: {
        Args: {
          p_id: string
          p_label: string
          p_token: string
          p_value: string
        }
        Returns: Json
      }
      admin_course_delete: {
        Args: { p_id: string; p_token: string }
        Returns: undefined
      }
      admin_course_list: { Args: { p_token: string }; Returns: Json }
      admin_course_save: {
        Args: {
          p_active: boolean
          p_cover: string
          p_desc: string
          p_icon: string
          p_id: string
          p_name: string
          p_price: number
          p_sort: number
          p_teacher: string
          p_token: string
        }
        Returns: Json
      }
      admin_feedback_list: {
        Args: {
          p_limit: number
          p_offset: number
          p_status: string
          p_token: string
        }
        Returns: Json
      }
      admin_feedback_update: {
        Args: {
          p_id: string
          p_reply: string
          p_status: string
          p_token: string
        }
        Returns: Json
      }
      admin_gift_delete: {
        Args: { p_id: string; p_token: string }
        Returns: undefined
      }
      admin_gift_get: { Args: { p_id: string; p_token: string }; Returns: Json }
      admin_gift_list: {
        Args: {
          p_limit: number
          p_offset: number
          p_q: string
          p_status: string
          p_token: string
        }
        Returns: Json
      }
      admin_gift_notify_result: {
        Args: {
          p_channel: string
          p_error: string
          p_id: string
          p_ok: boolean
          p_token: string
        }
        Returns: Json
      }
      admin_gift_update: {
        Args: {
          p_id: string
          p_note: string
          p_status: string
          p_token: string
        }
        Returns: Json
      }
      admin_lead_count: { Args: { p_token: string }; Returns: number }
      admin_lead_delete: {
        Args: { p_id: string; p_token: string }
        Returns: undefined
      }
      admin_lead_get: { Args: { p_id: string; p_token: string }; Returns: Json }
      admin_lead_list: {
        Args: {
          p_limit: number
          p_offset: number
          p_q: string
          p_status: string
          p_token: string
          p_type: string
        }
        Returns: Json
      }
      admin_lead_new_count: { Args: { p_token: string }; Returns: number }
      admin_lead_update: {
        Args: {
          p_id: string
          p_note: string
          p_status: string
          p_token: string
        }
        Returns: undefined
      }
      admin_meaning_create: {
        Args: {
          p_card_slug: string
          p_content: string
          p_orientation: string
          p_token: string
          p_topic: string
        }
        Returns: undefined
      }
      admin_meaning_delete: {
        Args: {
          p_card_slug: string
          p_orientation: string
          p_token: string
          p_topic: string
        }
        Returns: undefined
      }
      admin_meaning_import: {
        Args: { p_overwrite: boolean; p_rows: Json; p_token: string }
        Returns: Json
      }
      admin_meaning_upsert: {
        Args: {
          p_card_slug: string
          p_content: string
          p_orientation: string
          p_token: string
          p_topic: string
        }
        Returns: undefined
      }
      admin_momo_wallet_activate: {
        Args: { p_id: string; p_token: string }
        Returns: Json
      }
      admin_momo_wallet_deactivate: {
        Args: { p_id: string; p_token: string }
        Returns: undefined
      }
      admin_momo_wallet_delete: {
        Args: { p_id: string; p_token: string }
        Returns: undefined
      }
      admin_momo_wallet_list: { Args: { p_token: string }; Returns: Json }
      admin_momo_wallet_save: {
        Args: {
          p_active: boolean
          p_id: string
          p_note: string
          p_owner: string
          p_phone: string
          p_qr_url: string
          p_token: string
        }
        Returns: Json
      }
      admin_partner_list: {
        Args: {
          p_limit: number
          p_offset: number
          p_q: string
          p_status: string
          p_token: string
          p_type: string
        }
        Returns: Json
      }
      admin_partner_update: {
        Args: {
          p_id: string
          p_note: string
          p_status: string
          p_token: string
        }
        Returns: Json
      }
      admin_payment_account_activate: {
        Args: { p_id: string; p_token: string }
        Returns: Json
      }
      admin_payment_account_delete: {
        Args: { p_id: string; p_token: string }
        Returns: undefined
      }
      admin_payment_account_list: { Args: { p_token: string }; Returns: Json }
      admin_payment_account_save: {
        Args: {
          p_account_name: string
          p_account_no: string
          p_bank_code: string
          p_bank_name: string
          p_id: string
          p_token: string
        }
        Returns: Json
      }
      admin_payment_list: {
        Args: {
          p_limit: number
          p_offset: number
          p_q: string
          p_status: string
          p_token: string
        }
        Returns: Json
      }
      admin_payment_refund: {
        Args: { p_id: string; p_note: string; p_token: string }
        Returns: Json
      }
      admin_payment_reject: {
        Args: { p_id: string; p_reason: string; p_token: string }
        Returns: Json
      }
      admin_payment_set_status: {
        Args: {
          p_id: string
          p_note: string
          p_status: string
          p_token: string
        }
        Returns: Json
      }
      admin_post_delete: {
        Args: { p_id: string; p_token: string }
        Returns: undefined
      }
      admin_post_get: { Args: { p_id: string; p_token: string }; Returns: Json }
      admin_post_list: {
        Args: {
          p_category: string
          p_limit: number
          p_offset: number
          p_q: string
          p_status: string
          p_token: string
        }
        Returns: Json
      }
      admin_post_save: {
        Args: {
          p_category_slug: string
          p_content: string
          p_content_format: string
          p_cover_url: string
          p_excerpt: string
          p_id: string
          p_meta_description: string
          p_meta_title: string
          p_published_at: string
          p_related: string[]
          p_slug: string
          p_status: string
          p_title: string
          p_token: string
        }
        Returns: string
      }
      admin_rating_list: {
        Args: { p_limit: number; p_offset: number; p_token: string }
        Returns: Json
      }
      admin_rating_set_visible: {
        Args: { p_id: string; p_token: string; p_visible: boolean }
        Returns: undefined
      }
      admin_reader_delete: {
        Args: { p_slug: string; p_token: string }
        Returns: undefined
      }
      admin_reader_list: { Args: { p_token: string }; Returns: Json }
      admin_reader_save: {
        Args: {
          p_energy: string
          p_experience_label: string
          p_icon: string
          p_is_active: boolean
          p_name: string
          p_rating: number
          p_review_count: number
          p_reviews: string[]
          p_slug: string
          p_sort_order: number
          p_specialties: string[]
          p_stars: number
          p_tagline: string
          p_token: string
        }
        Returns: undefined
      }
      admin_reader_schedule: {
        Args: {
          p_days: number
          p_from: string
          p_slug: string
          p_token: string
        }
        Returns: Json
      }
      admin_setting_set: {
        Args: { p_key: string; p_token: string; p_value: string }
        Returns: undefined
      }
      admin_today_bookings: { Args: { p_token: string }; Returns: Json }
      admin_user_create: {
        Args: {
          p_email: string
          p_name: string
          p_password: string
          p_role: string
          p_token: string
        }
        Returns: Json
      }
      admin_user_get: { Args: { p_id: string; p_token: string }; Returns: Json }
      admin_user_list: {
        Args: {
          p_limit: number
          p_offset: number
          p_q: string
          p_role: string
          p_token: string
        }
        Returns: Json
      }
      admin_user_set_password: {
        Args: { p_id: string; p_password: string; p_token: string }
        Returns: Json
      }
      admin_user_set_plan: {
        Args: {
          p_expires: string
          p_id: string
          p_plan: string
          p_token: string
        }
        Returns: Json
      }
      admin_user_update: {
        Args: {
          p_active: boolean
          p_id: string
          p_name: string
          p_role: string
          p_token: string
        }
        Returns: Json
      }
      app_activate_plan: {
        Args: { p_id: string; p_token: string }
        Returns: Json
      }
      app_affiliate_click: { Args: { p_slug: string }; Returns: boolean }
      app_ai_begin: {
        Args: {
          p_anon: string
          p_cards: Json
          p_ip: string
          p_model: string
          p_question: string
          p_token: string
        }
        Returns: Json
      }
      app_ai_fail: {
        Args: { p_anon: string; p_id: string; p_token: string }
        Returns: undefined
      }
      app_ai_finish: {
        Args: {
          p_anon: string
          p_answer: string
          p_id: string
          p_model: string
          p_token: string
        }
        Returns: boolean
      }
      app_ai_get: {
        Args: { p_anon: string; p_id: string; p_token: string }
        Returns: Json
      }
      app_ai_history: {
        Args: { p_anon: string; p_limit: number; p_token: string }
        Returns: Json
      }
      app_ai_status: {
        Args: { p_anon: string; p_token: string }
        Returns: Json
      }
      app_booked_slots: { Args: { p_reader: string }; Returns: Json }
      app_booking_cancel: {
        Args: { p_id: string; p_token: string }
        Returns: Json
      }
      app_booking_reschedule: {
        Args: { p_date: string; p_id: string; p_time: string; p_token: string }
        Returns: Json
      }
      app_booking_set_email: {
        Args: { p_booking: string; p_email: string }
        Returns: undefined
      }
      app_booking_set_ref: {
        Args: { p_booking: string; p_ref: string }
        Returns: undefined
      }
      app_change_password: {
        Args: { p_new: string; p_old: string; p_token: string }
        Returns: Json
      }
      app_consult_abort_turn: {
        Args: { p_id: string; p_msg_id: number; p_token: string }
        Returns: undefined
      }
      app_consult_begin_turn: {
        Args: { p_id: string; p_text: string; p_token: string }
        Returns: Json
      }
      app_consult_close: {
        Args: { p_id: string; p_token: string }
        Returns: Json
      }
      app_consult_config: { Args: never; Returns: Json }
      app_consult_create_order: {
        Args: { p_method: string; p_token: string }
        Returns: Json
      }
      app_consult_end_turn: {
        Args: {
          p_cards: Json
          p_counted: boolean
          p_id: string
          p_intake: boolean
          p_msgs: Json
          p_title: string
          p_token: string
          p_topic: string
        }
        Returns: Json
      }
      app_consult_get: {
        Args: { p_id: string; p_token: string }
        Returns: Json
      }
      app_consult_list: { Args: { p_token: string }; Returns: Json }
      app_consult_start: {
        Args: { p_greeting: string; p_id: string; p_token: string }
        Returns: Json
      }
      app_create_booking: {
        Args: {
          p_date: string
          p_name: string
          p_notes: string
          p_phone: string
          p_plan: string
          p_reader: string
          p_time: string
          p_token: string
          p_topic: string
          p_voucher: string
        }
        Returns: Json
      }
      app_create_feedback: {
        Args: {
          p_booking: string
          p_category: string
          p_content: string
          p_token: string
        }
        Returns: Json
      }
      app_create_gift: {
        Args: {
          p_message: string
          p_package: string
          p_recipient_email: string
          p_recipient_name: string
          p_recipient_zalo: string
          p_sender_name: string
          p_sender_phone: string
          p_token: string
        }
        Returns: Json
      }
      app_create_payment: {
        Args: {
          p_kind: string
          p_method: string
          p_ref: string
          p_token: string
        }
        Returns: Json
      }
      app_gift_card: { Args: { p_code: string }; Returns: Json }
      app_gift_check: { Args: { p_code: string }; Returns: Json }
      app_login: {
        Args: { p_email: string; p_password: string }
        Returns: Json
      }
      app_logout: { Args: { p_token: string }; Returns: undefined }
      app_momo_available: { Args: never; Returns: boolean }
      app_my_ai_chats: {
        Args: { p_limit: number; p_token: string }
        Returns: Json
      }
      app_my_bookings: { Args: { p_token: string }; Returns: Json }
      app_my_feedback: { Args: { p_token: string }; Returns: Json }
      app_my_gifts: { Args: { p_token: string }; Returns: Json }
      app_my_payments: { Args: { p_token: string }; Returns: Json }
      app_my_plan: { Args: { p_token: string }; Returns: Json }
      app_my_plans: { Args: { p_token: string }; Returns: Json }
      app_my_readings: {
        Args: { p_limit: number; p_token: string }
        Returns: Json
      }
      app_payment_mark: {
        Args: { p_code: string; p_confirmed: boolean }
        Returns: Json
      }
      app_payment_momo_paid: {
        Args: {
          p_amount: number
          p_code: string
          p_secret: string
          p_trans: string
        }
        Returns: Json
      }
      app_payment_view: { Args: { p_code: string }; Returns: Json }
      app_rate_booking: {
        Args: {
          p_booking: string
          p_comment: string
          p_no_show: boolean
          p_stars: number
          p_token: string
        }
        Returns: Json
      }
      app_rate_limit: {
        Args: {
          p_key: string
          p_max: number
          p_secret: string
          p_window: number
        }
        Returns: boolean
      }
      app_reader_ratings: { Args: { p_limit: number }; Returns: Json }
      app_register_cancel: {
        Args: { p_email: string; p_secret: string }
        Returns: undefined
      }
      app_register_resend: {
        Args: { p_email: string; p_secret: string }
        Returns: Json
      }
      app_register_start: {
        Args: {
          p_display_name: string
          p_email: string
          p_password: string
          p_secret: string
        }
        Returns: Json
      }
      app_register_verify: {
        Args: { p_code: string; p_email: string; p_secret: string }
        Returns: Json
      }
      app_reset_start: {
        Args: { p_email: string; p_secret: string }
        Returns: Json
      }
      app_reset_verify: {
        Args: {
          p_code: string
          p_email: string
          p_password: string
          p_secret: string
        }
        Returns: Json
      }
      app_save_reading: {
        Args: {
          p_cards: Json
          p_id: string
          p_spread: string
          p_token: string
          p_topic: string
        }
        Returns: boolean
      }
      app_session: { Args: { p_token: string }; Returns: Json }
      app_update_profile: {
        Args: { p_name: string; p_token: string }
        Returns: Json
      }
      system_admin_emails: { Args: { p_secret: string }; Returns: string[] }
      system_booking_info: {
        Args: { p_id: string; p_secret: string }
        Returns: Json
      }
      system_consult_due: {
        Args: { p_limit: number; p_secret: string }
        Returns: Json
      }
      system_consult_similar: {
        Args: {
          p_cards: string[]
          p_limit: number
          p_query: string
          p_secret: string
        }
        Returns: Json
      }
      system_consult_store: {
        Args: {
          p_advice: string
          p_cards: string[]
          p_id: string
          p_question: string
          p_secret: string
          p_situation: string
          p_summary: string
          p_title: string
          p_topic: string
        }
        Returns: Json
      }
      system_consult_transcript: {
        Args: { p_id: string; p_secret: string }
        Returns: Json
      }
      system_expire_payments: {
        Args: { p_hours: number; p_secret: string }
        Returns: Json
      }
      system_gift_get: {
        Args: { p_id: string; p_secret: string }
        Returns: Json
      }
      system_gift_notify_result: {
        Args: {
          p_channel: string
          p_error: string
          p_id: string
          p_ok: boolean
          p_secret: string
        }
        Returns: Json
      }
      system_payment_id: {
        Args: { p_code: string; p_secret: string }
        Returns: string
      }
      system_payment_info: {
        Args: { p_id: string; p_secret: string }
        Returns: Json
      }
      system_payments_awaiting: {
        Args: { p_hours: number; p_secret: string }
        Returns: Json
      }
      system_plans_expiring: { Args: { p_secret: string }; Returns: Json }
      system_zalo_token_get: { Args: { p_secret: string }; Returns: Json }
      system_zalo_token_set: {
        Args: {
          p_access: string
          p_expires_at: string
          p_refresh: string
          p_secret: string
        }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
