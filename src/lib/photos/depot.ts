/** Une photo de la séance qu'on glisse d'un vêtement à l'autre, par son empreinte. */
export const PHOTO_GLISSEE = "text/x-photo-id";

/**
 * Fichiers lâchés sur la page. Un dossier (celui de LocalSend, par exemple) n'arrive pas
 * comme une liste de photos : il faut l'ouvrir, sous-dossiers compris.
 */
export async function fichiersDeposes(dt: DataTransfer): Promise<File[]> {
  // À lire tout de suite : la liste est vidée dès que l'évènement est terminé.
  const entrees = Array.from(dt.items ?? []).flatMap((i) => (i.kind === "file" ? (i.webkitGetAsEntry?.() ?? []) : []));
  const directs = Array.from(dt.files);
  if (!entrees.some((e) => e.isDirectory)) return directs;
  return (await Promise.all(entrees.map(lire))).flat();
}

async function lire(entree: FileSystemEntry): Promise<File[]> {
  if (entree.isFile) return new Promise((ok) => (entree as FileSystemFileEntry).file((f) => ok([f]), () => ok([])));
  const lecteur = (entree as FileSystemDirectoryEntry).createReader();
  const contenu: FileSystemEntry[] = [];
  // Le navigateur rend un dossier par paquets de 100 au plus, jusqu'à un paquet vide.
  for (;;) {
    const paquet = await new Promise<FileSystemEntry[]>((ok) => lecteur.readEntries(ok, () => ok([])));
    if (!paquet.length) break;
    contenu.push(...paquet);
  }
  return (await Promise.all(contenu.map(lire))).flat();
}
