'use client'

import type { KeyboardEvent, ReactNode, RefObject } from 'react'
import { createPortal } from 'react-dom'
import { IndicateurEnregistrement } from '@/components/bpm-saisie'
import { CLASSE_BOUTON_PRIMAIRE, CLASSE_BOUTON_SECONDAIRE, CLASSE_FOCUS, Icone } from '@/components/entretien-ui'

// Briques communes aux saisies pas à pas du TROD (angine, cystite) : cadre plein
// écran, bandeaux, lignes à cocher ou à choisir, boutons de sortie des PDF.

// Bandeau d'information : le ton passe par le fond -soft et une icône (jamais
// par une bordure latérale colorée, proscrite par DESIGN.md), pour que l'alerte
// ne repose pas sur la seule couleur.
export function Bandeau({ ton, children }: { ton: 'alerte' | 'info' | 'ok'; children: ReactNode }) {
  const fond = ton === 'alerte' ? 'bg-rec-soft' : ton === 'ok' ? 'bg-green-soft' : 'bg-primary-soft'
  const icone = ton === 'alerte' ? 'alerte' : ton === 'ok' ? 'coche' : 'explication'
  const teinteIcone = ton === 'alerte' ? 'text-rec' : ton === 'ok' ? 'text-green' : 'text-primary'
  return (
    <div role="status" className={`flex gap-3 rounded-2xl px-4 py-3 text-[13.5px] leading-snug text-ink ${fond}`}>
      <Icone nom={icone} taille={18} className={`mt-px shrink-0 ${teinteIcone}`} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

export function LigneCase({
  libelle,
  coche,
  onBasculer,
  detail,
}: {
  libelle: string
  coche: boolean
  onBasculer: () => void
  detail?: string
}) {
  return (
    <li className={`rounded-2xl shadow-card ${coche ? 'bg-primary-soft' : 'bg-surface'}`}>
      <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-2xl px-3.5 py-3 text-[13.5px] leading-snug text-ink motion-safe:transition-colors motion-safe:active:bg-neutral-soft">
        <input
          type="checkbox"
          checked={coche}
          onChange={onBasculer}
          className={`mt-0.5 size-5 shrink-0 accent-primary ${CLASSE_FOCUS}`}
        />
        <span>
          {libelle}
          {detail && <span className="mt-0.5 block text-[12.5px] text-muted">{detail}</span>}
        </span>
      </label>
    </li>
  )
}

export function LigneChoix({
  nom,
  libelle,
  detail,
  coche,
  onChoisir,
  info,
}: {
  nom: string
  libelle: string
  detail?: string
  coche: boolean
  onChoisir: () => void
  info?: string | null
}) {
  return (
    <li className={`rounded-2xl shadow-card ${coche ? 'bg-primary-soft' : 'bg-surface'}`}>
      <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-2xl px-3.5 py-3 text-[13.5px] leading-snug text-ink motion-safe:transition-colors motion-safe:active:bg-neutral-soft">
        <input
          type="radio"
          name={nom}
          checked={coche}
          onChange={onChoisir}
          className={`mt-0.5 size-5 shrink-0 accent-primary ${CLASSE_FOCUS}`}
        />
        <span>
          <span className="font-semibold">{libelle}</span>
          {detail && <span className="mt-0.5 block text-muted">{detail}</span>}
          {info && <span className="mt-1 block font-semibold text-primary-dark">{info}</span>}
        </span>
      </label>
    </li>
  )
}


export type ModePdf = 'apercu' | 'telecharger' | 'imprimer'

export function BoutonsDocument<C extends string>({
  titre,
  chemin,
  disponible,
  onSortie,
  enCours,
  principal = false,
}: {
  titre: string
  chemin: C
  disponible: boolean
  onSortie: (chemin: C, mode: ModePdf) => void
  enCours: { chemin: C; mode: ModePdf } | null
  principal?: boolean
}) {
  const classe = (primaire: boolean) =>
    `${primaire ? CLASSE_BOUTON_PRIMAIRE : CLASSE_BOUTON_SECONDAIRE} min-h-12 flex-1 px-2 text-[13px] aria-disabled:opacity-50`
  // Pendant une génération, les boutons restent focalisables (aria-disabled) :
  // le focus clavier ne saute pas au début de la page.
  const occupe = enCours !== null
  const props = (mode: ModePdf) => ({
    type: 'button' as const,
    disabled: !disponible,
    'aria-disabled': disponible && occupe ? true : undefined,
    'aria-busy': enCours?.chemin === chemin && enCours.mode === mode ? true : undefined,
    onClick: () => onSortie(chemin, mode),
  })
  return (
    <div className="flex flex-col gap-2" role="group" aria-label={titre}>
      <p className="text-[13.5px] font-semibold text-ink">{titre}</p>
      <div className="flex gap-2">
        <button {...props('apercu')} className={classe(false)}>
          <Icone nom="fichier" taille={16} />
          Aperçu
        </button>
        <button {...props('telecharger')} className={classe(principal)}>
          Télécharger
        </button>
        <button {...props('imprimer')} className={classe(false)}>
          <Icone nom="imprimante" taille={16} />
          Imprimer
        </button>
      </div>
      <p role="status" className="text-[12.5px] font-semibold text-primary empty:hidden">
        {enCours?.chemin === chemin ? 'Préparation du document…' : ''}
      </p>
    </div>
  )
}


type StatutEnregistrement = Parameters<typeof IndicateurEnregistrement>[0]['statut']

// Cadre plein écran d'une saisie pas à pas : en-tête (patient, enregistrement,
// quitter, progression), étape courante défilante, pied « Précédent / Suivant ».
// L'état et les effets (focus, piège à Tab, sauvegarde) restent dans la saisie
// qui l'utilise.
export function CadreSaisie({
  conteneurRef,
  titreRef,
  idTitre,
  sousTitre,
  nomPatient,
  statut,
  onReessayer,
  onQuitter,
  sortie,
  etapes,
  index,
  onPrecedent,
  onSuivant,
  libelleSuivant = 'Suivant',
  surKeyDown,
  children,
}: {
  conteneurRef: RefObject<HTMLDivElement | null>
  titreRef: RefObject<HTMLHeadingElement | null>
  idTitre: string
  sousTitre: string
  nomPatient: string
  statut: StatutEnregistrement
  onReessayer: () => void
  onQuitter: () => void
  sortie: boolean
  etapes: { id: string; titre: string }[]
  index: number
  onPrecedent: () => void
  onSuivant: () => void
  libelleSuivant?: string
  surKeyDown: (e: KeyboardEvent<HTMLDivElement>) => void
  children: ReactNode
}) {
  const etape = etapes[index]
  const estDerniere = index === etapes.length - 1

  const contenu = (
    <div
      ref={conteneurRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={idTitre}
      onKeyDown={surKeyDown}
      className="fixed inset-0 z-50 flex flex-col bg-bg"
    >
      <header className="shrink-0 border-b border-border bg-surface px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-8">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold text-ink">{nomPatient}</p>
              <p className="truncate text-[12px] text-muted">{sousTitre}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <IndicateurEnregistrement statut={statut} onReessayer={onReessayer} />
              <button
                type="button"
                onClick={onQuitter}
                aria-disabled={sortie}
                className={`flex min-h-11 items-center rounded-xl border border-border bg-surface px-3.5 text-[13px] font-semibold text-ink aria-disabled:opacity-60 ${CLASSE_FOCUS}`}
              >
                {sortie ? 'Enregistrement…' : 'Quitter'}
              </button>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <p className="shrink-0 text-[13px] font-semibold tabular-nums text-ink">
              {index + 1} / {etapes.length}
            </p>
            <div aria-hidden="true" className="flex min-w-0 flex-1 gap-1">
              {etapes.map((e, i) => (
                <span
                  key={e.id}
                  className={`h-2 min-w-0 flex-1 rounded-full ${i === index ? 'bg-primary' : i < index ? 'bg-green' : 'bg-track'}`}
                />
              ))}
            </div>
          </div>
        </div>
      </header>

      <p role="status" aria-live="polite" className="sr-only">
        Étape {index + 1} sur {etapes.length} : {etape.titre}
      </p>

      <div data-defilement className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-8">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
          <h2
            id={idTitre}
            ref={titreRef}
            tabIndex={-1}
            className="text-balance text-[20px] font-bold leading-snug text-ink focus:outline-none"
          >
            {etape.titre}
          </h2>
          {children}
        </div>
      </div>

      <footer className="shrink-0 border-t border-border bg-surface px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-8">
        <div className="mx-auto flex w-full max-w-2xl gap-2">
          <button
            type="button"
            onClick={onPrecedent}
            disabled={index === 0}
            className={`${CLASSE_BOUTON_SECONDAIRE} min-h-14 flex-1`}
          >
            Précédent
          </button>
          {estDerniere ? (
            <button
              type="button"
              onClick={onQuitter}
              aria-disabled={sortie}
              className={`${CLASSE_BOUTON_PRIMAIRE} min-h-14 flex-1 aria-disabled:opacity-50`}
            >
              {sortie ? 'Enregistrement…' : 'Terminer'}
            </button>
          ) : (
            <button type="button" onClick={onSuivant} className={`${CLASSE_BOUTON_PRIMAIRE} min-h-14 flex-1`}>
              {libelleSuivant}
            </button>
          )}
        </div>
      </footer>
    </div>
  )

  return createPortal(contenu, document.body)
}
