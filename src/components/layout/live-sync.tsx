"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Trait } from "@/components/ui/icons";
import { CANAL, ICI } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import { plural } from "@/lib/text/plural";

/**
 * Vendia ouvert sur deux appareils (téléphone + PC) : ce qui est fait sur l'un
 * apparaît sur l'autre sans recharger.
 *
 * Toutes les 10 secondes, tant que l'onglet est visible (et tout de suite au
 * retour sur l'onglet), Vendia regarde trois repères très légers : la dernière
 * modification d'un article, la dernière photo arrivée et le nombre de
 * photos. Si l'un bouge, la page se met à jour d'elle-même et un petit
 * message dit ce qui est arrivé.
 *
 * Jamais de mise à jour sous les doigts : si un champ est en cours de saisie
 * sur cet appareil, un bandeau propose « Mettre à jour » au lieu de le faire.
 *
 * Choix : pas de « realtime » Supabase, qui demande d'activer la réplication
 * table par table dans Supabase ; ces trois petites lectures suffisent et
 * coûtent presque rien sur le plan gratuit.
 */

const EVERY_MS = 10_000;
/** Changement vu juste après un enregistrement ou un bouton ici : c'est sans doute le nôtre, pas de message. */
const OWN_CHANGE_MS = 15_000;

interface Marks {
  item: string | null;
  photo: string | null;
  photos: number;
}

type Notice = { kind: "done"; text: string; photosAdded: number } | { kind: "pending"; text: string; photosAdded: number };

async function readMarks(): Promise<Marks | null> {
  const supabase = createClient();
  const [item, photo, count] = await Promise.all([
    supabase.from("items").select("updated_at").order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("photos").select("created_at").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("photos").select("id", { count: "exact", head: true }).neq("state", "corbeille"),
  ]);
  if (item.error || photo.error || count.error) return null;
  return { item: item.data?.updated_at ?? null, photo: photo.data?.created_at ?? null, photos: count.count ?? 0 };
}

/** Pages où une mise à jour automatique dérangerait : séance d'import en cours (tout est dans le navigateur). */
const NO_AUTO = ["/importer", "/connexion"];

export function LiveSync() {
  const router = useRouter();
  const pathname = usePathname();
  const marks = useRef<Marks | null>(null);
  const editing = useRef(false);
  const lastAction = useRef(0);
  const [notice, setNotice] = useState<Notice | null>(null);

  // Saisie en cours sur cet appareil : de la frappe dans un champ depuis l'arrivée sur la page ou le dernier enregistrement.
  useEffect(() => {
    editing.current = false;
    const onInput = (e: Event) => {
      const t = e.target as HTMLElement | null;
      if (!t || !t.closest("main")) return;
      editing.current = true;
    };
    const onSubmit = () => {
      editing.current = false;
      lastAction.current = Date.now();
    };
    // Un bouton touché ici (Enregistrer, statut, photo…) : le changement qui suit vient de cet appareil.
    const onClick = (e: Event) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest("main button, main a")) lastAction.current = Date.now();
    };
    document.addEventListener("input", onInput, true);
    document.addEventListener("submit", onSubmit, true);
    // « Enregistré » : une case du tableau remplie au clavier, sans bouton ni formulaire.
    window.addEventListener(CANAL, onSubmit);
    window.addEventListener(ICI, onSubmit);
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("submit", onSubmit, true);
      window.removeEventListener(CANAL, onSubmit);
      window.removeEventListener(ICI, onSubmit);
      document.removeEventListener("click", onClick, true);
    };
  }, [pathname]);

  const check = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    const next = await readMarks().catch(() => null);
    if (!next) return;
    const prev = marks.current;
    marks.current = next;
    if (!prev) return;
    const photosAdded = Math.max(0, next.photos - prev.photos);
    const changed = next.item !== prev.item || next.photo !== prev.photo || next.photos !== prev.photos;
    if (!changed) return;
    const ownChange = Date.now() - lastAction.current < OWN_CHANGE_MS;
    const text =
      photosAdded > 0
        ? `${plural(photosAdded, "nouvelle(s) photo(s)")} ${photosAdded > 1 ? "sont arrivées" : "est arrivée"} de votre autre appareil`
        : "Des articles ont été modifiés sur votre autre appareil";
    if (NO_AUTO.some((p) => pathname.startsWith(p))) {
      if (!ownChange && photosAdded > 0) setNotice({ kind: "pending", text, photosAdded });
      return;
    }
    const focused = document.activeElement as HTMLElement | null;
    const typingNow = focused != null && /^(INPUT|TEXTAREA|SELECT)$/.test(focused.tagName) && focused.closest("main") != null;
    if (editing.current || typingNow) {
      if (!ownChange) setNotice({ kind: "pending", text, photosAdded });
      return;
    }
    router.refresh();
    if (!ownChange) setNotice({ kind: "done", text, photosAdded });
  }, [pathname, router]);

  useEffect(() => {
    void check();
    const timer = setInterval(() => void check(), EVERY_MS);
    const onVisible = () => document.visibilityState === "visible" && void check();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [check]);

  // Le message « c'est arrivé » s'efface tout seul ; la proposition de mise à jour reste.
  useEffect(() => {
    if (notice?.kind !== "done") return;
    // Des photos arrivées restent annoncées plus longtemps : on peut avoir détourné les yeux.
    const t = setTimeout(() => setNotice(null), notice.photosAdded > 0 ? 30_000 : 9000);
    return () => clearTimeout(t);
  }, [notice]);

  if (!notice) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="vd-rise fixed inset-x-3 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-40 flex flex-wrap items-center gap-x-4 gap-y-2 bg-ink px-5 py-4 text-white md:inset-x-auto md:right-6 md:bottom-6 md:max-w-md"
    >
      <span className="min-w-0 flex-1">
        {notice.text}.
      </span>
      {notice.kind === "pending" && !pathname.startsWith("/importer") ? (
        <button
          type="button"
          className="rv-btn rv-b rv-revers"
          onClick={() => {
            editing.current = false;
            setNotice(null);
            router.refresh();
          }}
        >
          Mettre à jour
        </button>
      ) : null}
      {notice.photosAdded > 0 && !pathname.startsWith("/articles") ? (
        <Link href="/articles?statut=brouillon" className="rv-lien text-white" onClick={() => setNotice(null)}>
          Voir les articles
        </Link>
      ) : null}
      <button type="button" aria-label="Fermer" className="grid size-10 place-items-center" onClick={() => setNotice(null)}>
        <Trait name="fermer" size={18} />
      </button>
    </div>
  );
}
