import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getTypeEntretien } from '@/lib/data/entretiens'
import { getFicheEntretien } from '@/lib/data/entretien-fiches'
import { trancheDuBilan, type DonneesPrevention } from '@/lib/prevention'
import { PreventionDocuments } from '@/components/prevention-documents'
import { LienRetour } from '@/components/lien-retour'
import { CLASSE_BOUTON_SECONDAIRE } from '@/components/entretien-ui'

export const dynamic = 'force-dynamic'
export const fetchCache = 'force-no-store'

// Documents du bilan : les PDF sont générés à la demande par les routes voisines.
export default async function PreventionImpressionPage({ params }: { params: Promise<{ id: string; ficheId: string }> }) {
  const { id, ficheId } = await params

  const [type, fiche] = await Promise.all([getTypeEntretien(id), getFicheEntretien(ficheId)])
  if (!type || type.modele !== 'prevention' || !fiche || fiche.modele !== 'prevention' || fiche.type_entretien_id !== type.id) {
    notFound()
  }

  const donnees = fiche.donnees as DonneesPrevention
  const nom = `${donnees.patient.nom} ${donnees.patient.prenom}`.trim() || 'Personne sans nom'

  const saisie = `/entretiens-pharmaceutiques/${type.id}/prevention/${fiche.id}`

  return (
    <>
      <LienRetour href={`/entretiens-pharmaceutiques/${type.id}`} />
      <h1 className="mb-1 mt-4 font-heading text-2xl text-ink text-balance">Documents du bilan de prévention</h1>
      <p className="mb-4 text-[13.5px] text-muted">{nom}</p>
      <div className="flex flex-col gap-3">
        <PreventionDocuments base={saisie} tranche={trancheDuBilan(donnees)} />
        <Link href={saisie} className={`${CLASSE_BOUTON_SECONDAIRE} min-h-12 self-start`}>
          Modifier le bilan
        </Link>
      </div>
    </>
  )
}
