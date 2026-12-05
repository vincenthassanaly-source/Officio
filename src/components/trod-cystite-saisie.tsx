'use client'

import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { useRouter } from 'next/navigation'
import { enregistrerTrodCystite } from '@/app/actions/trod-cystite'
import {
  ANTIBIOTIQUES_CYSTITE,
  CRITERES_EXCLUSION_CYSTITE,
  CRITERES_URGENCE,
  ETAPES_CYSTITE,
  SYMPTOMES,
  antibiotiqueChoisi,
  antibiotiqueDelivreCystite,
  bonDisponibleCystite,
  changerAgeCystite,
  changerMesureCystite,
  conclusionBandelette,
  nombreExclusionsCystite,
  nombreSymptomes,
  nombreUrgences,
  type DonneesTrodCystite,
  type IdAntibiotiqueCystite,
  type IdExclusionCystite,
  type IdSymptome,
  type IdUrgence,
  type MesuresCystite,
  type ResultatBandelette,
} from '@/lib/trod-cystite'
import { useEnregistrementAuto } from '@/lib/use-enregistrement-auto'
import { useFermerAvecRetour } from '@/lib/use-fermer-avec-retour'
import { useEcranAllume } from '@/lib/use-ecran-allume'
import { useHeureEtPharmacien } from '@/lib/use-heure-et-pharmacien'
import { ouvrirDocumentDansOnglet } from '@/lib/ouvrir-document-onglet'
import { imprimerPdf, telechargerPdf } from '@/lib/pdf-sortie'
import { useToast } from '@/components/ui/toast-provider'
import { ChampLigne, ChampTexte } from '@/components/bpm-saisie'
import { CLASSE_BOUTON_SECONDAIRE } from '@/components/entretien-ui'
import { Bandeau, BoutonsDocument, CadreSaisie, LigneCase, LigneChoix, type ModePdf } from '@/components/trod-saisie-ui'

const SELECTEUR_FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'

// Les raccourcis « Aller aux documents » passent par la validation (antibiotique, pharmacien).
const INDEX_VALIDATION = ETAPES_CYSTITE.findIndex((e) => e.id === 'validation')

type CheminPdf = 'dossier' | 'bon' | 'fiche'

function sabonnerSansChangement() {
  return () => {}
}

// Saisie du TROD cystite, un écran à la fois, en plein écran (même cadre que le
// TROD angine). Tout est enregistré automatiquement ; passer un écran sans
// répondre n'est jamais bloqué : les réponses remplissent la fiche et le bon,
// que le pharmacien relit à la dernière étape.
export function TrodCystiteSaisie({ ficheId, initial }: { ficheId: string; initial: DonneesTrodCystite }) {
  const router = useRouter()
  const toast = useToast()
  const monte = useSyncExternalStore(sabonnerSansChangement, () => true, () => false)

  const [index, setIndex] = useState(0)
  const [sortie, setSortie] = useState(false)

  // Écran gardé allumé : la fiche est remplie face à la patiente.
  useEcranAllume(true)

  const { donnees, statut, modifier, sauvegarder } = useEnregistrementAuto<DonneesTrodCystite>(initial, (d) =>
    enregistrerTrodCystite(ficheId, d)
  )

  // Heure du jour et dernier nom de pharmacien saisi, repris d'une fiche à l'autre.
  useHeureEtPharmacien(donnees.patient.heure, donnees.pharmacien, (heure, pharmacien) =>
    modifier((d) => ({
      ...d,
      patient: { ...d.patient, heure: d.patient.heure || heure },
      pharmacien: d.pharmacien || pharmacien,
    }))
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

  const etape = ETAPES_CYSTITE[index]

  useEffect(() => {
    titreRef.current?.focus()
    conteneurRef.current?.querySelector<HTMLElement>('[data-defilement]')?.scrollTo({ top: 0 })
  }, [index, monte])

  function aller(cible: number) {
    setIndex(Math.min(Math.max(cible, 0), ETAPES_CYSTITE.length - 1))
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
    router.push('/trod?type=cystite')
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

  function changerPatiente(cle: 'nom' | 'prenom' | 'age' | 'date' | 'heure' | 'depuis', valeur: string) {
    if (cle === 'age') return modifier((d) => changerAgeCystite(d, valeur))
    modifier((d) => ({ ...d, patient: { ...d.patient, [cle]: valeur } }))
  }

  const basculerSymptome = (id: IdSymptome) =>
    modifier((d) => ({ ...d, symptomes: { ...d.symptomes, [id]: !d.symptomes[id] } }))

  const changerLaMesure = (cle: keyof MesuresCystite, valeur: string) =>
    modifier((d) => changerMesureCystite(d, cle, valeur.replace(/[^\d.,]/g, '').slice(0, 6)))

  const basculerUrgence = (id: IdUrgence) =>
    modifier((d) => ({ ...d, urgences: { ...d.urgences, [id]: !d.urgences[id] } }))

  const basculerExclusion = (id: IdExclusionCystite) =>
    modifier((d) => ({ ...d, exclusions: { ...d.exclusions, [id]: !d.exclusions[id] } }))

  // Aperçu (onglet), téléchargement ou impression d'un document. La fiche est
  // d'abord enregistrée : le PDF est toujours généré d'après la dernière saisie.
  // Un seul document à la fois : un second appui pendant la génération est ignoré.
  const [pdfEnCours, setPdfEnCours] = useState<{ chemin: CheminPdf; mode: ModePdf } | null>(null)
  const pdfEnCoursRef = useRef(false)

  async function sortiePdf(chemin: CheminPdf, mode: ModePdf) {
    if (pdfEnCoursRef.current) return
    pdfEnCoursRef.current = true
    setPdfEnCours({ chemin, mode })
    const url = `/trod-cystite/${ficheId}/${chemin}`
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

  const nomPatiente = `${donnees.patient.nom} ${donnees.patient.prenom}`.trim() || 'Patiente sans nom'

  if (!monte) return null

  return (
    <CadreSaisie
      conteneurRef={conteneurRef}
      titreRef={titreRef}
      idTitre={idTitre}
      sousTitre="TROD cystite"
      nomPatient={nomPatiente}
      statut={statut}
      onReessayer={() => void sauvegarder()}
      onQuitter={() => void quitter()}
      sortie={sortie}
      etapes={ETAPES_CYSTITE}
      index={index}
      onPrecedent={() => aller(index - 1)}
      onSuivant={() => aller(index + 1)}
      libelleSuivant={etape.id === 'validation' ? 'Aller aux documents' : undefined}
      surKeyDown={surKeyDown}
    >
      {etape.id === 'patiente' && (
        <EtapePatiente donnees={donnees} onChanger={changerPatiente} onBasculerSymptome={basculerSymptome} />
      )}

      {etape.id === 'urgences' && (
        <EtapeUrgences
          donnees={donnees}
          onMesure={changerLaMesure}
          onBasculer={basculerUrgence}
          onAllerDocuments={() => aller(INDEX_VALIDATION)}
        />
      )}

      {etape.id === 'exclusions' && (
        <EtapeExclusions donnees={donnees} onBasculer={basculerExclusion} onAllerDocuments={() => aller(INDEX_VALIDATION)} />
      )}

      {etape.id === 'bandelette' && (
        <EtapeBandelette
          donnees={donnees}
          onTest={(cle, valeur) => modifier((d) => ({ ...d, test: { ...d.test, [cle]: valeur } }))}
          onLeucocytes={(leucocytes) => modifier((d) => ({ ...d, leucocytes }))}
          onNitrites={(nitrites) => modifier((d) => ({ ...d, nitrites }))}
        />
      )}

      {etape.id === 'antibiotique' && (
        <EtapeAntibiotique donnees={donnees} onChoisir={(antibiotique) => modifier((d) => ({ ...d, antibiotique }))} />
      )}

      {etape.id === 'validation' && (
        <EtapeValidation
          donnees={donnees}
          onChoisir={(antibiotique) => modifier((d) => ({ ...d, antibiotique }))}
          onPointsDivers={(v) => modifier((d) => ({ ...d, points_divers: v }))}
          onPharmacien={(v) => modifier((d) => ({ ...d, pharmacien: v }))}
          onAllerBandelette={() => aller(ETAPES_CYSTITE.findIndex((e) => e.id === 'bandelette'))}
        />
      )}

      {etape.id === 'documents' && (
        <EtapeDocuments donnees={donnees} onSortie={(chemin, mode) => void sortiePdf(chemin, mode)} pdfEnCours={pdfEnCours} />
      )}
    </CadreSaisie>
  )
}

// --- Étapes ------------------------------------------------------------------------------------

function EtapePatiente({
  donnees,
  onChanger,
  onBasculerSymptome,
}: {
  donnees: DonneesTrodCystite
  onChanger: (cle: 'nom' | 'prenom' | 'age' | 'date' | 'heure' | 'depuis', valeur: string) => void
  onBasculerSymptome: (id: IdSymptome) => void
}) {
  const { patient } = donnees
  const nb = nombreSymptomes(donnees)
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13.5px] leading-snug text-muted">
        Inclusion : femme de 16 à 65 ans avec des signes fonctionnels urinaires d’apparition récente.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <ChampLigne label="Nom" valeur={patient.nom} onChanger={(v) => onChanger('nom', v)} autoComplete="off" />
        <ChampLigne label="Prénom" valeur={patient.prenom} onChanger={(v) => onChanger('prenom', v)} autoComplete="off" />
      </div>
      <ChampLigne label="Âge (ans)" valeur={patient.age} onChanger={(v) => onChanger('age', v)} inputMode="numeric" />
      <p className="-mt-2 text-[12.5px] leading-snug text-muted">
        L’âge coche « âge &lt; 16 ans ou &gt; 65 ans » parmi les critères d’exclusion.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <ChampLigne label="Date" type="date" valeur={patient.date} onChanger={(v) => onChanger('date', v)} />
        <ChampLigne label="Heure" type="time" valeur={patient.heure} onChanger={(v) => onChanger('heure', v)} />
      </div>

      <section className="flex flex-col gap-2" aria-labelledby="titre-symptomes">
        <h3 id="titre-symptomes" className="text-[14.5px] font-bold text-ink">
          Symptômes
        </h3>
        <ul className="flex flex-col gap-2">
          {SYMPTOMES.map((s) => (
            <LigneCase key={s.id} libelle={s.libelle} coche={donnees.symptomes[s.id]} onBasculer={() => onBasculerSymptome(s.id)} />
          ))}
        </ul>
        <ChampLigne label="Depuis le" type="date" valeur={patient.depuis} onChanger={(v) => onChanger('depuis', v)} />
        {nb === 0 && <p className="text-[13px] font-semibold text-muted">Aucun symptôme coché pour l’instant.</p>}
      </section>
    </div>
  )
}

function EtapeUrgences({
  donnees,
  onMesure,
  onBasculer,
  onAllerDocuments,
}: {
  donnees: DonneesTrodCystite
  onMesure: (cle: keyof MesuresCystite, valeur: string) => void
  onBasculer: (id: IdUrgence) => void
  onAllerDocuments: () => void
}) {
  const nb = nombreUrgences(donnees)
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13.5px] leading-snug text-muted">
        Évaluation clinique : mesurez, puis cochez ce que vous constatez. Les mesures hors seuil cochent les signes
        correspondants.
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <ChampLigne label="T° (°C)" valeur={donnees.mesures.temperature} onChanger={(v) => onMesure('temperature', v)} inputMode="decimal" />
        <ChampLigne label="PAS (mmHg)" valeur={donnees.mesures.pas} onChanger={(v) => onMesure('pas', v)} inputMode="numeric" />
        <ChampLigne label="FC (/min)" valeur={donnees.mesures.fc} onChanger={(v) => onMesure('fc', v)} inputMode="numeric" />
        <ChampLigne label="FR (/min)" valeur={donnees.mesures.fr} onChanger={(v) => onMesure('fr', v)} inputMode="numeric" />
      </div>
      <ul className="flex flex-col gap-2">
        {CRITERES_URGENCE.map((c) => (
          <LigneCase key={c.id} libelle={c.libelle} coche={donnees.urgences[c.id]} onBasculer={() => onBasculer(c.id)} />
        ))}
      </ul>
      {nb > 0 ? (
        <Bandeau ton="alerte">
          <p className="font-bold">Critère d’urgence : pas de TROD à l’officine.</p>
          <p className="mt-1">
            Orienter la patiente vers une consultation médicale rapide ou les urgences. Vous pouvez passer directement
            aux documents.
          </p>
          <button type="button" onClick={onAllerDocuments} className={`${CLASSE_BOUTON_SECONDAIRE} mt-2 min-h-11`}>
            Aller aux documents
          </button>
        </Bandeau>
      ) : (
        <p className="text-[13px] font-semibold text-muted">Aucun critère d’urgence coché.</p>
      )}
    </div>
  )
}

function EtapeExclusions({
  donnees,
  onBasculer,
  onAllerDocuments,
}: {
  donnees: DonneesTrodCystite
  onBasculer: (id: IdExclusionCystite) => void
  onAllerDocuments: () => void
}) {
  const nb = nombreExclusionsCystite(donnees)
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13.5px] leading-snug text-muted">
        Check-list avant réalisation au comptoir. Un seul critère suffit à écarter le TROD. L’âge saisi a déjà coché ou
        non le deuxième.
      </p>
      <ul className="flex flex-col gap-2">
        {CRITERES_EXCLUSION_CYSTITE.map((c) => (
          <LigneCase
            key={c.id}
            libelle={c.libelle}
            detail={c.detail}
            coche={donnees.exclusions[c.id]}
            onBasculer={() => onBasculer(c.id)}
          />
        ))}
      </ul>
      {nb > 0 ? (
        <Bandeau ton="alerte">
          <p className="font-bold">
            {nb} critère{nb > 1 ? 's' : ''} d’exclusion : TROD non réalisé.
          </p>
          <p className="mt-1">
            Orienter selon la situation : conseil et surveillance, médecin traitant, consultation rapide ou soins non
            programmés, urgences.
          </p>
          <button type="button" onClick={onAllerDocuments} className={`${CLASSE_BOUTON_SECONDAIRE} mt-2 min-h-11`}>
            Aller aux documents
          </button>
        </Bandeau>
      ) : (
        <Bandeau ton="ok">Aucun critère d’exclusion identifié : le TROD urinaire est possible.</Bandeau>
      )}
    </div>
  )
}

function ChoixResultat({
  nom,
  titre,
  valeur,
  onChoisir,
}: {
  nom: string
  titre: string
  valeur: ResultatBandelette
  onChoisir: (v: ResultatBandelette) => void
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-[14.5px] font-bold text-ink">{titre}</legend>
      <ul className="grid grid-cols-2 gap-2">
        <LigneChoix nom={nom} libelle="Positifs" coche={valeur === 'positif'} onChoisir={() => onChoisir('positif')} />
        <LigneChoix nom={nom} libelle="Négatifs" coche={valeur === 'negatif'} onChoisir={() => onChoisir('negatif')} />
      </ul>
    </fieldset>
  )
}

function EtapeBandelette({
  donnees,
  onTest,
  onLeucocytes,
  onNitrites,
}: {
  donnees: DonneesTrodCystite
  onTest: (cle: 'marque' | 'lot' | 'peremption', valeur: string) => void
  onLeucocytes: (v: ResultatBandelette) => void
  onNitrites: (v: ResultatBandelette) => void
}) {
  const conclusion = conclusionBandelette(donnees)
  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-3" aria-labelledby="titre-test-utilise">
        <h3 id="titre-test-utilise" className="text-[14.5px] font-bold text-ink">
          Test utilisé
        </h3>
        <ChampLigne
          label="Nom du test (marquage CE, liste ANSM)"
          valeur={donnees.test.marque}
          onChanger={(v) => onTest('marque', v)}
          autoComplete="off"
        />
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

      <ChoixResultat nom="leucocytes" titre="Leucocytes" valeur={donnees.leucocytes} onChoisir={onLeucocytes} />
      <ChoixResultat nom="nitrites" titre="Nitrites" valeur={donnees.nitrites} onChoisir={onNitrites} />

      {conclusion === 'positif' && (
        <Bandeau ton="ok">
          <p className="font-bold">Leucocytes ou nitrites positifs : TROD positif.</p>
          <p className="mt-1">Un antibiotique peut être délivré (étape suivante).</p>
        </Bandeau>
      )}
      {conclusion === 'negatif' && (
        <Bandeau ton="alerte">
          <p className="font-bold">Leucocytes et nitrites négatifs : pas d’antibiotique.</p>
          <p className="mt-1">Consultation médicale dans les 24 h.</p>
        </Bandeau>
      )}
      {conclusion === null && (
        <p className="text-[13px] font-semibold text-muted">
          Renseignez les leucocytes et les nitrites pour conclure : un seul résultat positif suffit.
        </p>
      )}
    </div>
  )
}

function ChoixAntibiotique({
  donnees,
  onChoisir,
}: {
  donnees: DonneesTrodCystite
  onChoisir: (id: IdAntibiotiqueCystite) => void
}) {
  const choisi = antibiotiqueChoisi(donnees)
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-2">
        {(Object.keys(ANTIBIOTIQUES_CYSTITE) as IdAntibiotiqueCystite[]).map((id) => (
          <LigneChoix
            key={id}
            nom="antibiotique-cystite"
            libelle={ANTIBIOTIQUES_CYSTITE[id].nom}
            detail={ANTIBIOTIQUES_CYSTITE[id].posologie}
            coche={choisi === id}
            onChoisir={() => onChoisir(id)}
          />
        ))}
      </ul>
      <p className="text-[12.5px] leading-snug text-muted">
        Fosfomycine en première intention (dose unique), pivmécillinam en alternative. Posologies du bon de prise en
        charge : à vérifier avant de délivrer.
      </p>
    </div>
  )
}

function EtapeAntibiotique({
  donnees,
  onChoisir,
}: {
  donnees: DonneesTrodCystite
  onChoisir: (id: IdAntibiotiqueCystite) => void
}) {
  const conclusion = conclusionBandelette(donnees)
  if (conclusion !== 'positif') {
    return (
      <Bandeau ton="info">
        {conclusion === 'negatif'
          ? 'TROD négatif : aucun antibiotique à délivrer. Consultation médicale dans les 24 h.'
          : 'Renseignez le résultat de la bandelette à l’étape précédente : un antibiotique n’est proposé qu’après un TROD positif.'}
      </Bandeau>
    )
  }
  return <ChoixAntibiotique donnees={donnees} onChoisir={onChoisir} />
}

function EtapeValidation({
  donnees,
  onChoisir,
  onPointsDivers,
  onPharmacien,
  onAllerBandelette,
}: {
  donnees: DonneesTrodCystite
  onChoisir: (id: IdAntibiotiqueCystite) => void
  onPointsDivers: (v: string) => void
  onPharmacien: (v: string) => void
  onAllerBandelette: () => void
}) {
  const conclusion = conclusionBandelette(donnees)

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13.5px] leading-snug text-muted">
        Dernière vérification avant les documents : ils sont remplis d’après vos réponses. Le bouton « Aller aux
        documents » ouvre l’étape de téléchargement.
      </p>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-[20px] bg-surface p-4 text-[13.5px] shadow-card">
        <dt className="text-muted">Patiente</dt>
        <dd className="font-semibold text-ink">{`${donnees.patient.nom} ${donnees.patient.prenom}`.trim() || 'Non renseignée'}</dd>
        <dt className="text-muted">Bandelette</dt>
        <dd className="font-semibold text-ink">
          {conclusion === 'positif' ? 'Positive' : conclusion === 'negatif' ? 'Négative' : 'Non renseignée'}
        </dd>
        <dt className="text-muted">Antibiotique</dt>
        <dd className="font-semibold text-ink">
          {antibiotiqueDelivreCystite(donnees) ? ANTIBIOTIQUES_CYSTITE[antibiotiqueDelivreCystite(donnees)!].nom : 'Aucun prescrit'}
        </dd>
      </dl>

      {conclusion === 'positif' ? (
        <section className="flex flex-col gap-3 rounded-[20px] bg-surface p-4 shadow-card" aria-labelledby="titre-traitement">
          <h3 id="titre-traitement" className="text-[14.5px] font-bold text-ink">
            Antibiotique prescrit
          </h3>
          <ChoixAntibiotique donnees={donnees} onChoisir={onChoisir} />
        </section>
      ) : conclusion === null ? (
        <Bandeau ton="info">
          <p>Le résultat de la bandelette n’est pas renseigné : aucun antibiotique ne sera indiqué sur les documents.</p>
          <button type="button" onClick={onAllerBandelette} className={`${CLASSE_BOUTON_SECONDAIRE} mt-2 min-h-11`}>
            Aller à la bandelette
          </button>
        </Bandeau>
      ) : null}

      <ChampTexte label="Notes (non imprimées)" valeur={donnees.points_divers} onChanger={onPointsDivers} />

      <ChampLigne label="Nom du pharmacien" valeur={donnees.pharmacien} onChanger={onPharmacien} autoComplete="off" />
    </div>
  )
}

function EtapeDocuments({
  donnees,
  onSortie,
  pdfEnCours,
}: {
  donnees: DonneesTrodCystite
  onSortie: (chemin: CheminPdf, mode: ModePdf) => void
  pdfEnCours: { chemin: CheminPdf; mode: ModePdf } | null
}) {
  const bon = bonDisponibleCystite(donnees)

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13.5px] leading-snug text-muted">
        À scanner pour la Sécurité sociale : le bon de prise en charge de l’antibiotique prescrit et la fiche TROD
        urinaire (partie gauche, avec le numéro de lot), remplis avec le tampon de l’officine.
      </p>

      <div className="flex flex-col gap-4 rounded-[20px] bg-surface p-4 shadow-card">
        <h3 className="text-[14.5px] font-bold text-ink">Documents remplis (PDF)</h3>
        <BoutonsDocument
          titre="Dossier à scanner (bon + fiche TROD urinaire)"
          chemin="dossier"
          disponible
          onSortie={onSortie}
          enCours={pdfEnCours}
          principal
        />
        <BoutonsDocument titre="Bon de prise en charge" chemin="bon" disponible={bon} onSortie={onSortie} enCours={pdfEnCours} />
        {!bon && (
          <p className="text-[12.5px] leading-snug text-muted">
            Le bon n’est disponible que si un antibiotique est prescrit (TROD positif). Sans lui, le dossier ne contient
            que la fiche TROD urinaire.
          </p>
        )}
        <BoutonsDocument titre="Fiche TROD urinaire" chemin="fiche" disponible onSortie={onSortie} enCours={pdfEnCours} />
        <p className="text-[12.5px] leading-snug text-muted">
          Pour modifier un document, revenez aux étapes précédentes pour corriger les réponses : il est régénéré à chaque ouverture. Seule la
          signature du pharmacien reste à apposer à la main sur le bon.
        </p>
      </div>
    </div>
  )
}
