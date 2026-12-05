import { genererAttestation } from '@/lib/trod-angine-pdf'
import { reponsePdf } from '@/lib/trod-angine-reponse'

export const dynamic = 'force-dynamic'

// Attestation patient (fiche avec le score de Mac Isaac), remplie d'après la fiche.
export async function GET(requete: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return reponsePdf(requete, id, 'attestation-angine', (fiche) => genererAttestation(fiche.donnees))
}
