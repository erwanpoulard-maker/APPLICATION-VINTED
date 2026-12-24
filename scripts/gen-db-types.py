#!/usr/bin/env python3
"""
Génère src/lib/supabase/database.types.ts depuis une base Postgres où les
migrations ont été appliquées (format compatible avec `supabase gen types`).

Usage : python3 scripts/gen-db-types.py "postgresql://..." > src/lib/supabase/database.types.ts
Avec Supabase en local ou en ligne, `npm run db:types` (CLI Supabase) fait la même chose.
"""
import json, subprocess, sys

DSN = sys.argv[1]
# Colonnes remplies par un déclencheur : facultatives à l'insertion.
TRIGGER_FILLED = {("items", "item_number"), ("items", "code"), ("brands", "normalized")}

def q(sql):
    out = subprocess.run(["psql", DSN, "-At", "-c", f"select coalesce(json_agg(t), '[]') from ({sql}) t"], check=True, capture_output=True, text=True).stdout
    return json.loads(out)

enums = q("""select t.typname as name, array_agg(e.enumlabel order by e.enumsortorder) as values
             from pg_type t join pg_enum e on e.enumtypid = t.oid join pg_namespace n on n.oid = t.typnamespace
             where n.nspname = 'public' group by t.typname order by t.typname""")
cols = q("""select c.table_name, c.column_name, c.data_type, c.udt_name, c.is_nullable = 'YES' as nullable,
                   (c.column_default is not null or c.is_identity = 'YES') as has_default, c.ordinal_position
            from information_schema.columns c join information_schema.tables t
              on t.table_schema = c.table_schema and t.table_name = c.table_name
            where c.table_schema = 'public' and t.table_type = 'BASE TABLE'
            order by c.table_name, c.ordinal_position""")
enum_names = {e["name"] for e in enums}
fks = q("""select con.conname as name, cl.relname as table_name, ref.relname as ref_table,
                  (select array_agg(a.attname order by k.ord) from unnest(con.conkey) with ordinality k(n, ord)
                     join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.n) as cols,
                  (select array_agg(a.attname order by k.ord) from unnest(con.confkey) with ordinality k(n, ord)
                     join pg_attribute a on a.attrelid = con.confrelid and a.attnum = k.n) as ref_cols,
                  exists (select 1 from pg_constraint u where u.conrelid = con.conrelid and u.contype in ('u', 'p')
                          and u.conkey::int[] @> con.conkey::int[] and u.conkey::int[] <@ con.conkey::int[]) as one_to_one
           from pg_constraint con join pg_class cl on cl.oid = con.conrelid join pg_class ref on ref.oid = con.confrelid
           join pg_namespace n on n.oid = cl.relnamespace join pg_namespace rn on rn.oid = ref.relnamespace
           where con.contype = 'f' and n.nspname = 'public' and rn.nspname = 'public'
           order by cl.relname, con.conname""")

def ts_type(c):
    udt, dt = c["udt_name"], c["data_type"]
    if dt == "ARRAY":
        base = udt.lstrip("_")
        return f"{ts_type({'udt_name': base, 'data_type': base})}[]"
    if udt in enum_names:
        return f'Database["public"]["Enums"]["{udt}"]'
    if udt in ("int2", "int4", "int8", "float4", "float8", "numeric"):
        return "number"
    if udt == "bool":
        return "boolean"
    if udt in ("json", "jsonb"):
        return "Json"
    return "string"

tables = {}
for c in cols:
    tables.setdefault(c["table_name"], []).append(c)

o = []
w = o.append
w("// Fichier généré par scripts/gen-db-types.py à partir des migrations. Ne pas modifier à la main.")
w("export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];")
w("")
w("export type Database = {")
w("  public: {")
w("    Tables: {")
for name, cs in tables.items():
    w(f"      {name}: {{")
    for kind in ("Row", "Insert", "Update"):
        w(f"        {kind}: {{")
        for c in cs:
            t = ts_type(c) + (" | null" if c["nullable"] else "")
            optional = kind == "Update" or (kind == "Insert" and (c["nullable"] or c["has_default"] or (name, c["column_name"]) in TRIGGER_FILLED))
            w(f"          {c['column_name']}{'?' if optional else ''}: {t};")
        w("        };")
    rels = [f for f in fks if f["table_name"] == name]
    if not rels:
        w("        Relationships: [];")
    else:
        w("        Relationships: [")
        for f in rels:
            w("          {")
            w(f'            foreignKeyName: "{f["name"]}";')
            w(f"            columns: {json.dumps(f['cols'])};")
            w(f"            isOneToOne: {'true' if f['one_to_one'] else 'false'};")
            w(f'            referencedRelation: "{f["ref_table"]}";')
            w(f"            referencedColumns: {json.dumps(f['ref_cols'])};")
            w("          },")
        w("        ];")
    w("      };")
w("    };")
w("    Views: { [_ in never]: never };")
w("""    Functions: {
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
    };""")
w("    Enums: {")
for e in enums:
    w(f"      {e['name']}: " + " | ".join(json.dumps(v) for v in e["values"]) + ";")
w("    };")
w("    CompositeTypes: { [_ in never]: never };")
w("  };")
w("};")
w("")
w('type PublicTables = Database["public"]["Tables"];')
w('export type Tables<T extends keyof PublicTables> = PublicTables[T]["Row"];')
w('export type TablesInsert<T extends keyof PublicTables> = PublicTables[T]["Insert"];')
w('export type TablesUpdate<T extends keyof PublicTables> = PublicTables[T]["Update"];')
w('export type Enums<T extends keyof Database["public"]["Enums"]> = Database["public"]["Enums"][T];')
print("\n".join(o))
