// Documents du bilan de prévention :
// - le questionnaire d'accueil, dessiné ici (A4 paysage), avec le tampon ;
// - le Plan Personnalisé de Prévention, écrit sur le PDF officiel vierge de la
//   tranche d'âge (assets/prevention/, source sante.gouv.fr).
// Coordonnées en points PDF, origine en haut à gauche.
// Module serveur : lit les fichiers sur le disque (voir outputFileTracingIncludes
// dans next.config.ts).

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import {
  THEMES_QUESTIONNAIRE,
  calculerAge,
  planDuBilan,
  trancheDuBilan,
  type DonneesPrevention,
  type LignePlan,
} from '@/lib/prevention'
import { ENCRE, blanchir, cocher, decouper, ecrire, ecrireAjuste, poserTampon, sur } from '@/lib/trod-pdf-commun'

const NOIR = rgb(0, 0, 0)

function dateFr(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return ''
  const [a, m, j] = iso.split('-')
  return `${j}/${m}/${a}`
}

// --- Questionnaire d'accueil ------------------------------------------------------

const A4_PAYSAGE: [number, number] = [841.89, 595.28]
const GAUCHE = 100
const DROITE = 742
const MILIEU = 421

function trait(page: PDFPage, x1: number, y1: number, x2: number, y2: number) {
  const h = page.getHeight()
  page.drawLine({ start: { x: x1, y: h - y1 }, end: { x: x2, y: h - y2 }, thickness: 0.8, color: NOIR })
}

function cadre(page: PDFPage, x: number, y: number, largeur: number, hauteur: number) {
  page.drawRectangle({ x, y: page.getHeight() - y - hauteur, width: largeur, height: hauteur, borderColor: NOIR, borderWidth: 0.8 })
}

// Texte « imprimé » du document (noir) ; renvoie l'abscisse de fin.
function imprime(page: PDFPage, police: PDFFont, texte: string, x: number, baseline: number, taille = 11) {
  page.drawText(sur(police, texte), { x, y: page.getHeight() - baseline, size: taille, font: police, color: NOIR })
  return x + police.widthOfTextAtSize(sur(police, texte), taille)
}

function caseACocher(page: PDFPage, x: number, baseline: number, cochee: boolean) {
  cadre(page, x, baseline - 8, 8, 8)
  if (cochee) cocher(page, [x + 4, baseline - 4], 4, 1.6)
}

export async function genererQuestionnairePrevention(donnees: DonneesPrevention): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const page = doc.addPage(A4_PAYSAGE)
  const police = await doc.embedFont(StandardFonts.Helvetica)
  const gras = await doc.embedFont(StandardFonts.HelveticaBold)
  const titre = await doc.embedFont(StandardFonts.TimesRomanBold)

  const { patient, questionnaire: q } = donnees
  const nom = `${patient.nom} ${patient.prenom}`.trim()
  const age = calculerAge(patient.naissance, patient.date)

  const libelleTitre = 'BILAN DE PRÉVENTION'
  imprime(page, titre, libelleTitre, (A4_PAYSAGE[0] - titre.widthOfTextAtSize(libelleTitre, 20)) / 2, 52, 20)
  if (nom) ecrireAjuste(page, police, nom, GAUCHE, 70, DROITE - GAUCHE, 11)

  // Identité et mesures.
  const Y0 = 80
  const H = 30
  cadre(page, GAUCHE, Y0, DROITE - GAUCHE, H * 4)
  for (let i = 1; i < 4; i += 1) trait(page, GAUCHE, Y0 + H * i, DROITE, Y0 + H * i)
  trait(page, MILIEU, Y0, MILIEU, Y0 + H * 2)

  const base = (rang: number) => Y0 + H * rang + 19
  let x = imprime(page, police, 'Quel âge avez-vous ?', GAUCHE + 8, base(0))
  ecrire(page, gras, age === null ? '' : `${age} ans`, x + 8, base(0), 11)
  x = imprime(page, police, 'Date de l’entretien :', MILIEU + 8, base(0))
  ecrire(page, gras, dateFr(patient.date), x + 8, base(0), 11)

  x = imprime(page, police, 'Poids :', GAUCHE + 8, base(1))
  ecrireAjuste(page, gras, q.poids, x + 8, base(1), 60, 11)
  imprime(page, police, 'kg', x + 74, base(1))
  x = imprime(page, police, 'Taille :', MILIEU + 8, base(1))
  ecrireAjuste(page, gras, q.taille, x + 8, base(1), 60, 11)
  imprime(page, police, 'cm', x + 74, base(1))

  x = imprime(page, police, 'De quand date votre dernier vaccin ?', GAUCHE + 8, base(2))
  ecrireAjuste(page, gras, q.dernierVaccin, x + 8, base(2), DROITE - x - 16, 11)

  x = imprime(page, police, 'Souhaitez-vous que l’on vous prenne la tension ?', GAUCHE + 8, base(3))
  caseACocher(page, x + 10, base(3), q.tension === 'oui')
  x = imprime(page, police, 'Oui', x + 22, base(3))
  caseACocher(page, x + 10, base(3), q.tension === 'non')
  imprime(page, police, 'Non', x + 22, base(3))

  // Thèmes.
  imprime(page, gras, 'Parmi les thèmes ci-dessous, cochez jusqu’à 3 thèmes que vous souhaitez aborder lors de l’entretien.', GAUCHE, 222, 11)
  const YT = 232
  const HT = 32
  const rangs = Math.ceil(THEMES_QUESTIONNAIRE.length / 2)
  cadre(page, GAUCHE, YT, DROITE - GAUCHE, HT * rangs)
  for (let i = 1; i < rangs; i += 1) trait(page, GAUCHE, YT + HT * i, DROITE, YT + HT * i)
  trait(page, MILIEU, YT, MILIEU, YT + HT * rangs)

  THEMES_QUESTIONNAIRE.forEach((theme, i) => {
    const colonne = i % 2 === 0 ? GAUCHE : MILIEU
    const haut = YT + HT * Math.floor(i / 2)
    const lignes = decouper(gras, theme.libelle, 10.5, MILIEU - GAUCHE - 34)
    const premiere = haut + (lignes.length > 1 ? 14 : 20)
    caseACocher(page, colonne + 8, premiere, q.themes.includes(theme.cle))
    lignes.forEach((l, n) => imprime(page, gras, l, colonne + 22, premiere + n * 12.5, 10.5))
  })

  // Tampon.
  const boite = { x: 271, y: 470, largeur: 300, hauteur: 108 }
  cadre(page, boite.x, boite.y, boite.largeur, boite.hauteur)
  imprime(page, police, 'Tampon / cachet de la pharmacie', boite.x + 8, boite.y + 14, 9)
  // Le tampon est deux fois plus large que haut : 172 × 86 le centre dans le cadre.
  await poserTampon(doc, page, { x: boite.x + (boite.largeur - 172) / 2, y: boite.y + 18, largeur: 172, hauteur: 86 })

  return doc.save()
}

// --- Plan Personnalisé de Prévention ------------------------------------------------

// Colonnes du PDF officiel (entre les séparateurs verticaux).
const COLONNES: { cle: 'priorite' | 'freins' | 'conseils' | 'ressources'; x: number; largeur: number }[] = [
  { cle: 'priorite', x: 42, largeur: 172 },
  { cle: 'freins', x: 228, largeur: 137 },
  { cle: 'conseils', x: 379, largeur: 218 },
  { cle: 'ressources', x: 612, largeur: 188 },
]
const CORPS = { haut: 217, bas: 404 }
const SUIVI = { x: 198, largeur: 600, baseline: 447 }
const OPPOSITION: [number, number] = [47, 518.3]
const INTERLIGNE = 1.22

// Met en page les lignes retenues à la plus grande taille qui tient dans le corps.
function composer(police: PDFFont, lignes: LignePlan[]) {
  let taille = 10.5
  for (;;) {
    const blocs = lignes.map((l) => {
      const cellules = COLONNES.map((c) => (l[c.cle].trim() ? decouper(police, l[c.cle].trim(), taille, c.largeur) : []))
      return { cellules, hauteur: Math.max(1, ...cellules.map((c) => c.length)) * taille * INTERLIGNE }
    })
    const total = blocs.reduce((s, b) => s + b.hauteur, 0) + Math.max(0, blocs.length - 1) * 4
    if (total <= CORPS.bas - CORPS.haut || taille <= 5) return { blocs, taille, total }
    taille -= 0.25
  }
}

export async function genererPlanPrevention(donnees: DonneesPrevention): Promise<Uint8Array | null> {
  const tranche = trancheDuBilan(donnees)
  const plan = planDuBilan(donnees)
  if (!tranche || !plan) return null

  const nomFichier = `ppp-${tranche}.pdf`
  const doc = await PDFDocument.load(await readFile(join(process.cwd(), 'assets', 'prevention', nomFichier)))
  const police = await doc.embedFont(StandardFonts.Helvetica)
  const page = doc.getPage(0)

  // Effacer les pointillés du modèle (sans toucher aux séparateurs verticaux) :
  // ils barreraient le texte.
  for (const y of [277.6, 348.6]) {
    for (const c of COLONNES) blanchir(page, c.x - 2, y - 2.5, c.x + c.largeur + 2, y + 2.5)
  }

  const { blocs, taille, total } = composer(police, plan.lignes.filter((l) => l.retenue))
  // Espace restant réparti entre les lignes, comme sur les feuilles de la pharmacie.
  const jeu = blocs.length > 1 ? Math.min(22, 4 + (CORPS.bas - CORPS.haut - total) / (blocs.length - 1)) : 0
  let y = CORPS.haut
  for (const bloc of blocs) {
    bloc.cellules.forEach((cellule, i) => {
      cellule.forEach((texte, n) => ecrire(page, police, texte, COLONNES[i].x, y + taille + n * taille * INTERLIGNE, taille))
    })
    y += bloc.hauteur + jeu
  }

  ecrireAjuste(page, police, plan.suivi.replace(/\s+/g, ' ').trim(), SUIVI.x, SUIVI.baseline, SUIVI.largeur, 10.5)

  // Le formulaire officiel n'a pas de case d'identité : nom et date en haut.
  const nom = `${donnees.patient.nom} ${donnees.patient.prenom}`.trim()
  const entete = [nom, dateFr(donnees.patient.date)].filter(Boolean).join(' · ')
  ecrireAjuste(page, police, entete, 320, 40, 260, 10)

  if (donnees.opposition) {
    const [cx, cy] = OPPOSITION
    page.drawCircle({ x: cx, y: page.getHeight() - cy, size: 2.6, color: ENCRE })
  }

  return doc.save()
}
