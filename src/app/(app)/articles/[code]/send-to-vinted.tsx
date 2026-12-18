"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/text/plural";
import { MAX_VINTED_PHOTOS, VINTED_SELL_URL, type ExtensionListing } from "@/lib/extension/listing";
import { askExtension, toJpegDataUrl, shopForExtension, type ExtensionShop } from "@/lib/extension/bridge";
import { DraftBadge } from "@/components/extension/draft-badge";
import { useExtension } from "@/components/extension/use-extension";
import { moveItem } from "../status-actions";

type Step =
  | { kind: "idle" }
  | { kind: "working"; text: string }
  | { kind: "ready"; photos: number; opened: boolean; draft: boolean }
  | { kind: "missing" }
  | { kind: "error"; text: string };

/**
 * « Poster sur Vinted » : ouvre la page Vendre de Vinted dans un nouvel onglet et
 * passe l'annonce à l'extension Vendia, qui remplit tout. Il reste à relire et cliquer « Ajouter ».
 */
export function SendToVinted({
  itemId,
  canMarkOnSale,
  listing,
  photoUrls,
}: {
  itemId: string;
  /** L'article est encore « en création » : on propose « Marquer en vente » après la publication. */
  canMarkOnSale: boolean;
  listing: ExtensionListing;
  photoUrls: string[];
}) {
  const router = useRouter();
  const ext = useExtension();
  const [noAnswer, setNoAnswer] = useState(false);
  const [step, setStep] = useState<Step>({ kind: "idle" });
  // Avec plusieurs boutiques : rappel du compte Vinted à ouvrir, juste au-dessus des boutons.
  const [shop, setShop] = useState<ExtensionShop | null>(null);
  useEffect(() => {
    void shopForExtension().then(setShop);
  }, []);
  const [marking, startMarking] = useTransition();
  const [marked, setMarked] = useState<string | null>(null);

  async function post(draft: boolean) {
    // L'onglet doit s'ouvrir tout de suite, pendant le clic, sinon Chrome le bloque.
    const tab = window.open(VINTED_SELL_URL, "_blank");
    try {
      const urls = photoUrls.slice(0, MAX_VINTED_PHOTOS);
      const photos: string[] = [];
      for (const [i, url] of urls.entries()) {
        setStep({ kind: "working", text: `Préparation des photos ${i + 1}/${urls.length}…` });
        photos.push(await toJpegDataUrl(url));
      }
      setStep({ kind: "working", text: "Envoi à Vinted…" });
      const answer = await askExtension<{ type: string; message?: string }>(
        { type: "listing", autoFill: true, draft, listing: { ...listing, photos }, shop: await shopForExtension() },
        ["stored", "error"],
        4000,
      );
      if (!answer) {
        tab?.close();
        setNoAnswer(true);
        setStep({ kind: "missing" });
      } else if (answer.type === "error") {
        setStep({ kind: "error", text: answer.message ?? "l’extension a refusé l’annonce" });
      } else {
        setStep({ kind: "ready", photos: photos.length, opened: tab !== null, draft });
      }
    } catch (e) {
      setStep({ kind: "error", text: e instanceof Error ? e.message : "erreur inconnue" });
    }
  }

  const markOnSale = () =>
    startMarking(async () => {
      const r = await moveItem(itemId, "publie");
      setMarked(r.error ?? "Article passé « En vente ».");
      if (!r.error) router.refresh();
    });

  const working = step.kind === "working";

  // Sans extension, on explique pourquoi les boutons ne peuvent pas marcher, au lieu de ne rien faire.
  const blocked = noAnswer || ext.kind === "missing" || ext.kind === "browser" || ext.kind === "phone";
  if (blocked && step.kind !== "ready") {
    const why =
      ext.kind === "phone"
        ? "L’envoi vers Vinted se fait depuis un ordinateur, dans Google Chrome ou Microsoft Edge, avec l’extension Vendia. Ouvrez cette fiche sur votre ordinateur."
        : ext.kind === "browser"
          ? "L’envoi vers Vinted demande Google Chrome ou Microsoft Edge : ce navigateur ne peut pas accueillir l’extension Vendia."
          : "Pour envoyer cet article vers Vinted, il faut d’abord installer l’extension Vendia sur ce navigateur. C’est à faire une seule fois, environ 5 minutes, guidé pas à pas.";
    return (
      <div className="flex flex-col items-start gap-2 rounded-md border border-[#f0c48a] bg-[#fdf1e2] px-3 py-2.5 text-sm text-[#5a3405]">
        <b>« Mettre en brouillon » et « Poster sur Vinted » ne peuvent pas marcher ici.</b>
        <span>{why}</span>
        <div className="flex flex-wrap items-center gap-3">
          {ext.kind === "phone" ? null : (
            <Link
              href="/extension"
              className="inline-flex h-[34px] items-center rounded-md bg-pin px-3 text-sm font-[550] text-white no-underline hover:bg-pin-hover"
            >
              {ext.kind === "browser" ? "Voir comment faire" : "Installer l’extension"}
            </Link>
          )}
          <DraftBadge code={listing.code} long />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded-md border border-line bg-sunken px-3 py-2.5">
      {shop && shop.total > 1 ? (
        <p className="m-0 text-sm">
          🛍️ Article de la boutique <b>{shop.name}</b>.{" "}
          {shop.vintedLogin
            ? `Il partira sur son compte Vinted « ${shop.vintedLogin} » : si un autre compte est ouvert sur Vinted, Vendia ne remplira rien et vous le dira.`
            : `Avant d’envoyer, connectez-vous sur Vinted au compte de ${shop.name}. La première fois, Vendia vous demandera juste « C’est bien son compte ? ».`}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="primary" onClick={() => post(true)} disabled={working || ext.kind === "checking"}>
          {working ? step.text : "Mettre en brouillon sur Vinted"}
        </Button>
        <Button type="button" onClick={() => post(false)} disabled={working || ext.kind === "checking"}>
          Poster sur Vinted
        </Button>
        <DraftBadge code={listing.code} long />
        <span className="text-xs text-subtle">
          Vinted s’ouvre et tout se remplit : photos, textes, catégorie, taille, état, couleur, prix. « Brouillon » l’enregistre dans vos brouillons Vinted, sans le publier.
          « Poster » s’arrête avant « Ajouter » : vous relisez et cliquez.
        </span>
      </div>
      {ext.kind === "outdated" ? (
        <p className="m-0 text-sm text-[#6b3d06]">
          Votre extension est ancienne (version {ext.version}, Vendia attend la {ext.expected}) : certains champs peuvent rester vides.{" "}
          <Link href="/extension">La mettre à jour (2 minutes)</Link>
        </p>
      ) : null}
      {step.kind === "ready" ? (
        <div className="flex flex-col gap-2 text-sm">
          <p className="m-0">
            {step.opened ? (
              <>
                Vinted est ouvert dans un nouvel onglet ({plural(step.photos, "photo(s)")}) et se remplit tout seul
                {step.draft ? ", puis le brouillon s’enregistre. Rien n’est publié" : ""}.{" "}
              </>
            ) : (
              <>
                C’est prêt ({plural(step.photos, "photo(s)")}).{" "}
                <a href={VINTED_SELL_URL} target="_blank" rel="noreferrer" className="font-[600]">
                  Ouvrir la page Vendre de Vinted
                </a>
                , elle se remplira toute seule.{" "}
              </>
            )}
            Le cadre Vendia, en bas à droite, dit ce qui est rempli et ce qui reste à faire.
          </p>
          {canMarkOnSale && !step.draft ? (
            <p className="m-0 flex flex-wrap items-center gap-2">
              <span>Une fois publié sur Vinted :</span>
              <Button type="button" onClick={markOnSale} disabled={marking || marked === "Article passé « En vente »."}>
                {marking ? "Enregistrement…" : "Marquer en vente"}
              </Button>
              {marked ? <span className="text-xs text-subtle">{marked}</span> : null}
            </p>
          ) : null}
        </div>
      ) : null}
      {step.kind === "missing" ? (
        <p className="m-0 text-sm">
          L’extension n’a pas répondu. <Link href="/extension">Voir comment l’installer</Link>, puis rechargez cette page.
        </p>
      ) : null}
      {step.kind === "error" ? <p className="m-0 text-sm text-[#a1281b]">Envoi impossible : {step.text}.</p> : null}
    </div>
  );
}
