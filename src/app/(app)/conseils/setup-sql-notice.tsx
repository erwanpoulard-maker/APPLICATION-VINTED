/** Affiché tant que la table des fiches n'existe pas dans Supabase. */
export function SetupSqlNotice() {
  return (
    <div className="rounded-lg border border-[#f0d9a8] bg-[#fdf7ea] px-4 py-3 text-sm text-ink">
      <strong className="font-[650]">Lecture seule pour l’instant.</strong> Les fiches s’affichent, mais pour pouvoir les modifier et en
      ajouter, il faut lancer une seule fois le script <code>ajout-fiches-conseils.sql</code> dans Supabase (SQL Editor).
    </div>
  );
}
