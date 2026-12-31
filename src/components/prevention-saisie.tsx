'use client'

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type KeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { enregistrerFicheEntretien } from '@/app/actions/entretien-fiches'
import { creerEntreeJournal } from '@/app/actions/entretien-journal'
import {
  NB_THEMES_MAX,
  THEMES_QUESTIONNAIRE,
  TRANCHES_PREVENTION,
  calculerAge,
  planDuBilan,
  trancheDepuisAge,
  trancheDuBilan,
  type DonneesPrevention,
  type LignePlan,
  type PatientPrevention,
  type QuestionnairePrevention,
  type ThemePrevention,
  type TranchePrevention,
} from '@/lib/prevention'
import { useEnregistrementAuto } from '@/lib/use-enregistrement-auto'
import { useToast } from '@/components/ui/toast-provider'
import { useFermerAvecRetour } from '@/lib/use-fermer-avec-retour'
import { useEcranAllume } from '@/lib/use-ecran-allume'
import { ChampLigne, IndicateurEnregistrement, ListeSections } from '@/components/bpm-saisie'
import {
  CLASSE_BOUTON_PRIMAIRE,
  CLASSE_BOUTON_SECONDAIRE,
  CLASSE_CHAMP,
  CLASSE_FOCUS,
  Icone,
} from '@/components/entretien-ui'
import { PreventionDocuments } from '@/components/prevention-documents'

const SELECTEUR_FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'

type EtapePrevention = 'patient' | 'mesures' | 'themes' | 'plan' | 'suivi' | 'fin'

const SECTIONS: { titre: string; etapes: EtapePrevention[] }[] = [
  { titre: 'La personne', etapes: ['patient'] },
  { titre: 'Questionnaire d’accueil', etapes: ['mesures', 'themes'] },
  { titre: 'Plan personnalisé', etapes: ['plan', 'suivi'] },
]
const ETAPES: EtapePrevention[] = [...SECTIONS.flatMap((s) => s.etapes), 'fin']
const SECTION_DE_ETAPE: number[] = SECTIONS.flatMap((s, i) => s.etapes.map(() => i))
const INDEX_PREMIERE_ETAPE_SECTION: number[] = SECTIONS.map((_, i) => SECTION_DE_ETAPE.indexOf(i))

const TITRES: Record<EtapePrevention, string> = {
  patient: 'La personne',
  mesures: 'Questionnaire d’accueil',
  themes: 'Thèmes à aborder',
  plan: 'Plan personnalisé de prévention',
  suivi: 'Suivi et transmission',
  fin: 'Bilan terminé',
}

function etapeRenseignee(d: DonneesPrevention, etape: EtapePrevention): boolean {
  switch (etape) {
    case 'patient':
      return d.patient.nom.trim() !== '' && d.patient.naissance !== ''
    case 'mesures': {
      const q = d.questionnaire
      return q.poids !== '' || q.taille !== '' || q.dernierVaccin !== '' || q.tension !== ''
    }
    case 'themes':
      return d.questionnaire.themes.length > 0
    case 'plan':
    case 'suivi':
      // Pré-remplis dès que la tranche d’âge est connue.
      return trancheDuBilan(d) !== null
    case 'fin':
      return true
  }
}

function sabonnerSansChangement() {
  return () => {}
}

// Saisie du bilan de prévention, un écran à la fois, en plein écran (même cadre
// que la fiche Opioïdes). Tout est enregistré automatiquement ; passer une
// étape sans répondre n'est jamais bloqué.
export function PreventionSaisie({
  ficheId,
  typeEntretienId,
  nomType,
  initial,
}: {
  ficheId: string
  typeEntretienId: string
  nomType: string
  initial: DonneesPrevention
}) {
  const router = useRouter()
  const toast = useToast()
  const monte = useSyncExternalStore(sabonnerSansChangement, () => true, () => false)

  const [index, setIndex] = useState(0)
  const [sectionsOuvertes, setSectionsOuvertes] = useState(false)
  const [sortie, setSortie] = useState(false)

  // Écran gardé allumé : le bilan est mené face à la personne.
  useEcranAllume(true)

  const { donnees, statut, modifier, sauvegarder } = useEnregistrementAuto<DonneesPrevention>(initial, (d) =>
    enregistrerFicheEntretien(ficheId, d)
  )

  const idTitre = useId()
  const conteneurRef = useRef<HTMLDivElement>(null)
  const titreRef = useRef<HTMLHeadingElement>(null)

  // Plein écran : la page derrière ne défile pas.
  useEffect(() => {
    const precedent = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = precedent
    }
  }, [])

  const etape = ETAPES[index]
  const sectionIndex = SECTION_DE_ETAPE[index] ?? SECTIONS.length - 1
  const estFin = etape === 'fin'

  useEffect(() => {
    titreRef.current?.focus()
    conteneurRef.current?.querySelector<HTMLElement>('[data-defilement]')?.scrollTo({ top: 0 })
  }, [index, monte])

  const progression = useMemo(
    () =>
      SECTIONS.map((s) => {
        const renseignees = s.etapes.filter((e) => etapeRenseignee(donnees, e)).length
        return { titre: s.titre, renseignees, total: s.etapes.length }
      }),
    [donnees]
  )

  const age = calculerAge(donnees.patient.naissance, donnees.patient.date)
  const tranche = trancheDuBilan(donnees)
  const plan = planDuBilan(donnees)

  function aller(cible: number) {
    setIndex(Math.min(Math.max(cible, 0), ETAPES.length - 1))
    void sauvegarder()
  }

  const signalerNavigation = useFermerAvecRetour(true, () => {
    if (document.querySelectorAll('[aria-modal="true"]').length > 1) return
    void quitter()
  })

  async function quitter() {
    if (sortie) return
    setSortie(true)
    const ok = await sauvegarder()
    if (!ok) {
      setSortie(false)
      toast({ type: 'erreur', message: 'Le bilan n’a pas pu être enregistré. Réessayez avant de quitter.' })
      return
    }
    signalerNavigation()
    router.push(`/entretiens-pharmaceutiques/${typeEntretienId}`)
  }

  function surKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Tab') {
      const focusables = Array.from(conteneurRef.current?.querySelectorAll<HTMLElement>(SELECTEUR_FOCUSABLE) ?? [])
      if (focusables.length === 0) return
      const premier = focusables[0]
      const dernier = focusables[focusables.length - 1]
      const actif = document.activeElement
      if (e.shiftKey && (actif === premier || actif === titreRef.current)) {
        e.preventDefault()
        dernier.focus()
      } else if (!e.shiftKey && actif === dernier) {
        e.preventDefault()
        premier.focus()
      }
    }
  }

  // --- Mises à jour du bilan -------------------------------------------------

  const changerPatient = (cle: keyof PatientPrevention, valeur: string) =>
    modifier((d) => ({ ...d, patient: { ...d.patient, [cle]: valeur } }))

  const changerQuestionnaire = <C extends keyof QuestionnairePrevention>(cle: C, valeur: QuestionnairePrevention[C]) =>
    modifier((d) => ({ ...d, questionnaire: { ...d.questionnaire, [cle]: valeur } }))

  const basculerTheme = (theme: ThemePrevention) =>
    modifier((d) => {
      const choisis = d.questionnaire.themes
      const coche = choisis.includes(theme)
      if (!coche && choisis.length >= NB_THEMES_MAX) return d
      const themes = THEMES_QUESTIONNAIRE.map((t) => t.cle).filter((cle) => (cle === theme ? !coche : choisis.includes(cle)))
      return { ...d, questionnaire: { ...d.questionnaire, themes } }
    })

  const changerLigne = (id: string, champs: Partial<LignePlan>) =>
    modifier((d) => {
      const t = trancheDuBilan(d)
      const courant = planDuBilan(d)
      if (!t || !courant) return d
      const lignes = courant.lignes.map((l) => (l.id === id ? { ...l, ...champs } : l))
      return { ...d, plans: { ...d.plans, [t]: { ...courant, lignes } } }
    })

  const changerSuivi = (suivi: string) =>
    modifier((d) => {
      const t = trancheDuBilan(d)
      const courant = planDuBilan(d)
      if (!t || !courant) return d
      return { ...d, plans: { ...d.plans, [t]: { ...courant, suivi } } }
    })

  const nomPatient = `${donnees.patient.nom} ${donnees.patient.prenom}`.trim() || 'Personne sans nom'

  if (!monte) return null

  const contenu = (
    <div
      ref={conteneurRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={idTitre}
      onKeyDown={surKeyDown}
      className="fixed inset-0 z-50 flex flex-col bg-bg"
    >
      <header inert={sectionsOuvertes} className="shrink-0 border-b border-border bg-surface px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-8">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold text-ink" title={nomType}>{nomPatient}</p>
              <p className="truncate text-[12px] text-muted">{estFin ? 'Fin du bilan' : SECTIONS[sectionIndex].titre}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <IndicateurEnregistrement statut={statut} onReessayer={() => void sauvegarder()} />
              <button
                type="button"
                onClick={() => void quitter()}
                aria-disabled={sortie}
                className={`flex min-h-11 items-center rounded-xl border border-border bg-surface px-3.5 text-[13px] font-semibold text-ink aria-disabled:opacity-60 ${CLASSE_FOCUS}`}
              >
                {sortie ? 'Enregistrement…' : 'Quitter'}
              </button>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSectionsOuvertes(true)}
              className={`-my-1.5 flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-2 text-[13px] font-semibold tabular-nums text-ink hover:bg-neutral-soft ${CLASSE_FOCUS}`}
              aria-label={`Sections du bilan. ${estFin ? 'Bilan terminé' : `Étape ${index + 1} sur ${ETAPES.length - 1}`}`}
            >
              <Icone nom="script" taille={16} className="text-muted" />
              {estFin ? 'Terminé' : `${index + 1} / ${ETAPES.length - 1}`}
            </button>
            {/* Une barre par section, cliquable : la zone de clic fait 44 px de haut
                et occupe toute la largeur de sa part (les barres se touchent par leur
                zone, pas par leur trait) ; le trait, lui, reste fin. */}
            <div role="group" aria-label="Aller à une section" className="-mx-0.5 flex min-w-0 flex-1">
              {progression.map((p, i) => {
                const courante = !estFin && i === sectionIndex
                return (
                  <button
                    key={p.titre}
                    type="button"
                    onClick={() => aller(INDEX_PREMIERE_ETAPE_SECTION[i])}
                    aria-current={courante ? 'step' : undefined}
                    aria-label={`${p.titre} : ${p.renseignees} étape${p.renseignees > 1 ? 's' : ''} renseignée${p.renseignees > 1 ? 's' : ''} sur ${p.total}`}
                    title={p.titre}
                    className={`group -my-2 flex min-h-11 min-w-0 flex-1 items-center rounded-lg px-0.5 ${CLASSE_FOCUS}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-2 w-full rounded-full motion-safe:transition-[height,background-color] motion-safe:duration-150 group-hover:h-3 group-active:h-3 ${
                        courante ? 'bg-primary' : p.renseignees === p.total ? 'bg-green' : 'bg-track'
                      }`}
                    />
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </header>

      <p inert={sectionsOuvertes} role="status" aria-live="polite" className="sr-only">
        {estFin ? 'Fin du bilan.' : `Étape ${index + 1} sur ${ETAPES.length - 1} : ${TITRES[etape]}`}
      </p>

      <div data-defilement inert={sectionsOuvertes} className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-8">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
          <h2
            id={idTitre}
            ref={titreRef}
            tabIndex={-1}
            className="text-balance text-[20px] font-bold leading-snug text-ink focus:outline-none"
          >
            {TITRES[etape]}
          </h2>

          {etape === 'patient' && (
            <EtapePatient
              patient={donnees.patient}
              age={age}
              trancheChoisie={donnees.trancheChoisie}
              onChanger={changerPatient}
              onChoisirTranche={(t) => modifier((d) => ({ ...d, trancheChoisie: t }))}
            />
          )}

          {etape === 'mesures' && <EtapeMesures q={donnees.questionnaire} onChanger={changerQuestionnaire} />}

          {etape === 'themes' && <EtapeThemes themes={donnees.questionnaire.themes} onBasculer={basculerTheme} />}

          {etape === 'plan' &&
            (plan ? (
              <EtapePlan key={tranche} lignes={plan.lignes} tranche={tranche} onChanger={changerLigne} />
            ) : (
              <PlanIndisponible />
            ))}

          {etape === 'suivi' && (
            <div className="flex flex-col gap-3">
              {plan ? <ChampZone label="Modalités de suivi" valeur={plan.suivi} onChanger={changerSuivi} lignes={3} /> : <PlanIndisponible />}
              <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl bg-surface px-3.5 py-3 text-[14px] leading-snug text-ink shadow-card">
                <input
                  type="checkbox"
                  checked={donnees.opposition}
                  onChange={(e) => modifier((d) => ({ ...d, opposition: e.target.checked }))}
                  className={`size-5 shrink-0 accent-primary ${CLASSE_FOCUS}`}
                />
                <span>La personne s’oppose à ce que ce document soit communiqué à son médecin traitant.</span>
              </label>
            </div>
          )}

          {etape === 'fin' && (
            <EtapeFin
              donnees={donnees}
              typeEntretienId={typeEntretienId}
              ficheId={ficheId}
              tranche={tranche}
              enregistre={statut === 'enregistre'}
            />
          )}
        </div>
      </div>

      <footer inert={sectionsOuvertes} className="shrink-0 border-t border-border bg-surface px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-8">
        <div className="mx-auto flex w-full max-w-2xl gap-2">
          <button
            type="button"
            onClick={() => aller(index - 1)}
            disabled={index === 0}
            className={`${CLASSE_BOUTON_SECONDAIRE} min-h-14 flex-1`}
          >
            Précédent
          </button>
          {estFin ? (
            <button
              type="button"
              onClick={() => void quitter()}
              aria-disabled={sortie}
              className={`${CLASSE_BOUTON_PRIMAIRE} min-h-14 flex-1 aria-disabled:opacity-50`}
            >
              {sortie ? 'Enregistrement…' : 'Fermer'}
            </button>
          ) : (
            <button type="button" onClick={() => aller(index + 1)} className={`${CLASSE_BOUTON_PRIMAIRE} min-h-14 flex-1`}>
              {index === ETAPES.length - 2 ? 'Terminer' : 'Suivant'}
            </button>
          )}
        </div>
      </footer>

      {sectionsOuvertes && (
        <ListeSections
          progression={progression}
          sectionCourante={estFin ? -1 : sectionIndex}
          onChoisir={(i) => {
            aller(INDEX_PREMIERE_ETAPE_SECTION[i])
            setSectionsOuvertes(false)
          }}
          onFermer={() => setSectionsOuvertes(false)}
        />
      )}
    </div>
  )

  return createPortal(contenu, document.body)
}

// --- Champs ----------------------------------------------------------------------

function ChampZone({
  label,
  valeur,
  onChanger,
  lignes = 4,
}: {
  label: string
  valeur: string
  onChanger: (v: string) => void
  lignes?: number
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold text-muted">
        {label}
      </label>
      <textarea
        id={id}
        value={valeur}
        onChange={(e) => onChanger(e.target.value)}
        rows={lignes}
        className={`${CLASSE_CHAMP} resize-y leading-relaxed`}
      />
    </div>
  )
}

// --- Étapes --------------------------------------------------------------------------

function EtapePatient({
  patient,
  age,
  trancheChoisie,
  onChanger,
  onChoisirTranche,
}: {
  patient: PatientPrevention
  age: number | null
  trancheChoisie: TranchePrevention | ''
  onChanger: (cle: keyof PatientPrevention, valeur: string) => void
  onChoisirTranche: (tranche: TranchePrevention | '') => void
}) {
  const idTranche = useId()
  const trancheAge = trancheDepuisAge(age)
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <ChampLigne label="Nom" valeur={patient.nom} onChanger={(v) => onChanger('nom', v)} />
        <ChampLigne label="Prénom" valeur={patient.prenom} onChanger={(v) => onChanger('prenom', v)} />
      </div>
      <ChampLigne label="Date de naissance" type="date" valeur={patient.naissance} onChanger={(v) => onChanger('naissance', v)} />
      <p role="status" className="rounded-xl bg-neutral-soft px-3 py-2.5 text-[13px] text-ink">
        {age === null
          ? 'Renseignez la date de naissance pour connaître la tranche d’âge.'
          : trancheAge
            ? `${age} ans · plan de la tranche ${trancheAge} ans.`
            : `${age} ans · hors des tranches du bilan : choisissez le modèle de plan ci-dessous.`}
      </p>
      {!trancheAge && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={idTranche} className="text-[13px] font-semibold text-muted">
            Modèle de plan
          </label>
          <select
            id={idTranche}
            value={trancheChoisie}
            onChange={(e) => onChoisirTranche(e.target.value as TranchePrevention | '')}
            className={CLASSE_CHAMP}
          >
            <option value="">À choisir</option>
            {TRANCHES_PREVENTION.map((t) => (
              <option key={t} value={t}>
                {t} ans
              </option>
            ))}
          </select>
        </div>
      )}
      <ChampLigne label="Date de l’entretien" type="date" valeur={patient.date} onChanger={(v) => onChanger('date', v)} />
    </div>
  )
}

function EtapeMesures({
  q,
  onChanger,
}: {
  q: QuestionnairePrevention
  onChanger: <C extends keyof QuestionnairePrevention>(cle: C, valeur: QuestionnairePrevention[C]) => void
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <ChampLigne label="Poids (kg)" valeur={q.poids} onChanger={(v) => onChanger('poids', v)} inputMode="decimal" />
        <ChampLigne label="Taille (cm)" valeur={q.taille} onChanger={(v) => onChanger('taille', v)} inputMode="numeric" />
      </div>
      <ChampLigne label="De quand date votre dernier vaccin ?" valeur={q.dernierVaccin} onChanger={(v) => onChanger('dernierVaccin', v)} />
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-[13px] font-semibold text-muted">Souhaitez-vous que l’on vous prenne la tension ?</legend>
        <div className="grid grid-cols-2 gap-2">
          {(['oui', 'non'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={q.tension === v}
              onClick={() => onChanger('tension', q.tension === v ? '' : v)}
              className={`${q.tension === v ? CLASSE_BOUTON_PRIMAIRE : CLASSE_BOUTON_SECONDAIRE} min-h-12`}
            >
              {v === 'oui' ? 'Oui' : 'Non'}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  )
}

function EtapeThemes({
  themes,
  onBasculer,
}: {
  themes: ThemePrevention[]
  onBasculer: (theme: ThemePrevention) => void
}) {
  const complet = themes.length >= NB_THEMES_MAX
  return (
    <div className="flex flex-col gap-3">
      <p role="status" className="text-[13.5px] leading-snug text-muted">
        Jusqu’à {NB_THEMES_MAX} thèmes que la personne souhaite aborder · {themes.length} sur {NB_THEMES_MAX} cochés.
      </p>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {THEMES_QUESTIONNAIRE.map((t) => {
          const coche = themes.includes(t.cle)
          const bloque = complet && !coche
          return (
            <li key={t.cle} className={`rounded-2xl shadow-card ${coche ? 'bg-primary-soft' : 'bg-surface'} ${bloque ? 'opacity-50' : ''}`}>
              <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl px-3.5 py-3 text-[14px] leading-snug text-ink">
                <input
                  type="checkbox"
                  checked={coche}
                  aria-disabled={bloque}
                  onChange={() => onBasculer(t.cle)}
                  className={`size-5 shrink-0 accent-primary ${CLASSE_FOCUS}`}
                />
                <span>{t.libelle}</span>
              </label>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function PlanIndisponible() {
  return (
    <p className="rounded-xl bg-neutral-soft px-3 py-2.5 text-[13px] text-ink">
      Renseignez la date de naissance, ou choisissez un modèle de plan à l’étape « La personne ».
    </p>
  )
}

const CHAMPS_LIGNE = [
  { cle: 'priorite', libelle: 'Priorité en santé' },
  { cle: 'freins', libelle: 'Freins rencontrés' },
  { cle: 'conseils', libelle: 'Conseils, modalités pratiques' },
  { cle: 'ressources', libelle: 'Ressources et intervenants' },
] as const

function EtapePlan({
  lignes,
  tranche,
  onChanger,
}: {
  lignes: LignePlan[]
  tranche: TranchePrevention | null
  onChanger: (id: string, champs: Partial<LignePlan>) => void
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[13.5px] leading-snug text-muted">
        Pré-rempli pour les {tranche} ans. Modifiez les textes, et décochez les lignes qui ne concernent pas la personne.
      </p>
      <ul className="flex flex-col gap-3">
        {lignes.map((l) => (
          <li key={l.id} className="flex flex-col gap-2 rounded-2xl bg-surface p-3 shadow-card">
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[14.5px] font-bold text-ink">
              <input
                type="checkbox"
                checked={l.retenue}
                onChange={(e) => onChanger(l.id, { retenue: e.target.checked })}
                className={`size-5 shrink-0 accent-primary ${CLASSE_FOCUS}`}
              />
              <span>{l.priorite || 'Ligne sans titre'}</span>
            </label>
            {l.retenue &&
              CHAMPS_LIGNE.map((c) => (
                <ChampZone
                  key={c.cle}
                  label={c.libelle}
                  valeur={l[c.cle]}
                  onChanger={(v) => onChanger(l.id, { [c.cle]: v })}
                  lignes={c.cle === 'conseils' ? 3 : 2}
                />
              ))}
          </li>
        ))}
      </ul>
    </div>
  )
}

function EtapeFin({
  donnees,
  typeEntretienId,
  ficheId,
  tranche,
  enregistre,
}: {
  donnees: DonneesPrevention
  typeEntretienId: string
  ficheId: string
  tranche: TranchePrevention | null
  // Les PDF sont générés depuis la base : attendre la fin de l'enregistrement.
  enregistre: boolean
}) {
  const toast = useToast()
  const [ajoute, setAjoute] = useState(false)
  const [isPending, startTransition] = useTransition()
  const idAideJournal = useId()
  const nom = `${donnees.patient.nom.trim()} ${donnees.patient.prenom.trim()}`.trim()

  function ajouterAuJournal() {
    if (!nom || isPending || ajoute) return
    const formData = new FormData()
    formData.set('type_entretien_id', typeEntretienId)
    formData.set('patient_nom', nom)
    formData.set('date_entretien', donnees.patient.date)
    startTransition(async () => {
      try {
        await creerEntreeJournal(formData)
        setAjoute(true)
        toast({ type: 'succes', message: 'Entretien ajouté au journal.' })
      } catch (err) {
        toast({ type: 'erreur', message: err instanceof Error ? err.message : 'Échec de l’enregistrement.' })
      }
    })
  }

  return (
    <div className="flex flex-col gap-4">
      {enregistre ? (
        <PreventionDocuments base={`/entretiens-pharmaceutiques/${typeEntretienId}/prevention/${ficheId}`} tranche={tranche} />
      ) : (
        <p role="status" className="rounded-xl bg-neutral-soft px-3 py-3 text-[13.5px] text-ink">
          Enregistrement du bilan avant de préparer les documents…
        </p>
      )}

      <div className="flex flex-col gap-2 rounded-2xl bg-surface p-3.5 shadow-card">
        <h3 className="text-[15px] font-bold text-ink">Journal des entretiens</h3>
        <p className="text-[13px] leading-relaxed text-muted">
          Ajoutez une ligne (personne, date, type d’entretien) au journal. Le contenu du bilan n’y est pas copié.
        </p>
        <button
          type="button"
          onClick={ajouterAuJournal}
          aria-disabled={isPending || ajoute || !nom}
          aria-describedby={nom ? undefined : idAideJournal}
          className={`${CLASSE_BOUTON_SECONDAIRE} aria-disabled:opacity-50`}
        >
          {ajoute ? 'Ajouté au journal' : isPending ? 'Enregistrement…' : 'Ajouter au journal'}
        </button>
        {!nom && <p id={idAideJournal} className="text-[12px] text-muted">Renseignez le nom de la personne pour l’ajouter au journal.</p>}
      </div>
    </div>
  )
}
