"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import {
  applyTone,
  combineReplies,
  detectIntents,
  extractOffer,
  guessItems,
  itemNamedIn,
  INTENT_LABELS,
  NO_TONE,
  type Intent,
  type PickableItem,
  type Tone,
} from "@/lib/domain/buyer-message";
import { adviseOffer, formatEuroShort, type OfferAdvice } from "@/lib/domain/pricing";
import { counterLadder } from "@/lib/domain/negotiation";
import type { ReplyContext } from "@/lib/domain/reply-context";
import { parseEurosToCents } from "@/lib/money";
import { copyText } from "@/lib/text/copy-text";
import { countReply, prepareReplies } from "./actions";
import { askExtension } from "@/lib/extension/bridge";

/**
 * Répondre à un acheteur en un geste : il colle le message reçu, Vendia
 * reconnaît la question et propose la réponse remplie avec l'article.
 * Il ajuste le ton, copie, et l'envoie lui-même sur Vinted : Vendia ne lit
 * pas ses conversations et n'envoie rien.
 */

interface Entry {
  id: string;
  text: string;
  code: string | null;
  /** Article choisi à la main : on ne le change plus tout seul. */
  codeByHand: boolean;
  /** Questions choisies à la main (sinon : celles reconnues). */
  intents: Intent[] | null;
  /** Montant corrigé à la main. */
  offer: string | null;
  tone: Tone;
  /** Réponse retouchée à la main dans la case. */
  edited: string | null;
  done: boolean;
  /** Venu d'une conversation Vinted (bouton Vendia de l'extension) : nom et numéro de l'annonce, numéro de la conversation. */
  hint?: string;
  vintedId?: string;
  conversation?: string;
}

const STORAGE = "pli.reponses-en-attente";
// Identifiant tiré seulement dans un clic (jamais pendant l'affichage de la page).
const newEntry = (code: string | null = null, id = Math.random().toString(36).slice(2)): Entry => ({
  id,
  text: "",
  code,
  codeByHand: code != null,
  intents: null,
  offer: null,
  tone: NO_TONE,
  edited: null,
  done: false,
});

const ACTION_LABEL: Record<OfferAdvice["action"], { label: string; tone: string }> = {
  accepter: { label: "Accepter", tone: "tone-green" },
  contre_offre: { label: "Contre-offrir", tone: "tone-blue" },
  refuser: { label: "Refuser", tone: "tone-orange" },
};

const INPUT = "w-full rounded-md border border-line-strong bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-pin";
const CHIP = "rounded-full border px-2.5 py-1 text-xs font-[550] transition-colors";

/** Ce qu'on répond, et pourquoi, pour un message et un article. */
function buildReply(entry: Entry, ctx: ReplyContext | null) {
  const detected = detectIntents(entry.text).map((d) => d.intent);
  const intents = entry.intents ?? detected;
  const offerCents = entry.offer != null ? (entry.offer.trim() ? parseEurosToCents(entry.offer) : null) : extractOffer(entry.text);
  let advice: OfferAdvice | null = null;
  let firstStep: number | null = null;
  const missing: string[] = [];
  const used: string[] = [];
  const parts: string[] = [];
  for (const intent of intents) {
    if (!ctx) break;
    if (intent === "prix") {
      if (!ctx.levels) {
        missing.push("pas de prix sur la fiche : la réponse sur le prix n’est pas écrite");
        continue;
      }
      if (offerCents != null && offerCents > 0) {
        advice = adviseOffer(offerCents, ctx.levels);
        parts.push(advice.message);
      } else {
        firstStep = counterLadder(ctx.levels).steps[0] ?? null;
        if (firstStep != null) parts.push(`Bonjour, je peux te le faire à ${formatEuroShort(firstStep)}, je t’envoie l’offre.`);
      }
      continue;
    }
    const reply = ctx.replies.find((r) => r.key === intent);
    if (reply?.text.trim()) {
      parts.push(reply.text);
      used.push(reply.key);
    }
  }
  const litige = intents.includes("litige");
  const base = applyTone(combineReplies(parts), litige ? { ...entry.tone, vous: false } : entry.tone);
  return { detected, intents, offerCents, advice, firstStep, missing, used, litige, base, text: entry.edited ?? base };
}

type Item = PickableItem & { online?: boolean; vintedId?: string | null };

/** Version de l'extension qui sait placer une réponse dans Vinted. */
const REPLY_EXTENSION = [1, 4, 0];
function extensionCanReply(): boolean | null {
  const v = typeof document !== "undefined" ? document.documentElement.dataset.pliExtension : undefined;
  if (!v) return null;
  const parts = v.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((parts[i] ?? 0) !== REPLY_EXTENSION[i]) return (parts[i] ?? 0) > REPLY_EXTENSION[i];
  return true;
}

export function QuickReply({
  items,
  fixed,
  load = prepareReplies,
}: {
  items?: Item[];
  fixed?: ReplyContext;
  /** Chargement des réponses d'un article (remplaçable pour les essais). */
  load?: (code: string) => Promise<ReplyContext | null>;
}) {
  const [entries, setEntries] = useState<Entry[]>(() => [newEntry(fixed?.code ?? null, "premier")]);
  const [currentId, setCurrentId] = useState(entries[0].id);
  const [contexts, setContexts] = useState<Record<string, ReplyContext | null | "loading">>(fixed ? { [fixed.code]: fixed } : {});
  const [copied, setCopied] = useState<"ok" | "ko" | null>(null);
  const [sent, setSent] = useState<"ok" | "old" | "none" | null>(null);
  const [extension, setExtension] = useState<boolean | null>(null);
  const [search, setSearch] = useState("");
  const loaded = useRef(false);
  const textRef = useRef<HTMLTextAreaElement>(null);

  // La file des messages reste là si on quitte la page (seulement sur la page Messages).
  useEffect(() => {
    if (fixed || loaded.current) return;
    loaded.current = true;
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE) ?? "null") as Entry[] | null;
      let list = Array.isArray(saved) && saved.length ? saved.map((e) => ({ ...newEntry(null, e.id), ...e })) : null;
      let current = list ? (list.find((e) => !e.done) ?? list[0]).id : null;
      // Ouvert depuis une conversation Vinted par le bouton Vendia de l'extension.
      const q = new URLSearchParams(window.location.search);
      if (q.get("depuis") === "vinted") {
        const fresh: Entry = {
          ...newEntry(),
          text: (q.get("message") ?? "").slice(0, 2000),
          hint: (q.get("article") ?? "").slice(0, 160) || undefined,
          vintedId: /^\d+$/.test(q.get("vinted") ?? "") ? q.get("vinted")! : undefined,
          conversation: /^\d+$/.test(q.get("conversation") ?? "") ? q.get("conversation")! : undefined,
        };
        list = [...(list ?? []).filter((e) => e.text.trim()), fresh];
        current = fresh.id;
        window.history.replaceState(null, "", window.location.pathname + "#repondre");
      }
      if (list && current) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture unique du stockage du navigateur au montage
        setEntries(list);
        setCurrentId(current);
      }
    } catch {
      // stockage illisible : on repart de zéro
    }
  }, [fixed]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- l'extension marque la page après son chargement
    setExtension(extensionCanReply());
    const t = setTimeout(() => setExtension(extensionCanReply()), 1500);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (fixed || !loaded.current) return;
    const keep = entries.filter((e) => e.text.trim());
    if (keep.length) localStorage.setItem(STORAGE, JSON.stringify(keep));
    else localStorage.removeItem(STORAGE);
  }, [entries, fixed]);

  const entry = entries.find((e) => e.id === currentId) ?? entries[0];
  const update = (patch: Partial<Entry>) => setEntries((all) => all.map((e) => (e.id === entry.id ? { ...e, ...patch } : e)));

  const guesses = useMemo(() => {
    if (!items) return [];
    const byVinted = entry.vintedId ? items.find((i) => i.vintedId === entry.vintedId) : null;
    if (byVinted) return [byVinted];
    const fromTitle = entry.hint ? guessItems(entry.hint, items) : [];
    if (fromTitle.length === 1) return fromTitle;
    return entry.text.trim() ? guessItems(`${entry.text}\n${entry.hint ?? ""}`, items) : fromTitle;
  }, [items, entry.text, entry.hint, entry.vintedId]);
  // Article reconnu dans le message (numéro, marque, mots du titre) : choisi tout seul tant qu'il n'a pas été choisi à la main.
  // Un numéro écrit dans le message l'emporte toujours.
  const named = items && entry.text.trim() ? itemNamedIn(entry.text, items) : null;
  const code = named?.code ?? (entry.codeByHand ? entry.code : ((guesses.length === 1 ? guesses[0].code : null) ?? entry.code));

  useEffect(() => {
    if (!code || contexts[code] !== undefined) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- marque le chargement avant l'appel au serveur
    setContexts((c) => ({ ...c, [code]: "loading" }));
    load(code)
      .then((ctx) => setContexts((c) => ({ ...c, [code]: ctx })))
      .catch(() => setContexts((c) => ({ ...c, [code]: null })));
  }, [code, contexts, load]);

  const ctxState = code ? contexts[code] : undefined;
  const ctx = ctxState && ctxState !== "loading" ? ctxState : null;
  const r = buildReply(entry, ctx);
  const item = items?.find((i) => i.code === code) ?? (fixed ? { code: fixed.code, title: fixed.title, brand: null, size: null } : null);
  const pending = entries.filter((e) => e.text.trim() && !e.done);

  const pickItem = (c: string | null) => {
    update({ code: c, codeByHand: true, edited: null });
    setSearch("");
  };
  const toggleIntent = (i: Intent) => {
    const now = r.intents.includes(i) ? r.intents.filter((x) => x !== i) : [...r.intents, i];
    update({ intents: now, edited: null });
  };
  const setTone = (k: keyof Tone) => update({ tone: { ...entry.tone, [k]: !entry.tone[k] }, edited: null });

  const copy = async () => {
    const ok = await copyText(r.text);
    setCopied(ok ? "ok" : "ko");
    setTimeout(() => setCopied(null), 2500);
    if (!ok) return;
    for (const k of r.used) void countReply(k, "use");
    if (!fixed) update({ done: true, code });
  };

  // Place la réponse dans la conversation Vinted, par l'extension. Vinted n'envoie rien : c'est lui qui appuie sur Envoyer.
  const putInVinted = async () => {
    const ack = await askExtension<{ type: string }>({ type: "reply", text: r.text, code: code ?? "", conversation: entry.conversation ?? "" }, ["reply-stored", "error"], 1500);
    if (!ack) {
      setSent(extension === false ? "old" : "none");
      return;
    }
    if (ack.type !== "reply-stored") {
      setSent("none");
      return;
    }
    setSent("ok");
    for (const k of r.used) void countReply(k, "use");
    if (!fixed) update({ done: true, code });
    // Ouvert depuis Vinted : on ferme cet onglet pour revenir à la conversation.
    if (entry.conversation) setTimeout(() => window.close(), 900);
  };

  const goNext = () => {
    const next = entries.find((e) => e.id !== entry.id && !e.done && e.text.trim());
    if (next) {
      setCurrentId(next.id);
    } else {
      const fresh = newEntry();
      setEntries((all) => [...all.filter((e) => e.text.trim()), fresh]);
      setCurrentId(fresh.id);
    }
    setCopied(null);
    setSent(null);
    setTimeout(() => textRef.current?.focus(), 0);
  };

  const pasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        const reuse = entry.done ? { hint: undefined, vintedId: undefined, conversation: undefined, code: null, codeByHand: false } : {};
        update({ text, intents: null, offer: null, edited: null, done: false, ...reuse });
      }
    } catch {
      textRef.current?.focus();
    }
  };

  const filtered = useMemo(() => {
    if (!items || !search.trim()) return [];
    const q = search.trim().toLowerCase();
    return items.filter((i) => `${i.code} ${i.title ?? ""} ${i.brand ?? ""}`.toLowerCase().includes(q)).slice(0, 8);
  }, [items, search]);

  const hasText = entry.text.trim().length > 0;

  return (
    <div className="flex flex-col gap-3">
      {!fixed && entries.filter((e) => e.text.trim()).length > 1 ? (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Messages à traiter">
          {entries
            .filter((e) => e.text.trim() || e.id === entry.id)
            .map((e, n) => (
              <button
                key={e.id}
                type="button"
                onClick={() => setCurrentId(e.id)}
                className={cn(
                  CHIP,
                  "max-w-[220px] truncate",
                  e.id === entry.id ? "border-pin bg-pin-soft text-pin-ink" : e.done ? "border-line bg-sunken text-subtle line-through" : "border-line-strong bg-surface text-muted hover:bg-sunken",
                )}
                title={e.text}
              >
                {n + 1}. {e.text.trim() ? e.text.trim().slice(0, 40) : "nouveau"}
              </button>
            ))}
          <button type="button" onClick={() => setEntries((all) => all.filter((e) => !e.done || e.id === entry.id))} className="ml-auto text-xs text-subtle underline">
            Retirer les messages traités
          </button>
        </div>
      ) : null}

      <label className="flex flex-col gap-1.5 text-[13px] font-[550]">
        <span className="flex items-center gap-2">
          Message reçu sur Vinted
          <button type="button" onClick={pasteFromClipboard} className="ml-auto rounded-md border border-line-strong bg-surface px-2.5 py-1 text-xs font-[550] text-ink hover:bg-sunken">
            Coller
          </button>
        </span>
        <textarea
          ref={textRef}
          value={entry.text}
          onChange={(e) => {
            // Un message déjà traité qu'on réécrit : c'est un nouveau message, plus celui de la conversation Vinted.
            const reuse = entry.done ? { hint: undefined, vintedId: undefined, conversation: undefined, code: null, codeByHand: false } : {};
            update({ text: e.target.value, intents: null, offer: null, edited: null, done: false, ...reuse });
            setSent(null);
          }}
          rows={3}
          placeholder="Collez ici le message de l’acheteur, ex. « Bonjour, tu me le fais à 15 € ? »"
          className={INPUT}
        />
      </label>

      {hasText && !fixed ? (
        <div className="flex flex-col gap-1.5 text-[13px]">
          <span className="font-[550]">Article</span>
          {item ? (
            <span className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-line bg-sunken px-2.5 py-1">
                <span className="font-mono text-xs text-subtle">{item.code}</span> {item.title ?? "Sans titre"}
              </span>
              <button type="button" onClick={() => pickItem(null)} className="text-xs text-subtle underline">
                changer
              </button>
            </span>
          ) : (
            <>
              {guesses.length > 1 ? (
                <span className="flex flex-wrap gap-1.5">
                  <span className="self-center text-xs text-subtle">C’est peut-être :</span>
                  {guesses.map((g) => (
                    <button key={g.code} type="button" onClick={() => pickItem(g.code)} className={cn(CHIP, "border-line-strong bg-surface text-muted hover:bg-sunken")}>
                      {g.code} · {g.title ?? "Sans titre"}
                    </button>
                  ))}
                </span>
              ) : null}
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Numéro, marque ou mot du titre (ex. A-0003, Levi’s, pull)"
                aria-label="Chercher l’article"
                className={INPUT}
              />
              {filtered.length ? (
                <ul className="m-0 flex list-none flex-col gap-1 p-0">
                  {filtered.map((i) => (
                    <li key={i.code}>
                      <button type="button" onClick={() => pickItem(i.code)} className="w-full rounded-md border border-line bg-surface px-2.5 py-1.5 text-left text-sm hover:bg-sunken">
                        <span className="font-mono text-xs text-subtle">{i.code}</span> {i.title ?? "Sans titre"}
                        {i.size ? <span className="text-subtle"> · {i.size}</span> : null}
                        {i.online === false ? <span className="text-xs text-subtle"> · pas en vente</span> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="text-xs text-subtle">Choisissez l’article dont parle l’acheteur : Vendia remplit la réponse avec ses prix, mesures, taille et état.</span>
              )}
            </>
          )}
        </div>
      ) : null}

      {hasText ? (
        <div className="flex flex-col gap-1.5 text-[13px]">
          <span className="font-[550]">
            {r.detected.length ? "L’acheteur parle de" : "Vendia n’a pas reconnu la question : choisissez-la"}
          </span>
          <span className="flex flex-wrap gap-1.5">
            {(Object.keys(INTENT_LABELS) as Intent[]).map((i) => {
              const on = r.intents.includes(i);
              if (!on && r.detected.length && !entry.intents) return null;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => toggleIntent(i)}
                  className={cn(CHIP, on ? "border-pin bg-pin-soft text-pin-ink" : "border-line-strong bg-surface text-muted hover:bg-sunken")}
                >
                  {on ? "✓ " : ""}
                  {INTENT_LABELS[i]}
                </button>
              );
            })}
            {r.detected.length && !entry.intents ? (
              <button type="button" onClick={() => update({ intents: r.intents })} className="text-xs text-subtle underline">
                autre chose ?
              </button>
            ) : null}
          </span>
        </div>
      ) : null}

      {hasText && r.intents.includes("prix") && ctx?.levels ? (
        <div className="flex flex-col gap-2 rounded-md border border-line bg-sunken p-3 text-[13px]">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-[550]">Montant proposé</span>
            <input
              inputMode="decimal"
              value={entry.offer ?? (r.offerCents != null ? String(r.offerCents / 100).replace(".", ",") : "")}
              onChange={(e) => update({ offer: e.target.value, edited: null })}
              placeholder="aucun"
              aria-label="Montant proposé par l’acheteur"
              className="h-8 w-24 rounded-md border border-line-strong bg-surface px-2 text-sm"
            />
            <span className="text-xs text-subtle">
              affiché {formatEuroShort(ctx.levels.listed)}
              {ctx.levels.purchase != null ? ` · acheté ${formatEuroShort(ctx.levels.purchase)}` : ""}
            </span>
          </span>
          {r.advice ? (
            <span className="flex flex-wrap items-center gap-2">
              <span className={cn("rounded-sm border px-2 py-0.5 text-sm font-[650]", ACTION_LABEL[r.advice.action].tone)}>
                {ACTION_LABEL[r.advice.action].label}
                {r.advice.counter != null ? ` à ${formatEuroShort(r.advice.counter)}` : null}
              </span>
              <span className="text-muted">{r.advice.reason}</span>
            </span>
          ) : r.firstStep != null ? (
            <span className="text-muted">
              Pas de montant dans le message : Vendia propose votre 1er palier, {formatEuroShort(r.firstStep)}. Faites l’offre dans Vinted.
            </span>
          ) : null}
        </div>
      ) : null}

      {hasText && !fixed && r.intents.includes("lot") ? (
        <p className="m-0 text-xs text-subtle">
          Pour chiffrer le lot (remise Vinted, jamais sous vos planchers) : <a href="#lot">Négocier un lot</a>, plus bas.
        </p>
      ) : null}

      {hasText && code && ctxState === "loading" ? <p className="m-0 text-xs text-subtle">Vendia prépare la réponse…</p> : null}
      {hasText && code && ctxState === null ? <p className="m-0 text-xs text-warn-ink">Article introuvable ou base pas joignable. Réessayez dans un instant.</p> : null}
      {r.missing.map((m) => (
        <p key={m} className="m-0 text-xs text-warn-ink">
          {m}
        </p>
      ))}

      {hasText && ctx && r.base ? (
        <div className="flex flex-col gap-2">
          <span className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-[550] text-subtle">Ton :</span>
            {!r.litige ? <ToneChip on={entry.tone.vous} onClick={() => setTone("vous")} label="Vouvoyer" /> : <span className="text-subtle">vouvoiement (litige)</span>}
            <ToneChip on={entry.tone.merci} onClick={() => setTone("merci")} label="Ajouter un merci" />
            <ToneChip on={entry.tone.sansBonjour} onClick={() => setTone("sansBonjour")} label="Sans « Bonjour »" />
            <ToneChip on={entry.tone.sansEmoji} onClick={() => setTone("sansEmoji")} label="Sans émoji" />
          </span>
          <textarea
            value={r.text}
            onChange={(e) => update({ edited: e.target.value })}
            rows={Math.min(10, Math.max(3, r.text.split("\n").length + 1))}
            aria-label="Réponse à copier"
            className={cn(INPUT, "bg-sunken")}
          />
          {entry.edited != null ? (
            <button type="button" onClick={() => update({ edited: null })} className="self-start text-xs text-subtle underline">
              Revenir à la réponse proposée
            </button>
          ) : null}
          <span className="flex flex-wrap items-center gap-2">
            {extension !== null ? (
              <Button type="button" variant="primary" onClick={putInVinted}>
                {sent === "ok" ? "Dans Vinted ✓" : "Mettre dans Vinted"}
              </Button>
            ) : null}
            <Button type="button" variant={extension !== null ? "secondary" : "primary"} onClick={copy}>
              {copied === "ok" ? "Copié ✓ collez-le dans Vinted" : "Copier la réponse"}
            </Button>
            {!fixed ? (
              <Button type="button" onClick={goNext}>
                {pending.filter((e) => e.id !== entry.id).length ? `Message suivant (${pending.filter((e) => e.id !== entry.id).length}) →` : "Nouveau message →"}
              </Button>
            ) : null}
            {copied === "ko" ? <span className="text-xs text-warn-ink">La copie n’a pas marché : sélectionnez le texte et copiez-le à la main.</span> : null}
          </span>
          {sent === "ok" ? (
            <p className="m-0 text-xs text-pin-ink">
              {entry.conversation ? "La réponse arrive dans la case de la conversation." : "Ouvrez la conversation sur Vinted : un cadre Vendia vous propose de mettre la réponse dans la case."} Relisez-la, puis appuyez vous-même sur Envoyer.
            </p>
          ) : sent === "old" ? (
            <p className="m-0 text-xs text-warn-ink">Votre extension Vendia est trop ancienne pour ça : installez la version 1.4.0 (page Extension), ou copiez la réponse.</p>
          ) : sent === "none" ? (
            <p className="m-0 text-xs text-warn-ink">L’extension n’a pas répondu. Rechargez la page, ou copiez la réponse.</p>
          ) : null}
        </div>
      ) : hasText && ctx && !r.intents.length ? (
        <p className="m-0 text-xs text-subtle">Choisissez de quoi parle l’acheteur ci-dessus, la réponse s’écrit toute seule.</p>
      ) : null}
    </div>
  );
}

function ToneChip({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className={cn(CHIP, on ? "border-pin bg-pin-soft text-pin-ink" : "border-line-strong bg-surface text-muted hover:bg-sunken")}>
      {on ? "✓ " : ""}
      {label}
    </button>
  );
}
