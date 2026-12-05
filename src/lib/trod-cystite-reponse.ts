import { getTrodCystiteFiche, type TrodCystiteFiche } from '@/lib/data/trod-cystite'
import { envoyerPdf } from '@/lib/trod-angine-reponse'

// Route PDF du TROD cystite : fiche lue sous RLS (404 si elle appartient à une
// autre officine ou sans session), puis génération.
export async function reponsePdfCystite(
  requete: Request,
  id: string,
  prefixe: string,
  generer: (fiche: TrodCystiteFiche) => Promise<Uint8Array | Response>
): Promise<Response> {
  const fiche = await getTrodCystiteFiche(id)
  if (!fiche) return new Response('Fiche introuvable.', { status: 404 })

  const pdf = await generer(fiche)
  if (pdf instanceof Response) return pdf
  return envoyerPdf(requete, prefixe, fiche.donnees, pdf)
}
