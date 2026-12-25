-- =====================================================================
-- Un lien reste dans sa boutique.
--
-- Trouvé en attaquant une copie de Vendia : une personne inscrite qui
-- connaîtrait le numéro interne d'un article d'une autre personne pouvait
-- y rattacher SA photo ou SON rappel. Elle ne voyait et ne changeait rien
-- chez l'autre, mais la photo aurait pu suivre l'article déplacé.
-- Désormais la base refuse tout lien vers une autre boutique.
--
-- Contrôlé seulement quand un lien est posé ou changé : déplacer un article
-- d'une de ses boutiques à l'autre marche comme avant.
-- Rejouable sans risque. Ne touche à aucune donnée.
-- =====================================================================

-- Arguments du déclencheur : colonne, table visée, colonne, table visée…
create or replace function private.meme_boutique()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new jsonb := to_jsonb(new);
  v_old jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
  v_col text;
  v_ref uuid;
  v_ok boolean;
begin
  for i in 0 .. tg_nargs / 2 - 1 loop
    v_col := tg_argv[2 * i];
    v_ref := (v_new ->> v_col)::uuid;
    continue when v_ref is null or (v_old ->> v_col)::uuid = v_ref;
    -- account_id vide : catégorie partagée, fournie à tout le monde.
    execute format('select exists (select 1 from public.%I where id = $1 and (account_id is null or account_id = $2))', tg_argv[2 * i + 1])
      into v_ok using v_ref, new.account_id;
    if not v_ok then
      raise exception 'Lien introuvable dans cette boutique (%)', v_col using errcode = '42501';
    end if;
  end loop;
  return new;
end;
$$;
revoke execute on function private.meme_boutique() from public;

-- Toutes les tables rangées par boutique dont une colonne pointe vers une autre table rangée par boutique.
do $$
declare r record;
begin
  for r in
    select c.conrelid::regclass as tbl,
           string_agg(format('%L, %L', a.attname, cible.relname), ', ' order by a.attname) as args
      from pg_constraint c
      join pg_class cible on cible.oid = c.confrelid
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.connamespace = 'public'::regnamespace and array_length(c.conkey, 1) = 1
       and exists (select 1 from pg_attribute x where x.attrelid = c.conrelid and x.attname = 'account_id' and not x.attisdropped)
       and exists (select 1 from pg_attribute x where x.attrelid = c.confrelid and x.attname = 'account_id' and not x.attisdropped)
       and exists (select 1 from pg_attribute x where x.attrelid = c.confrelid and x.attname = 'id' and not x.attisdropped)
     group by c.conrelid
  loop
    execute format('drop trigger if exists meme_boutique on %s', r.tbl);
    execute format('create trigger meme_boutique before insert or update on %s for each row execute function private.meme_boutique(%s)', r.tbl, r.args);
  end loop;
end $$;
