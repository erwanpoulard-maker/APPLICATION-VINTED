import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="m-0 text-[22px] font-[650]">Page introuvable</h1>
      <p className="m-0 text-sm text-subtle">Cet article ou cette page n’existe pas, ou a été supprimé.</p>
      <Link href="/" className="font-[550] text-pin">
        Retour au tableau de bord
      </Link>
    </main>
  );
}
