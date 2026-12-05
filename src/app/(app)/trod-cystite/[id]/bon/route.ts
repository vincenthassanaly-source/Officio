import { bonDisponibleCystite } from '@/lib/trod-cystite'
import { genererBonCystite } from '@/lib/trod-cystite-pdf'
import { reponsePdfCystite } from '@/lib/trod-cystite-reponse'

export const dynamic = 'force-dynamic'

// Bon de prise en charge de l'antibiotique (page cystite), rempli. Sans
// antibiotique délivré, il n'y a pas de bon.
export async function GET(requete: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return reponsePdfCystite(requete, id, 'bon-prise-en-charge-cystite', (fiche) => {
    if (!bonDisponibleCystite(fiche.donnees)) {
      return Promise.resolve(new Response('Aucun antibiotique délivré : pas de bon de prise en charge.', { status: 409 }))
    }
    return genererBonCystite(fiche.donnees)
  })
}
