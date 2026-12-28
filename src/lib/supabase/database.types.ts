// Fichier généré par scripts/gen-db-types.py à partir des migrations. Ne pas modifier à la main.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      access_config: {
        Row: {
          id: boolean;
          trial_days: number;
          max_trials: number;
          price_cents: number;
          seller_name: string;
          seller_address: string;
          seller_siren: string;
          seller_email: string;
          seller_phone: string;
          seller_vat: string;
          seller_mediator: string;
        };
        Insert: {
          id?: boolean;
          trial_days?: number;
          max_trials?: number;
          price_cents?: number;
          seller_name?: string;
          seller_address?: string;
          seller_siren?: string;
          seller_email?: string;
          seller_phone?: string;
          seller_vat?: string;
          seller_mediator?: string;
        };
        Update: {
          id?: boolean;
          trial_days?: number;
          max_trials?: number;
          price_cents?: number;
          seller_name?: string;
          seller_address?: string;
          seller_siren?: string;
          seller_email?: string;
          seller_phone?: string;
          seller_vat?: string;
          seller_mediator?: string;
        };
        Relationships: [];
      };
      account_members: {
        Row: {
          account_id: string;
          user_id: string;
          role: string;
          created_at: string;
        };
        Insert: {
          account_id: string;
          user_id: string;
          role?: string;
          created_at?: string;
        };
        Update: {
          account_id?: string;
          user_id?: string;
          role?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "account_members_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      account_settings: {
        Row: {
          account_id: string;
          item_code_prefix: string;
          next_item_number: number;
          reminder_default_days: number;
          auto_release_photos_after_days: number | null;
          grouping_gap_seconds: number;
          timezone: string;
          min_margin_cents: number;
          publish_per_day: number;
          publish_time: string;
          publish_days: number[];
          lifecycle_rules: Json;
          shipping_days: number[];
          shipping_cutoff: string;
          vinted_bundle_discounts: Json;
          sourcing_min_profit_cents: number;
          sourcing_cost_per_sale_cents: number;
          stock_check_hours: number;
          background_prompt: string | null;
        };
        Insert: {
          account_id: string;
          item_code_prefix?: string;
          next_item_number?: number;
          reminder_default_days?: number;
          auto_release_photos_after_days?: number | null;
          grouping_gap_seconds?: number;
          timezone?: string;
          min_margin_cents?: number;
          publish_per_day?: number;
          publish_time?: string;
          publish_days?: number[];
          lifecycle_rules?: Json;
          shipping_days?: number[];
          shipping_cutoff?: string;
          vinted_bundle_discounts?: Json;
          sourcing_min_profit_cents?: number;
          sourcing_cost_per_sale_cents?: number;
          stock_check_hours?: number;
          background_prompt?: string | null;
        };
        Update: {
          account_id?: string;
          item_code_prefix?: string;
          next_item_number?: number;
          reminder_default_days?: number;
          auto_release_photos_after_days?: number | null;
          grouping_gap_seconds?: number;
          timezone?: string;
          min_margin_cents?: number;
          publish_per_day?: number;
          publish_time?: string;
          publish_days?: number[];
          lifecycle_rules?: Json;
          shipping_days?: number[];
          shipping_cutoff?: string;
          vinted_bundle_discounts?: Json;
          sourcing_min_profit_cents?: number;
          sourcing_cost_per_sale_cents?: number;
          stock_check_hours?: number;
          background_prompt?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "account_settings_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: true;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      accounts: {
        Row: {
          id: string;
          name: string;
          plan: string;
          created_at: string;
          vinted_member_id: string | null;
          vinted_login: string | null;
          sort_order: number;
        };
        Insert: {
          id?: string;
          name: string;
          plan?: string;
          created_at?: string;
          vinted_member_id?: string | null;
          vinted_login?: string | null;
          sort_order?: number;
        };
        Update: {
          id?: string;
          name?: string;
          plan?: string;
          created_at?: string;
          vinted_member_id?: string | null;
          vinted_login?: string | null;
          sort_order?: number;
        };
        Relationships: [];
      };
      active_accounts: {
        Row: {
          user_id: string;
          account_id: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          account_id: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          account_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "active_accounts_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      advice_sheets: {
        Row: {
          id: string;
          account_id: string;
          slug: string;
          theme: string;
          title: string;
          summary: string;
          body: string;
          tags: string[];
          source: string | null;
          builtin: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          account_id: string;
          slug: string;
          theme: string;
          title: string;
          summary?: string;
          body?: string;
          tags?: string[];
          source?: string | null;
          builtin?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          account_id?: string;
          slug?: string;
          theme?: string;
          title?: string;
          summary?: string;
          body?: string;
          tags?: string[];
          source?: string | null;
          builtin?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "advice_sheets_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_log: {
        Row: {
          id: number;
          account_id: string;
          actor: string | null;
          entity: string;
          entity_id: string;
          action: string;
          before: Json | null;
          after: Json | null;
          at: string;
        };
        Insert: {
          id?: number;
          account_id: string;
          actor?: string | null;
          entity: string;
          entity_id: string;
          action: string;
          before?: Json | null;
          after?: Json | null;
          at?: string;
        };
        Update: {
          id?: number;
          account_id?: string;
          actor?: string | null;
          entity?: string;
          entity_id?: string;
          action?: string;
          before?: Json | null;
          after?: Json | null;
          at?: string;
        };
        Relationships: [];
      };
      brands: {
        Row: {
          id: string;
          account_id: string;
          name: string;
          normalized: string;
        };
        Insert: {
          id?: string;
          account_id: string;
          name: string;
          normalized?: string;
        };
        Update: {
          id?: string;
          account_id?: string;
          name?: string;
          normalized?: string;
        };
        Relationships: [
          {
            foreignKeyName: "brands_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      buyer_followups: {
        Row: {
          id: string;
          account_id: string;
          item_id: string | null;
          buyer: string | null;
          offer_cents: number | null;
          note: string | null;
          due_at: string;
          status: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          account_id: string;
          item_id?: string | null;
          buyer?: string | null;
          offer_cents?: number | null;
          note?: string | null;
          due_at: string;
          status?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          account_id?: string;
          item_id?: string | null;
          buyer?: string | null;
          offer_cents?: number | null;
          note?: string | null;
          due_at?: string;
          status?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "buyer_followups_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "buyer_followups_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "items";
            referencedColumns: ["id"];
          },
        ];
      };
      categories: {
        Row: {
          id: string;
          account_id: string | null;
          parent_id: string | null;
          key: string | null;
          name: string;
          vinted_path: string | null;
          sort_order: number;
        };
        Insert: {
          id?: string;
          account_id?: string | null;
          parent_id?: string | null;
          key?: string | null;
          name: string;
          vinted_path?: string | null;
          sort_order?: number;
        };
        Update: {
          id?: string;
          account_id?: string | null;
          parent_id?: string | null;
          key?: string | null;
          name?: string;
          vinted_path?: string | null;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "categories_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "categories_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      description_examples: {
        Row: {
          id: string;
          account_id: string;
          item_id: string | null;
          category_id: string | null;
          brand_id: string | null;
          title: string;
          description: string;
          rating: number | null;
          validated_at: string;
        };
        Insert: {
          id?: string;
          account_id: string;
          item_id?: string | null;
          category_id?: string | null;
          brand_id?: string | null;
          title: string;
          description: string;
          rating?: number | null;
          validated_at?: string;
        };
        Update: {
          id?: string;
          account_id?: string;
          item_id?: string | null;
          category_id?: string | null;
          brand_id?: string | null;
          title?: string;
          description?: string;
          rating?: number | null;
          validated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "description_examples_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "description_examples_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "description_examples_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "description_examples_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "items";
            referencedColumns: ["id"];
          },
        ];
      };
      discount_links: {
        Row: {
          code: string;
          label: string;
          percent: number;
          max_uses: number;
          uses: number;
          active: boolean;
          expires_at: string | null;
          created_at: string;
        };
        Insert: {
          code: string;
          label?: string;
          percent: number;
          max_uses?: number;
          uses?: number;
          active?: boolean;
          expires_at?: string | null;
          created_at?: string;
        };
        Update: {
          code?: string;
          label?: string;
          percent?: number;
          max_uses?: number;
          uses?: number;
          active?: boolean;
          expires_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      excel_column_mappings: {
        Row: {
          id: string;
          account_id: string;
          name: string;
          header_signature: string;
          mapping: Json;
          last_used_at: string | null;
        };
        Insert: {
          id?: string;
          account_id: string;
          name: string;
          header_signature: string;
          mapping: Json;
          last_used_at?: string | null;
        };
        Update: {
          id?: string;
          account_id?: string;
          name?: string;
          header_signature?: string;
          mapping?: Json;
          last_used_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "excel_column_mappings_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      excel_import_rows: {
        Row: {
          import_id: string;
          row_number: number;
          raw: Json;
          item_id: string | null;
          action: string | null;
          error: string | null;
        };
        Insert: {
          import_id: string;
          row_number: number;
          raw: Json;
          item_id?: string | null;
          action?: string | null;
          error?: string | null;
        };
        Update: {
          import_id?: string;
          row_number?: number;
          raw?: Json;
          item_id?: string | null;
          action?: string | null;
          error?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "excel_import_rows_import_id_fkey";
            columns: ["import_id"];
            isOneToOne: false;
            referencedRelation: "excel_imports";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "excel_import_rows_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "items";
            referencedColumns: ["id"];
          },
        ];
      };
      excel_imports: {
        Row: {
          id: string;
          account_id: string;
          filename: string;
          sheet_name: string | null;
          file_sha256: string;
          mapping_id: string | null;
          match_key: string;
          status: string;
          row_count: number | null;
          created: number;
          updated: number;
          skipped: number;
          errors: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          account_id: string;
          filename: string;
          sheet_name?: string | null;
          file_sha256: string;
          mapping_id?: string | null;
          match_key?: string;
          status?: string;
          row_count?: number | null;
          created?: number;
          updated?: number;
          skipped?: number;
          errors?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          account_id?: string;
          filename?: string;
          sheet_name?: string | null;
          file_sha256?: string;
          mapping_id?: string | null;
          match_key?: string;
          status?: string;
          row_count?: number | null;
          created?: number;
          updated?: number;
          skipped?: number;
          errors?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "excel_imports_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "excel_imports_mapping_id_fkey";
            columns: ["mapping_id"];
            isOneToOne: false;
            referencedRelation: "excel_column_mappings";
            referencedColumns: ["id"];
          },
        ];
      };
      exports: {
        Row: {
          id: string;
          account_id: string;
          kind: string;
          storage_path: string | null;
          bytes: number | null;
          created_at: string;
          expires_at: string | null;
        };
        Insert: {
          id?: string;
          account_id: string;
          kind: string;
          storage_path?: string | null;
          bytes?: number | null;
          created_at?: string;
          expires_at?: string | null;
        };
        Update: {
          id?: string;
          account_id?: string;
          kind?: string;
          storage_path?: string | null;
          bytes?: number | null;
          created_at?: string;
          expires_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "exports_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      item_defects: {
        Row: {
          id: string;
          item_id: string;
          description: string;
          photo_id: string | null;
        };
        Insert: {
          id?: string;
          item_id: string;
          description: string;
          photo_id?: string | null;
        };
        Update: {
          id?: string;
          item_id?: string;
          description?: string;
          photo_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "item_defects_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "item_defects_photo_id_fkey";
            columns: ["photo_id"];
            isOneToOne: false;
            referencedRelation: "photos";
            referencedColumns: ["id"];
          },
        ];
      };
      item_measurements: {
        Row: {
          item_id: string;
          measure_definition_id: string;
          value_cm: number;
        };
        Insert: {
          item_id: string;
          measure_definition_id: string;
          value_cm: number;
        };
        Update: {
          item_id?: string;
          measure_definition_id?: string;
          value_cm?: number;
        };
        Relationships: [
          {
            foreignKeyName: "item_measurements_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "item_measurements_measure_definition_id_fkey";
            columns: ["measure_definition_id"];
            isOneToOne: false;
            referencedRelation: "measure_definitions";
            referencedColumns: ["id"];
          },
        ];
      };
      item_status_history: {
        Row: {
          id: number;
          item_id: string;
          from_status: Database["public"]["Enums"]["item_status"] | null;
          to_status: Database["public"]["Enums"]["item_status"];
          changed_at: string;
          changed_by: string | null;
        };
        Insert: {
          id?: number;
          item_id: string;
          from_status?: Database["public"]["Enums"]["item_status"] | null;
          to_status: Database["public"]["Enums"]["item_status"];
          changed_at?: string;
          changed_by?: string | null;
        };
        Update: {
          id?: number;
          item_id?: string;
          from_status?: Database["public"]["Enums"]["item_status"] | null;
          to_status?: Database["public"]["Enums"]["item_status"];
          changed_at?: string;
          changed_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "item_status_history_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "items";
            referencedColumns: ["id"];
          },
        ];
      };
      items: {
        Row: {
          id: string;
          account_id: string;
          item_number: number;
          code: string;
          shoot_session_id: string | null;
          shoot_order: number | null;
          status: Database["public"]["Enums"]["item_status"];
          title: string | null;
          description: string | null;
          brand_id: string | null;
          category_id: string | null;
          size_label: string | null;
          color: string | null;
          material: string | null;
          condition: Database["public"]["Enums"]["item_condition"] | null;
          storage_location: string | null;
          purchase_price_cents: number | null;
          purchase_date: string | null;
          purchase_source: string | null;
          current_price_cents: number | null;
          main_photo_id: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
          version: number;
          presentation: string | null;
          target_price_cents: number | null;
          floor_price_cents: number | null;
          listing_template_id: string | null;
          lot_id: string | null;
          photos_complete: boolean;
          label_path: string | null;
          label_saved_at: string | null;
        };
        Insert: {
          id?: string;
          account_id: string;
          item_number?: number;
          code?: string;
          shoot_session_id?: string | null;
          shoot_order?: number | null;
          status?: Database["public"]["Enums"]["item_status"];
          title?: string | null;
          description?: string | null;
          brand_id?: string | null;
          category_id?: string | null;
          size_label?: string | null;
          color?: string | null;
          material?: string | null;
          condition?: Database["public"]["Enums"]["item_condition"] | null;
          storage_location?: string | null;
          purchase_price_cents?: number | null;
          purchase_date?: string | null;
          purchase_source?: string | null;
          current_price_cents?: number | null;
          main_photo_id?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
          version?: number;
          presentation?: string | null;
          target_price_cents?: number | null;
          floor_price_cents?: number | null;
          listing_template_id?: string | null;
          lot_id?: string | null;
          photos_complete?: boolean;
          label_path?: string | null;
          label_saved_at?: string | null;
        };
        Update: {
          id?: string;
          account_id?: string;
          item_number?: number;
          code?: string;
          shoot_session_id?: string | null;
          shoot_order?: number | null;
          status?: Database["public"]["Enums"]["item_status"];
          title?: string | null;
          description?: string | null;
          brand_id?: string | null;
          category_id?: string | null;
          size_label?: string | null;
          color?: string | null;
          material?: string | null;
          condition?: Database["public"]["Enums"]["item_condition"] | null;
          storage_location?: string | null;
          purchase_price_cents?: number | null;
          purchase_date?: string | null;
          purchase_source?: string | null;
          current_price_cents?: number | null;
          main_photo_id?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
          version?: number;
          presentation?: string | null;
          target_price_cents?: number | null;
          floor_price_cents?: number | null;
          listing_template_id?: string | null;
          lot_id?: string | null;
          photos_complete?: boolean;
          label_path?: string | null;
          label_saved_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "items_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "items_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "items_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "items_listing_template_id_fkey";
            columns: ["listing_template_id"];
            isOneToOne: false;
            referencedRelation: "listing_templates";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "items_lot_id_fkey";
            columns: ["lot_id"];
            isOneToOne: false;
            referencedRelation: "supplier_lots";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "items_main_photo_fk";
            columns: ["main_photo_id"];
            isOneToOne: false;
            referencedRelation: "photos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "items_shoot_session_id_fkey";
            columns: ["shoot_session_id"];
            isOneToOne: false;
            referencedRelation: "shoot_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      job_runs: {
        Row: {
          id: number;
          job: string;
          started_at: string;
          finished_at: string | null;
          status: string;
          details: Json | null;
          error: string | null;
        };
        Insert: {
          id?: number;
          job: string;
          started_at?: string;
          finished_at?: string | null;
          status: string;
          details?: Json | null;
          error?: string | null;
        };
        Update: {
          id?: number;
          job?: string;
          started_at?: string;
          finished_at?: string | null;
          status?: string;
          details?: Json | null;
          error?: string | null;
        };
        Relationships: [];
      };
      listing_snapshots: {
        Row: {
          listing_id: string;
          captured_at: string;
          views: number | null;
          favorites: number | null;
        };
        Insert: {
          listing_id: string;
          captured_at: string;
          views?: number | null;
          favorites?: number | null;
        };
        Update: {
          listing_id?: string;
          captured_at?: string;
          views?: number | null;
          favorites?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "listing_snapshots_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
        ];
      };
      listing_templates: {
        Row: {
          id: string;
          account_id: string;
          name: string;
          category_key: string | null;
          title_template: string;
          description_template: string;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          account_id: string;
          name: string;
          category_key?: string | null;
          title_template: string;
          description_template: string;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          account_id?: string;
          name?: string;
          category_key?: string | null;
          title_template?: string;
          description_template?: string;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "listing_templates_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      listings: {
        Row: {
          id: string;
          item_id: string;
          platform: string;
          external_url: string | null;
          listed_at: string;
          listed_price_cents: number | null;
          ended_at: string | null;
          end_reason: string | null;
        };
        Insert: {
          id?: string;
          item_id: string;
          platform?: string;
          external_url?: string | null;
          listed_at: string;
          listed_price_cents?: number | null;
          ended_at?: string | null;
          end_reason?: string | null;
        };
        Update: {
          id?: string;
          item_id?: string;
          platform?: string;
          external_url?: string | null;
          listed_at?: string;
          listed_price_cents?: number | null;
          ended_at?: string | null;
          end_reason?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "listings_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "items";
            referencedColumns: ["id"];
          },
        ];
      };
      measure_definitions: {
        Row: {
          id: string;
          category_id: string;
          key: string;
          label: string;
          unit: string;
          required: boolean;
          sort_order: number;
        };
        Insert: {
          id?: string;
          category_id: string;
          key: string;
          label: string;
          unit?: string;
          required?: boolean;
          sort_order?: number;
        };
        Update: {
          id?: string;
          category_id?: string;
          key?: string;
          label?: string;
          unit?: string;
          required?: boolean;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "measure_definitions_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      photo_group_members: {
        Row: {
          proposal_id: string;
          photo_id: string;
          sort_order: number;
        };
        Insert: {
          proposal_id: string;
          photo_id: string;
          sort_order: number;
        };
        Update: {
          proposal_id?: string;
          photo_id?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "photo_group_members_photo_id_fkey";
            columns: ["photo_id"];
            isOneToOne: false;
            referencedRelation: "photos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "photo_group_members_proposal_id_fkey";
            columns: ["proposal_id"];
            isOneToOne: false;
            referencedRelation: "photo_group_proposals";
            referencedColumns: ["id"];
          },
        ];
      };
      photo_group_proposals: {
        Row: {
          id: string;
          import_id: string;
          position: number;
          proposed_item_id: string | null;
          confidence: number;
          reasons: Json;
          status: string;
        };
        Insert: {
          id?: string;
          import_id: string;
          position: number;
          proposed_item_id?: string | null;
          confidence: number;
          reasons?: Json;
          status?: string;
        };
        Update: {
          id?: string;
          import_id?: string;
          position?: number;
          proposed_item_id?: string | null;
          confidence?: number;
          reasons?: Json;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "photo_group_proposals_import_id_fkey";
            columns: ["import_id"];
            isOneToOne: false;
            referencedRelation: "photo_imports";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "photo_group_proposals_proposed_item_id_fkey";
            columns: ["proposed_item_id"];
            isOneToOne: false;
            referencedRelation: "items";
            referencedColumns: ["id"];
          },
        ];
      };
      photo_imports: {
        Row: {
          id: string;
          account_id: string;
          shoot_session_id: string | null;
          client_batch_key: string;
          status: string;
          file_count: number;
          processed_count: number;
          error_count: number;
          started_at: string;
          finished_at: string | null;
        };
        Insert: {
          id?: string;
          account_id: string;
          shoot_session_id?: string | null;
          client_batch_key: string;
          status?: string;
          file_count: number;
          processed_count?: number;
          error_count?: number;
          started_at?: string;
          finished_at?: string | null;
        };
        Update: {
          id?: string;
          account_id?: string;
          shoot_session_id?: string | null;
          client_batch_key?: string;
          status?: string;
          file_count?: number;
          processed_count?: number;
          error_count?: number;
          started_at?: string;
          finished_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "photo_imports_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "photo_imports_shoot_session_id_fkey";
            columns: ["shoot_session_id"];
            isOneToOne: false;
            referencedRelation: "shoot_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      photo_releases: {
        Row: {
          id: string;
          account_id: string;
          mode: string;
          item_ids: string[];
          export_id: string | null;
          bytes_freed: number | null;
          requested_at: string;
          confirmed_at: string | null;
        };
        Insert: {
          id?: string;
          account_id: string;
          mode: string;
          item_ids: string[];
          export_id?: string | null;
          bytes_freed?: number | null;
          requested_at?: string;
          confirmed_at?: string | null;
        };
        Update: {
          id?: string;
          account_id?: string;
          mode?: string;
          item_ids?: string[];
          export_id?: string | null;
          bytes_freed?: number | null;
          requested_at?: string;
          confirmed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "photo_releases_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "photo_releases_export_id_fkey";
            columns: ["export_id"];
            isOneToOne: false;
            referencedRelation: "exports";
            referencedColumns: ["id"];
          },
        ];
      };
      photos: {
        Row: {
          id: string;
          account_id: string;
          import_id: string | null;
          item_id: string | null;
          state: Database["public"]["Enums"]["photo_state"];
          sort_order: number | null;
          original_filename: string;
          original_bytes: number | null;
          original_sha256: string;
          perceptual_hash: number | null;
          width: number | null;
          height: number | null;
          taken_at: string | null;
          taken_at_source: string;
          date_status: string;
          exif_raw: Json;
          display_path: string | null;
          display_bytes: number | null;
          thumb_path: string;
          thumb_bytes: number | null;
          trashed_at: string | null;
          trash_reason: string | null;
          released_at: string | null;
          created_at: string;
          view: string | null;
          retouch: Json | null;
        };
        Insert: {
          id?: string;
          account_id: string;
          import_id?: string | null;
          item_id?: string | null;
          state?: Database["public"]["Enums"]["photo_state"];
          sort_order?: number | null;
          original_filename: string;
          original_bytes?: number | null;
          original_sha256: string;
          perceptual_hash?: number | null;
          width?: number | null;
          height?: number | null;
          taken_at?: string | null;
          taken_at_source: string;
          date_status: string;
          exif_raw?: Json;
          display_path?: string | null;
          display_bytes?: number | null;
          thumb_path: string;
          thumb_bytes?: number | null;
          trashed_at?: string | null;
          trash_reason?: string | null;
          released_at?: string | null;
          created_at?: string;
          view?: string | null;
          retouch?: Json | null;
        };
        Update: {
          id?: string;
          account_id?: string;
          import_id?: string | null;
          item_id?: string | null;
          state?: Database["public"]["Enums"]["photo_state"];
          sort_order?: number | null;
          original_filename?: string;
          original_bytes?: number | null;
          original_sha256?: string;
          perceptual_hash?: number | null;
          width?: number | null;
          height?: number | null;
          taken_at?: string | null;
          taken_at_source?: string;
          date_status?: string;
          exif_raw?: Json;
          display_path?: string | null;
          display_bytes?: number | null;
          thumb_path?: string;
          thumb_bytes?: number | null;
          trashed_at?: string | null;
          trash_reason?: string | null;
          released_at?: string | null;
          created_at?: string;
          view?: string | null;
          retouch?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: "photos_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "photos_import_id_fkey";
            columns: ["import_id"];
            isOneToOne: false;
            referencedRelation: "photo_imports";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "photos_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "items";
            referencedColumns: ["id"];
          },
        ];
      };
      price_history: {
        Row: {
          id: number;
          item_id: string;
          price_cents: number;
          kind: string;
          reason: string | null;
          effective_at: string;
        };
        Insert: {
          id?: number;
          item_id: string;
          price_cents: number;
          kind: string;
          reason?: string | null;
          effective_at?: string;
        };
        Update: {
          id?: number;
          item_id?: string;
          price_cents?: number;
          kind?: string;
          reason?: string | null;
          effective_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "price_history_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "items";
            referencedColumns: ["id"];
          },
        ];
      };
      push_keys: {
        Row: {
          user_id: string;
          public_key: string;
          private_key: string;
          created_at: string;
        };
        Insert: {
          user_id?: string;
          public_key: string;
          private_key: string;
          created_at?: string;
        };
        Update: {
          user_id?: string;
          public_key?: string;
          private_key?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          device: string | null;
          created_at: string;
          last_ok_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          device?: string | null;
          created_at?: string;
          last_ok_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          endpoint?: string;
          p256dh?: string;
          auth?: string;
          device?: string | null;
          created_at?: string;
          last_ok_at?: string | null;
        };
        Relationships: [];
      };
      reminders: {
        Row: {
          id: string;
          account_id: string;
          item_id: string | null;
          kind: string;
          due_at: string;
          status: string;
          dedupe_key: string;
          note: string | null;
          completed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          account_id: string;
          item_id?: string | null;
          kind: string;
          due_at: string;
          status?: string;
          dedupe_key: string;
          note?: string | null;
          completed_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          account_id?: string;
          item_id?: string | null;
          kind?: string;
          due_at?: string;
          status?: string;
          dedupe_key?: string;
          note?: string | null;
          completed_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reminders_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reminders_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "items";
            referencedColumns: ["id"];
          },
        ];
      };
      reply_templates: {
        Row: {
          id: string;
          account_id: string;
          key: string;
          label: string;
          body: string;
          sort_order: number;
          uses: number;
          sales: number;
        };
        Insert: {
          id?: string;
          account_id: string;
          key: string;
          label: string;
          body: string;
          sort_order?: number;
          uses?: number;
          sales?: number;
        };
        Update: {
          id?: string;
          account_id?: string;
          key?: string;
          label?: string;
          body?: string;
          sort_order?: number;
          uses?: number;
          sales?: number;
        };
        Relationships: [
          {
            foreignKeyName: "reply_templates_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      sales: {
        Row: {
          item_id: string;
          sold_at: string;
          sale_price_cents: number;
          fees_cents: number;
          shipping_cents: number;
          buyer_note: string | null;
          buyer_name: string | null;
          payment_method: string;
        };
        Insert: {
          item_id: string;
          sold_at: string;
          sale_price_cents: number;
          fees_cents?: number;
          shipping_cents?: number;
          buyer_note?: string | null;
          buyer_name?: string | null;
          payment_method?: string;
        };
        Update: {
          item_id?: string;
          sold_at?: string;
          sale_price_cents?: number;
          fees_cents?: number;
          shipping_cents?: number;
          buyer_note?: string | null;
          buyer_name?: string | null;
          payment_method?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sales_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: true;
            referencedRelation: "items";
            referencedColumns: ["id"];
          },
        ];
      };
      shoot_sessions: {
        Row: {
          id: string;
          account_id: string;
          label: string | null;
          status: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          account_id: string;
          label?: string | null;
          status?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          account_id?: string;
          label?: string | null;
          status?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "shoot_sessions_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      size_guides: {
        Row: {
          id: string;
          account_id: string | null;
          brand: string;
          garment: string;
          audience: string;
          data: Json;
          source: string | null;
          updated_at: string;
        };
        Insert: {
          id?: string;
          account_id?: string | null;
          brand: string;
          garment: string;
          audience: string;
          data: Json;
          source?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: string;
          account_id?: string | null;
          brand?: string;
          garment?: string;
          audience?: string;
          data?: Json;
          source?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "size_guides_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      sourcing_products: {
        Row: {
          id: string;
          account_id: string;
          source: string;
          title: string;
          category: string | null;
          search_query: string | null;
          temu_url: string | null;
          temu_goods_id: string | null;
          image_url: string | null;
          temu_price_cents: number | null;
          temu_sales: string | null;
          resale_low_cents: number | null;
          resale_high_cents: number | null;
          resale_cents: number | null;
          demand: number | null;
          sell_speed: string | null;
          risk_level: string;
          risk_note: string | null;
          reasoning: string | null;
          vinted_prices_cents: number[];
          vinted_checked_at: string | null;
          analyzed_at: string | null;
          status: string;
          bought_price_cents: number | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
          materials: string | null;
          quality_score: number | null;
          quality_tier: string | null;
          quality_note: string | null;
          durability: string | null;
          season: string | null;
          shipping_size: string | null;
          temu_rating: number | null;
          temu_reviews: number | null;
          temu_specs: string | null;
          vinted_snapshot: Json | null;
          deep_analysis: Json | null;
          deep_at: string | null;
          stock_watch: boolean;
          stock_choice: Json;
          stock_state: string;
          stock_left: number | null;
          stock_price_cents: number | null;
          stock_snapshot: Json | null;
          stock_checked_at: string | null;
          stock_since: string | null;
          stock_problem: string | null;
          stock_problem_at: string | null;
          captures: Json;
          capture_facts: Json | null;
          item_id: string | null;
        };
        Insert: {
          id?: string;
          account_id: string;
          source?: string;
          title: string;
          category?: string | null;
          search_query?: string | null;
          temu_url?: string | null;
          temu_goods_id?: string | null;
          image_url?: string | null;
          temu_price_cents?: number | null;
          temu_sales?: string | null;
          resale_low_cents?: number | null;
          resale_high_cents?: number | null;
          resale_cents?: number | null;
          demand?: number | null;
          sell_speed?: string | null;
          risk_level?: string;
          risk_note?: string | null;
          reasoning?: string | null;
          vinted_prices_cents?: number[];
          vinted_checked_at?: string | null;
          analyzed_at?: string | null;
          status?: string;
          bought_price_cents?: number | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
          materials?: string | null;
          quality_score?: number | null;
          quality_tier?: string | null;
          quality_note?: string | null;
          durability?: string | null;
          season?: string | null;
          shipping_size?: string | null;
          temu_rating?: number | null;
          temu_reviews?: number | null;
          temu_specs?: string | null;
          vinted_snapshot?: Json | null;
          deep_analysis?: Json | null;
          deep_at?: string | null;
          stock_watch?: boolean;
          stock_choice?: Json;
          stock_state?: string;
          stock_left?: number | null;
          stock_price_cents?: number | null;
          stock_snapshot?: Json | null;
          stock_checked_at?: string | null;
          stock_since?: string | null;
          stock_problem?: string | null;
          stock_problem_at?: string | null;
          captures?: Json;
          capture_facts?: Json | null;
          item_id?: string | null;
        };
        Update: {
          id?: string;
          account_id?: string;
          source?: string;
          title?: string;
          category?: string | null;
          search_query?: string | null;
          temu_url?: string | null;
          temu_goods_id?: string | null;
          image_url?: string | null;
          temu_price_cents?: number | null;
          temu_sales?: string | null;
          resale_low_cents?: number | null;
          resale_high_cents?: number | null;
          resale_cents?: number | null;
          demand?: number | null;
          sell_speed?: string | null;
          risk_level?: string;
          risk_note?: string | null;
          reasoning?: string | null;
          vinted_prices_cents?: number[];
          vinted_checked_at?: string | null;
          analyzed_at?: string | null;
          status?: string;
          bought_price_cents?: number | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
          materials?: string | null;
          quality_score?: number | null;
          quality_tier?: string | null;
          quality_note?: string | null;
          durability?: string | null;
          season?: string | null;
          shipping_size?: string | null;
          temu_rating?: number | null;
          temu_reviews?: number | null;
          temu_specs?: string | null;
          vinted_snapshot?: Json | null;
          deep_analysis?: Json | null;
          deep_at?: string | null;
          stock_watch?: boolean;
          stock_choice?: Json;
          stock_state?: string;
          stock_left?: number | null;
          stock_price_cents?: number | null;
          stock_snapshot?: Json | null;
          stock_checked_at?: string | null;
          stock_since?: string | null;
          stock_problem?: string | null;
          stock_problem_at?: string | null;
          captures?: Json;
          capture_facts?: Json | null;
          item_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "sourcing_products_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sourcing_products_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "items";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_alerts: {
        Row: {
          id: string;
          account_id: string;
          product_id: string | null;
          kind: string;
          title: string;
          body: string;
          shop_name: string | null;
          created_at: string;
          seen_at: string | null;
        };
        Insert: {
          id?: string;
          account_id: string;
          product_id?: string | null;
          kind: string;
          title: string;
          body?: string;
          shop_name?: string | null;
          created_at?: string;
          seen_at?: string | null;
        };
        Update: {
          id?: string;
          account_id?: string;
          product_id?: string | null;
          kind?: string;
          title?: string;
          body?: string;
          shop_name?: string | null;
          created_at?: string;
          seen_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "stock_alerts_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_alerts_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "sourcing_products";
            referencedColumns: ["id"];
          },
        ];
      };
      style_inspirations: {
        Row: {
          id: string;
          account_id: string;
          storage_path: string;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          account_id: string;
          storage_path: string;
          notes?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          account_id?: string;
          storage_path?: string;
          notes?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "style_inspirations_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      supplier_lots: {
        Row: {
          id: string;
          account_id: string;
          code: string;
          supplier: string | null;
          bought_at: string | null;
          total_cost_cents: number | null;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          account_id: string;
          code: string;
          supplier?: string | null;
          bought_at?: string | null;
          total_cost_cents?: number | null;
          notes?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          account_id?: string;
          code?: string;
          supplier?: string | null;
          bought_at?: string | null;
          total_cost_cents?: number | null;
          notes?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "supplier_lots_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      text_templates: {
        Row: {
          id: string;
          account_id: string;
          category_id: string | null;
          kind: string;
          template: string;
          priority: number;
        };
        Insert: {
          id?: string;
          account_id: string;
          category_id?: string | null;
          kind: string;
          template: string;
          priority?: number;
        };
        Update: {
          id?: string;
          account_id?: string;
          category_id?: string | null;
          kind?: string;
          template?: string;
          priority?: number;
        };
        Relationships: [
          {
            foreignKeyName: "text_templates_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "text_templates_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      user_access: {
        Row: {
          user_id: string;
          status: string;
          trial_ends_at: string | null;
          discount_percent: number | null;
          discount_code: string | null;
          ai_used: number;
          ai_month: string;
          created_at: string;
          stripe_customer_id: string | null;
          stripe_subscription_id: string | null;
          subscription_status: string | null;
          period_end: string | null;
          cancel_at: string | null;
          subscribed_at: string | null;
          withdrawn_at: string | null;
          synced_at: string | null;
        };
        Insert: {
          user_id: string;
          status: string;
          trial_ends_at?: string | null;
          discount_percent?: number | null;
          discount_code?: string | null;
          ai_used?: number;
          ai_month?: string;
          created_at?: string;
          stripe_customer_id?: string | null;
          stripe_subscription_id?: string | null;
          subscription_status?: string | null;
          period_end?: string | null;
          cancel_at?: string | null;
          subscribed_at?: string | null;
          withdrawn_at?: string | null;
          synced_at?: string | null;
        };
        Update: {
          user_id?: string;
          status?: string;
          trial_ends_at?: string | null;
          discount_percent?: number | null;
          discount_code?: string | null;
          ai_used?: number;
          ai_month?: string;
          created_at?: string;
          stripe_customer_id?: string | null;
          stripe_subscription_id?: string | null;
          subscription_status?: string | null;
          period_end?: string | null;
          cancel_at?: string | null;
          subscribed_at?: string | null;
          withdrawn_at?: string | null;
          synced_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "user_access_discount_code_fkey";
            columns: ["discount_code"];
            isOneToOne: false;
            referencedRelation: "discount_links";
            referencedColumns: ["code"];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      current_account_id: { Args: Record<PropertyKey, never>; Returns: string };
      set_active_account: { Args: { p_account: string }; Returns: undefined };
      create_shop: { Args: { p_name: string; p_prefix: string }; Returns: string };
      my_shops: { Args: Record<PropertyKey, never>; Returns: { id: string; name: string; prefix: string | null; vinted_member_id: string | null; vinted_login: string | null; active: boolean; sort_order: number }[] };
      move_item_to_shop: { Args: { p_item: string; p_target: string }; Returns: string };
      shops_overview: { Args: Record<PropertyKey, never>; Returns: { id: string; name: string; prefix: string | null; active: boolean; a_preparer: number; prets: number; en_vente: number; a_expedier: number }[] };
      link_vinted_account: { Args: { p_account: string; p_member_id: string; p_login: string }; Returns: undefined };
      create_shop_for_vinted: { Args: { p_member_id: string; p_login: string }; Returns: { id: string; name: string; created: boolean }[] };
      money_by_shop: { Args: { p_from?: string | null; p_to?: string | null }; Returns: { id: string; name: string; active: boolean; ventes: number; encaisse: number; benefice: number; sans_prix_achat: number; stock: number; stock_cout: number }[] };
      signup_info: { Args: { p_code?: string | null }; Returns: { trial_open: boolean; trial_days: number; percent: number | null }[] };
      redeem_discount: { Args: { p_code: string }; Returns: number | null };
      ai_consume: { Args: { p_units: number }; Returns: string | null };
      owner_people: { Args: Record<PropertyKey, never>; Returns: { user_id: string; email: string; status: string; trial_ends_at: string | null; discount_percent: number | null; link_label: string | null; items: number; created_at: string }[] };
      owner_links: { Args: Record<PropertyKey, never>; Returns: Database["public"]["Tables"]["discount_links"]["Row"][] };
      owner_create_link: { Args: { p_label: string; p_percent: number; p_max_uses: number }; Returns: string };
      owner_stop_link: { Args: { p_code: string }; Returns: undefined };
      owner_set_access: { Args: { p_user: string; p_status: string }; Returns: undefined };
      owner_config: { Args: { p_trial_days?: number | null; p_max_trials?: number | null }; Returns: { trial_days: number; max_trials: number }[] };
      subscription_offer: { Args: Record<PropertyKey, never>; Returns: { price_cents: number; trial_days: number; seller_name: string; seller_address: string; seller_siren: string; seller_email: string; seller_phone: string; seller_vat: string; seller_mediator: string }[] };
      subscription_customer: { Args: { p_user: string; p_customer: string }; Returns: undefined };
      subscription_sync: { Args: { p_customer: string; p_subscription: string | null; p_status: string | null; p_period_end: string | null; p_cancel_at: string | null; p_started_at: string | null; p_read_at: string }; Returns: undefined };
      subscription_withdraw: { Args: { p_user: string }; Returns: undefined };
      owner_subscribers: { Args: Record<PropertyKey, never>; Returns: { user_id: string; stripe_customer_id: string; subscription_status: string | null; period_end: string | null; cancel_at: string | null; withdrawn_at: string | null }[] };
      owner_set_offer: { Args: { p_price_cents: number; p_name: string; p_address: string; p_siren: string; p_email: string; p_phone: string; p_vat: string; p_mediator: string }; Returns: undefined };
      stock_watchlist: { Args: Record<PropertyKey, never>; Returns: { id: string; title: string; temu_url: string | null; temu_goods_id: string | null; stock_choice: Json; stock_state: string; stock_checked_at: string | null; check_hours: number }[] };
      stock_targets: { Args: { p_ids: string[] }; Returns: { id: string; title: string; stock_choice: Json; stock_state: string; stock_left: number | null; stock_price_cents: number | null; stock_checked_at: string | null; stock_watch: boolean }[] };
      stock_record: { Args: { p_id: string; p_checked_at: string; p_prev_state: string; p_state: string | null; p_left: number | null; p_price_cents: number | null; p_snapshot: Json | null; p_problem: string | null; p_alerts: Json | null; p_goods_id?: string | null }; Returns: Database["public"]["Tables"]["stock_alerts"]["Row"][] };
    };
    Enums: {
      item_condition: "neuf_etiquette" | "neuf" | "tres_bon" | "bon" | "satisfaisant";
      item_status: "brouillon" | "photos_a_valider" | "pret" | "publie" | "reserve" | "en_pause" | "vendu" | "expedie" | "termine" | "retire";
      photo_state: "a_trier" | "proposee" | "attribuee" | "corbeille" | "liberee";
    };
    CompositeTypes: { [_ in never]: never };
  };
};

type PublicTables = Database["public"]["Tables"];
export type Tables<T extends keyof PublicTables> = PublicTables[T]["Row"];
export type TablesInsert<T extends keyof PublicTables> = PublicTables[T]["Insert"];
export type TablesUpdate<T extends keyof PublicTables> = PublicTables[T]["Update"];
export type Enums<T extends keyof Database["public"]["Enums"]> = Database["public"]["Enums"][T];
