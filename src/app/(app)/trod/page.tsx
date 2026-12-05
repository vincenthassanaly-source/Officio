import Link from 'next/link'
import { getOfficineActive } from '@/lib/data/officine-active'
import { getTrodAngineFiches } from '@/lib/data/trod-angine'
import { getTrodCystiteFiches } from '@/lib/data/trod-cystite'
import { getTrodAngineDocuments } from '@/lib/data/trod-angine-documents'
import { TrodListe, type TypeTrod } from '@/components/trod-liste'
import { TrodAngineDocuments } from '@/components/trod-angine-documents'
import { LienRetour } from '@/components/lien-retour'
import { CLASSE_FOCUS } from '@/components/entretien-ui'

// Fiches modifiées par plusieurs membres de l'équipe : même fraîcheur immédiate
// que les autres écritures collectives.
export const dynamic = 'force-dynamic'
export const fetchCache = 'force-no-store'

export const metadata = { title: 'TROD' }

const ONGLETS: { type: TypeTrod; libelle: string; resume: string }[] = [
  {
    type: 'angine',
    libelle: 'Angine',
    resume:
      'Prise en charge de l’angine à l’officine : le parcours calcule le score de Mac Isaac, remplit le bon de prise en charge et l’attestation patient, à télécharger ou imprimer pour les scanner à la Sécu.',
  },
  {
    type: 'cystite',
    libelle: 'Cystite',
    resume:
      'Prise en charge de la cystite à l’officine : le parcours vérifie les critères, note la bandelette urinaire, remplit le bon de prise en charge et la fiche TROD urinaire, à télécharger ou imprimer pour les scanner à la Sécu.',
  },
]

export default async function TrodPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams
  const actif: TypeTrod = type === 'cystite' ? 'cystite' : 'angine'

  const officine = await getOfficineActive()
  if (!officine) return null

  const [fiches, documents] = await Promise.all([
    actif === 'cystite' ? getTrodCystiteFiches(officine.officine_id) : getTrodAngineFiches(officine.officine_id),
    getTrodAngineDocuments(officine.officine_id),
  ])
  const onglet = ONGLETS.find((o) => o.type === actif) ?? ONGLETS[0]

  return (
    <>
      <LienRetour />
      <h1 className="mb-3 font-heading text-2xl text-ink">TROD</h1>
      <nav aria-label="Type de TROD" className="mb-3 flex gap-1 rounded-2xl bg-neutral-soft p-1">
        {ONGLETS.map((o) => (
          <Link
            key={o.type}
            href={o.type === 'angine' ? '/trod' : `/trod?type=${o.type}`}
            replace
            aria-current={o.type === actif ? 'page' : undefined}
            className={`flex min-h-11 flex-1 items-center justify-center rounded-xl px-3 text-[14px] font-semibold ${CLASSE_FOCUS} ${
              o.type === actif ? 'bg-surface text-ink shadow-card' : 'text-muted'
            }`}
          >
            {o.libelle}
          </Link>
        ))}
      </nav>
      <p className="mb-4 text-[13.5px] leading-snug text-muted">{onglet.resume}</p>
      <TrodListe key={actif} type={actif} fiches={fiches} />
      <TrodAngineDocuments documents={documents} />
    </>
  )
}
