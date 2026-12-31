import { genererQuestionnairePrevention } from '@/lib/prevention-pdf'
import { reponsePdfPrevention } from '@/lib/prevention-reponse'

export const dynamic = 'force-dynamic'

export async function GET(requete: Request, { params }: { params: Promise<{ id: string; ficheId: string }> }) {
  return reponsePdfPrevention(requete, await params, 'questionnaire-prevention', genererQuestionnairePrevention)
}
