import { Suspense } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { listItemsForLabels } from "@/lib/data/storage";
import { qrPath } from "@/lib/labels/qr";
import { LabelSheets, type PrintLabel } from "./label-sheets";

export const metadata = { title: "Imprimer les étiquettes" };

export default function PrintLabelsPage({ searchParams }: PageProps<"/etiquettes/imprimer">) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-subtle">Préparation des étiquettes…</p>}>
      <Labels searchParams={searchParams} />
    </Suspense>
  );
}

async function Labels({ searchParams }: { searchParams: PageProps<"/etiquettes/imprimer">["searchParams"] }) {
  const params = await searchParams;
  const str = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const codes = str("codes")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);
  const from = Number.parseInt(str("de"), 10);
  const to = Number.parseInt(str("a"), 10);
  const items = await listItemsForLabels(
    codes.length ? { codes } : Number.isFinite(from) && Number.isFinite(to) ? { from, to } : {},
  );

  // Le QR code ouvre la fiche de l'article : même adresse que le site affiché.
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "application-vinted.vercel.app";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const origin = `${proto}://${host}`;

  const labels: PrintLabel[] = (items ?? []).map((it) => ({
    code: it.code,
    brand: it.brand,
    size: it.size,
    title: it.title,
    qr: qrPath(`${origin}/articles/${encodeURIComponent(it.code)}`),
  }));

  if (labels.length === 0) {
    return (
      <div className="mx-auto flex max-w-lg flex-col gap-3 p-10 text-center">
        <h1 className="m-0 text-xl font-[650]">Aucun article à étiqueter</h1>
        <p className="m-0 text-sm text-subtle">Choisissez une série de numéros ou cochez des articles dans le rangement.</p>
        <p className="m-0 text-sm">
          <Link href="/etiquettes">← Retour aux étiquettes</Link>
        </p>
      </div>
    );
  }
  return <LabelSheets labels={labels} />;
}
