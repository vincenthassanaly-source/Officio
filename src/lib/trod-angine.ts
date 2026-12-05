// Fiche « TROD angine » : prise en charge à l'officine de l'angine. Les
// documents à scanner pour la Sécu sont l'attestation patient (avec le score de
// Mac Isaac) et le bon de prise en charge des antibiotiques délivrés sans
// ordonnance (angine de l'enfant / de l'adulte).
//
// Logique pure, sans React ni accès réseau : données de la fiche, validation de
// ce qui arrive du client (normaliserTrodAngine), choix et dose de
// l'antibiotique, score de Mac Isaac. Les PDF remplis sont produits côté serveur
// par trod-angine-pdf.ts à partir de ces données.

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

// --- Libellés officiels ----------------------------------------------------------

export type IdGravite =
  | 'temperature'
  | 'constantes'
  | 'respiratoire'
  | 'trismus'
  | 'hypersialorrhee'
  | 'cervicalgie'
  | 'endobuccal'

// Signes de gravité : prise en charge médicale immédiate, sans TROD à l'officine.
export const SIGNES_GRAVITE: { id: IdGravite; libelle: string }[] = [
  { id: 'temperature', libelle: 'Température mesurée > 39,5 °C' },
  {
    id: 'constantes',
    libelle:
      'Pression artérielle systolique < 90 mmHg, ou fréquence cardiaque > 110/min, ou fréquence respiratoire > 20/min',
  },
  { id: 'respiratoire', libelle: 'Difficulté respiratoire ou pour parler' },
  { id: 'trismus', libelle: 'Trismus (limitation de l’ouverture buccale)' },
  { id: 'hypersialorrhee', libelle: 'Hypersialorrhée' },
  { id: 'cervicalgie', libelle: 'Cervicalgie ou torticolis limitant les mouvements de la tête' },
  {
    id: 'endobuccal',
    libelle:
      'Examen endo-buccal anormal : angine ulcéreuse ou ulcéro-nécrotique, vésiculeuse, pseudo-membraneuse, hypertrophie unilatérale des amygdales, déviation médiane de l’amygdale, déviation de la luette du côté sain, autre…',
  },
]

export type IdExclusion =
  | 'age'
  | 'recueil'
  | 'voyage'
  | 'grossesse'
  | 'evolution'
  | 'eruption'
  | 'insuffisance_renale'
  | 'immunodepression'
  | 'catheter'
  | 'antibiotherapie'
  | 'episode_recent'
  | 'episodes_repetes'
  | 'contre_indication'
  | 'doute'

// Critères ne permettant pas la prise en charge en officine (conseil : médecin traitant sous 24 h).
export const CRITERES_EXCLUSION: { id: IdExclusion; libelle: string }[] = [
  { id: 'age', libelle: 'Âge < 10 ans' },
  {
    id: 'recueil',
    libelle:
      'Recueil insuffisant des informations médicales : non-maîtrise de la langue française, réponses inadaptées en l’absence de dossier médical disponible',
  },
  {
    id: 'voyage',
    libelle:
      'Retour de voyage en pays tropical depuis 2 à 5 jours et vaccination anti diphtérique non à jour / non renseignée',
  },
  { id: 'grossesse', libelle: 'Grossesse en cours ou non exclue' },
  { id: 'evolution', libelle: 'Évolution des symptômes depuis plus de 8 jours' },
  { id: 'eruption', libelle: 'Apparition d’une éruption cutanée chez cet enfant' },
  {
    id: 'insuffisance_renale',
    libelle:
      'Notion d’insuffisance rénale sévère rapportée par le patient (DFG < 30 ml/mn/1,73 m² selon CKD-EPI)',
  },
  {
    id: 'immunodepression',
    libelle:
      'Immunodépression ou risque d’immunodépression dus à une pathologie (VIH) ou à un médicament (corticothérapie au long cours, immunosuppresseurs, chimiothérapie, métimazole ou dérivé prescrit pour hyperthyroïdie)',
  },
  { id: 'catheter', libelle: 'Port d’un cathéter veineux implanté' },
  { id: 'antibiotherapie', libelle: 'Antibiothérapie déjà en cours pour une autre raison' },
  { id: 'episode_recent', libelle: 'Épisode similaire dans les 15 jours précédents' },
  {
    id: 'episodes_repetes',
    libelle: 'Deux autres épisodes d’odynophagie depuis 6 mois sans avoir consulté de médecin',
  },
  {
    id: 'contre_indication',
    libelle:
      'Contre-indication à l’utilisation de l’amoxicilline, du céfuroxime, du cefpodoxime, de l’azithromycine ou de la clarithromycine, conformément au RCP',
  },
  { id: 'doute', libelle: 'Doute du pharmacien' },
]

// --- Antibiotiques -----------------------------------------------------------------

export type IdAntibiotique =
  | 'amoxicilline'
  | 'cefuroxime'
  | 'cefpodoxime'
  | 'azithromycine'
  | 'clarithromycine'
  | 'josamycine'

export type TypeBon = 'enfant' | 'adulte'
export type Allergie = 'aucune' | 'penicillines' | 'betalactamines'

// Âge à partir duquel le bon « adulte » est proposé par défaut. Le pharmacien
// peut toujours choisir l'autre bon : seuil de confort, pas une règle du protocole.
export const AGE_BON_ADULTE = 15

type PosologieEnfant = {
  mgParKgJour: number
  prises: number
  duree: number
  // Plafond journalier imprimé sur le bon (amoxicilline, cefpodoxime).
  plafondJour?: number
}

type DefinitionAntibiotique = {
  nom: string
  // Posologie adulte imprimée sur le bon adulte / le compte rendu.
  adulte?: { texte: string; mgParJour: number }
  enfant?: PosologieEnfant & { texte: string }
}

// Posologies recopiées du bon de prise en charge (angine de l'enfant / de
// l'adulte) : toute modification doit suivre le document officiel. La
// josamycine de l'enfant est reprise telle qu'imprimée (50 mg/kg/j en 1 prise).
export const ANTIBIOTIQUES: Record<IdAntibiotique, DefinitionAntibiotique> = {
  amoxicilline: {
    nom: 'Amoxicilline',
    adulte: { texte: '2 g par jour en 2 prises pendant 6 jours', mgParJour: 2000 },
    enfant: {
      mgParKgJour: 50,
      prises: 2,
      duree: 6,
      plafondJour: 2000,
      texte: '50 mg/kg/j en 2 prises par jour par voie orale, sans dépasser 2 g par jour, pendant 6 jours',
    },
  },
  cefuroxime: {
    nom: 'Céfuroxime axétil',
    adulte: { texte: '500 mg par jour en 2 prises par jour par voie orale pendant 4 jours', mgParJour: 500 },
  },
  cefpodoxime: {
    nom: 'Cefpodoxime proxétil',
    adulte: { texte: '200 mg par jour en 2 prises par jour par voie orale pendant 5 jours', mgParJour: 200 },
    enfant: {
      mgParKgJour: 8,
      prises: 2,
      duree: 5,
      plafondJour: 200,
      texte: '8 mg/kg/j en 2 prises par jour par voie orale, sans dépasser la dose adulte de 200 mg par jour, pendant 5 jours',
    },
  },
  azithromycine: {
    nom: 'Azithromycine',
    adulte: { texte: '500 mg en 1 prise orale par jour pendant 3 jours', mgParJour: 500 },
    enfant: {
      mgParKgJour: 20,
      prises: 1,
      duree: 3,
      texte: '20 mg/kg/j en 1 prise orale par jour pendant 3 jours',
    },
  },
  clarithromycine: {
    nom: 'Clarithromycine',
    adulte: { texte: '500 mg par jour en 2 prises orales par jour pendant 5 jours', mgParJour: 500 },
    enfant: {
      mgParKgJour: 15,
      prises: 2,
      duree: 5,
      texte: '15 mg/kg/j en 2 prises orales par jour pendant 5 jours',
    },
  },
  josamycine: {
    nom: 'Josamycine',
    adulte: { texte: '2 g par jour en 2 prises orales par jour pendant 5 jours', mgParJour: 2000 },
    enfant: {
      mgParKgJour: 50,
      prises: 1,
      duree: 5,
      texte: '50 mg/kg/j en 1 prise orale par jour pendant 5 jours',
    },
  },
}

export const LIBELLES_ALLERGIE: Record<Allergie, string> = {
  aucune: 'Pas d’allergie aux bêtalactamines',
  penicillines: 'Allergie aux pénicillines, sans contre-indication aux céphalosporines',
  betalactamines: 'Contre-indication aux bêtalactamines',
}

const ANTIBIOTIQUES_PAR_ALLERGIE: Record<Allergie, IdAntibiotique[]> = {
  aucune: ['amoxicilline'],
  penicillines: ['cefuroxime', 'cefpodoxime'],
  betalactamines: ['azithromycine', 'clarithromycine', 'josamycine'],
}

// Choix proposé d'office quand l'allergie est renseignée (le pharmacien change à son gré).
const ANTIBIOTIQUE_PAR_DEFAUT: Record<Allergie, IdAntibiotique> = {
  aucune: 'amoxicilline',
  penicillines: 'cefpodoxime',
  betalactamines: 'clarithromycine',
}

// Antibiotiques que le bon propose pour cette allergie et ce public (le
// céfuroxime n'existe que sur le bon adulte).
export function antibiotiquesProposes(allergie: Allergie, bon: TypeBon): IdAntibiotique[] {
  return ANTIBIOTIQUES_PAR_ALLERGIE[allergie].filter((id) => ANTIBIOTIQUES[id][bon] !== undefined)
}

// --- Données -------------------------------------------------------------------------

export type Sexe = 'homme' | 'femme'

export type PatientTrod = {
  nom: string
  prenom: string
  age: string
  poids: string
  sexe: Sexe | null
  date: string // AAAA-MM-JJ
  heure: string // HH:MM
  // Patient mineur : nom du parent ou du représentant qui autorise la prise en charge.
  autorisation: string
}

export type MesuresTrod = { temperature: string; pas: string; fc: string; fr: string }

export type ResultatTrod = 'positif' | 'negatif' | null

// Score de Mac Isaac (fiche mémo HAS) : 4 critères à 1 point + point d'âge.
export type IdCritereMacIsaac = 'temperature' | 'sans_toux' | 'adenopathie' | 'amygdales'

export const CRITERES_MAC_ISAAC: { id: IdCritereMacIsaac; libelle: string }[] = [
  { id: 'temperature', libelle: 'Température > 38 °C' },
  { id: 'sans_toux', libelle: 'Absence de toux' },
  { id: 'adenopathie', libelle: 'Adénopathie(s) cervicale(s) antérieure(s) douloureuse(s)' },
  { id: 'amygdales', libelle: 'Augmentation de volume ou exsudat amygdalien' },
]

export type MacIsaac = {
  criteres: Record<IdCritereMacIsaac, boolean>
}

export type DonneesTrodAngine = {
  patient: PatientTrod
  mesures: MesuresTrod
  macisaac: MacIsaac
  gravite: Record<IdGravite, boolean>
  // Précision de l'examen endo-buccal (« autre… »), reportée en compléments.
  gravite_precision: string
  exclusions: Record<IdExclusion, boolean>
  trod: ResultatTrod
  allergie: Allergie | null
  // null : bon choisi d'après l'âge.
  bon: TypeBon | null
  antibiotique: IdAntibiotique | null
  // Test utilisé : marque, lot et péremption (attestation patient).
  test: TestUtilise
  // Texte libre reporté dans « Conseils du pharmacien » de l'attestation.
  points_divers: string
  // Nom du pharmacien (attestation et bon), saisi sur chaque fiche.
  pharmacien: string
}

const MAX_LONG = 2000

export function trodAngineVide(): DonneesTrodAngine {
  return {
    patient: { nom: '', prenom: '', age: '', poids: '', sexe: null, date: dateDuJourIso(), heure: '', autorisation: '' },
    mesures: { temperature: '', pas: '', fc: '', fr: '' },
    macisaac: {
      criteres: Object.fromEntries(CRITERES_MAC_ISAAC.map((c) => [c.id, false])) as Record<IdCritereMacIsaac, boolean>,
    },
    gravite_precision: '',
    gravite: Object.fromEntries(SIGNES_GRAVITE.map((s) => [s.id, false])) as Record<IdGravite, boolean>,
    exclusions: Object.fromEntries(CRITERES_EXCLUSION.map((c) => [c.id, false])) as Record<IdExclusion, boolean>,
    trod: null,
    allergie: null,
    bon: null,
    antibiotique: null,
    test: { ...TEST_VIDE },
    points_divers: '',
    pharmacien: '',
  }
}

// Reconstruit une fiche valide depuis n'importe quelle entrée (JSON de la base
// ou envoi du client) : champs inconnus ignorés, textes tronqués, structure
// toujours complète.
export function normaliserTrodAngine(brut: unknown): DonneesTrodAngine {
  const base = trodAngineVide()
  const source = objet(brut)
  const p = objet(source.patient)

  base.patient = {
    nom: texte(p.nom, MAX_COURT),
    prenom: texte(p.prenom, MAX_COURT),
    age: texte(p.age, 20).replace(/\D/g, '').slice(0, 3),
    poids: texte(p.poids, 6),
    sexe: choix(p.sexe, ['homme', 'femme'] as const),
    date: dateIso(p.date, base.patient.date),
    heure: heureValide(p.heure),
    autorisation: texte(p.autorisation, MAX_COURT),
  }

  const m = objet(source.mesures)
  base.mesures = {
    temperature: texte(m.temperature, 6),
    pas: texte(m.pas, 4),
    fc: texte(m.fc, 4),
    fr: texte(m.fr, 4),
  }

  const mi = objet(source.macisaac)
  const critMi = objet(mi.criteres)
  for (const c of CRITERES_MAC_ISAAC) base.macisaac.criteres[c.id] = critMi[c.id] === true
  base.gravite_precision = texte(source.gravite_precision, 300)

  const g = objet(source.gravite)
  for (const s of SIGNES_GRAVITE) base.gravite[s.id] = g[s.id] === true
  const e = objet(source.exclusions)
  for (const c of CRITERES_EXCLUSION) base.exclusions[c.id] = e[c.id] === true

  base.trod = choix(source.trod, ['positif', 'negatif'] as const)
  base.allergie = choix(source.allergie, ['aucune', 'penicillines', 'betalactamines'] as const)
  base.bon = choix(source.bon, ['enfant', 'adulte'] as const)
  base.antibiotique = choix(source.antibiotique, Object.keys(ANTIBIOTIQUES) as IdAntibiotique[])

  base.test = normaliserTest(source.test)
  base.points_divers = texte(source.points_divers, MAX_LONG)
  base.pharmacien = texte(source.pharmacien, MAX_COURT)
  return base
}

// --- Nombres saisis ---------------------------------------------------------------------

export function ageEnAnnees(donnees: DonneesTrodAngine): number | null {
  const n = nombre(donnees.patient.age)
  return n !== null && n >= 0 && n <= 120 ? Math.floor(n) : null
}

export function poidsEnKg(donnees: DonneesTrodAngine): number | null {
  const n = nombre(donnees.patient.poids)
  return n !== null && n >= 3 && n <= 200 ? n : null
}

// --- Pré-cochage d'après les réponses -------------------------------------------------

// Âge saisi : coche (ou décoche) « âge < 10 ans ». Une correction manuelle
// ultérieure de la case est conservée tant que l'âge n'est pas ressaisi.
export function changerAge(donnees: DonneesTrodAngine, age: string): DonneesTrodAngine {
  const suivant: DonneesTrodAngine = {
    ...donnees,
    patient: { ...donnees.patient, age: age.replace(/\D/g, '').slice(0, 3) },
  }
  const annees = ageEnAnnees(suivant)
  if (annees === null) return suivant
  return { ...suivant, exclusions: { ...suivant.exclusions, age: annees < 10 } }
}

// Mesure saisie : coche (ou décoche) les signes de gravité correspondants quand
// la mesure est exploitable. Une mesure vide ne touche à rien.
export function changerMesure(
  donnees: DonneesTrodAngine,
  cle: keyof MesuresTrod,
  valeur: string
): DonneesTrodAngine {
  const mesures = { ...donnees.mesures, [cle]: valeur }
  const gravite = { ...donnees.gravite }

  const temperature = nombre(mesures.temperature)
  if (temperature !== null) gravite.temperature = temperature > 39.5

  const pas = nombre(mesures.pas)
  const fc = nombre(mesures.fc)
  const fr = nombre(mesures.fr)
  if (pas !== null || fc !== null || fr !== null) {
    gravite.constantes = (pas !== null && pas < 90) || (fc !== null && fc > 110) || (fr !== null && fr > 20)
  }

  return { ...donnees, mesures, gravite }
}

export function nombreSignesGravite(donnees: DonneesTrodAngine): number {
  return SIGNES_GRAVITE.filter((s) => donnees.gravite[s.id]).length
}

export function nombreCriteresExclusion(donnees: DonneesTrodAngine): number {
  return CRITERES_EXCLUSION.filter((c) => donnees.exclusions[c.id]).length
}

// Bon à utiliser : celui choisi à la main, sinon d'après l'âge. Âge inconnu :
// bon adulte (l'écran invite alors à préciser).
export function typeBonEffectif(donnees: DonneesTrodAngine): TypeBon {
  if (donnees.bon) return donnees.bon
  const age = ageEnAnnees(donnees)
  return age !== null && age < AGE_BON_ADULTE ? 'enfant' : 'adulte'
}

// Choix de l'allergie : propose l'antibiotique correspondant si le choix actuel
// n'est plus possible.
export function changerAllergie(donnees: DonneesTrodAngine, allergie: Allergie): DonneesTrodAngine {
  const bon = typeBonEffectif(donnees)
  const proposes = antibiotiquesProposes(allergie, bon)
  const garde = donnees.antibiotique !== null && proposes.includes(donnees.antibiotique)
  return { ...donnees, allergie, antibiotique: garde ? donnees.antibiotique : defautPour(allergie, bon) }
}

function defautPour(allergie: Allergie, bon: TypeBon): IdAntibiotique | null {
  const voulu = ANTIBIOTIQUE_PAR_DEFAUT[allergie]
  const proposes = antibiotiquesProposes(allergie, bon)
  return proposes.includes(voulu) ? voulu : (proposes[0] ?? null)
}

// Changement de bon : l'antibiotique choisi est revu si le nouveau bon ne le propose pas.
export function changerBon(donnees: DonneesTrodAngine, bon: TypeBon | null): DonneesTrodAngine {
  const suivant = { ...donnees, bon }
  if (donnees.allergie === null) return suivant
  const effectif = typeBonEffectif(suivant)
  const proposes = antibiotiquesProposes(donnees.allergie, effectif)
  if (donnees.antibiotique !== null && proposes.includes(donnees.antibiotique)) return suivant
  return { ...suivant, antibiotique: defautPour(donnees.allergie, effectif) }
}

// --- Score de Mac Isaac ---------------------------------------------------------------------

// Point d'âge du protocole FSPP : 3 à 15 ans = +1, 15 à 44 ans = 0, 45 ans et
// plus = −1 (le protocole écrit « > 45 » sans couvrir 45 pile : rangé avec les
// plus de 45). Sous 3 ans, le score ne s'applique pas.
export function pointAgeMacIsaac(donnees: DonneesTrodAngine): number | null {
  const age = ageEnAnnees(donnees)
  if (age === null || age < 3) return null
  if (age >= 45) return -1
  if (age >= 15) return 0
  return 1
}

export function scoreMacIsaac(donnees: DonneesTrodAngine): number | null {
  const age = pointAgeMacIsaac(donnees)
  if (age === null) return null
  const criteres = CRITERES_MAC_ISAAC.filter((c) => donnees.macisaac.criteres[c.id]).length
  return criteres + age
}

export type IndicationMacIsaac = 'trod_indique' | 'pas_antibiotique' | null

// Score ≥ 2 : TROD indiqué ; < 2 : pas d'antibiotique selon la HAS.
export function indicationMacIsaac(donnees: DonneesTrodAngine): IndicationMacIsaac {
  const score = scoreMacIsaac(donnees)
  if (score === null) return null
  return score >= 2 ? 'trod_indique' : 'pas_antibiotique'
}

// Points de chaque critère pour la colonne « Score du patient » de l'attestation.
export function pointsCriteresMacIsaac(donnees: DonneesTrodAngine): Record<IdCritereMacIsaac, 0 | 1> {
  return Object.fromEntries(
    CRITERES_MAC_ISAAC.map((c) => [c.id, donnees.macisaac.criteres[c.id] ? 1 : 0])
  ) as Record<IdCritereMacIsaac, 0 | 1>
}

// --- Antibiotique délivré -------------------------------------------------------------------

// Antibiotique réellement délivré : TROD positif et molécule choisie. Sans TROD
// positif, ni la case de la molécule ni le bon ne sont remplis.
export function antibiotiqueDelivre(donnees: DonneesTrodAngine): IdAntibiotique | null {
  return donnees.trod === 'positif' ? donnees.antibiotique : null
}

// Le bon n'a de sens que si un antibiotique est délivré.
export function bonDisponible(donnees: DonneesTrodAngine): boolean {
  return antibiotiqueDelivre(donnees) !== null
}

// --- Doses --------------------------------------------------------------------------------------

export type DoseEnfant = {
  parJour: number
  parPrise: number
  prises: number
  duree: number
  plafonne: boolean
  // Dose adulte du même antibiotique dépassée (sans plafond imprimé sur le bon) : à vérifier.
  depasseAdulte: boolean
}

// Dose par kg × poids, plafonnée quand le bon le prévoit. Null si l'antibiotique
// n'a pas de posologie enfant ou si le poids n'est pas exploitable.
export function calculerDoseEnfant(id: IdAntibiotique, poids: number | null): DoseEnfant | null {
  const def = ANTIBIOTIQUES[id]
  if (!def.enfant || poids === null) return null
  const { mgParKgJour, prises, duree, plafondJour } = def.enfant
  const brute = mgParKgJour * poids
  const plafonne = plafondJour !== undefined && brute > plafondJour
  const parJour = Math.round(plafonne ? (plafondJour as number) : brute)
  const adulte = def.adulte?.mgParJour
  return {
    parJour,
    parPrise: Math.round(parJour / prises),
    prises,
    duree,
    plafonne,
    depasseAdulte: plafondJour === undefined && adulte !== undefined && parJour > adulte,
  }
}

function milliers(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
}

// Phrase de dose écrite sur le bon enfant, sous la case cochée.
export function texteDoseEnfant(poids: number, dose: DoseEnfant): string {
  const prises = dose.prises === 1 ? '1 prise par jour' : `${dose.prises} prises par jour`
  const poidsTexte = String(poids).replace('.', ',')
  const parPrise = dose.prises === 1 ? '' : `, soit ${milliers(dose.parPrise)} mg par prise`
  const note = dose.plafonne ? ' (plafond atteint)' : dose.depasseAdulte ? ' (> dose adulte, à vérifier)' : ''
  return `Poids ${poidsTexte} kg : ${milliers(dose.parJour)} mg/j en ${prises}${parPrise}, ${dose.duree} jours${note}`
}

// Phrase de dose pour l'écran et le bon, ou null si elle n'est pas calculable.
export function doseEnTexte(donnees: DonneesTrodAngine, id: IdAntibiotique): string | null {
  if (typeBonEffectif(donnees) !== 'enfant') return null
  const poids = poidsEnKg(donnees)
  const dose = calculerDoseEnfant(id, poids)
  return dose && poids !== null ? texteDoseEnfant(poids, dose) : null
}

// --- Liste ----------------------------------------------------------------------------------------

export function enteteTrodAngine(donnees: DonneesTrodAngine): { nom: string; prenom: string; date: string } {
  return { nom: donnees.patient.nom, prenom: donnees.patient.prenom, date: donnees.patient.date }
}

// --- Étapes de saisie -------------------------------------------------------------------------------

export type EtapeTrod = 'patient' | 'macisaac' | 'gravite' | 'exclusions' | 'trod' | 'antibiotique' | 'validation' | 'documents'

export const ETAPES_TROD: { id: EtapeTrod; titre: string }[] = [
  { id: 'patient', titre: 'Le patient' },
  { id: 'macisaac', titre: 'Score de Mac Isaac' },
  { id: 'gravite', titre: 'Signes de gravité' },
  { id: 'exclusions', titre: 'Critères d’exclusion' },
  { id: 'trod', titre: 'Le TROD' },
  { id: 'antibiotique', titre: 'Antibiotique' },
  { id: 'validation', titre: 'Validation' },
  { id: 'documents', titre: 'Documents à scanner' },
]
