/**
 * La découpe est rangée à côté de la photo d'origine, dans le même dossier privé :
 * pas de colonne en plus dans la base. Elle ne sert qu'à l'affichage dans Vendia ;
 * Vinted reçoit toujours les vraies photos.
 */
export function cheminDecoupe(displayPath: string): string {
  return `${displayPath.slice(0, displayPath.lastIndexOf("/"))}/detour.webp`;
}
