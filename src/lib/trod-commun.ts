// Briques communes aux fiches TROD (angine, cystite) : lecture défensive d'un
// JSON inconnu, nombres saisis, test utilisé (marque, lot, péremption) et
// libellés partagés. Logique pure, sans React ni accès réseau.

export function objet(valeur: unknown): Record<string, unknown> {
  return valeur !== null && typeof valeur === 'object' && !Array.isArray(valeur)
    ? (valeur as Record<string, unknown>)
    : {}
}

export function texte(valeur: unknown, max: number): string {
  return typeof valeur === 'string' ? valeur.slice(0, max) : ''
}

export function choix<T extends string>(valeur: unknown, valides: readonly T[]): T | null {
  return typeof valeur === 'string' && (valides as readonly string[]).includes(valeur) ? (valeur as T) : null
}

// Nombre saisi à la française (virgule acceptée) ; null si vide ou illisible.
export function nombre(saisie: string): number | null {
  const brut = saisie.trim().replace(',', '.')
  if (brut === '') return null
  const n = Number(brut)
  return Number.isFinite(n) ? n : null
}

export const MAX_COURT = 120

// Date au format AAAA-MM-JJ, ou la valeur de repli.
export function dateIso(valeur: unknown, repli: string): string {
  const brut = texte(valeur, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(brut) ? brut : repli
}

// Heure au format HH:MM, ou chaîne vide.
export function heureValide(valeur: unknown): string {
  const brut = texte(valeur, 5)
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(brut) ? brut : ''
}

// --- Test utilisé -----------------------------------------------------------------------

// Test rapide d'orientation diagnostique utilisé : marque, numéro de lot et date
// de péremption, recopiés sur la fiche remise à la patiente.
export type TestUtilise = { marque: string; lot: string; peremption: string }

export const TEST_VIDE: TestUtilise = { marque: '', lot: '', peremption: '' }

export function normaliserTest(brut: unknown): TestUtilise {
  const source = objet(brut)
  return {
    marque: texte(source.marque, 80),
    lot: texte(source.lot, 40),
    // Saisie libre (« 06/2027 », « 2027-06-30 »…) : on la reporte telle quelle.
    peremption: texte(source.peremption, 20),
  }
}

// --- Affichage ----------------------------------------------------------------------------

export function dateFrancaise(iso: string): string {
  const [a, m, j] = iso.split('-')
  return a && m && j ? `${j}/${m}/${a}` : iso
}

// Nom et prénom sur une ligne : NOM Prénom.
export function nomComplet(nom: string, prenom: string): string {
  return `${nom.toUpperCase()} ${prenom}`.trim()
}

// Année de naissance déduite de l'âge et de la date du jour de la fiche
// (approximation à un an près).
export function anneeNaissance(age: number | null, dateFiche: string): string {
  const annee = Number(dateFiche.slice(0, 4))
  return age === null || !Number.isFinite(annee) ? '' : String(annee - age)
}
