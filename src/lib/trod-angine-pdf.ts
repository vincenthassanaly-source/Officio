// Remplissage des PDF du TROD angine : l'attestation patient (fiche avec le score
// de Mac Isaac) et le bon de prise en charge des antibiotiques délivrés sans
// ordonnance (angine de l'enfant ou de l'adulte). Ce sont les deux documents à
// scanner pour la Sécurité sociale.
//
// Les modèles (assets/trod/) servent de fond ; les positions sont mesurées sur
// ces modèles, en points PDF, origine en haut à gauche (voir trod-pdf-commun.ts).
// Le tampon de l'officine est posé en image ; seule la signature du bon reste à
// apposer à la main.

import { StandardFonts, type PDFDocument, type PDFFont } from 'pdf-lib'
import {
  ageEnAnnees,
  antibiotiqueDelivre,
  ANTIBIOTIQUES,
  bonDisponible,
  doseEnTexte,
  indicationMacIsaac,
  pointAgeMacIsaac,
  pointsCriteresMacIsaac,
  poidsEnKg,
  scoreMacIsaac,
  typeBonEffectif,
  type DonneesTrodAngine,
} from '@/lib/trod-angine'
import { anneeNaissance, dateFrancaise, nomComplet } from '@/lib/trod-commun'
import {
  blanchir,
  cocher,
  decouper,
  ecrire,
  ecrireAjuste,
  fusionner,
  extrairePage,
  lireModele,
  poserTampon,
  type Point,
} from '@/lib/trod-pdf-commun'

// --- Bon de prise en charge ----------------------------------------------------------------

// Une page du modèle « bon-prise-en-charge.pdf » par cas : 0 enfant, 1 cystite, 2 adulte.
export type DispositionBon = {
  page: number
  // Cadre du tampon (sous les consignes d'identification de la structure).
  tampon: { x: number; y: number; largeur: number; hauteur: number }
  // Cadre « Signature du pharmacien » : le tampon y est posé, signé à la main par-dessus.
  signature: { x: number; y: number; largeur: number; hauteur: number }
  date: Point
  nom: Point
  age: Point
  cases: Partial<Record<string, Point>>
  // Où écrire la dose calculée, sous la ligne de l'antibiotique (bon enfant).
  doses: Partial<Record<string, Point>>
}

const X_CASE = 130
const X_DOSE = 143

export const BON_ENFANT: DispositionBon = {
  page: 0,
  tampon: { x: 74, y: 150, largeur: 160, hauteur: 54 },
  signature: { x: 324, y: 722.6, largeur: 246, hauteur: 62 },
  date: [472, 219.5],
  nom: [220, 270.5],
  age: [166, 296],
  cases: {
    amoxicilline: [X_CASE, 342.3],
    cefpodoxime: [X_CASE, 449.6],
    azithromycine: [X_CASE, 541.3],
    clarithromycine: [X_CASE, 592.2],
    josamycine: [X_CASE, 643.1],
  },
  doses: {
    amoxicilline: [X_DOSE, 375],
    cefpodoxime: [X_DOSE, 483],
    azithromycine: [X_DOSE, 558],
    clarithromycine: [X_DOSE, 609],
    josamycine: [X_DOSE, 661],
  },
}

export const BON_ADULTE: DispositionBon = {
  page: 2,
  tampon: { x: 74, y: 152, largeur: 160, hauteur: 46 },
  signature: { x: 324, y: 733.5, largeur: 246, hauteur: 62 },
  date: [472, 210.5],
  nom: [220, 261.5],
  age: [166, 287],
  cases: {
    amoxicilline: [X_CASE, 333.3],
    cefuroxime: [X_CASE, 425.1],
    cefpodoxime: [X_CASE, 476],
    azithromycine: [X_CASE, 552.3],
    clarithromycine: [X_CASE, 603.2],
    josamycine: [X_CASE, 654.1],
  },
  doses: {},
}

// Pose le tampon (en haut et dans la zone de signature) et, à sa droite, le nom du pharmacien (la signature reste à la main).
export async function remplirIdentiteBon(
  doc: PDFDocument,
  disposition: DispositionBon,
  police: PDFFont,
  pharmacien: string
) {
  const [page] = doc.getPages()
  const { largeur } = await poserTampon(doc, page, disposition.tampon)
  await poserTampon(doc, page, disposition.signature)
  if (pharmacien) {
    const x = disposition.tampon.x + largeur + 14
    ecrire(page, police, 'Pharmacien :', x, disposition.tampon.y + 20, 8.5)
    ecrireAjuste(page, police, pharmacien, x, disposition.tampon.y + 33, 430 - x, 10, 6)
  }
}

export async function genererBon(donnees: DonneesTrodAngine): Promise<Uint8Array> {
  const bon = typeBonEffectif(donnees)
  const disposition = bon === 'enfant' ? BON_ENFANT : BON_ADULTE
  const doc = await extrairePage('bon-prise-en-charge.pdf', disposition.page)
  const police = await doc.embedFont(StandardFonts.Helvetica)
  const italique = await doc.embedFont(StandardFonts.HelveticaOblique)
  const [page] = doc.getPages()

  await remplirIdentiteBon(doc, disposition, police, donnees.pharmacien)

  const { patient } = donnees
  ecrire(page, police, dateFrancaise(patient.date), disposition.date[0], disposition.date[1])
  ecrire(page, police, nomComplet(patient.nom, patient.prenom), disposition.nom[0], disposition.nom[1])

  const age = ageEnAnnees(donnees)
  const poids = poidsEnKg(donnees)
  const ageTexte = age === null ? '' : `${age} ans`
  const ageEtPoids = bon === 'enfant' && poids !== null ? `${ageTexte} - ${String(poids).replace('.', ',')} kg` : ageTexte
  ecrire(page, police, ageEtPoids, disposition.age[0], disposition.age[1])

  const id = antibiotiqueDelivre(donnees)
  if (id) {
    const caseAntibiotique = disposition.cases[id]
    if (caseAntibiotique) cocher(page, caseAntibiotique)
    const emplacementDose = disposition.doses[id]
    const dose = doseEnTexte(donnees, id)
    if (emplacementDose && dose) ecrire(page, italique, dose, emplacementDose[0], emplacementDose[1], 8)
  }

  return doc.save()
}

// --- Attestation patient -----------------------------------------------------------------------

const AT_CADRE_TAMPON = { x: 40, y: 119, largeur: 215, hauteur: 56 }

// Cases de l'organigramme.
const AT_ENFANT: Point = [103.5, 340]
const AT_ADULTE: Point = [103.5, 472]
const AT_SCORE_SUP: Point = [246.5, 442.5]
const AT_SCORE_INF: Point = [246.5, 496]
const AT_NEGATIF: Point = [329, 343]
const AT_POSITIF: Point = [329, 421.5]
const AT_SANS_ANTIBIOTIQUE: Point = [415, 327.5]
const AT_AVEC_ANTIBIOTIQUE: Point = [426.5, 393.5]
const AT_HOMME: Point = [70.5, 216.5]
const AT_FEMME: Point = [141.5, 216.5]

// Colonne « Score du patient » du tableau de Mac Isaac : x et baseline de chaque ligne.
const AT_X_SCORE = 531
const AT_LIGNES_SCORE = {
  temperature: 136,
  sans_toux: 152,
  adenopathie: 168,
  amygdales: 184.5,
  age_15_44: 201,
  age_45: 217.3,
  total: 234,
} as const

export async function genererAttestation(donnees: DonneesTrodAngine): Promise<Uint8Array> {
  const doc = await lireModele('attestation-patient-angine.pdf')
  const police = await doc.embedFont(StandardFonts.Helvetica)
  const gras = await doc.embedFont(StandardFonts.HelveticaBold)
  const [page] = doc.getPages()
  const { patient, test } = donnees
  const age = ageEnAnnees(donnees)

  // Cadre du tampon : tampon, date, heure, pharmacien.
  await poserTampon(doc, page, AT_CADRE_TAMPON)
  blanchir(page, 61, 177, 135, 186)
  ecrire(page, police, dateFrancaise(patient.date), 62, 184, 7.5)
  blanchir(page, 218.5, 177, 258, 186)
  ecrire(page, police, patient.heure.replace(':', ' h '), 220, 184, 7.5)
  blanchir(page, 127, 188, 254, 197)
  ecrireAjuste(page, police, donnees.pharmacien, 128, 194.5, 124, 7.5, 5.5)

  // Patient : sexe et année de naissance.
  if (patient.sexe === 'homme') cocher(page, AT_HOMME, 2.6, 1.1)
  if (patient.sexe === 'femme') cocher(page, AT_FEMME, 2.6, 1.1)
  blanchir(page, 130.5, 224, 252, 233)
  ecrire(page, police, anneeNaissance(age, patient.date), 132, 230.5, 7.5)

  // Test utilisé : le libellé d'origine n'a pas de place pour la marque et le lot,
  // on le réécrit avec leurs valeurs.
  blanchir(page, 154, 252, 570, 264)
  const marqueLot = [test.marque, test.lot && `lot ${test.lot}`].filter(Boolean).join(' – ')
  ecrireAjuste(page, police, `Marque et numéro de lot du test utilisé : ${marqueLot}`, 156, 260.3, 250, 7, 5)
  ecrireAjuste(page, police, `Date de péremption : ${test.peremption}`, 415, 260.3, 150, 7, 5)

  // Score de Mac Isaac (tableau, colonne « Score du patient »).
  const score = scoreMacIsaac(donnees)
  const points = pointsCriteresMacIsaac(donnees)
  if (score !== null) {
    const point = (valeur: number, baseline: number) => ecrire(page, gras, String(valeur), AT_X_SCORE, baseline, 9)
    point(points.temperature, AT_LIGNES_SCORE.temperature)
    point(points.sans_toux, AT_LIGNES_SCORE.sans_toux)
    point(points.adenopathie, AT_LIGNES_SCORE.adenopathie)
    point(points.amygdales, AT_LIGNES_SCORE.amygdales)
    const pointAge = pointAgeMacIsaac(donnees)
    if (pointAge === 0) point(0, AT_LIGNES_SCORE.age_15_44)
    else if (pointAge === -1) point(-1, AT_LIGNES_SCORE.age_45)
    else if (pointAge === 1) ecrire(page, police, '3-15 ans : +1', 298, 221, 6)
    ecrire(page, gras, String(score), AT_X_SCORE, AT_LIGNES_SCORE.total, 10)
  }

  // Organigramme : enfant ou adulte, orientation d'après le score, résultat du TROD.
  if (age !== null) cocher(page, age < 15 ? AT_ENFANT : AT_ADULTE, 2.6, 1.1)
  if (age !== null && age >= 15) {
    const indication = indicationMacIsaac(donnees)
    if (indication === 'trod_indique') cocher(page, AT_SCORE_SUP, 2.6, 1.1)
    if (indication === 'pas_antibiotique') cocher(page, AT_SCORE_INF, 2.6, 1.1)
  }
  if (donnees.trod === 'negatif') {
    cocher(page, AT_NEGATIF, 2.6, 1.1)
    cocher(page, AT_SANS_ANTIBIOTIQUE, 2.6, 1.1)
  }
  const delivre = antibiotiqueDelivre(donnees)
  if (donnees.trod === 'positif') {
    cocher(page, AT_POSITIF, 2.6, 1.1)
    if (delivre) {
      cocher(page, AT_AVEC_ANTIBIOTIQUE, 2.6, 1.1)
      ecrireAjuste(page, police, ANTIBIOTIQUES[delivre].nom, 427, 431.5, 80, 7, 5)
    }
  }

  // Si le test est positif : identité de la patiente et antibiotique délivré.
  if (donnees.trod === 'positif') {
    ecrire(page, police, patient.nom.toUpperCase(), 92, 590.3, 9)
    ecrire(page, police, patient.prenom, 103.5, 604.8, 9)
    if (age !== null && age < 18) ecrireAjuste(page, police, patient.autorisation, 160, 633, 115, 9, 6)
    if (delivre) {
      ecrire(page, gras, ANTIBIOTIQUES[delivre].nom, 302, 603, 9.5)
      const type = typeBonEffectif(donnees)
      const posologie = doseEnTexte(donnees, delivre) ?? ANTIBIOTIQUES[delivre][type]?.texte ?? ''
      decouper(police, posologie, 7.5, 270)
        .slice(0, 2)
        .forEach((ligne, i) => ecrire(page, police, ligne, 302, 614 + i * 10, 7.5))
    }
  }

  // Conseils du pharmacien : les notes libres, sur les deux lignes pointillées.
  decouper(police, donnees.points_divers.trim(), 8, 520)
    .slice(0, 2)
    .forEach((ligne, i) => ecrire(page, police, ligne, 38, 774 + i * 16.5, 8))

  return doc.save()
}

// --- Dossier à scanner ---------------------------------------------------------------------------

// Un seul PDF dans l'ordre du scan : le bon (si un antibiotique est délivré),
// puis l'attestation patient avec le score de Mac Isaac.
export async function genererDossier(donnees: DonneesTrodAngine): Promise<Uint8Array> {
  const sources: Uint8Array[] = []
  if (bonDisponible(donnees)) sources.push(await genererBon(donnees))
  sources.push(await genererAttestation(donnees))
  return fusionner(sources)
}
