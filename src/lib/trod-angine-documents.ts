// Documents de référence du module TROD (angine et cystite) : catalogue des PDF
// fournis avec l'application, et règles communes aux envois de l'équipe.

export type DocumentOfficiel = {
  // Chemin du fichier à partir du dossier assets/
  fichier: string
  // Nom affiché dans la section Documents
  nom: string
}

// Ordre d'affichage à l'ajout.
export const DOCUMENTS_OFFICIELS: DocumentOfficiel[] = [
  {
    fichier: 'trod/bon-prise-en-charge.pdf',
    nom: 'Bon de prise en charge des antibiotiques (angine enfant, cystite, angine adulte)',
  },
  { fichier: 'trod-angine/documents/protocole-trod-angine-pharmacie.pdf', nom: 'Protocole TROD angine – Pharmacie' },
  { fichier: 'trod-angine/documents/score-de-mac-isaac-angine.pdf', nom: 'Score de Mac Isaac – Angine' },
  { fichier: 'trod-angine/documents/conseils-medicaux-angine.pdf', nom: 'Conseils médicaux angine' },
  { fichier: 'trod-angine/documents/formation-trod-angine-support.pdf', nom: 'Formation TROD angine – Support' },
  {
    fichier: 'trod-angine/documents/attestation-test-trod-angine.pdf',
    nom: 'Attestation test TROD angine (ordonnance conditionnelle)',
  },
  {
    fichier: 'trod-angine/documents/has-fiche-memo-angine-antibiotherapie-adulte.pdf',
    nom: 'Fiche mémo HAS – Angine et antibiothérapie chez l’adulte',
  },
  {
    fichier: 'trod-angine/documents/protocole-prise-en-charge-cystite.pdf',
    nom: 'Protocole prise en charge cystite – Pharmacie',
  },
  {
    fichier: 'trod-angine/documents/prise-en-charge-cystites-et-antibiotiques.pdf',
    nom: 'Prise en charge des cystites et antibiotiques',
  },
  { fichier: 'trod-angine/documents/check-list-trod-urinaire-cystite.pdf', nom: 'Check-list TROD urinaire cystite' },
  { fichier: 'trod-angine/documents/fiche-trod-urinaire-cystite.pdf', nom: 'Fiche TROD urinaire cystite' },
]

export const TYPE_PDF = 'application/pdf'

// Limite des envois depuis l'app : alignée sur bodySizeLimit des Server Actions
// (next.config.ts, 4 Mo). Le bucket accepte jusqu'à 10 Mo.
export const TAILLE_MAX_OCTETS = 4 * 1024 * 1024

export const LONGUEUR_MAX_NOM = 150

// Nom proposé par défaut pour un fichier : sans extension .pdf, tronqué.
export function nomDepuisFichier(nomFichier: string): string {
  return nomFichier.replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').trim().slice(0, LONGUEUR_MAX_NOM)
}

// Segment de chemin Storage sûr (ASCII, sans espace ni séparateur).
export function nomStockageSur(nom: string): string {
  const base = nom
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\.pdf$/i, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return `${base || 'document'}.pdf`
}

export function formaterTaille(octets: number | null): string {
  if (!octets) return ''
  if (octets < 1024) return `${octets} o`
  if (octets < 1024 * 1024) return `${Math.round(octets / 1024)} Ko`
  return `${(octets / (1024 * 1024)).toFixed(1)} Mo`
}
