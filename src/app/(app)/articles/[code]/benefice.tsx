"use client";

import { useState } from "react";
import Link from "next/link";
import { ChampMontant } from "@/components/revers/montant";
import { beneficeNet, type Vente } from "@/lib/domain/benefice";
import { formatEuroShort } from "@/lib/domain/pricing";
import { usePrix } from "./prix";

/** Article vendu : la soustraction complète, chaque montant se corrige sur place. */
export function Benefice({ itemId, vente }: { itemId: string; vente: Vente }) {
  const [v, setV] = useState(vente);
  const net = beneficeNet(v);
  return (
    <>
      <dl className="rv-soustraction">
        <div>
          <dt>Vendu</dt>
          <dd>
            <ChampMontant itemId={itemId} champ="vente" cents={v.saleCents} label="Prix de vente" onChange={(c) => setV((x) => ({ ...x, saleCents: c ?? 0 }))} />
          </dd>
        </div>
        <div data-manque={v.purchaseCents == null || undefined}>
          <dt>Prix d’achat</dt>
          <dd>
            <ChampMontant itemId={itemId} champ="achat" cents={v.purchaseCents} label="Prix d’achat" onChange={(c) => setV((x) => ({ ...x, purchaseCents: c }))} />
          </dd>
        </div>
        <div>
          <dt>
            Frais <small>emballage, mise en avant</small>
          </dt>
          <dd>
            <ChampMontant itemId={itemId} champ="frais" cents={v.feesCents ?? 0} label="Frais" onChange={(c) => setV((x) => ({ ...x, feesCents: c }))} />
          </dd>
        </div>
        <div>
          <dt>
            Envoi <small>seulement si vous l’avez payé</small>
          </dt>
          <dd>
            <ChampMontant itemId={itemId} champ="envoi" cents={v.shippingCents ?? 0} label="Envoi payé par vous" onChange={(c) => setV((x) => ({ ...x, shippingCents: c }))} />
          </dd>
        </div>
        <div className="rv-reste">
          <dt>{net != null && net < 0 ? "Vous perdez" : "Il vous reste"}</dt>
          <dd className="rv-num" aria-live="polite" data-perte={(net ?? 0) < 0 || undefined}>
            {net == null ? "?" : formatEuroShort(Math.abs(net))}
          </dd>
        </div>
      </dl>
      {net == null ? <p className="mt-3 text-sm text-subtle">Tapez le prix d’achat pour connaître votre bénéfice.</p> : null}
    </>
  );
}

/** Article pas encore vendu : ce qu'il resterait au prix du ruban, en direct. */
export function BeneficePrevu({ itemId, purchaseCents, feesCents }: { itemId: string; purchaseCents: number | null; feesCents: number }) {
  const { prix } = usePrix();
  const [achat, setAchat] = useState(purchaseCents);
  if (!prix) return null;
  const net = beneficeNet({ saleCents: prix, purchaseCents: achat, feesCents });
  return (
    <dl className="rv-soustraction">
      <div data-manque={achat == null || undefined}>
        <dt>Prix d’achat</dt>
        <dd>
          <ChampMontant itemId={itemId} champ="achat" cents={achat} label="Prix d’achat" onChange={setAchat} />
        </dd>
      </div>
      <div className="rv-reste">
        <dt>
          {net != null && net < 0 ? "Vendu à ce prix, vous perdez" : "Vendu à ce prix, il vous reste"}{" "}
          <small>
            après l’achat et {formatEuroShort(feesCents)} de frais (<Link href="/reglages#prix">changer</Link>)
          </small>
        </dt>
        <dd className="rv-num" data-perte={(net ?? 0) < 0 || undefined}>
          {net == null ? "?" : formatEuroShort(Math.abs(net))}
        </dd>
      </div>
    </dl>
  );
}
