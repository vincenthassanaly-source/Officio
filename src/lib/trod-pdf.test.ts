import { describe, expect, it } from 'vitest'
import { PDFDocument } from 'pdf-lib'
import { genererDossier } from '@/lib/trod-angine-pdf'
import { genererDossierCystite } from '@/lib/trod-cystite-pdf'
import { changerAge, trodAngineVide } from '@/lib/trod-angine'
import { trodCystiteVide } from '@/lib/trod-cystite'

async function pages(octets: Uint8Array) {
  return (await PDFDocument.load(octets)).getPageCount()
}

describe('dossiers PDF', () => {
  it('angine : bon + attestation si antibiotique délivré, attestation seule sinon', async () => {
    const base = changerAge(trodAngineVide(), '30')
    expect(await pages(await genererDossier({ ...base, trod: 'positif', antibiotique: 'amoxicilline' }))).toBe(2)
    expect(await pages(await genererDossier({ ...base, trod: 'negatif' }))).toBe(1)
  })

  it('cystite : bon + fiche si TROD positif, fiche seule sinon', async () => {
    expect(await pages(await genererDossierCystite({ ...trodCystiteVide(), leucocytes: 'positif', antibiotique: 'fosfomycine' }))).toBe(2)
    expect(await pages(await genererDossierCystite(trodCystiteVide()))).toBe(1)
  })
})
