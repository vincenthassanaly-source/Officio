import { genererDossier } from '@/lib/trod-angine-pdf'
import { reponsePdf } from '@/lib/trod-angine-reponse'

export const dynamic = 'force-dynamic'

// Dossier à scanner en un seul PDF : le bon (si un antibiotique est délivré),
// puis l'attestation patient avec le score de Mac Isaac.
export async function GET(requete: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return reponsePdf(requete, id, 'dossier-angine', (fiche) => genererDossier(fiche.donnees))
}
