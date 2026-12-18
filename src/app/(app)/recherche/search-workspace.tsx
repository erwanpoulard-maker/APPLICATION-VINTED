"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { askExtension } from "@/lib/extension/bridge";
import { saveVintedSnapshots, type VintedSnapshot } from "./actions";

type Busy = null | { label: string; detail?: string };

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !json || json.error) throw new Error(json?.error ?? (res.status === 504 ? "La recherche a pris trop de temps, relancez-la." : "Le serveur ne répond pas."));
  return json;
}

/** Capture d'écran réduite (1600 px au plus) en JPEG, pour l'envoyer vite même depuis le téléphone. */
async function shrink(file: File): Promise<{ mediaType: "image/jpeg"; base64: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return { mediaType: "image/jpeg", base64: canvas.toDataURL("image/jpeg", 0.85).split(",")[1] };
}

type TemuProduct = { title: string; price: string; url: string; image: string; sales: string };

export function SearchWorkspace({ pending }: { pending: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState<Busy>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [theme, setTheme] = useState("");
  const [budget, setBudget] = useState("");
  const [count, setCount] = useState("20");
  const [paste, setPaste] = useState("");
  const [ext, setExt] = useState<{ temu: number; prices: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Ce que l'extension a gardé sur Temu et sur Vinted (sur ordinateur seulement).
  useEffect(() => {
    let alive = true;
    const check = async () => {
      const [t, p] = await Promise.all([
        askExtension<{ type: string; products?: TemuProduct[] }>({ type: "temu-get" }, ["temu"], 1200),
        askExtension<{ type: string; snapshots?: VintedSnapshot[] }>({ type: "prices-get" }, ["prices"], 1200),
      ]);
      if (alive) setExt(t || p ? { temu: t?.products?.length ?? 0, prices: p?.snapshots?.length ?? 0 } : null);
    };
    check();
    const onVisible = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const guard = async (label: string, fn: () => Promise<string>) => {
    setBusy({ label });
    setMessage(null);
    try {
      setMessage({ ok: true, text: await fn() });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : "Erreur inattendue." });
    } finally {
      setBusy(null);
      router.refresh();
    }
  };

  /** Analyse tout ce qui attend, paquet par paquet, en montrant l'avancement. */
  const analyzeAll = async (): Promise<number> => {
    let total = 0;
    for (let round = 0; round < 40; round++) {
      setBusy({ label: "L’estimateur Vinted étudie les produits…", detail: total ? `${total} analysés` : "environ 1 minute par paquet de 12" });
      const r = await postJson<{ done: number; remaining: number }>("/api/recherche/analyser", {});
      total += r.done;
      router.refresh();
      if (!r.done || !r.remaining) break;
    }
    return total;
  };

  const runTrends = () =>
    guard("Le chasseur de tendances cherche sur le web…", async () => {
      setBusy({ label: "Le chasseur de tendances cherche sur le web…", detail: "Temu, TikTok, Vinted : compter 1 à 3 minutes" });
      const r = await postJson<{ added: number }>("/api/recherche/tendances", { theme, budget: Number(budget.replace(",", ".")) || undefined, count: Number(count) });
      return `${r.added} produits ajoutés et chiffrés.`;
    });

  const runScreens = (files: FileList | null) => {
    if (!files?.length) return;
    const list = Array.from(files).slice(0, 30);
    guard("Lecture des captures…", async () => {
      let added = 0;
      for (let i = 0; i < list.length; i += 6) {
        setBusy({ label: "Le lecteur de captures lit vos images…", detail: `${Math.min(i + 6, list.length)} / ${list.length}` });
        const images = await Promise.all(list.slice(i, i + 6).map(shrink));
        added += (await postJson<{ added: number }>("/api/recherche/captures", { images })).added;
      }
      if (fileRef.current) fileRef.current.value = "";
      const analyzed = added ? await analyzeAll() : 0;
      return added ? `${added} produits lus sur vos captures, ${analyzed} analysés.` : "Aucun produit lisible sur ces captures.";
    });
  };

  const runPaste = () =>
    guard("Ajout…", async () => {
      const products = paste
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          const url = line.match(/https?:\/\/\S+/)?.[0] ?? null;
          const rest = line.replace(url ?? "", "").trim();
          const price = rest.match(/(\d+(?:[.,]\d{1,2})?)\s*€|€\s*(\d+(?:[.,]\d{1,2})?)/);
          const title = rest.replace(price?.[0] ?? "", "").replace(/[;|–—-]\s*$/, "").trim() || (url ? decodeURIComponent(url.split("/").pop() ?? "").replace(/-g-\d+\.html.*$/, "").replace(/-/g, " ") : "");
          return { title, price: price ? (price[1] ?? price[2]) : null, url };
        })
        .filter((p) => p.title);
      if (!products.length) throw new Error("Une ligne par produit : « nom ; prix » ou un lien Temu.");
      const r = await postJson<{ added: number }>("/api/recherche/produits", { products, source: "saisie" });
      setPaste("");
      const analyzed = r.added ? await analyzeAll() : 0;
      return `${r.added} produits ajoutés, ${analyzed} analysés.`;
    });

  const runExtension = () =>
    guard("Récupération depuis l’extension…", async () => {
      const notes: string[] = [];
      const t = await askExtension<{ type: string; products?: TemuProduct[] }>({ type: "temu-get" }, ["temu"], 2000);
      if (t?.products?.length) {
        const r = await postJson<{ added: number; skipped: number }>("/api/recherche/produits", { products: t.products, source: "temu" });
        await askExtension({ type: "temu-done" }, ["temu-done"], 2000);
        notes.push(`${r.added} produits Temu ajoutés${r.skipped ? ` (${r.skipped} déjà connus)` : ""}`);
        if (r.added) notes.push(`${await analyzeAll()} analysés`);
      }
      const p = await askExtension<{ type: string; snapshots?: VintedSnapshot[] }>({ type: "prices-get" }, ["prices"], 2000);
      if (p?.snapshots?.length) {
        const r = await saveVintedSnapshots(p.snapshots);
        if (r.error) throw new Error(r.error);
        await askExtension({ type: "prices-done" }, ["prices-done"], 2000);
        notes.push(`prix Vinted rangés sur ${r.updated} produit(s)`);
      }
      setExt({ temu: 0, prices: 0 });
      return notes.length ? `${notes.join(", ")}.` : "L’extension n’a rien de nouveau.";
    });

  const disabled = busy != null;
  const extCount = (ext?.temu ?? 0) + (ext?.prices ?? 0);

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Card>
        <CardTitle aside="recherche web, 1 à 3 minutes">1. Chercher les tendances</CardTitle>
        <div className="flex flex-col gap-2 text-sm">
          <input
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
            placeholder="Thème (facultatif) : déco chambre, cuisine, sport, enfant…"
            className="h-10 rounded-md border border-line-strong px-3"
          />
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5">
              <span className="text-xs text-subtle">Prix Temu max</span>
              <input value={budget} onChange={(e) => setBudget(e.target.value)} inputMode="decimal" placeholder="€" className="h-10 w-20 rounded-md border border-line-strong px-2" />
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-xs text-subtle">Nombre</span>
              <select value={count} onChange={(e) => setCount(e.target.value)} className="h-10 rounded-md border border-line-strong px-2">
                <option value="10">10</option>
                <option value="20">20</option>
                <option value="30">30</option>
              </select>
            </label>
            <Button variant="primary" onClick={runTrends} disabled={disabled} className="ml-auto">
              Chercher les tendances
            </Button>
          </div>
          <p className="m-0 text-xs text-subtle">Vendia cherche ce qui se vend en ce moment, écarte les marques copiées et chiffre la revente sur Vinted.</p>
        </div>
      </Card>

      <Card>
        <CardTitle aside="ce que vous voyez sur Temu">2. Ajouter vos produits Temu</CardTitle>
        <div className="flex flex-col gap-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => fileRef.current?.click()} disabled={disabled}>
              Captures d’écran
            </Button>
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => runScreens(e.target.files)} />
            {ext ? (
              <Button onClick={runExtension} disabled={disabled}>
                Depuis l’extension{extCount ? ` (${extCount})` : ""}
              </Button>
            ) : null}
            {pending ? (
              <Button onClick={() => guard("Analyse…", async () => `${await analyzeAll()} produits analysés.`)} disabled={disabled}>
                Analyser les {pending} en attente
              </Button>
            ) : null}
          </div>
          <textarea
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            rows={2}
            placeholder={"Ou collez, une ligne par produit :\nLampe de chevet tactile ; 6,49 €   (ou un lien Temu)"}
            className="rounded-md border border-line-strong px-3 py-2"
          />
          {paste.trim() ? (
            <Button onClick={runPaste} disabled={disabled} className="self-end">
              Ajouter et analyser
            </Button>
          ) : null}
          <p className="m-0 text-xs text-subtle">
            Sur téléphone : faites des captures de l’appli Temu (résultats de recherche, meilleures ventes) et envoyez-les ici. Sur ordinateur : l’extension Vendia ajoute un bouton sur Temu et sur Vinted.
          </p>
        </div>
      </Card>

      {busy || message ? (
        <div className="lg:col-span-2" role="status" aria-live="polite">
          {busy ? (
            <p className="m-0 flex items-center gap-2 rounded-md bg-sunken px-3 py-2 text-sm">
              <span className="inline-block size-3 animate-spin rounded-full border-2 border-pin border-t-transparent" />
              <strong>{busy.label}</strong>
              {busy.detail ? <span className="text-subtle">{busy.detail}</span> : null}
            </p>
          ) : message ? (
            <p className={`m-0 rounded-md px-3 py-2 text-sm ${message.ok ? "bg-[#e3f4e8] text-[#1d6b37]" : "bg-[#fdeceb] text-[#a1281b]"}`}>{message.text}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
