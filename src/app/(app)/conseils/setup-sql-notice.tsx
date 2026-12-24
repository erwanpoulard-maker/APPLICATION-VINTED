/** Affiché tant que la table des fiches n'existe pas dans Supabase. */
export function SetupSqlNotice() {
  return (
    <div className="border border-warn-line bg-warn-soft px-4 py-3 text-sm text-ink">
      <strong className="font-bold">Lecture seule pour l’instant.</strong> Les fiches s’affichent, mais pour pouvoir les modifier et en
      ajouter, il faut lancer une seule fois le script <code>ajout-fiches-conseils.sql</code> dans Supabase (SQL Editor).
    </div>
  );
}
