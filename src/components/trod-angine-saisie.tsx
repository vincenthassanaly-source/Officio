'use client'

import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { useRouter } from 'next/navigation'
import { enregistrerTrodAngine } from '@/app/actions/trod-angine'
import { useHeureEtPharmacien } from '@/lib/use-heure-et-pharmacien'
import {
  ANTIBIOTIQUES,
  antibiotiqueDelivre,
  CRITERES_EXCLUSION,
  CRITERES_MAC_ISAAC,
  ETAPES_TROD,
  LIBELLES_ALLERGIE,
  SIGNES_GRAVITE,
  antibiotiquesProposes,
  bonDisponible,
  changerAge,
  changerAllergie,
  changerBon,
  changerMesure,
  doseEnTexte,
  indicationMacIsaac,
  pointAgeMacIsaac,
  scoreMacIsaac,
  nombreCriteresExclusion,
  nombreSignesGravite,
  poidsEnKg,
  typeBonEffectif,
  ageEnAnnees,
  type Allergie,
  type DonneesTrodAngine,
  type IdAntibiotique,
  type IdCritereMacIsaac,
  type IdExclusion,
  type IdGravite,
  type MesuresTrod,
  type PatientTrod,
  type ResultatTrod,
  type Sexe,
  type TypeBon,
} from '@/lib/trod-angine'
import { useEnregistrementAuto } from '@/lib/use-enregistrement-auto'
import { useFermerAvecRetour } from '@/lib/use-fermer-avec-retour'
import { useEcranAllume } from '@/lib/use-ecran-allume'
import { ouvrirDocumentDansOnglet } from '@/lib/ouvrir-document-onglet'
import { imprimerPdf, telechargerPdf } from '@/lib/pdf-sortie'
import { useToast } from '@/components/ui/toast-provider'
import { ChampLigne, ChampTexte } from '@/components/bpm-saisie'
import { CLASSE_BOUTON_SECONDAIRE } from '@/components/entretien-ui'
import {
  Bandeau,
  BoutonsDocument,
  CadreSaisie,
  LigneCase,
  LigneChoix,
  type ModePdf,
} from '@/components/trod-saisie-ui'

const SELECTEUR_FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'

// Les raccourcis « Aller aux documents » passent par la validation (antibiotique, pharmacien).
const INDEX_VALIDATION = ETAPES_TROD.findIndex((e) => e.id === 'validation')

function sabonnerSansChangement() {
  return () => {}
}

// Saisie du TROD angine, un écran à la fois, en plein écran (même cadre que les
// fiches opioïdes et BPM). Tout est enregistré automatiquement ; passer un écran
// sans répondre n'est jamais bloqué : les réponses pré-cochent le compte rendu,
// que le pharmacien corrige à la dernière étape.
export function TrodAngineSaisie({
  ficheId,
  initial,
}: {
  ficheId: string
  initial: DonneesTrodAngine
}) {
  const router = useRouter()
  const toast = useToast()
  const monte = useSyncExternalStore(sabonnerSansChangement, () => true, () => false)

  const [index, setIndex] = useState(0)
  const [sortie, setSortie] = useState(false)

  // Écran gardé allumé : la fiche est remplie face au patient.
  useEcranAllume(true)

  const { donnees, statut, modifier, sauvegarder } = useEnregistrementAuto<DonneesTrodAngine>(initial, (d) =>
    enregistrerTrodAngine(ficheId, d)
  )

  // Heure du jour et dernier nom de pharmacien saisi, repris d'une fiche à l'autre.
  useHeureEtPharmacien(donnees.patient.heure, donnees.pharmacien, (heure, pharmacien) =>
    modifier((d) => ({
      ...d,
      patient: { ...d.patient, heure: d.patient.heure || heure },
      pharmacien: d.pharmacien || pharmacien,
    }))
  )

  // TROD positif sans allergie renseignée : « pas d'allergie » (amoxicilline) est
  // présélectionnée, pour que l'attestation et le bon se remplissent sans autre clic.
  // Concerne aussi les fiches ouvertes avant cette règle. Le pharmacien peut changer.
  const sansAllergie = donnees.trod === 'positif' && donnees.allergie === null
  useEffect(() => {
    if (sansAllergie) modifier((d) => (d.trod === 'positif' && d.allergie === null ? changerAllergie(d, 'aucune') : d))
  }, [sansAllergie, modifier])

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

  const etape = ETAPES_TROD[index]

  useEffect(() => {
    titreRef.current?.focus()
    conteneurRef.current?.querySelector<HTMLElement>('[data-defilement]')?.scrollTo({ top: 0 })
  }, [index, monte])

  function aller(cible: number) {
    setIndex(Math.min(Math.max(cible, 0), ETAPES_TROD.length - 1))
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
      toast({ type: 'erreur', message: 'La fiche n’a pas pu être enregistrée. Réessayez avant de quitter.' })
      return
    }
    signalerNavigation()
    router.push('/trod')
  }

  function surKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'Tab') return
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

  // --- Mises à jour de la fiche -------------------------------------------------

  function changerPatient(cle: keyof PatientTrod, valeur: string) {
    if (cle === 'age') return modifier((d) => changerAge(d, valeur))
    const propre = cle === 'poids' ? valeur.replace(/[^\d.,]/g, '').slice(0, 6) : valeur
    modifier((d) => ({ ...d, patient: { ...d.patient, [cle]: propre } }))
  }

  const changerLaMesure = (cle: keyof MesuresTrod, valeur: string) =>
    modifier((d) => changerMesure(d, cle, valeur.replace(/[^\d.,]/g, '').slice(0, 6)))

  const basculerGravite = (id: IdGravite) =>
    modifier((d) => ({ ...d, gravite: { ...d.gravite, [id]: !d.gravite[id] } }))

  const basculerExclusion = (id: IdExclusion) =>
    modifier((d) => ({ ...d, exclusions: { ...d.exclusions, [id]: !d.exclusions[id] } }))

  const basculerCritereMacIsaac = (id: IdCritereMacIsaac) =>
    modifier((d) => ({
      ...d,
      macisaac: { ...d.macisaac, criteres: { ...d.macisaac.criteres, [id]: !d.macisaac.criteres[id] } },
    }))

  // Aperçu (onglet), téléchargement ou impression d'un document. La fiche est
  // d'abord enregistrée : le PDF est toujours généré d'après la dernière saisie.
  // Un seul document à la fois : un second appui pendant la génération est ignoré
  // (le bouton reste focalisable, signalé par aria-busy / aria-disabled).
  const [pdfEnCours, setPdfEnCours] = useState<{ chemin: CheminPdf; mode: ModePdf } | null>(null)
  const pdfEnCoursRef = useRef(false)

  async function sortiePdf(chemin: CheminPdf, mode: ModePdf) {
    if (pdfEnCoursRef.current) return
    pdfEnCoursRef.current = true
    setPdfEnCours({ chemin, mode })
    const url = `/trod-angine/${ficheId}/${chemin}`
    try {
      if (mode === 'apercu') {
        const resultat = await ouvrirDocumentDansOnglet(async () => {
          const ok = await sauvegarder()
          if (!ok) throw new Error('La fiche n’a pas pu être enregistrée : le document ne peut pas être généré.')
          return url
        })
        if (!resultat.succes) toast({ type: 'erreur', message: resultat.message })
        return
      }
      const ok = await sauvegarder()
      if (!ok) throw new Error('La fiche n’a pas pu être enregistrée : le document ne peut pas être généré.')
      if (mode === 'telecharger') await telechargerPdf(`${url}?telecharger=1`)
      else await imprimerPdf(url)
    } catch (err) {
      toast({ type: 'erreur', message: err instanceof Error ? err.message : 'Impossible de générer le document.' })
    } finally {
      pdfEnCoursRef.current = false
      setPdfEnCours(null)
    }
  }

  const nomPatient = `${donnees.patient.nom} ${donnees.patient.prenom}`.trim() || 'Patient sans nom'

  if (!monte) return null

  return (
    <CadreSaisie
      conteneurRef={conteneurRef}
      titreRef={titreRef}
      idTitre={idTitre}
      sousTitre="TROD angine"
      nomPatient={nomPatient}
      statut={statut}
      onReessayer={() => void sauvegarder()}
      onQuitter={() => void quitter()}
      sortie={sortie}
      etapes={ETAPES_TROD}
      index={index}
      onPrecedent={() => aller(index - 1)}
      onSuivant={() => aller(index + 1)}
      libelleSuivant={etape.id === 'validation' ? 'Aller aux documents' : undefined}
      surKeyDown={surKeyDown}
    >
      {etape.id === 'patient' && <EtapePatient patient={donnees.patient} onChanger={changerPatient} />}

      {etape.id === 'macisaac' && (
        <EtapeMacIsaac
          donnees={donnees}
          onBasculer={basculerCritereMacIsaac}
        />
      )}

      {etape.id === 'gravite' && (
        <EtapeGravite
          donnees={donnees}
          onMesure={changerLaMesure}
          onBasculer={basculerGravite}
          onPrecision={(v) => modifier((d) => ({ ...d, gravite_precision: v }))}
          onAllerDocuments={() => aller(INDEX_VALIDATION)}
        />
      )}

      {etape.id === 'exclusions' && (
        <EtapeExclusions
          donnees={donnees}
          onBasculer={basculerExclusion}
          onAllerDocuments={() => aller(INDEX_VALIDATION)}
        />
      )}

      {etape.id === 'trod' && (
        <EtapeTrod
          donnees={donnees}
          onChoisir={(trod) => modifier((d) => ({ ...d, trod }))}
          onTest={(cle, valeur) => modifier((d) => ({ ...d, test: { ...d.test, [cle]: valeur } }))}
        />
      )}

      {etape.id === 'antibiotique' && (
        <EtapeAntibiotique
          donnees={donnees}
          onAllergie={(a) => modifier((d) => changerAllergie(d, a))}
          onBon={(b) => modifier((d) => changerBon(d, b))}
          onAntibiotique={(antibiotique) => modifier((d) => ({ ...d, antibiotique }))}
        />
      )}

      {etape.id === 'validation' && (
        <EtapeValidation
          donnees={donnees}
          choix={{
            onAllergie: (a) => modifier((d) => changerAllergie(d, a)),
            onBon: (b) => modifier((d) => changerBon(d, b)),
            onAntibiotique: (antibiotique) => modifier((d) => ({ ...d, antibiotique })),
          }}
          onAllerTrod={() => aller(ETAPES_TROD.findIndex((e) => e.id === 'trod'))}
          onPointsDivers={(v) => modifier((d) => ({ ...d, points_divers: v }))}
          onPharmacien={(v) => modifier((d) => ({ ...d, pharmacien: v }))}
        />
      )}

      {etape.id === 'documents' && (
        <EtapeDocuments donnees={donnees} onSortie={(chemin, mode) => void sortiePdf(chemin, mode)} pdfEnCours={pdfEnCours} />
      )}
    </CadreSaisie>
  )
}

// --- Étapes ------------------------------------------------------------------------------------

function EtapePatient({
  patient,
  onChanger,
}: {
  patient: PatientTrod
  onChanger: (cle: keyof PatientTrod, valeur: string) => void
}) {
  const age = patient.age === '' ? null : Number(patient.age)
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <ChampLigne label="Nom" valeur={patient.nom} onChanger={(v) => onChanger('nom', v)} autoComplete="off" />
        <ChampLigne label="Prénom" valeur={patient.prenom} onChanger={(v) => onChanger('prenom', v)} autoComplete="off" />
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-[13px] font-semibold text-ink">Sexe</legend>
        <ul className="grid grid-cols-2 gap-2">
          {(['femme', 'homme'] as Sexe[]).map((sexe) => (
            <LigneChoix
              key={sexe}
              nom="sexe"
              libelle={sexe === 'femme' ? 'Femme' : 'Homme'}
              coche={patient.sexe === sexe}
              onChoisir={() => onChanger('sexe', sexe)}
            />
          ))}
        </ul>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <ChampLigne label="Âge (ans)" valeur={patient.age} onChanger={(v) => onChanger('age', v)} inputMode="numeric" />
        <ChampLigne label="Poids (kg)" valeur={patient.poids} onChanger={(v) => onChanger('poids', v)} inputMode="decimal" />
      </div>
      <p className="-mt-1 text-[12.5px] leading-snug text-muted">
        Le poids sert à calculer la dose de l’antibiotique chez l’enfant. L’âge donne le point d’âge du score de Mac Isaac
        et l’année de naissance de l’attestation ; il coche « âge &lt; 10 ans » parmi les critères d’exclusion.
      </p>
      {age !== null && age < 18 && (
        <ChampLigne
          label="Patient mineur : autorisation donnée par (nom du parent)"
          valeur={patient.autorisation}
          onChanger={(v) => onChanger('autorisation', v)}
          autoComplete="off"
        />
      )}
      <div className="grid grid-cols-2 gap-3">
        <ChampLigne label="Date" type="date" valeur={patient.date} onChanger={(v) => onChanger('date', v)} />
        <ChampLigne label="Heure" type="time" valeur={patient.heure} onChanger={(v) => onChanger('heure', v)} />
      </div>
    </div>
  )
}

function EtapeMacIsaac({
  donnees,
  onBasculer,
}: {
  donnees: DonneesTrodAngine
  onBasculer: (id: IdCritereMacIsaac) => void
}) {
  const score = scoreMacIsaac(donnees)
  const indication = indicationMacIsaac(donnees)
  const age = ageEnAnnees(donnees)
  const pointAge = pointAgeMacIsaac(donnees)

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13.5px] leading-snug text-muted">
        Cochez ce que vous constatez : chaque critère vaut 1 point. Score ≥ 2 : le TROD est indiqué. Score &lt; 2 : pas
        d’antibiotique selon la HAS.
      </p>
      <ul className="flex flex-col gap-2">
        {CRITERES_MAC_ISAAC.map((c) => (
          <LigneCase
            key={c.id}
            libelle={c.libelle}
            coche={donnees.macisaac.criteres[c.id]}
            onBasculer={() => onBasculer(c.id)}
          />
        ))}
      </ul>

      <section className="flex flex-col gap-2" aria-labelledby="titre-age-macisaac">
        <h3 id="titre-age-macisaac" className="text-[14.5px] font-bold text-ink">
          Point d’âge
        </h3>
        {age === null ? (
          <Bandeau ton="info">
            Âge non renseigné (ou moins de 3 ans) : revenez à la première étape pour calculer le score.
          </Bandeau>
        ) : (
          <p className="text-[13.5px] text-ink">
            {age} ans (protocole FSPP : +1 de 3 à 15 ans, 0 de 15 à 44 ans, −1 dès 45 ans) :{' '}
            <span className="font-semibold">{pointAge === 0 ? '0 point' : `${(pointAge ?? 0) > 0 ? '+' : ''}${pointAge} point`}</span>
          </p>
        )}
      </section>

      {score === null ? (
        <p className="text-[13px] font-semibold text-muted">Score non calculable pour l’instant.</p>
      ) : (
        <Bandeau ton={indication === 'trod_indique' ? 'ok' : 'alerte'}>
          <p className="font-bold">Score de Mac Isaac : {score}</p>
          <p className="mt-1">
            {indication === 'trod_indique'
              ? 'Score ≥ 2 : le TROD est indiqué.'
              : 'Score < 2 : pas d’antibiotique selon la HAS. Vous pouvez tout de même poursuivre le parcours.'}
          </p>
        </Bandeau>
      )}
    </div>
  )
}

function EtapeGravite({
  donnees,
  onMesure,
  onBasculer,
  onPrecision,
  onAllerDocuments,
}: {
  donnees: DonneesTrodAngine
  onMesure: (cle: keyof MesuresTrod, valeur: string) => void
  onBasculer: (id: IdGravite) => void
  onPrecision: (valeur: string) => void
  onAllerDocuments: () => void
}) {
  const nb = nombreSignesGravite(donnees)
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13.5px] leading-snug text-muted">
        Mesurez, puis cochez ce que vous constatez. Les mesures hors seuil cochent les signes correspondants.
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <ChampLigne label="T° (°C)" valeur={donnees.mesures.temperature} onChanger={(v) => onMesure('temperature', v)} inputMode="decimal" />
        <ChampLigne label="PAS (mmHg)" valeur={donnees.mesures.pas} onChanger={(v) => onMesure('pas', v)} inputMode="numeric" />
        <ChampLigne label="FC (/min)" valeur={donnees.mesures.fc} onChanger={(v) => onMesure('fc', v)} inputMode="numeric" />
        <ChampLigne label="FR (/min)" valeur={donnees.mesures.fr} onChanger={(v) => onMesure('fr', v)} inputMode="numeric" />
      </div>
      <ul className="flex flex-col gap-2">
        {SIGNES_GRAVITE.map((s) => (
          <LigneCase key={s.id} libelle={s.libelle} coche={donnees.gravite[s.id]} onBasculer={() => onBasculer(s.id)} />
        ))}
      </ul>
      {donnees.gravite.endobuccal && (
        <ChampLigne
          label="Examen endo-buccal : précision (autre…)"
          valeur={donnees.gravite_precision}
          onChanger={onPrecision}
        />
      )}
      {nb > 0 ? (
        <Bandeau ton="alerte">
          <p className="font-bold">Signe de gravité : orienter le patient vers un médecin en urgence.</p>
          <p className="mt-1">Le patient est à adresser à un médecin en urgence, sans TROD à l’officine. Vous pouvez passer directement aux documents.</p>
          <button
            type="button"
            onClick={onAllerDocuments}
            className={`${CLASSE_BOUTON_SECONDAIRE} mt-2 min-h-11`}
          >
            Aller aux documents
          </button>
        </Bandeau>
      ) : (
        <p className="text-[13px] font-semibold text-muted">Aucun signe de gravité coché.</p>
      )}
    </div>
  )
}

function EtapeExclusions({
  donnees,
  onBasculer,
  onAllerDocuments,
}: {
  donnees: DonneesTrodAngine
  onBasculer: (id: IdExclusion) => void
  onAllerDocuments: () => void
}) {
  const nb = nombreCriteresExclusion(donnees)
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13.5px] leading-snug text-muted">
        Un seul critère suffit à écarter la prise en charge en officine. L’âge saisi a déjà coché ou non le premier.
      </p>
      <ul className="flex flex-col gap-2">
        {CRITERES_EXCLUSION.map((c) => (
          <LigneCase key={c.id} libelle={c.libelle} coche={donnees.exclusions[c.id]} onBasculer={() => onBasculer(c.id)} />
        ))}
      </ul>
      {nb > 0 ? (
        <Bandeau ton="alerte">
          <p className="font-bold">
            {nb} critère{nb > 1 ? 's' : ''} d’exclusion : conseiller de consulter son médecin traitant dans les 24 h.
          </p>
          <p className="mt-1">Pas de prise en charge en officine : aucun antibiotique ne sera délivré.</p>
          <button type="button" onClick={onAllerDocuments} className={`${CLASSE_BOUTON_SECONDAIRE} mt-2 min-h-11`}>
            Aller aux documents
          </button>
        </Bandeau>
      ) : (
        <p className="text-[13px] font-semibold text-muted">Aucun critère d’exclusion coché.</p>
      )}
    </div>
  )
}

function EtapeTrod({
  donnees,
  onChoisir,
  onTest,
}: {
  donnees: DonneesTrodAngine
  onChoisir: (r: ResultatTrod) => void
  onTest: (cle: 'marque' | 'lot' | 'peremption', valeur: string) => void
}) {
  const bloque = nombreSignesGravite(donnees) > 0 || nombreCriteresExclusion(donnees) > 0
  return (
    <div className="flex flex-col gap-4">
      {bloque && (
        <Bandeau ton="alerte">
          Un signe de gravité ou un critère d’exclusion est coché : le patient ne relève pas de la prise en charge en
          officine. Si vous avez tout de même réalisé le TROD, notez son résultat.
        </Bandeau>
      )}
      <section className="flex flex-col gap-3" aria-labelledby="titre-test-utilise">
        <h3 id="titre-test-utilise" className="text-[14.5px] font-bold text-ink">
          Test utilisé
        </h3>
        <ChampLigne label="Marque du test" valeur={donnees.test.marque} onChanger={(v) => onTest('marque', v)} autoComplete="off" />
        <div className="grid grid-cols-2 gap-3">
          <ChampLigne label="Numéro de lot" valeur={donnees.test.lot} onChanger={(v) => onTest('lot', v)} autoComplete="off" />
          <ChampLigne
            label="Date de péremption"
            valeur={donnees.test.peremption}
            onChanger={(v) => onTest('peremption', v)}
            autoComplete="off"
            placeholder="MM/AAAA"
          />
        </div>
      </section>
      <section className="flex flex-col gap-2" aria-labelledby="titre-resultat-trod">
        <h3 id="titre-resultat-trod" className="text-[14.5px] font-bold text-ink">
          Résultat
        </h3>
        <ul className="flex flex-col gap-2">
          <LigneChoix
            nom="trod"
            libelle="TROD positif"
            detail="Un antibiotique pourra être délivré (étape suivante)."
            coche={donnees.trod === 'positif'}
            onChoisir={() => onChoisir('positif')}
          />
          <LigneChoix
            nom="trod"
            libelle="TROD négatif"
            detail="Simple traitement symptomatique, avec conseil de consulter si les symptômes persistent."
            coche={donnees.trod === 'negatif'}
            onChoisir={() => onChoisir('negatif')}
          />
        </ul>
      </section>
      {donnees.trod === 'negatif' && (
        <Bandeau ton="info">
          TROD négatif : traitement symptomatique, sans antibiotique. Conseiller de consulter un médecin en cas de
          persistance des symptômes &gt; 72 h, d’aggravation ou de nouveaux symptômes.
        </Bandeau>
      )}
    </div>
  )
}

const OPTIONS_ALLERGIE: Allergie[] = ['aucune', 'penicillines', 'betalactamines']

type CheminPdf = 'dossier' | 'bon' | 'attestation'

type PropsChoixAntibiotique = {
  donnees: DonneesTrodAngine
  onAllergie: (a: Allergie) => void
  onBon: (b: TypeBon | null) => void
  onAntibiotique: (id: IdAntibiotique) => void
}

function EtapeAntibiotique(props: PropsChoixAntibiotique) {
  const { donnees } = props
  if (donnees.trod !== 'positif') {
    return (
      <Bandeau ton="info">
        {donnees.trod === 'negatif'
          ? 'TROD négatif : aucun antibiotique à délivrer.'
          : 'Renseignez le résultat du TROD à l’étape précédente : un antibiotique n’est proposé qu’après un TROD positif.'}
      </Bandeau>
    )
  }
  return <ChoixAntibiotique {...props} />
}

// Allergie, bon et antibiotique : utilisé à l'étape « Antibiotique » et, sous le
// bloc « traitement » de l'écran final. Le choix coche la molécule du bon.
function ChoixAntibiotique({ donnees, onAllergie, onBon, onAntibiotique }: PropsChoixAntibiotique) {
  const bon = typeBonEffectif(donnees)
  const age = ageEnAnnees(donnees)
  const proposes = donnees.allergie ? antibiotiquesProposes(donnees.allergie, bon) : []
  const poidsManquant = bon === 'enfant' && poidsEnKg(donnees) === null

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-2" aria-labelledby="titre-allergie">
        <h3 id="titre-allergie" className="text-[14.5px] font-bold text-ink">
          Allergie ou contre-indication
        </h3>
        <ul className="flex flex-col gap-2">
          {OPTIONS_ALLERGIE.map((a) => (
            <LigneChoix
              key={a}
              nom="allergie"
              libelle={LIBELLES_ALLERGIE[a]}
              coche={donnees.allergie === a}
              onChoisir={() => onAllergie(a)}
            />
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2" aria-labelledby="titre-bon">
        <h3 id="titre-bon" className="text-[14.5px] font-bold text-ink">
          Bon de prise en charge
        </h3>
        <ul className="flex flex-col gap-2">
          <LigneChoix
            nom="bon"
            libelle={`Selon l’âge : bon ${bon === 'enfant' ? 'enfant' : 'adulte'}`}
            detail={age === null ? 'Âge non renseigné : bon adulte par défaut.' : undefined}
            coche={donnees.bon === null}
            onChoisir={() => onBon(null)}
          />
          <LigneChoix nom="bon" libelle="Bon enfant (dose au poids)" coche={donnees.bon === 'enfant'} onChoisir={() => onBon('enfant')} />
          <LigneChoix nom="bon" libelle="Bon adulte" coche={donnees.bon === 'adulte'} onChoisir={() => onBon('adulte')} />
        </ul>
      </section>

      {donnees.allergie && (
        <section className="flex flex-col gap-2" aria-labelledby="titre-molecule">
          <h3 id="titre-molecule" className="text-[14.5px] font-bold text-ink">
            Antibiotique à délivrer
          </h3>
          {poidsManquant && (
            <Bandeau ton="alerte">Poids non renseigné : la dose ne peut pas être calculée. Revenez à la première étape.</Bandeau>
          )}
          <ul className="flex flex-col gap-2">
            {proposes.map((id) => (
              <LigneChoix
                key={id}
                nom="antibiotique"
                libelle={ANTIBIOTIQUES[id].nom}
                detail={ANTIBIOTIQUES[id][bon]?.texte}
                info={doseEnTexte(donnees, id)}
                coche={donnees.antibiotique === id}
                onChoisir={() => onAntibiotique(id)}
              />
            ))}
          </ul>
          <p className="text-[12.5px] leading-snug text-muted">
            Les doses calculées appliquent les mg/kg du bon : à vérifier avant de délivrer.
          </p>
        </section>
      )}
    </div>
  )
}

function EtapeValidation({
  donnees,
  onPointsDivers,
  onPharmacien,
  choix,
  onAllerTrod,
}: {
  choix: Omit<PropsChoixAntibiotique, 'donnees'>
  onAllerTrod: () => void
  donnees: DonneesTrodAngine
  onPointsDivers: (v: string) => void
  onPharmacien: (v: string) => void
}) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13.5px] leading-snug text-muted">
        Dernière vérification avant les documents : ils sont remplis d’après vos réponses. Le bouton « Aller aux
        documents » ouvre l’étape de téléchargement.
      </p>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-[20px] bg-surface p-4 text-[13.5px] shadow-card">
        <dt className="text-muted">Patient</dt>
        <dd className="font-semibold text-ink">{`${donnees.patient.nom} ${donnees.patient.prenom}`.trim() || 'Non renseigné'}</dd>
        <dt className="text-muted">TROD</dt>
        <dd className="font-semibold text-ink">
          {donnees.trod === 'positif' ? 'Positif' : donnees.trod === 'negatif' ? 'Négatif' : 'Non renseigné'}
        </dd>
        <dt className="text-muted">Antibiotique</dt>
        <dd className="font-semibold text-ink">
          {antibiotiqueDelivre(donnees) ? ANTIBIOTIQUES[antibiotiqueDelivre(donnees)!].nom : 'Aucun délivré'}
        </dd>
      </dl>

      {donnees.trod === 'positif' ? (
        <section className="flex flex-col gap-3 rounded-[20px] bg-surface p-4 shadow-card" aria-labelledby="titre-traitement">
          <h3 id="titre-traitement" className="text-[14.5px] font-bold text-ink">
            Traitement délivré
          </h3>
          <ChoixAntibiotique donnees={donnees} {...choix} />
        </section>
      ) : donnees.trod === null ? (
        <Bandeau ton="info">
          <p>Le résultat du TROD n’est pas renseigné : l’attestation sortira sans résultat coché.</p>
          <button type="button" onClick={onAllerTrod} className={`${CLASSE_BOUTON_SECONDAIRE} mt-2 min-h-11`}>
            Aller au résultat du TROD
          </button>
        </Bandeau>
      ) : null}

      <ChampTexte
        label="Conseils du pharmacien (imprimés sur l’attestation)"
        valeur={donnees.points_divers}
        onChanger={onPointsDivers}
      />

      <ChampLigne label="Nom du pharmacien" valeur={donnees.pharmacien} onChanger={onPharmacien} autoComplete="off" />
    </div>
  )
}

function EtapeDocuments({
  donnees,
  onSortie,
  pdfEnCours,
}: {
  donnees: DonneesTrodAngine
  onSortie: (chemin: CheminPdf, mode: ModePdf) => void
  pdfEnCours: { chemin: CheminPdf; mode: ModePdf } | null
}) {
  const bon = bonDisponible(donnees)

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13.5px] leading-snug text-muted">
        À scanner pour la Sécurité sociale : le bon de prise en charge de l’antibiotique délivré et l’attestation patient
        avec le score de Mac Isaac, remplis avec le tampon de l’officine.
      </p>

      <div className="flex flex-col gap-4 rounded-[20px] bg-surface p-4 shadow-card">
        <h3 className="text-[14.5px] font-bold text-ink">Documents remplis (PDF)</h3>
        <BoutonsDocument
          titre="Dossier à scanner (bon + attestation patient)"
          chemin="dossier"
          disponible
          onSortie={onSortie}
          enCours={pdfEnCours}
          principal
        />
        <BoutonsDocument titre="Bon de prise en charge" chemin="bon" disponible={bon} onSortie={onSortie} enCours={pdfEnCours} />
        {!bon && (
          <p className="text-[12.5px] leading-snug text-muted">
            Le bon n’est disponible que si un antibiotique est délivré (TROD positif et antibiotique choisi). Sans lui, le
            dossier ne contient que l’attestation.
          </p>
        )}
        <BoutonsDocument
          titre="Attestation patient (score de Mac Isaac)"
          chemin="attestation"
          disponible
          onSortie={onSortie}
          enCours={pdfEnCours}
        />
        <p className="text-[12.5px] leading-snug text-muted">
          Pour modifier un document, revenez aux étapes précédentes pour corriger les réponses : il est régénéré à chaque ouverture. Seule la
          signature du pharmacien reste à apposer à la main sur le bon.
        </p>
      </div>
    </div>
  )
}
