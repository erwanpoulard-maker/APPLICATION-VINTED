import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-start justify-center gap-5 bg-jaune px-[6vw] text-ink">
      <h1 className="rv-x m-0 text-[clamp(56px,11vw,170px)] leading-[.84]!">Rien ici</h1>
      <p className="m-0 max-w-[30em] text-[20px]">Cet article ou cette page n’existe pas, ou a été supprimé.</p>
      <Link href="/" className="rv-btn rv-revers">
        Revenir à l’accueil
      </Link>
    </main>
  );
}
