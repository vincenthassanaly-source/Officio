import { genererDossierCystite } from '@/lib/trod-cystite-pdf'
import { reponsePdfCystite } from '@/lib/trod-cystite-reponse'

export const dynamic = 'force-dynamic'

// Dossier à scanner en un seul PDF : le bon (si un antibiotique est prescrit),
// puis la fiche TROD urinaire.
export async function GET(requete: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return reponsePdfCystite(requete, id, 'dossier-cystite', (fiche) => genererDossierCystite(fiche.donnees))
}
