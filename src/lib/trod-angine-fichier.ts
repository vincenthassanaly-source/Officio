// Nom de fichier PDF sûr (ASCII, sans espace) : préfixe, nom du patient, date.
// Commun aux fiches TROD (angine, cystite) : seul le bloc `patient` compte.
export function nomFichierPdf(
  prefixe: string,
  donnees: { patient: { nom: string; prenom: string; date: string } }
): string {
  const nom = `${donnees.patient.nom}-${donnees.patient.prenom}`
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return [prefixe, nom, donnees.patient.date].filter(Boolean).join('-') + '.pdf'
}
