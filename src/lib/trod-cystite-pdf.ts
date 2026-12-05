// Remplissage des PDF du TROD cystite : le bon de prise en charge de
// l'antibiotique prescrit (page « cystite » du modèle) et la fiche TROD urinaire,
// recadrée sur sa partie gauche (identité, tampon, test et lot, prescription).
// Ce sont les deux documents à scanner pour la Sécurité sociale.
//
// Mêmes principes que trod-angine-pdf.ts : modèles dans assets/trod/, positions
// mesurées en points PDF depuis le haut à gauche, tampon posé en image.

import { StandardFonts } from 'pdf-lib'
import {
  ANTIBIOTIQUES_CYSTITE,
  SYMPTOMES,
  ageCystite,
  antibiotiqueDelivreCystite,
  bonDisponibleCystite,
  type DonneesTrodCystite,
  type IdSymptome,
} from '@/lib/trod-cystite'
import { dateFrancaise, nomComplet } from '@/lib/trod-commun'
import { remplirIdentiteBon, type DispositionBon } from '@/lib/trod-angine-pdf'
import {
  blanchir,
  cocher,
  ecrire,
  ecrireAjuste,
  fusionner,
  extrairePage,
  lireModele,
  poserTampon,
  type Point,
} from '@/lib/trod-pdf-commun'

// --- Bon de prise en charge (page cystite) -------------------------------------------------

const BON_CYSTITE: DispositionBon = {
  page: 1,
  tampon: { x: 74, y: 133, largeur: 160, hauteur: 54 },
  signature: { x: 324, y: 506.5, largeur: 246, hauteur: 62 },
  date: [472, 202.5],
  nom: [220, 253.5],
  age: [166, 279],
  cases: { fosfomycine: [130, 350.7], pivmecillinam: [130, 401.5] },
  doses: {},
}

export async function genererBonCystite(donnees: DonneesTrodCystite): Promise<Uint8Array> {
  const doc = await extrairePage('bon-prise-en-charge.pdf', BON_CYSTITE.page)
  const police = await doc.embedFont(StandardFonts.Helvetica)
  const [page] = doc.getPages()

  await remplirIdentiteBon(doc, BON_CYSTITE, police, donnees.pharmacien)

  const { patient } = donnees
  ecrire(page, police, dateFrancaise(patient.date), BON_CYSTITE.date[0], BON_CYSTITE.date[1])
  ecrire(page, police, nomComplet(patient.nom, patient.prenom), BON_CYSTITE.nom[0], BON_CYSTITE.nom[1])
  const age = ageCystite(donnees)
  ecrire(page, police, age === null ? '' : `${age} ans`, BON_CYSTITE.age[0], BON_CYSTITE.age[1])

  const id = antibiotiqueDelivreCystite(donnees)
  const caseAntibiotique = id ? BON_CYSTITE.cases[id] : undefined
  if (caseAntibiotique) cocher(page, caseAntibiotique)

  return doc.save()
}

// --- Fiche TROD urinaire (partie gauche) ------------------------------------------------------

// Le modèle est une diapositive 960 × 540 pt ; la partie gauche tient dans ce rectangle
// (x, y depuis le haut), recadré à la fin.
const FICHE_RECADRAGE = { x: 10, y: 8, largeur: 315, hauteur: 502 }
const FICHE_HAUTEUR_PAGE = 540

const FICHE_SYMPTOMES: Record<IdSymptome, Point> = {
  brulures: [250.7, 59],
  dysurie: [250.7, 76],
  pollakiurie: [250.7, 93.5],
  imperieuses: [250.7, 111],
}

export async function genererFiche(donnees: DonneesTrodCystite): Promise<Uint8Array> {
  const doc = await lireModele('fiche-trod-urinaire-cystite.pdf')
  const police = await doc.embedFont(StandardFonts.Helvetica)
  const [page] = doc.getPages()
  const { patient, test } = donnees
  const age = ageCystite(donnees)

  // Identité et symptômes.
  ecrireAjuste(page, police, nomComplet(patient.nom, patient.prenom), 114, 30.5, 200, 12, 8)
  ecrire(page, police, age === null ? '' : `${age} ans`, 57, 48, 12)
  for (const s of SYMPTOMES) if (donnees.symptomes[s.id]) cocher(page, FICHE_SYMPTOMES[s.id], 3.6, 1.4)
  if (patient.depuis) {
    blanchir(page, 76, 122, 142, 136)
    ecrire(page, police, dateFrancaise(patient.depuis), 77, 132.5, 12)
  }

  // Tampon de la pharmacie et nom du pharmacien.
  ecrireAjuste(page, police, donnees.pharmacien, 131, 175, 185, 11, 7)
  await poserTampon(doc, page, { x: 26, y: 181, largeur: 288, hauteur: 66 })

  // Test : date et heure, nom, lot, péremption.
  const heure = patient.heure ? ` à ${patient.heure.replace(':', ' h ')}` : ''
  ecrire(page, police, `${dateFrancaise(patient.date)}${heure}`, 204, 277.5, 11)
  ecrireAjuste(page, police, test.marque, 179, 321.5, 140, 11, 7)
  ecrire(page, police, test.lot, 107, 336, 11)
  ecrire(page, police, test.peremption, 130, 351, 11)

  // Prescription d'antibiotique.
  const id = antibiotiqueDelivreCystite(donnees)
  if (id) {
    const court = id === 'fosfomycine' ? 'Fosfomycine 3 g, dose unique' : 'Pivmécillinam 400 mg, 2 fois/j, 3 j'
    ecrireAjuste(page, police, `: ${court}`, 157, 412, 160, 9, 6)
  }

  // Recadrage sur la partie gauche (origine du PDF en bas à gauche).
  const { x, y, largeur, hauteur } = FICHE_RECADRAGE
  const bas = FICHE_HAUTEUR_PAGE - y - hauteur
  page.setMediaBox(x, bas, largeur, hauteur)
  page.setCropBox(x, bas, largeur, hauteur)
  return doc.save()
}

// --- Dossier à scanner ---------------------------------------------------------------------------

// Un seul PDF dans l'ordre du scan : le bon (si un antibiotique est prescrit),
// puis la fiche TROD urinaire.
export async function genererDossierCystite(donnees: DonneesTrodCystite): Promise<Uint8Array> {
  const sources: Uint8Array[] = []
  if (bonDisponibleCystite(donnees)) sources.push(await genererBonCystite(donnees))
  sources.push(await genererFiche(donnees))
  return fusionner(sources)
}
