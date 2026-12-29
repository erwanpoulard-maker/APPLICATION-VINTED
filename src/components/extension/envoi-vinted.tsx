"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { loadVintedListing } from "@/app/(app)/publication/serie-actions";
import { askExtension, shopForExtension, toJpegDataUrl } from "@/lib/extension/bridge";
import { VINTED_SELL_URL } from "@/lib/extension/listing";
import { garderMaSerie, lireMaSerie, lireNoms, lirePause, lireSerieDeLOnglet, nouvelIdDeSerie, oublierMaSerie, type ASerier, type SerieVinted } from "@/lib/extension/serie";

type Reponse = { type: string; series: SerieVinted | null };

interface Envoi {
  /** La série lancée depuis Vendia sur cet ordinateur, s'il y en a une. */
  serie: SerieVinted | null;
  enCours: boolean;
  finie: boolean;
  /** Cet onglet passe les articles à l'extension un par un. */
  ici: boolean;
  /** Cet onglet le faisait, puis sa page a été rechargée : la série attend. */
  interrompue: boolean;
  preparation: string | null;
  panne: string | null;
  nomDe: (code: string) => string | undefined;
  /** Ouvre Vinted et commence. À appeler pendant un clic, sinon Chrome bloque l'onglet. Vrai si la série est partie. */
  lancer: (articles: readonly ASerier[], index?: number, id?: string) => Promise<boolean>;
  arreter: () => Promise<void>;
  oublier: () => void;
}

const Contexte = createContext<Envoi | null>(null);

export function useEnvoi(): Envoi {
  const envoi = useContext(Contexte);
  if (!envoi) throw new Error("useEnvoi s'utilise dans <EnvoiVinted>");
  return envoi;
}

/**
 * Série de brouillons : Vendia passe les articles choisis à l'extension UN PAR UN.
 * Elle remplit Vinted et enregistre un BROUILLON ; publier reste toujours un clic de la personne.
 * Posée dans le cadre de l'application : on peut changer de page pendant que la série avance.
 */
export function EnvoiVinted({ children }: { children: ReactNode }) {
  const [gardee, setGardee] = useState<SerieVinted | null>(null);
  const [mienne, setMienne] = useState<string | null>(null);
  const [avant, setAvant] = useState<string | null>(null);
  const [ici, setIci] = useState(false);
  const [noms, setNoms] = useState<ReadonlyMap<string, string>>(new Map());
  const [preparation, setPreparation] = useState<string | null>(null);
  const [panne, setPanne] = useState<string | null>(null);
  /** Le dernier article passé à l'extension (« série:rang ») : jamais deux fois le même. */
  const passe = useRef<string | null>(null);
  /** La boutique ouverte au départ : ses articles ne partent pas depuis une autre. */
  const boutique = useRef<string | null>(null);

  const serie = gardee && gardee.id === mienne ? gardee : null;
  const finie = !!serie && serie.index >= serie.total;
  const enCours = !!serie && !serie.stopped && !finie;

  /** Prépare l'article en cours de la série et le passe à l'extension. */
  const passer = useCallback(async (s: SerieVinted, titres: ReadonlyMap<string, string>) => {
    const cle = `${s.id}:${s.index}`;
    if (passe.current === cle) return;
    passe.current = cle;
    const code = s.codes[s.index];
    const nom = titres.has(code) ? `« ${titres.get(code)} »` : `l’article ${s.index + 1}`;
    setPanne(null);
    try {
      setPreparation(`Préparation de ${nom}…`);
      const shop = await shopForExtension();
      if (boutique.current && shop && shop.id !== boutique.current) throw new Error("vous avez changé de boutique. Rouvrez celle de la série pour continuer");
      const annonce = await loadVintedListing(code);
      if (!annonce) throw new Error(`${nom} introuvable dans Vendia`);
      const photos: string[] = [];
      for (const [i, url] of annonce.photoUrls.entries()) {
        setPreparation(`Préparation de ${nom} : photo ${i + 1} sur ${annonce.photoUrls.length}…`);
        photos.push(await toJpegDataUrl(url));
      }
      const r = await askExtension<{ type: string; message?: string }>(
        // Brouillon enregistré tout seul, même incomplet, puis article suivant : la série ne s'arrête pas.
        { type: "listing", autoFill: true, draft: true, series: { id: s.id, index: s.index, total: s.total }, listing: { ...annonce.listing, photos }, shop },
        ["stored", "error"],
        5000,
      );
      if (!r || r.type === "error") throw new Error(r?.message ?? "l’extension n’a pas répondu");
    } catch (e) {
      passe.current = null;
      setPanne(e instanceof Error ? e.message : "erreur inconnue");
    } finally {
      setPreparation(null);
    }
  }, []);

  // L'extension prévient à chaque brouillon enregistré.
  useEffect(() => {
    const recu = (e: MessageEvent) => {
      if (e.source === window && e.data?.source === "pli-extension" && e.data.type === "series") setGardee(e.data.series as SerieVinted | null);
    };
    window.addEventListener("message", recu);
    // En arrivant : une série en cours ou arrêtée sur cet ordinateur ?
    void askExtension<Reponse>({ type: "series-get" }, ["series"], 1500).then((r) => {
      if (!r) return;
      setMienne(lireMaSerie());
      setAvant(lireSerieDeLOnglet());
      setNoms(lireNoms());
      setGardee(r.series);
    });
    return () => window.removeEventListener("message", recu);
  }, []);

  // La série a avancé : on prépare le suivant, seulement dans l'onglet qui l'a lancée.
  useEffect(() => {
    if (serie && enCours && passe.current !== null && passe.current !== `${serie.id}:${serie.index}`) void passer(serie, noms);
  }, [serie, enCours, noms, passer]);

  const lancer = useCallback(
    async (articles: readonly ASerier[], index = 0, id: string = nouvelIdDeSerie()) => {
      const onglet = window.open(VINTED_SELL_URL, "_blank");
      const titres = new Map(articles.map((a) => [a.code, a.titre]));
      garderMaSerie(id, titres);
      setMienne(id);
      setNoms(titres);
      setPanne(null);
      const r = await askExtension<Reponse>({ type: "series-start", series: { id, codes: articles.map((a) => a.code), index, pauseSec: lirePause() } }, ["series"], 3000);
      if (!r?.series) {
        onglet?.close();
        setPanne("l’extension n’a pas répondu. Rechargez cette page, puis réessayez");
        return false;
      }
      passe.current = null;
      boutique.current = (await shopForExtension())?.id ?? null;
      setIci(true);
      setGardee(r.series);
      void passer(r.series, titres);
      return true;
    },
    [passer],
  );

  const arreter = useCallback(async () => {
    const r = await askExtension<Reponse>({ type: "series-stop" }, ["series"], 2000);
    if (r) setGardee(r.series);
  }, []);

  const oublier = useCallback(() => {
    oublierMaSerie();
    setMienne(null);
    setIci(false);
    setPanne(null);
    passe.current = null;
  }, []);

  const envoi = useMemo<Envoi>(
    () => ({
      serie,
      enCours,
      finie,
      ici: ici && !!serie,
      interrompue: enCours && !ici && avant === serie?.id,
      preparation,
      panne,
      nomDe: (code) => noms.get(code),
      lancer,
      arreter,
      oublier,
    }),
    [serie, enCours, finie, ici, avant, preparation, panne, noms, lancer, arreter, oublier],
  );
  return <Contexte value={envoi}>{children}</Contexte>;
}
