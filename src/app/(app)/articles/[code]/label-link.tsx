import { createClient } from "@/lib/supabase/server";

/** Le bordereau gardé avec l'article : à rouvrir pour réimprimer ou en cas de litige. */
export async function LabelLink({ path, savedAt }: { path: string; savedAt: string | null }) {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data } = await supabase.storage.from("bordereaux").createSignedUrl(path, 600);
  if (!data?.signedUrl) return null;
  const when = savedAt ? new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" }).format(new Date(savedAt)) : null;
  return (
    <p className="m-0 text-sm">
      <a href={data.signedUrl} target="_blank" rel="noreferrer" className="font-[550] underline">
        📄 Ouvrir le bordereau
      </a>
      {when ? <span className="text-subtle"> · rangé le {when}</span> : null}
    </p>
  );
}
