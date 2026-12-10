import { Suspense } from "react";
import Form from "next/form";
import Link from "next/link";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getLastItemNumber } from "@/lib/data/storage";
import { LABEL_FORMATS } from "@/lib/labels/formats";

export const metadata = { title: "Étiquettes" };

const INPUT =
  "h-[38px] w-[110px] rounded-md border border-line-strong bg-surface px-3 text-sm tabular-nums text-ink outline-none focus:border-pin focus:shadow-[0_0_0_3px_rgb(14_107_79/0.15)]";

export default function LabelsPage() {
  return (
    <>
      <PageHeader
        title="Étiquettes"
        description="Une étiquette par vêtement, à coller sur le sac ou le cintre : le numéro en gros, la marque, la taille et un QR code qui ouvre la fiche avec l’appareil photo du téléphone."
      />
      <Suspense fallback={<Skeleton className="h-60" />}>
        <Chooser />
      </Suspense>
    </>
  );
}

async function Chooser() {
  const last = (await getLastItemNumber()) ?? 0;
  const from = Math.max(1, last - 23);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardTitle>Imprimer une série de numéros</CardTitle>
        <p className="m-0 mb-3 text-sm text-subtle">
          Par exemple les vêtements de la dernière séance photo. {last ? `Votre dernier article est le n° ${last}.` : ""}
        </p>
        <Form action="/etiquettes/imprimer" className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-[550] text-muted">
            Du n°
            <input name="de" type="number" min={1} defaultValue={from} className={INPUT} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-[550] text-muted">
            au n°
            <input name="a" type="number" min={1} defaultValue={Math.max(last, 1)} className={INPUT} />
          </label>
          <Button type="submit" variant="primary">
            Voir les étiquettes
          </Button>
        </Form>
        <p className="m-0 mt-4 text-sm text-subtle">
          Pour choisir les articles un par un, cochez-les dans <Link href="/rangement?vue=stock">Rangement</Link> puis « Imprimer leurs étiquettes ».
        </p>
      </Card>

      <Card>
        <CardTitle>Quelles planches acheter ?</CardTitle>
        <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
          {LABEL_FORMATS.map((f) => (
            <li key={f.id}>
              <strong className="font-[550]">{f.name}</strong>
              <span className="text-subtle"> · {f.hint}</span>
            </li>
          ))}
        </ul>
        <p className="m-0 mt-3 text-sm text-subtle">
          Des étiquettes A4 autocollantes pour imprimante laser ou jet d’encre, en papeterie ou en grande surface. Si une planche est déjà entamée, vous pourrez dire à quelle case reprendre.
        </p>
        <div className="mt-3">
          <ButtonLink href="/rangement">Aller au rangement</ButtonLink>
        </div>
      </Card>
    </div>
  );
}
