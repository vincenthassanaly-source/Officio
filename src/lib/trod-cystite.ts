// Fiche « TROD cystite » : prise en charge à l'officine de la cystite aiguë
// simple (patiente de 16 à 65 ans), d'après le protocole de prise en charge, la
// check-list des critères d'exclusion et la fiche TROD urinaire. Les documents à
// scanner pour la Sécu sont le bon de prise en charge de l'antibiotique prescrit
// (page « cystite ») et la fiche TROD urinaire (partie gauche, avec le lot).
//
// Logique pure, sans React ni accès réseau : données de la fiche, validation de
// ce qui arrive du client, pré-cochage d'après les réponses, antibiotique.

import { dateDuJourIso } from '@/lib/bpm'
import {
  MAX_COURT,
  choix,
  dateIso,
  heureValide,
  nombre,
  normaliserTest,
  objet,
  texte,
  TEST_VIDE,
  type TestUtilise,
} from '@/lib/trod-commun'

// --- Symptômes d'inclusion -----------------------------------------------------------------

export type IdSymptome = 'brulures' | 'dysurie' | 'pollakiurie' | 'imperieuses'

// Signes fonctionnels urinaires d'apparition récente (cases de la fiche TROD urinaire).
export const SYMPTOMES: { id: IdSymptome; libelle: string }[] = [
  { id: 'brulures', libelle: 'Brûlures mictionnelles' },
  { id: 'dysurie', libelle: 'Dysurie' },
  { id: 'pollakiurie', libelle: 'Pollakiurie' },
  { id: 'imperieuses', libelle: 'Mictions impérieuses' },
]

// --- Critères d'exclusion d'urgence -------------------------------------------------------

export type IdUrgence = 'temperature' | 'constantes' | 'frissons' | 'pyelonephrite'

// Prise en charge médicale immédiate : pas de TROD à l'officine.
export const CRITERES_URGENCE: { id: IdUrgence; libelle: string }[] = [
  { id: 'temperature', libelle: 'Fièvre > 38 °C ou hypothermie < 36 °C' },
  {
    id: 'constantes',
    libelle: 'Pression artérielle systolique < 90 mmHg, ou fréquence cardiaque > 110/min, ou fréquence respiratoire > 20/min',
  },
  { id: 'frissons', libelle: 'Frissons' },
  {
    id: 'pyelonephrite',
    libelle:
      'Signes évoquant une pyélonéphrite : douleurs lombaires ou des fosses lombaires, vomissements, diarrhée, douleurs abdominales',
  },
]

// --- Critères d'exclusion (check-list) ----------------------------------------------------

export type IdExclusionCystite =
  | 'sexe'
  | 'age'
  | 'recueil'
  | 'grossesse'
  | 'gynecologique'
  | 'repetitions'
  | 'non_resolu'
  | 'anomalie_urinaire'
  | 'immunodepression'
  | 'catheter'
  | 'insuffisance_renale'
  | 'antibiotherapie'
  | 'fluoroquinolones'
  | 'doute'

export const CRITERES_EXCLUSION_CYSTITE: { id: IdExclusionCystite; libelle: string; detail?: string }[] = [
  { id: 'sexe', libelle: 'Sexe masculin' },
  { id: 'age', libelle: 'Âge < 16 ans ou > 65 ans' },
  {
    id: 'recueil',
    libelle: 'Recueil insuffisant des informations médicales',
    detail: 'Non-maîtrise de la langue française, réponses inadaptées',
  },
  { id: 'grossesse', libelle: 'Grossesse avérée ou non exclue' },
  { id: 'gynecologique', libelle: 'Signes d’appel gynécologique', detail: 'Leucorrhées, prurit vulvaire ou vaginal' },
  { id: 'repetitions', libelle: 'Cystites à répétition', detail: '3 épisodes ou plus sur les 12 derniers mois' },
  { id: 'non_resolu', libelle: 'Épisode de cystite non complètement résolu', detail: 'Dans les 15 derniers jours' },
  {
    id: 'anomalie_urinaire',
    libelle: 'Anomalie fonctionnelle ou organique de l’arbre urinaire',
    detail: 'Résidu vésical, reflux, lithiase, tumeur, geste chirurgical récent endoscopique ou sondage…',
  },
  {
    id: 'immunodepression',
    libelle: 'Immunodépression ou risque d’immunodépression',
    detail: 'Pathologie (VIH) ou médicament : corticothérapie au long cours, chimiothérapie, immunosuppresseurs…',
  },
  { id: 'catheter', libelle: 'Port d’un cathéter veineux implanté' },
  {
    id: 'insuffisance_renale',
    libelle: 'Insuffisance rénale sévère',
    detail: 'DFG < 30 ml/min/1,73 m² selon CKD-EPI',
  },
  { id: 'antibiotherapie', libelle: 'Antibiothérapie en cours' },
  { id: 'fluoroquinolones', libelle: 'Prise de fluoroquinolones', detail: 'Dans les 3 mois précédents' },
  { id: 'doute', libelle: 'Doute du pharmacien' },
]

// --- Antibiotiques --------------------------------------------------------------------------------

export type IdAntibiotiqueCystite = 'fosfomycine' | 'pivmecillinam'

// Posologies recopiées du bon de prise en charge (page « cystite »).
export const ANTIBIOTIQUES_CYSTITE: Record<IdAntibiotiqueCystite, { nom: string; posologie: string }> = {
  fosfomycine: { nom: 'Fosfomycine trométamol', posologie: '3 g par voie orale en une prise unique' },
  pivmecillinam: { nom: 'Pivmécillinam', posologie: '400 mg par voie orale, 2 fois par jour pendant 3 jours' },
}

// --- Données -----------------------------------------------------------------------------------------

export type PatienteCystite = {
  nom: string
  prenom: string
  age: string
  date: string // AAAA-MM-JJ
  heure: string // HH:MM
  // Début des symptômes (AAAA-MM-JJ), vide si inconnu.
  depuis: string
}

export type MesuresCystite = { temperature: string; pas: string; fc: string; fr: string }

// Résultat de la bandelette urinaire : leucocytes et nitrites, chacun positif,
// négatif ou non renseigné.
export type ResultatBandelette = 'positif' | 'negatif' | null

export type DonneesTrodCystite = {
  patient: PatienteCystite
  symptomes: Record<IdSymptome, boolean>
  mesures: MesuresCystite
  urgences: Record<IdUrgence, boolean>
  exclusions: Record<IdExclusionCystite, boolean>
  test: TestUtilise
  leucocytes: ResultatBandelette
  nitrites: ResultatBandelette
  // null : choix par défaut (fosfomycine).
  antibiotique: IdAntibiotiqueCystite | null
  points_divers: string
  pharmacien: string
}

const MAX_LONG = 2000

function tousA<T extends string>(ids: readonly { id: T }[], valeur: boolean): Record<T, boolean> {
  return Object.fromEntries(ids.map((i) => [i.id, valeur])) as Record<T, boolean>
}

export function trodCystiteVide(): DonneesTrodCystite {
  return {
    patient: { nom: '', prenom: '', age: '', date: dateDuJourIso(), heure: '', depuis: '' },
    symptomes: tousA(SYMPTOMES, false),
    mesures: { temperature: '', pas: '', fc: '', fr: '' },
    urgences: tousA(CRITERES_URGENCE, false),
    // La fiche ne concerne que les femmes : « sexe masculin » est décoché d'office.
    exclusions: tousA(CRITERES_EXCLUSION_CYSTITE, false),
    test: { ...TEST_VIDE },
    leucocytes: null,
    nitrites: null,
    antibiotique: null,
    points_divers: '',
    pharmacien: '',
  }
}

function recopier<T extends string>(source: Record<string, unknown>, ids: readonly { id: T }[]): Record<T, boolean> {
  return Object.fromEntries(ids.map((i) => [i.id, source[i.id] === true])) as Record<T, boolean>
}

// Reconstruit une fiche valide depuis n'importe quelle entrée (JSON de la base
// ou envoi du client) : champs inconnus ignorés, textes tronqués, structure
// toujours complète.
export function normaliserTrodCystite(brut: unknown): DonneesTrodCystite {
  const base = trodCystiteVide()
  const source = objet(brut)
  const p = objet(source.patient)

  base.patient = {
    nom: texte(p.nom, MAX_COURT),
    prenom: texte(p.prenom, MAX_COURT),
    age: texte(p.age, 20).replace(/\D/g, '').slice(0, 3),
    date: dateIso(p.date, base.patient.date),
    heure: heureValide(p.heure),
    depuis: dateIso(p.depuis, ''),
  }
  base.symptomes = recopier(objet(source.symptomes), SYMPTOMES)
  const m = objet(source.mesures)
  base.mesures = {
    temperature: texte(m.temperature, 6),
    pas: texte(m.pas, 4),
    fc: texte(m.fc, 4),
    fr: texte(m.fr, 4),
  }
  base.urgences = recopier(objet(source.urgences), CRITERES_URGENCE)
  base.exclusions = recopier(objet(source.exclusions), CRITERES_EXCLUSION_CYSTITE)
  base.test = normaliserTest(source.test)
  base.leucocytes = choix(source.leucocytes, ['positif', 'negatif'] as const)
  base.nitrites = choix(source.nitrites, ['positif', 'negatif'] as const)
  base.antibiotique = choix(source.antibiotique, ['fosfomycine', 'pivmecillinam'] as const)
  base.points_divers = texte(source.points_divers, MAX_LONG)
  base.pharmacien = texte(source.pharmacien, MAX_COURT)
  return base
}

// --- Pré-cochage d'après les réponses ------------------------------------------------------

export function ageCystite(donnees: DonneesTrodCystite): number | null {
  const n = nombre(donnees.patient.age)
  return n !== null && n >= 0 && n <= 120 ? Math.floor(n) : null
}

// Âge saisi : coche (ou décoche) « âge < 16 ans ou > 65 ans ».
export function changerAgeCystite(donnees: DonneesTrodCystite, age: string): DonneesTrodCystite {
  const suivant: DonneesTrodCystite = {
    ...donnees,
    patient: { ...donnees.patient, age: age.replace(/\D/g, '').slice(0, 3) },
  }
  const annees = ageCystite(suivant)
  if (annees === null) return suivant
  return { ...suivant, exclusions: { ...suivant.exclusions, age: annees < 16 || annees > 65 } }
}

// Mesure saisie : coche (ou décoche) fièvre / hypothermie et constantes hors
// seuils. Une mesure vide ne touche à rien.
export function changerMesureCystite(
  donnees: DonneesTrodCystite,
  cle: keyof MesuresCystite,
  valeur: string
): DonneesTrodCystite {
  const mesures = { ...donnees.mesures, [cle]: valeur }
  const urgences = { ...donnees.urgences }

  const temperature = nombre(mesures.temperature)
  if (temperature !== null) urgences.temperature = temperature > 38 || temperature < 36

  const pas = nombre(mesures.pas)
  const fc = nombre(mesures.fc)
  const fr = nombre(mesures.fr)
  if (pas !== null || fc !== null || fr !== null) {
    urgences.constantes = (pas !== null && pas < 90) || (fc !== null && fc > 110) || (fr !== null && fr > 20)
  }
  return { ...donnees, mesures, urgences }
}

export function nombreUrgences(donnees: DonneesTrodCystite): number {
  return CRITERES_URGENCE.filter((c) => donnees.urgences[c.id]).length
}

export function nombreExclusionsCystite(donnees: DonneesTrodCystite): number {
  return CRITERES_EXCLUSION_CYSTITE.filter((c) => donnees.exclusions[c.id]).length
}

export function nombreSymptomes(donnees: DonneesTrodCystite): number {
  return SYMPTOMES.filter((s) => donnees.symptomes[s.id]).length
}

// --- Résultat de la bandelette --------------------------------------------------------------

export type ConclusionBandelette = 'positif' | 'negatif' | null

// Leucocytes ou nitrites positifs : TROD positif (antibiotique possible). Les
// deux négatifs : TROD négatif (consultation médicale sous 24 h). Rien de
// renseigné, ou un seul résultat négatif sans l'autre : pas de conclusion.
export function conclusionBandelette(donnees: DonneesTrodCystite): ConclusionBandelette {
  if (donnees.leucocytes === 'positif' || donnees.nitrites === 'positif') return 'positif'
  if (donnees.leucocytes === 'negatif' && donnees.nitrites === 'negatif') return 'negatif'
  return null
}

// Antibiotique choisi (fosfomycine par défaut), seulement si la bandelette est positive.
export function antibiotiqueChoisi(donnees: DonneesTrodCystite): IdAntibiotiqueCystite {
  return donnees.antibiotique ?? 'fosfomycine'
}

export function antibiotiqueDelivreCystite(donnees: DonneesTrodCystite): IdAntibiotiqueCystite | null {
  return conclusionBandelette(donnees) === 'positif' ? antibiotiqueChoisi(donnees) : null
}

// Le bon n'a de sens que si un antibiotique est délivré.
export function bonDisponibleCystite(donnees: DonneesTrodCystite): boolean {
  return antibiotiqueDelivreCystite(donnees) !== null
}

// --- Liste ----------------------------------------------------------------------------------------

export function enteteTrodCystite(donnees: DonneesTrodCystite): { nom: string; prenom: string; date: string } {
  return { nom: donnees.patient.nom, prenom: donnees.patient.prenom, date: donnees.patient.date }
}

// --- Étapes de saisie -------------------------------------------------------------------------------

export type EtapeCystite = 'patiente' | 'urgences' | 'exclusions' | 'bandelette' | 'antibiotique' | 'validation' | 'documents'

export const ETAPES_CYSTITE: { id: EtapeCystite; titre: string }[] = [
  { id: 'patiente', titre: 'La patiente et ses symptômes' },
  { id: 'urgences', titre: 'Signes d’urgence' },
  { id: 'exclusions', titre: 'Critères d’exclusion' },
  { id: 'bandelette', titre: 'Bandelette urinaire' },
  { id: 'antibiotique', titre: 'Antibiotique' },
  { id: 'validation', titre: 'Validation' },
  { id: 'documents', titre: 'Documents à scanner' },
]
