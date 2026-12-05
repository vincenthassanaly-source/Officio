import { notFound } from 'next/navigation'
import { getTrodCystiteFiche } from '@/lib/data/trod-cystite'
import { TrodCystiteSaisie } from '@/components/trod-cystite-saisie'

export const dynamic = 'force-dynamic'
export const fetchCache = 'force-no-store'

export const metadata = { title: 'TROD cystite' }

// Saisie pas à pas d'un TROD cystite. La saisie est un plein écran : la page ne
// rend rien d'autre.
export default async function TrodCystiteSaisiePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const fiche = await getTrodCystiteFiche(id)
  if (!fiche) notFound()

  return <TrodCystiteSaisie ficheId={fiche.id} initial={fiche.donnees} />
}
