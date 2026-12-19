"use client";

import { useEffect, useRef, useState } from "react";
import { pushPublicKey, removePushSubscription, savePushSubscription, sendTestPush } from "./actions";

type State =
  | { kind: "checking" }
  | { kind: "ios-home" } // iPhone, dans Safari : il faut d'abord ajouter Vendia à l'écran d'accueil
  | { kind: "unsupported" }
  | { kind: "denied"; ios: boolean }
  | { kind: "off" }
  | { kind: "on"; endpoint: string };

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function deviceName(): string {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "iPad";
  if (/Android/.test(ua)) return "Android";
  if (/Windows/.test(ua)) return "PC Windows";
  if (/Macintosh/.test(ua)) return "Mac";
  return "Navigateur";
}

/** Clé publique (texte base64url) → octets attendus par le navigateur. */
function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (key.length % 4)) % 4);
  const raw = atob((key + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/**
 * Alertes sur cet appareil (Web Push) : sur iPhone, Vendia doit être ouvert depuis l'écran d'accueil (iOS 16.4 ou plus).
 * La demande d'autorisation part directement du toucher sur le bouton, comme Safari l'exige.
 */
export function PushSetup() {
  const [state, setState] = useState<State>({ kind: "checking" });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const key = useRef<string | null>(null);
  const reg = useRef<ServiceWorkerRegistration | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!supported()) return setState({ kind: isIos() && !isStandalone() ? "ios-home" : "unsupported" });
      if (Notification.permission === "denied") return setState({ kind: "denied", ios: isIos() });
      const r = await navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => null);
      if (!alive) return;
      if (!r) return setState({ kind: "unsupported" });
      reg.current = r;
      const sub = await r.pushManager.getSubscription().catch(() => null);
      if (!alive) return;
      if (sub && Notification.permission === "granted") {
        setState({ kind: "on", endpoint: sub.endpoint });
        // Au cas où la base l'aurait oublié (appareil désabonné puis réabonné) : on le redonne.
        savePushSubscription(sub.toJSON(), deviceName());
      } else setState({ kind: "off" });
      const k = await pushPublicKey();
      if (alive) key.current = k.key;
    })();
    return () => {
      alive = false;
    };
  }, []);

  const enable = async () => {
    setNote(null);
    // Rien n'est attendu avant cette ligne : Safari n'accepte la demande que dans le geste lui-même.
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      setState(permission === "denied" ? { kind: "denied", ios: isIos() } : { kind: "off" });
      return;
    }
    setBusy(true);
    try {
      const r = reg.current ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
      await navigator.serviceWorker.ready;
      const k = key.current ?? (await pushPublicKey()).key;
      if (!k) throw new Error("clé");
      const sub = (await r.pushManager.getSubscription()) ?? (await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(k) }));
      const saved = await savePushSubscription(sub.toJSON(), deviceName());
      if (saved.error) throw new Error(saved.error);
      setState({ kind: "on", endpoint: sub.endpoint });
      const test = await sendTestPush();
      setNote(test.sent ? "C’est prêt : une alerte d’essai vient de partir sur cet appareil." : "C’est prêt. (L’alerte d’essai n’est pas partie : touchez « Envoyer un essai ».)");
    } catch (e) {
      setNote(e instanceof Error && e.message !== "clé" ? e.message : "L’abonnement n’a pas abouti. Réessayez dans un instant.");
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    const r = await sendTestPush();
    setBusy(false);
    setNote(r.error ?? (r.sent ? `Alerte d’essai envoyée sur ${r.sent} appareil(s).` : "Aucun appareil abonné ne l’a reçue : désactivez puis réactivez les alertes ici."));
  };

  const disable = async () => {
    if (state.kind !== "on") return;
    setBusy(true);
    const sub = await reg.current?.pushManager.getSubscription().catch(() => null);
    await sub?.unsubscribe().catch(() => false);
    await removePushSubscription(state.endpoint);
    setBusy(false);
    setState({ kind: "off" });
    setNote("Alertes coupées sur cet appareil.");
  };

  return (
    <div className="flex flex-col gap-2 text-sm">
      {state.kind === "checking" ? <p className="m-0 text-subtle">Lecture…</p> : null}
      {state.kind === "ios-home" ? (
        <div className="flex flex-col gap-1">
          <p className="m-0">Sur iPhone, les alertes arrivent quand Vendia est sur l’écran d’accueil :</p>
          <ol className="m-0 pl-5">
            <li>dans Safari, touchez le bouton Partager (carré avec une flèche) ;</li>
            <li>choisissez « Sur l’écran d’accueil », puis « Ajouter » ;</li>
            <li>ouvrez Vendia depuis la nouvelle icône, revenez sur cette page et touchez « Recevoir les alertes ».</li>
          </ol>
        </div>
      ) : null}
      {state.kind === "unsupported" ? <p className="m-0">Ce navigateur ne reçoit pas les notifications. Sur iPhone : iOS 16.4 ou plus, et Vendia ouvert depuis l’écran d’accueil.</p> : null}
      {state.kind === "denied" ? (
        <p className="m-0">
          Les notifications sont refusées pour Vendia sur cet appareil.{" "}
          {state.ios ? "Réglages de l’iPhone → Notifications → Vendia → Autoriser les notifications, puis revenez ici." : "Cliquez sur le cadenas à gauche de l’adresse → Notifications → Autoriser, puis rechargez la page."}
        </p>
      ) : null}
      {state.kind === "off" ? (
        <>
          <p className="m-0">Recevez les alertes de stock sur cet appareil, même Vendia fermé.</p>
          <button type="button" disabled={busy} className="self-start rounded-full bg-pin px-3 py-1.5 font-semibold text-white disabled:opacity-60" onClick={enable}>
            {busy ? "Activation…" : "Recevoir les alertes ici"}
          </button>
        </>
      ) : null}
      {state.kind === "on" ? (
        <>
          <p className="m-0">✓ Les alertes de stock arrivent sur cet appareil.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} className="rounded-full border border-line-strong px-3 py-1.5 hover:bg-sunken disabled:opacity-60" onClick={test}>
              Envoyer un essai
            </button>
            <button type="button" disabled={busy} className="rounded-full px-3 py-1.5 text-subtle underline hover:text-ink" onClick={disable}>
              Couper sur cet appareil
            </button>
          </div>
        </>
      ) : null}
      {note ? <p className="m-0 text-xs text-subtle">{note}</p> : null}
      <p className="m-0 text-xs text-subtle">Sur le PC, l’extension affiche aussi les alertes (notification Windows et chiffre sur son icône). Le changement de prix reste dans cette page.</p>
    </div>
  );
}
