"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Vendu } from "@/components/revers/vendu";
import { BesoinExtension } from "@/components/extension/besoin";
import { useExtension } from "@/components/extension/use-extension";
import { Button, ButtonLink } from "@/components/ui/button";
import { dire } from "@/components/ui/toast";
import { askExtension, shopForExtension, toJpegDataUrl } from "@/lib/extension/bridge";
import { MAX_VINTED_PHOTOS, VINTED_SELL_URL } from "@/lib/extension/listing";
import { ajusterStock, deleteSourcing, laisserEnVente, nePasReprendre, noterCommande, recevoir, retirerDeVinted, retirerImage, saveBoughtPrice, setSourcingStatus } from "./actions";
import { moveItem } from "../articles/status-actions";
import { loadVintedListing } from "../publication/serie-actions";
import type { Geste } from "@/lib/sourcing/objets";

/** Un geste enregistré par Vendia : le bouton attend, l'erreur se lit sous le bouton. */
function useGeste() {
  const [pending, start] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const faire = (geste: () => Promise<{ error?: string }>, ensuite?: () => void) =>
    start(async () => {
      setErreur(null);
      const r = await geste().catch(() => ({ error: "Connexion perdue : ce n’est pas enregistré." }));
      if (r.error) setErreur(r.error);
      else ensuite?.();
    });
  const alerte = erreur ? (
    <p role="alert" className="ds-note text-danger">
      {erreur}
    </p>
  ) : null;
  return { pending, faire, alerte };
}

/** Temu ne l'a plus : votre annonce s'ouvre, c'est vous qui la masquez ou la supprimez sur Vinted. */
function Retirer({ g }: { g: Geste }) {
  const { pending, faire, alerte } = useGeste();
  const [ouverte, setOuverte] = useState(false);
  const titre = g.exemplaire?.titre ?? g.nom;
  const ouvrir = () => {
    // L'extension doit savoir quoi montrer avant que la page Vinted se charge.
    void askExtension({ type: "retrait-want", titre, url: g.exacte ? g.annonce : null }, ["retrait-want"], 1500);
    window.open(g.annonce ?? "https://www.vinted.fr/", "_blank");
    setOuverte(true);
  };
  return (
    <div className="ds-retrait">
      <div className="ds-boutons">
        <Button variant={ouverte ? "secondary" : "primary"} disabled={pending} onClick={ouvrir}>
          Retirer de Vinted
        </Button>
        <Button variant={ouverte ? "primary" : "secondary"} disabled={pending} onClick={() => faire(() => retirerDeVinted(g.id), () => dire("Noté : vous le gardez pour vous."))}>
          C’est retiré, je le garde
        </Button>
        <button type="button" className="rv-lien" disabled={pending} onClick={() => faire(() => laisserEnVente(g.id), () => dire("L’annonce reste en ligne."))}>
          Laisser en vente
        </button>
      </div>
      {ouverte ? (
        <p className="ds-note">
          {g.exacte ? "Votre annonce est ouverte" : `Votre dressing est ouvert : touchez « ${titre} »`}. Choisissez « Masquer » ou « Supprimer », puis revenez toucher « C’est retiré, je le garde ».
        </p>
      ) : null}
      {alerte}
    </div>
  );
}

/** Recommander : la page Temu, puis combien et le total payé, pour connaître votre vrai prix d'achat. */
export function Commande({ id, lien, enPlus }: { id: string; lien: string | null; enPlus?: boolean }) {
  const { pending, faire, alerte } = useGeste();
  return (
    <div className="ds-retrait">
      <div className="ds-boutons">
        {lien ? (
          <a href={lien} target="_blank" rel="noreferrer" className="rv-btn rv-k rv-revers">
            Commander sur Temu
          </a>
        ) : null}
        {enPlus ? null : (
          <button type="button" className="rv-lien" disabled={pending} onClick={() => faire(() => nePasReprendre(id), () => dire("Noté, plus de rappel pour celui-ci."))}>
            Je n’en reprends pas
          </button>
        )}
      </div>
      <form
        className="ds-commande"
        action={(f) => faire(() => noterCommande(id, Number(f.get("nombre")), String(f.get("total") ?? "")), () => dire("Commande notée."))}
      >
        <label>
          Combien
          <input name="nombre" type="number" inputMode="numeric" min={1} max={99} defaultValue={1} required />
        </label>
        <label>
          Total payé, frais compris
          <input name="total" inputMode="decimal" autoComplete="off" placeholder="ex. 17,90 €" />
        </label>
        <Button type="submit" disabled={pending}>
          C’est commandé
        </Button>
      </form>
      {alerte}
    </div>
  );
}

function Recu({ g }: { g: Geste }) {
  const { pending, faire, alerte } = useGeste();
  return (
    <>
      <Button variant="primary" disabled={pending} onClick={() => faire(() => recevoir(g.id), () => dire("Rangé dans votre stock."))}>
        {g.commandes > 1 ? `Reçus tous les ${g.commandes}` : "Je l’ai reçu"}
      </Button>
      {alerte}
    </>
  );
}

/** Vinted s'ouvre et tout se remplit depuis la fiche. C'est vous qui cliquez « Ajouter ». */
export function VersVinted({ code, itemId }: { code: string; itemId: string }) {
  const router = useRouter();
  const ext = useExtension();
  const { pending, faire, alerte } = useGeste();
  const [travail, setTravail] = useState<string | null>(null);
  const [envoye, setEnvoye] = useState<"annonce" | "brouillon" | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const envoyer = async (brouillon: boolean) => {
    // L'onglet doit s'ouvrir tout de suite, pendant le clic, sinon Chrome le bloque.
    const onglet = window.open(VINTED_SELL_URL, "_blank");
    setErreur(null);
    setTravail("Lecture de l’annonce…");
    try {
      const r = await loadVintedListing(code);
      if (!r) throw new Error("Annonce introuvable.");
      const urls = r.photoUrls.slice(0, MAX_VINTED_PHOTOS);
      const photos: string[] = [];
      for (const [i, url] of urls.entries()) {
        setTravail(`Photo ${i + 1} sur ${urls.length}…`);
        photos.push(await toJpegDataUrl(url));
      }
      const reponse = await askExtension<{ type: string; message?: string }>(
        { type: "listing", autoFill: true, draft: brouillon, listing: { ...r.listing, photos }, shop: await shopForExtension() },
        ["stored", "error"],
        4000,
      );
      if (!reponse) throw new Error("L’extension ne répond pas. Rechargez cette page, puis recommencez.");
      if (reponse.type === "error") throw new Error(reponse.message ?? "L’extension a refusé l’annonce.");
      setEnvoye(brouillon ? "brouillon" : "annonce");
    } catch (e) {
      onglet?.close();
      setErreur(e instanceof Error ? e.message : "L’envoi n’a pas marché, réessayez.");
    } finally {
      setTravail(null);
    }
  };

  if (ext.kind !== "ok" && ext.kind !== "checking" && ext.kind !== "outdated") return <BesoinExtension ext={ext} geste="L’envoi vers Vinted" />;
  return (
    <div className="grid gap-2">
      <div className="ds-boutons">
        <Button variant={envoye ? "secondary" : "primary"} disabled={travail != null || ext.kind === "checking"} onClick={() => void envoyer(false)}>
          {travail ?? "Mettre en vente sur Vinted"}
        </Button>
        {envoye ? (
          <Button variant="primary" disabled={pending} onClick={() => faire(() => moveItem(itemId, "publie"), () => router.refresh())}>
            C’est en ligne
          </Button>
        ) : (
          <button type="button" className="rv-lien" disabled={travail != null || ext.kind === "checking"} onClick={() => void envoyer(true)}>
            En brouillon
          </button>
        )}
      </div>
      <p className="ds-note" role="status">
        {envoye === "annonce"
          ? "Vinted se remplit tout seul. Relisez, cliquez « Ajouter », puis touchez « C’est en ligne » : Vendia pourra alors vous prévenir si Temu n’en a plus."
          : envoye === "brouillon"
            ? "Le brouillon s’enregistre sur Vinted, rien n’est publié. Touchez « C’est en ligne » quand vous l’aurez publié."
            : null}
      </p>
      {erreur ? (
        <p role="alert" className="ds-note text-danger">
          {erreur}
        </p>
      ) : null}
      {alerte}
    </div>
  );
}

function EnVente({ g }: { g: Geste }) {
  const [vendre, setVendre] = useState(false);
  const e = g.exemplaire;
  if (!e) return null;
  return (
    <>
      <div className="ds-boutons">
        <Button onClick={() => setVendre(true)}>C’est vendu</Button>
        {g.exacte && g.annonce ? (
          <a href={g.annonce} target="_blank" rel="noreferrer" className="rv-lien">
            Voir l’annonce
          </a>
        ) : null}
      </div>
      {vendre ? <Vendu article={{ id: e.id, titre: e.titre ?? g.nom, prix: e.prixCents, img: e.img }} onClose={() => setVendre(false)} /> : null}
    </>
  );
}

/** La seule chose à faire maintenant pour cet objet. */
export function Prochain({ g }: { g: Geste }) {
  if (g.etape === "retirer") return <Retirer g={g} />;
  if (g.etape === "recommander" || g.etape === "fini") return <Commande id={g.id} lien={g.lien} enPlus={g.etape === "fini"} />;
  if (g.etape === "attendre") return <Recu g={g} />;
  if (g.etape === "en_ligne") return <EnVente g={g} />;
  if (g.etape === "vinted" && g.exemplaire) return <VersVinted code={g.exemplaire.code} itemId={g.exemplaire.id} />;
  if (g.etape === "completer" && g.exemplaire)
    return (
      <div className="ds-boutons">
        <ButtonLink href={`/articles/${g.exemplaire.code}`} variant="primary">
          Compléter l’annonce
        </ButtonLink>
        <span className="ds-note">Il manque : {g.exemplaire.manque.join(", ").toLowerCase()}.</span>
      </div>
    );
  return (
    <ButtonLink href={`/recherche/objet/${g.id}#photos`} variant="primary">
      Ajouter mes photos
    </ButtonLink>
  );
}

/** « 2 chez vous », corrigé d'un geste. */
export const Compteur = (p: { id: string; nombre: number }) => <Cases key={p.nombre} {...p} />;

function Cases({ id, nombre }: { id: string; nombre: number }) {
  const { pending, faire, alerte } = useGeste();
  const [vu, setVu] = useState(nombre);
  const passer = (n: number) => {
    setVu(n);
    faire(() => ajusterStock(id, n).then((r) => (r.error && setVu(nombre), r)));
  };
  return (
    <div className="grid gap-1">
      <div className="ds-compteur">
        <button type="button" aria-label="Un de moins" disabled={pending || vu < 1} onClick={() => passer(vu - 1)}>
          −
        </button>
        <output aria-label="Chez vous" className="rv-num">
          {vu}
        </output>
        <button type="button" aria-label="Un de plus" disabled={pending} onClick={() => passer(vu + 1)}>
          +
        </button>
      </div>
      {alerte}
    </div>
  );
}

/** Remet un objet dans la liste, ou l'enlève de la vente. */
export function ChangerChoix({ id, statut, bouton, children }: { id: string; statut: "nouveau" | "garde" | "ecarte"; bouton?: boolean; children: React.ReactNode }) {
  const { pending, faire, alerte } = useGeste();
  return (
    <>
      <button type="button" className={bouton ? "rv-btn rv-k rv-revers w-fit" : "rv-lien w-fit"} disabled={pending} onClick={() => faire(() => setSourcingStatus(id, statut))}>
        {children}
      </button>
      {alerte}
    </>
  );
}

/** Ce que vous avez vraiment payé pour un exemplaire. Repris comme prix d'achat à la vente. */
export function PrixPaye({ id, paye, estime }: { id: string; paye: string; estime: string }) {
  const { pending, faire, alerte } = useGeste();
  return (
    <form className="ds-commande" action={(f) => faire(() => saveBoughtPrice(id, String(f.get("prix") ?? "")), () => dire("Prix d’achat enregistré."))}>
      <label>
        Payé pour un, frais compris
        <input key={paye} name="prix" inputMode="decimal" autoComplete="off" defaultValue={paye} placeholder={estime} />
      </label>
      <Button type="submit" disabled={pending}>
        Enregistrer
      </Button>
      {alerte}
    </form>
  );
}

export function RetirerImage({ id, path }: { id: string; path: string }) {
  const { pending, faire, alerte } = useGeste();
  return (
    <>
      <button type="button" className="rv-lien" disabled={pending} onClick={() => faire(() => retirerImage(id, path))}>
        Retirer
      </button>
      {alerte}
    </>
  );
}

/** Efface l'objet et ses images. L'article déjà créé reste dans vos articles. */
export function Effacer({ id }: { id: string }) {
  const router = useRouter();
  const { pending, faire, alerte } = useGeste();
  const [sur, setSur] = useState(false);
  return (
    <>
      {sur ? (
        <span className="ds-boutons">
          <Button variant="danger" disabled={pending} onClick={() => faire(() => deleteSourcing([id]), () => router.replace("/recherche"))}>
            Oui, l’effacer
          </Button>
          <button type="button" className="rv-lien" onClick={() => setSur(false)}>
            Annuler
          </button>
        </span>
      ) : (
        <button type="button" className="rv-lien w-fit" onClick={() => setSur(true)}>
          Effacer cet objet
        </button>
      )}
      {alerte}
    </>
  );
}
