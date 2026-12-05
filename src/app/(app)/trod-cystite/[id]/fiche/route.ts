import { genererFiche } from '@/lib/trod-cystite-pdf'
import { reponsePdfCystite } from '@/lib/trod-cystite-reponse'

export const dynamic = 'force-dynamic'

// Fiche TROD urinaire (partie gauche, avec le numéro de lot), remplie.
export async function GET(requete: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return reponsePdfCystite(requete, id, 'fiche-trod-urinaire', (fiche) => genererFiche(fiche.donnees))
}
