"use client";

import { plural } from "@/lib/text/plural";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { MAX_VINTED_PHOTOS, VINTED_SELL_URL, type ExtensionListing } from "@/lib/extension/listing";

type Step =
  | { kind: "idle" }
  | { kind: "working"; text: string }
  | { kind: "ready"; photos: number }
  | { kind: "missing" }
  | { kind: "error"; text: string };

/** Les photos sont en WebP dans Pli : on les convertit en JPEG, le format que tous les sites acceptent. */
async function toJpegDataUrl(url: string): Promise<string> {
  const blob = await fetch(url).then((r) => {
    if (!r.ok) throw new Error("photo introuvable");
    return r.blob();
  });
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("conversion impossible");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.92);
}

/** Attend une réponse de l'extension (pont « pli-bridge.js »). */
function askExtension<T extends { type: string }>(message: object, expect: string[], timeoutMs: number): Promise<T | null> {
  return new Promise((resolve) => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.data?.source !== "pli-extension" || !expect.includes(event.data.type)) return;
      cleanup();
      resolve(event.data as T);
    };
    const timer = setTimeout(() => {
      cleanup();
      resolve(null);
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
    };
    window.addEventListener("message", onMessage);
    window.postMessage({ source: "pli-app", ...message }, window.location.origin);
  });
}

/** Bouton « Envoyer vers Vinted » : prépare l'annonce pour l'extension, qui remplit la page Vinted. */
export function SendToVinted({ listing, photoUrls }: { listing: ExtensionListing; photoUrls: string[] }) {
  const [installed, setInstalled] = useState<boolean | null>(null);
  const [step, setStep] = useState<Step>({ kind: "idle" });

  useEffect(() => {
    askExtension({ type: "ping" }, ["pong"], 1200).then((r) => setInstalled(r !== null));
  }, []);

  async function send() {
    try {
      const urls = photoUrls.slice(0, MAX_VINTED_PHOTOS);
      const photos: string[] = [];
      for (const [i, url] of urls.entries()) {
        setStep({ kind: "working", text: `Préparation des photos ${i + 1}/${urls.length}…` });
        photos.push(await toJpegDataUrl(url));
      }
      setStep({ kind: "working", text: "Envoi à l’extension…" });
      const answer = await askExtension<{ type: string; message?: string }>({ type: "listing", listing: { ...listing, photos } }, ["stored", "error"], 4000);
      if (!answer) {
        setInstalled(false);
        setStep({ kind: "missing" });
      } else if (answer.type === "error") {
        setStep({ kind: "error", text: answer.message ?? "l’extension a refusé l’annonce" });
      } else {
        setInstalled(true);
        setStep({ kind: "ready", photos: photos.length });
      }
    } catch (e) {
      setStep({ kind: "error", text: e instanceof Error ? e.message : "erreur inconnue" });
    }
  }

  const working = step.kind === "working";

  return (
    <div className="flex flex-col gap-2 rounded-md border border-line bg-sunken px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="primary" onClick={send} disabled={working || installed === false}>
          {working ? step.text : "Envoyer vers Vinted"}
        </Button>
        <span className="text-xs text-subtle">
          {installed === false ? (
            <>
              L’extension Pli n’est pas installée sur ce navigateur. <Link href="/extension">L’installer (5 minutes)</Link>
            </>
          ) : (
            <>Photos, titre, description et prix se rempliront tout seuls sur la page Vinted. Vous relisez et publiez vous-même.</>
          )}
        </span>
      </div>
      {step.kind === "ready" ? (
        <p className="m-0 text-sm">
          C’est prêt ({plural(step.photos, "photo(s)")}).{" "}
          <a href={VINTED_SELL_URL} target="_blank" rel="noreferrer" className="font-[600]">
            Ouvrir la page Vendre de Vinted
          </a>{" "}
          puis cliquez sur « Remplir l’annonce » dans le cadre Pli en bas à droite.
        </p>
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
