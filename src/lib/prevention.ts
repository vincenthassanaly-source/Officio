// Fiche « Bilan de prévention » : identité, questionnaire d'accueil et Plan
// Personnalisé de Prévention (PPP) de la tranche d'âge. Les deux documents sont
// générés en PDF (voir prevention-pdf.ts).
// Module pur (aucun import serveur ni React) : utilisé par la saisie, les PDF et
// les actions serveur, qui revalident toujours les données reçues avec
// normaliserPrevention().

import { dateDuJourIso } from '@/lib/bpm'

// --- Tranches d'âge ---------------------------------------------------------------

export type TranchePrevention = '18-25' | '45-50' | '60-65' | '70-75'

export const TRANCHES_PREVENTION: TranchePrevention[] = ['18-25', '45-50', '60-65', '70-75']

// Âge en années révolues à la date du bilan ; null si l'une des dates est invalide
// ou si le bilan précède la naissance.
export function calculerAge(naissanceIso: string, bilanIso: string): number | null {
  const n = /^(\d{4})-(\d{2})-(\d{2})$/.exec(naissanceIso)
  const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(bilanIso)
  if (!n || !b) return null
  const [an, mn, jn] = [Number(n[1]), Number(n[2]), Number(n[3])]
  const [ab, mb, jb] = [Number(b[1]), Number(b[2]), Number(b[3])]
  let age = ab - an
  if (mb < mn || (mb === mn && jb < jn)) age -= 1
  return age >= 0 && age < 130 ? age : null
}

export function trancheDepuisAge(age: number | null): TranchePrevention | null {
  if (age === null) return null
  for (const tranche of TRANCHES_PREVENTION) {
    const [min, max] = tranche.split('-').map(Number)
    if (age >= min && age <= max) return tranche
  }
  return null
}

// --- Questionnaire d'accueil ------------------------------------------------------

export const NB_THEMES_MAX = 3

// Ordre du document : colonne de gauche puis colonne de droite, ligne par ligne.
export const THEMES_QUESTIONNAIRE = [
  { cle: 'alimentation', libelle: 'Alimentation' },
  { cle: 'activite', libelle: 'Activité physique' },
  { cle: 'tabac', libelle: 'Tabac' },
  { cle: 'alcool', libelle: 'Alcool' },
  { cle: 'mental', libelle: 'Bien-être mental et social' },
  { cle: 'sommeil', libelle: 'Sommeil' },
  { cle: 'cancers', libelle: 'Prévention des cancers' },
  { cle: 'maladies', libelle: 'Prévention d’autres maladies' },
  { cle: 'autonomie', libelle: 'Prévention perte d’autonomie' },
  { cle: 'bucco', libelle: 'Santé bucco-dentaire' },
  { cle: 'vaccination', libelle: 'Vaccination' },
  { cle: 'sexuelle', libelle: 'Santé sexuelle (ménopause, endométriose, contraception)' },
  { cle: 'violences', libelle: 'Violences' },
  { cle: 'environnement', libelle: 'Santé et environnement (pollution, asthme, problèmes respiratoires)' },
] as const

export type ThemePrevention = (typeof THEMES_QUESTIONNAIRE)[number]['cle']

export type TensionSouhaitee = '' | 'oui' | 'non'

export type QuestionnairePrevention = {
  poids: string
  taille: string
  dernierVaccin: string
  tension: TensionSouhaitee
  themes: ThemePrevention[]
}

// --- Plan personnalisé ------------------------------------------------------------

export type LignePlan = {
  id: string
  retenue: boolean
  priorite: string
  freins: string
  conseils: string
  ressources: string
}

export type PlanPrevention = { lignes: LignePlan[]; suivi: string }

function ligne(id: string, priorite: string, freins: string, conseils: string, ressources: string): LignePlan {
  return { id, retenue: true, priorite, freins, conseils, ressources }
}

const VACCINS_SENIORS = 'Rappel dTcaP + Pneumocoques + Grippe + Abrysvo + Shingrix'

const vaccinations = (conseils: string) =>
  ligne('vaccinations', 'Vaccinations', 'Méconnaissances', conseils, 'Pharmacie / Médecin')
const cardio = () =>
  ligne('cardio', 'Risques cardiovasculaires', 'Méconnaissances', 'Surveillance tensionnelle homme et femme', '')
const mental = (conseils: string, ressources: string) => ligne('mental', 'Bien-être mental', '', conseils, ressources)
const hygiene = (conseils: string) =>
  ligne('hygiene', 'Conseils hygiéno-diététiques', 'Méconnaissances', conseils, 'Sites de conseils')
const depistages = () => ligne('depistages', 'Dépistages cancer', '', 'Kit colo, etc.', 'Pharmacie')

const HYGIENE_ADULTE = 'IMC, tabac, alcool, sommeil, alimentation, exercices physiques'

// Modèles de la pharmacie, tels qu'elle les remplit pour chaque tranche d'âge.
const MODELES_PLAN: Record<TranchePrevention, () => PlanPrevention> = {
  '18-25': () => ({
    lignes: [
      vaccinations('Rappel dTcaP + Méningocoques ACWY et B + Gardasil'),
      ligne(
        'sexuelle',
        'Santé sexuelle',
        'Méconnaissances',
        'Consultation dédiée gratuite jusqu’à 26 ans\nDépistage sans ordonnance pour les IST/MST',
        'Médecin, Planning familial\nLaboratoire d’analyses'
      ),
      ligne('bucco', 'Bucco-dentaire', 'Méconnaissances', 'M’T dents jusqu’à 25 ans', ''),
      ligne('mental', 'Bien-être mental', 'Méconnaissances', 'Mon soutien psy (12 séances prises en charge)', ''),
    ],
    suivi: 'Gratuité des préservatifs et culottes menstruelles',
  }),
  '45-50': () => ({
    lignes: [vaccinations('Rappel dTcaP'), cardio(), mental('Gestion du stress / burn-out', 'Mon soutien psy'), hygiene(HYGIENE_ADULTE)],
    suivi: '',
  }),
  '60-65': () => ({
    lignes: [
      vaccinations(VACCINS_SENIORS),
      cardio(),
      mental('Gestion du stress / burn-out', 'Mon soutien psy'),
      hygiene(HYGIENE_ADULTE),
      depistages(),
      ligne('sexuelle', 'Santé sexuelle', '', 'Ménopause / Andropause', 'Médecin, sage-femme'),
    ],
    suivi: '',
  }),
  '70-75': () => ({
    lignes: [
      vaccinations(VACCINS_SENIORS),
      cardio(),
      mental('Gestion de l’isolement', 'Mon soutien psy, clubs'),
      hygiene('IMC, dénutrition, sommeil, exercices physiques (APA)'),
      depistages(),
    ],
    suivi: '',
  }),
}

export function planModele(tranche: TranchePrevention): PlanPrevention {
  return MODELES_PLAN[tranche]()
}

// --- Données ------------------------------------------------------------------

export type PatientPrevention = {
  nom: string
  prenom: string
  naissance: string // AAAA-MM-JJ
  date: string // AAAA-MM-JJ : date de l'entretien
}

export type DonneesPrevention = {
  patient: PatientPrevention
  // Modèle de plan choisi à la main quand l'âge est hors des quatre tranches.
  trancheChoisie: TranchePrevention | ''
  questionnaire: QuestionnairePrevention
  // Un plan par tranche : corriger la date de naissance ne fait rien perdre.
  plans: Partial<Record<TranchePrevention, PlanPrevention>>
  // « Je m'oppose à ce que ce document soit communiqué à mon médecin traitant. »
  opposition: boolean
}

export function donneesPreventionVides(): DonneesPrevention {
  return {
    patient: { nom: '', prenom: '', naissance: '', date: dateDuJourIso() },
    trancheChoisie: '',
    questionnaire: { poids: '', taille: '', dernierVaccin: '', tension: '', themes: [] },
    plans: {},
    opposition: false,
  }
}

// La tranche déduite de l'âge prime ; sinon celle choisie à la main.
export function trancheDuBilan(donnees: DonneesPrevention): TranchePrevention | null {
  const age = calculerAge(donnees.patient.naissance, donnees.patient.date)
  return trancheDepuisAge(age) ?? (donnees.trancheChoisie || null)
}

export function planDuBilan(donnees: DonneesPrevention): PlanPrevention | null {
  const tranche = trancheDuBilan(donnees)
  if (!tranche) return null
  return donnees.plans[tranche] ?? planModele(tranche)
}

// Nouveau bilan pour une personne déjà vue : on garde son identité, tout le
// reste repart de zéro.
export function dupliquerPrevention(source: DonneesPrevention): DonneesPrevention {
  const vide = donneesPreventionVides()
  return { ...vide, patient: { ...source.patient, date: vide.patient.date } }
}

// --- Validation -----------------------------------------------------------------

const MAX_COURT = 200
const MAX_NOMBRE = 10
const MAX_CELLULE = 300

function texte(valeur: unknown, max: number): string {
  return typeof valeur === 'string' ? valeur.slice(0, max) : ''
}

function objet(valeur: unknown): Record<string, unknown> {
  return valeur !== null && typeof valeur === 'object' && !Array.isArray(valeur)
    ? (valeur as Record<string, unknown>)
    : {}
}

function dateIso(valeur: unknown): string {
  const v = texte(valeur, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ''
}

// Les lignes sont celles du modèle : seuls leurs contenus viennent de la saisie.
function normaliserPlan(brut: unknown, tranche: TranchePrevention): PlanPrevention {
  const source = objet(brut)
  const lignes = Array.isArray(source.lignes) ? source.lignes.map(objet) : []
  const modele = planModele(tranche)
  return {
    lignes: modele.lignes.map((m) => {
      const l = lignes.find((x) => x.id === m.id)
      if (!l) return m
      return {
        id: m.id,
        retenue: l.retenue !== false,
        priorite: texte(l.priorite, MAX_CELLULE),
        freins: texte(l.freins, MAX_CELLULE),
        conseils: texte(l.conseils, MAX_CELLULE),
        ressources: texte(l.ressources, MAX_CELLULE),
      }
    }),
    suivi: typeof source.suivi === 'string' ? source.suivi.slice(0, MAX_CELLULE) : modele.suivi,
  }
}

// Reconstruit une fiche valide depuis n'importe quelle entrée (JSON de la base
// ou envoi du client) : champs inconnus ignorés, textes tronqués, structure
// toujours complète. Le plan de la tranche en cours est figé dans la fiche dès
// son premier passage ici : un document ne change pas si un modèle évolue.
export function normaliserPrevention(brut: unknown): DonneesPrevention {
  const base = donneesPreventionVides()
  const source = objet(brut)
  const p = objet(source.patient)
  const q = objet(source.questionnaire)

  base.patient = {
    nom: texte(p.nom, MAX_COURT),
    prenom: texte(p.prenom, MAX_COURT),
    naissance: dateIso(p.naissance),
    date: dateIso(p.date) || base.patient.date,
  }

  base.trancheChoisie = TRANCHES_PREVENTION.find((t) => t === source.trancheChoisie) ?? ''

  const themes: unknown[] = Array.isArray(q.themes) ? q.themes : []
  base.questionnaire = {
    poids: texte(q.poids, MAX_NOMBRE),
    taille: texte(q.taille, MAX_NOMBRE),
    dernierVaccin: texte(q.dernierVaccin, MAX_COURT),
    tension: q.tension === 'oui' || q.tension === 'non' ? q.tension : '',
    themes: THEMES_QUESTIONNAIRE.map((t) => t.cle)
      .filter((cle) => themes.includes(cle))
      .slice(0, NB_THEMES_MAX),
  }

  const plans = objet(source.plans)
  const enCours = trancheDuBilan(base)
  for (const tranche of TRANCHES_PREVENTION) {
    if (plans[tranche] !== undefined || tranche === enCours) {
      base.plans[tranche] = normaliserPlan(plans[tranche], tranche)
    }
  }

  base.opposition = source.opposition === true

  return base
}
