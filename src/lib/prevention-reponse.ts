import { getFicheEntretien } from '@/lib/data/entretien-fiches'
import { envoyerPdf } from '@/lib/trod-angine-reponse'
import type { DonneesPrevention } from '@/lib/prevention'

// Route PDF d'un bilan de prévention : fiche lue sous RLS (404 si elle
// appartient à une autre officine, à un autre type ou sans session).
export async function reponsePdfPrevention(
  requete: Request,
  params: { id: string; ficheId: string },
  prefixe: string,
  generer: (donnees: DonneesPrevention) => Promise<Uint8Array | null>
): Promise<Response> {
  const fiche = await getFicheEntretien(params.ficheId)
  if (!fiche || fiche.modele !== 'prevention' || fiche.type_entretien_id !== params.id) {
    return new Response('Bilan introuvable.', { status: 404 })
  }

  const donnees = fiche.donnees as DonneesPrevention
  const pdf = await generer(donnees)
  if (!pdf) return new Response('Choisissez d’abord la tranche d’âge du plan.', { status: 409 })
  return envoyerPdf(requete, prefixe, donnees, pdf)
}
