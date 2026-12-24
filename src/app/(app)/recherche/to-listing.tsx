"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, ButtonLink } from "@/components/ui/button";
import { attachPhotos } from "../articles/photo-actions";
import { uploadPhotosForItem } from "@/lib/photos/add-to-item";
import { uploadWithRetry } from "@/lib/photos/commit";
import { makeVersions, photoExtension } from "@/lib/photos/decode";
import { sha256Hex } from "@/lib/photos/exif-read";
import { MAX_CAPTURES, USED_CONDITIONS } from "@/lib/sourcing/listing";
import type { ListingProgress } from "@/lib/sourcing/store";
import { CONDITION_LABELS } from "@/lib/domain/status";
import { activeAccountId } from "@/lib/supabase/active-account";
import { createClient } from "@/lib/supabase/client";
import { removeCapture, startListing } from "./actions";

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !json || json.error) throw new Error(json?.error ?? "Le serveur ne répond pas, réessayez.");
  return json;
}

/**
 * Du produit à l'annonce, en deux gestes : les captures Temu (pour contrôler),
 * puis les photos de l'article reçu. Vendia crée l'article, écrit l'annonce et
 * propose un prix. La publication reste un clic de la personne.
 */
export function ToListing({ productId, progress, forbidden }: { productId: string; progress: ListingProgress; forbidden: boolean }) {
  const router = useRouter();
  const captureInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [condition, setCondition] = useState<string>("tres_bon");
  const [used, setUsed] = useState(false);
  const { captures, facts, item } = progress;
  const photos = item?.photoCount ?? 0;
  const editable = !item || item.status === "brouillon" || item.status === "photos_a_valider" || item.status === "pret";

  const run = async (fn: () => Promise<string[]>) => {
    setError(null);
    setNotes([]);
    try {
      setNotes(await fn());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ça n’a pas marché, réessayez.");
    } finally {
      setBusy(null);
      if (captureInput.current) captureInput.current.value = "";
      if (photoInput.current) photoInput.current.value = "";
      router.refresh();
    }
  };

  const addCaptures = (files: File[]) => {
    if (!files.length) return;
    void run(async () => {
      const supabase = createClient();
      const accountId = await activeAccountId(supabase);
      if (!accountId) throw new Error("Compte introuvable : reconnectez-vous.");
      const added: { path: string; sha: string }[] = [];
      const known = new Set(captures.map((c) => c.sha));
      const list = files.slice(0, MAX_CAPTURES - captures.length);
      for (const [i, file] of list.entries()) {
        setBusy(`Envoi des captures : ${i + 1} sur ${list.length}…`);
        const sha = await sha256Hex(await file.arrayBuffer());
        if (known.has(sha)) continue;
        known.add(sha);
        const { display } = await makeVersions(file);
        const path = `${accountId}/temu-${productId}/${crypto.randomUUID()}.${photoExtension(display)}`;
        if (await uploadWithRetry(supabase, path, display)) throw new Error("Envoi coupé. Vérifiez le réseau, puis recommencez.");
        added.push({ path, sha });
      }
      if (!added.length) return ["Ces captures sont déjà rangées."];
      setBusy("Vendia lit vos captures…");
      const r = await post<{ read: boolean }>("/api/recherche/pieces", { id: productId, captures: added });
      return r.read ? [] : ["Captures rangées, mais rien n’a pu être lu dessus."];
    });
  };

  const write = async (): Promise<string[]> => {
    setBusy("Vendia écrit l’annonce…");
    const r = await post<{ checks: string[]; removed: number }>("/api/recherche/annonce", { id: productId });
    return [...(r.removed ? [`${r.removed} image(s) de boutique retirée(s) : elles sont dans « Photos à trier ».`] : []), ...r.checks];
  };

  const addPhotos = (files: File[]) => {
    if (!files.length) return;
    void run(async () => {
      setBusy("Création de l’article…");
      let itemId = item?.id;
      let code = item?.code;
      if (!itemId) {
        const started = await startListing(productId, condition, used);
        if (started.error || !started.itemId) throw new Error(started.error ?? "Article non créé.");
        itemId = started.itemId;
        code = started.code;
      }
      const { photoIds, skipped } = await uploadPhotosForItem(
        createClient(),
        itemId,
        files,
        (done, total) => setBusy(`Envoi de vos photos : ${Math.min(done + 1, total)} sur ${total}…`),
        new Set(captures.map((c) => c.sha)),
      );
      const left = skipped.length ? [`Non ajoutée(s) : ${skipped.join(", ")}.`] : [];
      if (photoIds.length) {
        const r = await attachPhotos(itemId, photoIds);
        if (r.error) throw new Error(r.error);
      } else if (!photos) throw new Error(left[0] ?? "Aucune photo ajoutée.");
      const notes = [...left, ...(await write())];
      // Première annonce : on l'ouvre tout de suite, ce qu'il reste à vérifier y est affiché.
      if (!photos && !left.length && code) router.push(`/articles/${code}`);
      return notes;
    });
  };

  return (
    <section className="flex flex-col gap-3 rounded-md border border-line p-3 text-sm" aria-label="Du produit à l’annonce">
      <div className="flex flex-col gap-2">
        <p className="m-0 font-semibold">1. Vos captures Temu</p>
        {captures.length ? (
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {captures.map((c) => (
              <li key={c.path} className="relative size-16 overflow-hidden rounded-md bg-sunken">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {c.url ? <img src={c.url} alt="Capture Temu" className="size-full object-cover" /> : null}
                <button
                  type="button"
                  aria-label="Retirer cette capture"
                  disabled={busy != null}
                  className="absolute top-0 right-0 grid size-7 place-items-center rounded-bl-md bg-black/60 text-white"
                  onClick={() =>
                    void run(async () => {
                      const r = await removeCapture(productId, c.path);
                      if (r.error) throw new Error(r.error);
                      return [];
                    })
                  }
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {facts ? (
          <p className="m-0 text-xs text-subtle">
            Annoncé par Temu : {[facts.material, facts.dimensions, facts.sizes ? `tailles ${facts.sizes}` : null, facts.color, ...facts.features].filter(Boolean).join(" · ")}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <input ref={captureInput} type="file" accept="image/*" multiple hidden onChange={(e) => addCaptures(Array.from(e.target.files ?? []))} />
          {captures.length < MAX_CAPTURES ? (
            <Button disabled={busy != null} onClick={() => captureInput.current?.click()}>
              Ajouter des captures
            </Button>
          ) : null}
          <span className="text-xs text-subtle">Pour contrôler l’article reçu. Elles ne vont jamais dans l’annonce.</span>
        </div>
      </div>

      <div className="flex flex-col gap-2 border-t border-line pt-3">
        <p className="m-0 font-semibold">2. Vos photos de l’article</p>
        {forbidden ? (
          <p className="m-0 text-xs text-[#a1281b]">Ce produit est marqué interdit sur Vinted : pas d’annonce possible.</p>
        ) : (
          <>
            {!item ? (
              <>
                <label className="flex items-start gap-2">
                  <input type="checkbox" className="mt-1 accent-pin" checked={used} onChange={(e) => setUsed(e.target.checked)} />
                  <span>
                    Je l’ai reçu et je m’en suis servi
                    <span className="block text-xs text-subtle">Vinted interdit de revendre du neuf acheté pour ça.</span>
                  </span>
                </label>
                <label className="flex flex-wrap items-center gap-2">
                  État réel
                  <select value={condition} onChange={(e) => setCondition(e.target.value)} className="h-10 rounded-md border border-line-strong px-2">
                    {USED_CONDITIONS.map((k) => (
                      <option key={k} value={k}>
                        {CONDITION_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            ) : null}
            <input ref={photoInput} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(e) => addPhotos(Array.from(e.target.files ?? []))} />
            <div className="flex flex-wrap items-center gap-2">
              {item && photos > 0 ? (
                <ButtonLink href={`/articles/${item.code}`} variant="primary">
                  Voir l’annonce {item.code}
                </ButtonLink>
              ) : null}
              {editable ? (
                <Button variant={photos ? "secondary" : "primary"} disabled={busy != null || (!item && !used)} onClick={() => photoInput.current?.click()}>
                  {photos ? "Ajouter des photos" : "Ajouter mes photos et créer l’annonce"}
                </Button>
              ) : null}
              {item && photos > 0 && editable ? (
                <Button variant="ghost" disabled={busy != null} onClick={() => void run(write)}>
                  Compléter les champs vides
                </Button>
              ) : null}
            </div>
            <p className="m-0 text-xs text-subtle">
              {item && photos > 0 ? (
                <>
                  Relisez l’annonce, puis envoyez-la depuis <Link href="/publication">À publier</Link>.
                </>
              ) : (
                "L’article en entier, le dos, l’étiquette, et chaque trace d’usage. Vendia écrit le titre, la description et propose un prix."
              )}
            </p>
          </>
        )}
      </div>

      <div role="status" aria-live="polite" className="empty:hidden">
        {busy ? (
          <p className="m-0 flex items-center gap-2 rounded-md bg-sunken px-3 py-2">
            <span className="inline-block size-3 animate-spin rounded-full border-2 border-pin border-t-transparent" />
            {busy}
          </p>
        ) : notes.length ? (
          <ul className="m-0 rounded-md bg-[#fff8e8] py-2 pr-3 pl-7 text-xs">
            {notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="m-0 rounded-md bg-[#fdeceb] px-3 py-2 text-xs text-[#a1281b]">
          {error}
        </p>
      ) : null}
    </section>
  );
}
