'use client'

import { useState } from 'react'
import { imprimerPdf, telechargerPdf } from '@/lib/pdf-sortie'
import { useToast } from '@/components/ui/toast-provider'
import { CLASSE_BOUTON_PRIMAIRE, CLASSE_BOUTON_SECONDAIRE, Icone } from '@/components/entretien-ui'

// Les deux documents d'un bilan, chacun à imprimer ou télécharger séparément.
export function PreventionDocuments({ base, tranche }: { base: string; tranche: string | null }) {
  const toast = useToast()
  const [enCours, setEnCours] = useState<string | null>(null)

  async function sortir(url: string, action: (url: string) => Promise<void>) {
    if (enCours) return
    setEnCours(url)
    try {
      await action(url)
    } catch (err) {
      toast({ type: 'erreur', message: err instanceof Error ? err.message : 'Le document n’a pas pu être généré.' })
    } finally {
      setEnCours(null)
    }
  }

  const documents = [
    { titre: 'Questionnaire d’accueil', detail: 'Avec le tampon de la pharmacie', url: `${base}/questionnaire`, disponible: true },
    {
      titre: 'Plan Personnalisé de Prévention',
      detail: tranche ? `Formulaire officiel ${tranche} ans` : 'Choisissez d’abord la tranche d’âge du plan.',
      url: `${base}/plan`,
      disponible: tranche !== null,
    },
  ]

  return (
    <ul className="flex flex-col gap-2.5">
      {documents.map((d) => (
        <li key={d.url} className="flex flex-col gap-2.5 rounded-2xl bg-surface p-3.5 shadow-card">
          <div>
            <h3 className="text-[15px] font-bold text-ink">{d.titre}</h3>
            <p className="text-[13px] text-muted">{d.detail}</p>
          </div>
          {d.disponible && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void sortir(d.url, imprimerPdf)}
                aria-disabled={enCours !== null}
                aria-label={`Imprimer : ${d.titre}`}
                className={`${CLASSE_BOUTON_PRIMAIRE} min-h-12 flex-1 aria-disabled:opacity-50`}
              >
                <Icone nom="imprimante" taille={18} />
                Imprimer
              </button>
              <button
                type="button"
                onClick={() => void sortir(`${d.url}?telecharger=1`, telechargerPdf)}
                aria-disabled={enCours !== null}
                aria-label={`Télécharger : ${d.titre}`}
                className={`${CLASSE_BOUTON_SECONDAIRE} min-h-12 flex-1 aria-disabled:opacity-50`}
              >
                Télécharger
              </button>
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}
