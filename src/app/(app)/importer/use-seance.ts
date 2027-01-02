"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { dire } from "@/components/ui/toast";
import { blobToBase64, makeVersions, rotateVersions, shrinkToJpeg } from "@/lib/photos/decode";
import { dejaRangees } from "@/lib/photos/deja";
import { clearDraft, loadDraft, saveDraft, type ImportDraft } from "@/lib/photos/draft-store";
import { resolveTakenAt, type RawExifDates, type ResolvedDate } from "@/lib/photos/exif-date";
import { readRawExif, sha256Hex } from "@/lib/photos/exif-read";
import { decrire, describeGarment, reprendreNumeros, reunirDoublons, type EditableGroup, type GroupingState } from "@/lib/photos/group-edit";
import { aRanger, chronologie, rangerParHeure, type PhotoSeance } from "@/lib/photos/seance";
import { comparerNumeros, direSuite } from "@/lib/domain/numero";
import { createClient } from "@/lib/supabase/client";
import { plural } from "@/lib/text/plural";
import { runVision } from "@/lib/vision/client";
import type { TwinSuggestion } from "@/lib/vision/twins";

/**
 * Une séance d'import, entièrement dans le navigateur jusqu'à « Enregistrer » :
 * 1. les photos sont lues (heure, empreinte) et allégées ;
 * 2. l'IA met ensemble celles du même vêtement ;
 * 3. une deuxième lecture rattrape les photos seules et repère les vêtements déjà enregistrés ;
 * 4. la personne corrige, et ce qu'elle a rangé ou numéroté ne bouge plus tout seul.
 * D'autres photos peuvent arriver à tout moment : elles seules sont rangées, à la suite.
 */

const VIDE: GroupingState = { groups: [], trash: [] };
const ACCEPTEES = /\.(heic|heif|jpe?g|png)$/i;
/** iPhone : la pellicule envoie parfois des noms sans extension ; le type suffit alors. */
const estPhoto = (f: File) => ACCEPTEES.test(f.name) || /^image\/(heic|heif|jpeg|png)$/i.test(f.type);
const attendre = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const pourLIA = (p: PhotoSeance) => ({ id: p.id, takenAt: p.date.takenAt, analysis: p.versions.analysis });

/** Ce que fait Vendia en ce moment ; rien n'est modifiable sur les photos concernées. */
export interface Etape {
  nom: "preparation" | "recherche";
  fait: number;
  total: number;
}

/** Un vêtement sans doute déjà vu : la personne décide. */
export interface Proposition {
  de: string;
  vers: { key: string } | { itemId: string; titre: string | null };
  raison: string;
}

/** Les fichiers choisis qui n'entrent pas dans la séance ; `rangees` : le numéro de l'article qui a déjà la photo. */
interface Ignorees {
  doubles: number;
  illisibles: string[];
  rangees: (string | null)[];
}
const AUCUNE: Ignorees = { doubles: 0, illisibles: [], rangees: [] };

/** Des fichiers en cours de préparation. « Tout retirer » en commence un autre : l'ancien s'arrête de lui-même. */
const paquetVide = () => ({ fait: 0, total: 0, arrivages: 0, suite: Promise.resolve() });
type Paquet = ReturnType<typeof paquetVide>;

export function useSeance() {
  const [photos, setPhotos] = useState<PhotoSeance[]>([]);
  const [rangement, setRangement] = useState<GroupingState>(VIDE);
  const [etape, setEtape] = useState<Etape | null>(null);
  const [panne, setPanne] = useState<string | null>(null);
  const [refus, setRefus] = useState<string | null>(null);
  const [ignorees, setIgnorees] = useState(AUCUNE);
  const [compare, setCompare] = useState(false);
  const [propositions, setPropositions] = useState<Proposition[]>([]);
  /** Séance non enregistrée retrouvée sur cet appareil, proposée à la reprise. */
  const [retrouvee, setRetrouvee] = useState<ImportDraft | null>(null);
  /** Faux : le navigateur refuse de garder la séance (place insuffisante, navigation privée). */
  const [gardee, setGardee] = useState(true);
  const [marque, setMarque] = useState("");

  // Les travaux de fond lisent toujours l'état du moment, pas celui du dernier affichage.
  const lesPhotos = useRef<PhotoSeance[]>([]);
  const leRangement = useRef<GroupingState>(VIDE);
  const laMarque = useRef("");
  const arret = useRef<AbortController | null>(null);
  const paquet = useRef<Paquet>(paquetVide());
  /** Le rangement d'avant « Ranger de nouveau », tant que le nouveau n'est pas là. */
  const precedent = useRef<GroupingState | null>(null);
  const rotations = useRef(new Map<string, Promise<void>>());
  const lectures = useRef(new Map<string, Promise<void>>());
  /** L'enregistrement a commencé : la deuxième lecture arrive trop tard pour réunir quoi que ce soit. */
  const enregistre = useRef(false);

  const poserPhotos = useCallback((liste: PhotoSeance[]) => {
    lesPhotos.current = liste;
    setPhotos(liste);
  }, []);
  const poser = useCallback((r: GroupingState) => {
    leRangement.current = r;
    setRangement(r);
  }, []);
  const changerMarque = useCallback((m: string) => {
    laMarque.current = m;
    setMarque(m);
  }, []);

  /** Une correction à la main : visible tout de suite, avec un mot et « Annuler ». */
  const changer = useCallback(
    (fn: (r: GroupingState) => GroupingState, mot?: string) => {
      const avant = leRangement.current;
      const apres = fn(avant);
      if (apres === avant) return;
      poser(apres);
      if (mot) dire(mot, () => poser(avant));
    },
    [poser],
  );

  /** Remet une photo à l'endroit. Deux clics rapides font bien deux quarts de tour. */
  const tourner = useCallback(
    (id: string, degres: 90 | 180 | 270) => {
      const suite = (rotations.current.get(id) ?? Promise.resolve())
        .then(async () => {
          const p = lesPhotos.current.find((x) => x.id === id);
          if (!p) return;
          const versions = await rotateVersions(p.versions, degres);
          const url = URL.createObjectURL(versions.thumb);
          poserPhotos(lesPhotos.current.map((x) => (x.id === id ? { ...x, versions, url } : x)));
          URL.revokeObjectURL(p.url);
        })
        .catch(() => undefined);
      rotations.current.set(id, suite);
      return suite;
    },
    [poserPhotos],
  );

  /** Cherche les vêtements vus deux fois : dans la séance, ou déjà enregistrés. Une aide : si elle échoue, rien ne manque. */
  const relireTout = useCallback(
    async (nouveaux: string[]) => {
      const groupes = leRangement.current.groups.slice(-40);
      if (!groupes.length) return;
      setCompare(true);
      try {
        // Poids de la requête limité : plus de photos par vêtement quand la séance est petite.
        const parGroupe = groupes.length <= 15 ? 3 : groupes.length <= 25 ? 2 : 1;
        // Photo d'ensemble d'abord, puis ce qui distingue deux vêtements proches (étiquettes, coutures, délavage).
        const rang = ["ensemble", "dos", "etiquette_marque", "detail", "etiquette_taille", "defaut", "mesure"];
        const envoi = await Promise.all(
          groupes.map(async (g, i) => {
            const autres = g.photoIds.slice(1).sort((a, b) => rang.indexOf(g.views?.[a] ?? "detail") - rang.indexOf(g.views?.[b] ?? "detail"));
            const choisies = [g.photoIds[0], ...autres].slice(0, parGroupe).flatMap((id) => lesPhotos.current.find((p) => p.id === id) ?? []);
            const images = await Promise.all(choisies.map(async (p) => blobToBase64(await shrinkToJpeg(p.versions.analysis, parGroupe === 1 ? 640 : 512))));
            return { n: i + 1, takenAt: choisies[0]?.date.takenAt ?? null, label: describeGarment(g.info)?.slice(0, 200) ?? null, single: g.photoIds.length === 1 || undefined, photos: images };
          }),
        );
        const reponse = await fetch("/api/vision/doublons", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ groups: envoi }) });
        const json = (await reponse.json().catch(() => null)) as { twins?: TwinSuggestion[] } | null;
        if (enregistre.current) return;
        const trouves = (json?.twins ?? []).flatMap((t): (Proposition & { confidence: number })[] => {
          const de = groupes[t.group - 1]?.key;
          const autre = t.target.kind === "group" ? groupes[t.target.n - 1]?.key : undefined;
          // Ce qui était déjà là a déjà été comparé : seuls les nouveaux arrivés comptent.
          if (!de || !(nouveaux.includes(de) || (autre && nouveaux.includes(autre)))) return [];
          const suite = { de, confidence: t.confidence, raison: t.reason };
          if (t.target.kind === "item") return [{ ...suite, vers: { itemId: t.target.itemId, titre: t.target.title } }];
          return autre ? [{ ...suite, vers: { key: autre } }] : [];
        });
        const avant = leRangement.current;
        const { state, faits } = reunirDoublons(
          avant,
          trouves.flatMap((t) => ("key" in t.vers ? [{ de: t.de, vers: t.vers.key, confidence: t.confidence }] : [])),
        );
        if (faits.length) {
          poser(state);
          dire(faits.length > 1 ? `${faits.length} vêtements coupés en deux ont été réunis` : "Un vêtement coupé en deux a été réuni", () => poser(avant));
        }
        const reste = trouves.filter((t) => !faits.some((f) => f.de === t.de));
        setPropositions((p) => [...p.filter((x) => !reste.some((r) => r.de === x.de)), ...reste]);
      } catch {
        // Rien à dire : la séance est déjà rangée, cette relecture n'était qu'un plus.
      } finally {
        setCompare(false);
      }
    },
    [poser],
  );

  /** Range les photos qui n'ont pas encore leur place. Ce qui est déjà rangé ne bouge pas. */
  const ranger = useCallback(
    async (attendus?: number) => {
      arret.current?.abort();
      const liste = aRanger(lesPhotos.current, leRangement.current);
      if (!liste.length) return setEtape(null);
      const controle = new AbortController();
      arret.current = controle;
      setPanne(null);
      setEtape({ nom: "recherche", fait: 0, total: liste.length });
      try {
        const r = await runVision(liste.map(pourLIA), {
          expectedGarments: attendus,
          defaultBrand: laMarque.current,
          signal: controle.signal,
          onProgress: (fait, total) => controle.signal.aborted || setEtape({ nom: "recherche", fait, total }),
        });
        // Remises à l'endroit avant d'être montrées ; sur un téléphone lent, la fin se fait après.
        await Promise.race([Promise.all(Object.entries(r.rotations).map(([id, d]) => tourner(id, d))), attendre(4000)]);
        if (controle.signal.aborted) return;
        const ici = leRangement.current;
        const avant = precedent.current;
        poser({ groups: [...ici.groups, ...reprendreNumeros(avant?.groups ?? [], r.groups)], trash: [...ici.trash, ...r.offTopic] });
        void relireTout(r.groups.map((g) => g.key));
        if (avant) dire("Photos rangées de nouveau", () => poser(avant));
      } catch (e) {
        if (controle.signal.aborted) return;
        setPanne(e instanceof Error ? e.message : "L’analyse a été interrompue.");
        const ici = leRangement.current;
        poser(precedent.current ?? { ...ici, groups: [...ici.groups, ...rangerParHeure(liste)] });
      }
      precedent.current = null;
      setEtape(null);
    },
    [poser, relireTout, tourner],
  );

  /** Tout reprendre, par exemple en donnant le nombre de vêtements. Les numéros déjà tapés restent. */
  const recommencer = useCallback(
    (attendus?: number) => {
      precedent.current ??= leRangement.current;
      setPropositions([]);
      poser({ ...VIDE, trash: precedent.current.trash });
      void ranger(attendus);
    },
    [poser, ranger],
  );

  /** La personne n'attend pas l'IA : ses photos sont rangées par heure, ou reviennent comme avant « Ranger de nouveau ». */
  const sansAttendre = useCallback(() => {
    arret.current?.abort();
    const ici = leRangement.current;
    poser(precedent.current ?? { ...ici, groups: [...ici.groups, ...rangerParHeure(aRanger(lesPhotos.current, ici))] });
    precedent.current = null;
    setEtape(null);
  }, [poser]);

  /** Sans l'IA : une pause entre deux photos sépare deux vêtements. */
  const parHeure = useCallback(
    (attendus?: number) =>
      changer((r) => ({ ...r, groups: reprendreNumeros(r.groups, rangerParHeure(lesPhotos.current.filter((p) => !r.trash.includes(p.id)), attendus)) }), "Photos rangées par heure"),
    [changer],
  );

  const preparer = useCallback(
    async (fichiers: File[], prises: boolean, lot: Paquet) => {
      const arrivee = Date.now();
      const connues = new Set(lesPhotos.current.map((p) => p.id));
      const avancer = (n: number) => {
        lot.fait += n;
        setEtape({ nom: "preparation", fait: lot.fait, total: lot.total });
      };
      const laisser = (en: Partial<Ignorees>) => setIgnorees((x) => ({ doubles: x.doubles + (en.doubles ?? 0), illisibles: [...x.illisibles, ...(en.illisibles ?? [])], rangees: [...x.rangees, ...(en.rangees ?? [])] }));

      // D'abord l'heure et l'empreinte, lues sur l'original AVANT toute conversion.
      const lues: { fichier: File; id: string; exif: RawExifDates; date: ResolvedDate }[] = [];
      const illisibles: string[] = [];
      let doubles = 0;
      for (let i = 0; i < fichiers.length; i += 4) {
        const lot4 = await Promise.all(
          fichiers.slice(i, i + 4).map(async (fichier, k) => {
            try {
              const octets = await fichier.arrayBuffer();
              const [id, exif] = await Promise.all([sha256Hex(octets), readRawExif(octets)]);
              const date = resolveTakenAt(exif);
              // L'appareil photo du navigateur n'écrit pas l'heure : celle d'arrivée est la bonne, à une milliseconde par photo pour garder l'ordre.
              const prise: ResolvedDate = { takenAt: new Date(arrivee + i + k).toISOString(), source: "manuelle", status: "ok", note: "Heure de la prise dans Vendia" };
              return { fichier, id, exif, date: prises && !date.takenAt ? prise : date };
            } catch {
              return fichier.name;
            }
          }),
        );
        if (paquet.current !== lot) return;
        for (const l of lot4) {
          if (typeof l === "string") illisibles.push(l);
          else if (connues.has(l.id)) doubles++;
          else {
            connues.add(l.id);
            lues.push(l);
          }
        }
      }

      // Tout le dossier ré-importé ? Les photos déjà dans un article y restent : seules les nouvelles sont à ranger.
      // Sans réponse de la base, on continue : l'enregistrement fait la même vérification.
      const dedans = await dejaRangees(createClient(), lues.map((l) => l.id)).catch(() => new Map<string, string | null>());
      if (paquet.current !== lot) return;
      const aPreparer = lues.filter((l) => !dedans.has(l.id));
      laisser({ doubles, illisibles, rangees: [...dedans.values()] });
      avancer(fichiers.length - aPreparer.length);

      // Deux par deux : le décodage HEIC est lourd, l'écran doit rester fluide.
      for (let i = 0; i < aPreparer.length; i += 2) {
        const pretes = await Promise.all(
          aPreparer.slice(i, i + 2).map(async ({ fichier: f, id, exif, date }): Promise<PhotoSeance | string> => {
            try {
              const versions = await makeVersions(f);
              return { id, name: f.name, bytes: f.size, date, model: exif.Model, exif, versions, url: URL.createObjectURL(versions.thumb) };
            } catch {
              return f.name;
            }
          }),
        );
        if (paquet.current !== lot) return;
        laisser({ illisibles: pretes.filter((p) => typeof p === "string") });
        poserPhotos([...lesPhotos.current, ...pretes.filter((p) => typeof p !== "string")]);
        avancer(pretes.length);
      }
    },
    [poserPhotos],
  );

  /** `prises` : photos prises à l'instant dans Vendia. */
  const ajouter = useCallback(
    async (fichiers: File[], { prises = false } = {}) => {
      const liste = fichiers.filter(estPhoto);
      setRefus(liste.length || !fichiers.length ? null : "Aucune photo là-dedans. Vendia lit les HEIC, les JPEG et les PNG.");
      if (!liste.length) return;
      setRetrouvee(null);
      setIgnorees(AUCUNE);
      // Une recherche en cours s'arrête : elle reprendra avec ces photos en plus.
      arret.current?.abort();
      const lot = paquet.current;
      const arrivage = ++lot.arrivages;
      lot.total += liste.length;
      setEtape({ nom: "preparation", fait: lot.fait, total: lot.total });
      lot.suite = lot.suite.then(() => preparer(liste, prises, lot));
      await lot.suite;
      // D'autres photos sont arrivées entre-temps : c'est le dernier arrivage qui range tout.
      if (paquet.current !== lot || arrivage !== lot.arrivages) return;
      paquet.current = paquetVide();
      await ranger();
    },
    [preparer, ranger],
  );

  /** Enlève toute la séance de l'écran. « Annuler » la remet. */
  const vider = useCallback(() => {
    const avant = { photos: lesPhotos.current, rangement: precedent.current ?? leRangement.current };
    arret.current?.abort();
    paquet.current = paquetVide();
    precedent.current = null;
    poserPhotos([]);
    poser(VIDE);
    setEtape(null);
    setPanne(null);
    setPropositions([]);
    void clearDraft();
    dire("Séance retirée", () => {
      poserPhotos(avant.photos);
      poser(avant.rangement);
      if (aRanger(avant.photos, avant.rangement).length) void ranger();
    });
  }, [poser, poserPhotos, ranger]);

  // Une séance non enregistrée est restée sur cet appareil (onglet fermé, coupure) ?
  useEffect(() => {
    let parti = false;
    void loadDraft().then((d) => {
      if (!parti && d && !lesPhotos.current.length) setRetrouvee(d);
    });
    return () => {
      parti = true;
    };
  }, []);

  const reprendre = useCallback(
    (d: ImportDraft) => {
      const liste = d.photos.flatMap((p) => (p.versions ? [{ ...p, versions: p.versions, url: URL.createObjectURL(p.versions.thumb) }] : []));
      const connues = new Set(liste.map((p) => p.id));
      poserPhotos(liste);
      poser({
        groups: d.grouping.groups.map((g) => ({ ...g, photoIds: g.photoIds.filter((id) => connues.has(id)) })).filter((g) => g.photoIds.length),
        trash: d.grouping.trash.filter((id) => connues.has(id)),
      });
      changerMarque(d.defaultBrand);
      setRetrouvee(null);
      // Coupée en plein rangement : on finit ce qui restait à ranger.
      if (aRanger(liste, leRangement.current).length) void ranger();
    },
    [changerMarque, poser, poserPhotos, ranger],
  );
  const abandonner = useCallback(() => {
    const d = retrouvee;
    void clearDraft();
    setRetrouvee(null);
    if (d) dire("Séance abandonnée", () => reprendre(d));
  }, [retrouvee, reprendre]);

  // Gardée sur cet appareil tant que rien n'est enregistré : fermer l'onglet ne perd rien.
  const enPreparation = etape?.nom === "preparation";
  const cherche = etape !== null;
  useEffect(() => {
    if (!photos.length || enPreparation) return;
    const t = setTimeout(() => {
      // L'adresse de la vignette ne vaut que pour cette page : on garde les images elles-mêmes.
      const sansAdresse = photos.map(({ id, name, bytes, date, model, exif, versions }) => ({ id, name, bytes, date, model, exif, versions }));
      const grouping = precedent.current ?? rangement;
      void saveDraft({ savedAt: new Date().toISOString(), photos: sansAdresse, grouping, expected: "", defaultBrand: marque, visionDone: !cherche }).then(setGardee);
    }, 800);
    return () => clearTimeout(t);
  }, [photos, rangement, marque, enPreparation, cherche]);

  // Avertit avant de fermer l'onglet avec des photos pas encore enregistrées.
  const enCours = photos.length > 0 || cherche;
  useEffect(() => {
    if (!enCours) return;
    const prevenir = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", prevenir);
    return () => window.removeEventListener("beforeunload", prevenir);
  }, [enCours]);

  // En quittant la page, les vignettes rendent leur mémoire. La séance, elle, reste : au retour, on refait leurs adresses.
  const liberees = useRef(false);
  useEffect(() => {
    if (liberees.current) queueMicrotask(() => poserPhotos(lesPhotos.current.map((p) => ({ ...p, url: URL.createObjectURL(p.versions.thumb) }))));
    liberees.current = false;
    return () => {
      lesPhotos.current.forEach((p) => URL.revokeObjectURL(p.url));
      liberees.current = true;
    };
  }, [poserPhotos]);

  /** Relit un vêtement dont les photos ont changé à la main, pour que son titre et sa marque lui aillent encore. */
  const lire = useCallback(
    (g: EditableGroup): Promise<void> => {
      const cle = [g.key, ...[...g.photoIds].sort()].join();
      const deja = lectures.current.get(cle);
      if (deja) return deja;
      const siennes = chronologie(lesPhotos.current.filter((p) => g.photoIds.includes(p.id))).slice(0, 12);
      const travail = runVision(siennes.map(pourLIA), { expectedGarments: 1, defaultBrand: laMarque.current })
        .then((r) => [...r.groups].sort((a, b) => b.photoIds.length - a.photoIds.length)[0])
        .catch(() => undefined)
        .then((lu) => {
          lectures.current.delete(cle);
          poser(decrire(leRangement.current, g.key, g.photoIds, lu));
        });
      lectures.current.set(cle, travail);
      return travail;
    },
    [poser],
  );
  useEffect(() => {
    if (cherche) return;
    const changes = rangement.groups.filter((g) => g.relire && !g.targetItemId);
    if (!changes.length) return;
    // Quand les corrections se sont calmées : trois photos déplacées ne font qu'une lecture.
    const t = setTimeout(() => changes.forEach((g) => void lire(g)), 2000);
    return () => clearTimeout(t);
  }, [rangement, cherche, lire]);

  /** Juste avant d'enregistrer : les rotations et les relectures en cours finissent, sans attendre plus de 20 secondes. */
  const finir = useCallback(async () => {
    enregistre.current = true;
    const aLire = leRangement.current.groups.filter((g) => g.relire && !g.targetItemId);
    await Promise.race([Promise.all([...rotations.current.values(), ...aLire.map(lire)]), attendre(20_000)]);
    return { photos: lesPhotos.current, rangement: leRangement.current };
  }, [lire]);

  /** L'enregistrement s'est arrêté en route : la séance est toujours là, on peut encore la corriger. */
  const rouvrir = useCallback(() => {
    enregistre.current = false;
  }, []);

  /** Tout est enregistré : la séance quitte l'écran et cet appareil. */
  const terminer = useCallback(() => {
    lesPhotos.current.forEach((p) => URL.revokeObjectURL(p.url));
    poserPhotos([]);
    poser(VIDE);
    setPropositions([]);
    setPanne(null);
    setIgnorees(AUCUNE);
    changerMarque("");
    enregistre.current = false;
    void clearDraft();
  }, [changerMarque, poser, poserPhotos]);

  /** Ce qui n'est pas entré dans la séance, dit en une phrase. */
  const { doubles, illisibles, rangees } = ignorees;
  const numeros = [...new Set(rangees.flatMap((n) => n ?? []))].sort(comparerNumeros);
  const s = (n: number) => (n > 1 ? "s" : "");
  const laissees = [
    rangees.length ? `${plural(rangees.length, "photo(s)")} déjà enregistrée${s(rangees.length)}${numeros.length ? ` (${direSuite(numeros)})` : ""}, laissée${s(rangees.length)} de côté.` : "",
    doubles ? `${plural(doubles, "photo(s)")} en double, ignorée${s(doubles)}.` : "",
    illisibles.length ? `${plural(illisibles.length, "photo(s)")} illisible${s(illisibles.length)}, à reprendre : ${illisibles.slice(0, 5).join(", ")}${illisibles.length > 5 ? "…" : ""}.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return {
    photos, rangement, etape, panne, refus, laissees, compare, propositions, retrouvee, gardee, marque,
    ajouter, changer, tourner, recommencer, sansAttendre, parHeure, vider, reprendre, abandonner, changerMarque, finir, rouvrir, terminer,
    /** Le rangement de l'instant, avant même qu'il s'affiche : la case suivante propose son numéro d'après lui. */
    actuel: useCallback(() => leRangement.current, []),
    oublierProposition: useCallback((de: string) => setPropositions((p) => p.filter((x) => x.de !== de)), []),
  };
}
export type Seance = ReturnType<typeof useSeance>;
