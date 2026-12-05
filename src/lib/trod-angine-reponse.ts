import { getTrodAngineFiche, type TrodAngineFiche } from '@/lib/data/trod-angine'
import { nomFichierPdf } from '@/lib/trod-angine-fichier'

// Réponse PDF commune aux fiches TROD : ouverture dans le navigateur ou, avec
// ?telecharger=1, téléchargement. Jamais mise en cache (données de santé).
export function envoyerPdf(
  requete: Request,
  prefixe: string,
  donnees: { patient: { nom: string; prenom: string; date: string } },
  pdf: Uint8Array
): Response {
  const telecharger = new URL(requete.url).searchParams.get('telecharger') === '1'
  return new Response(Buffer.from(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${telecharger ? 'attachment' : 'inline'}; filename="${nomFichierPdf(prefixe, donnees)}"`,
      'Cache-Control': 'private, no-store',
    },
  })
}

// Route PDF du TROD angine : fiche lue sous RLS (404 si elle appartient à une
// autre officine ou sans session), puis génération.
export async function reponsePdf(
  requete: Request,
  id: string,
  prefixe: string,
  generer: (fiche: TrodAngineFiche) => Promise<Uint8Array | Response>
): Promise<Response> {
  const fiche = await getTrodAngineFiche(id)
  if (!fiche) return new Response('Fiche introuvable.', { status: 404 })

  const pdf = await generer(fiche)
  if (pdf instanceof Response) return pdf
  return envoyerPdf(requete, prefixe, fiche.donnees, pdf)
}
