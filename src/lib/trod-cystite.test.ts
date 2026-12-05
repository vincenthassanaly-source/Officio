import { describe, expect, it } from 'vitest'
import {
  CRITERES_EXCLUSION_CYSTITE,
  antibiotiqueChoisi,
  antibiotiqueDelivreCystite,
  bonDisponibleCystite,
  changerAgeCystite,
  changerMesureCystite,
  conclusionBandelette,
  normaliserTrodCystite,
  trodCystiteVide,
} from '@/lib/trod-cystite'

describe('TROD cystite', () => {
  it('reconstruit une fiche valide depuis une entrée quelconque', () => {
    expect(normaliserTrodCystite(null)).toEqual(trodCystiteVide())
    const f = normaliserTrodCystite({ leucocytes: 'positif', nitrites: 'bof', antibiotique: 'poison', symptomes: { brulures: true, x: true } })
    expect(f.leucocytes).toBe('positif')
    expect(f.nitrites).toBeNull()
    expect(f.antibiotique).toBeNull()
    expect(f.symptomes.brulures).toBe(true)
  })

  it('coche l’exclusion d’âge hors 16-65 ans', () => {
    expect(CRITERES_EXCLUSION_CYSTITE.length).toBeGreaterThan(10)
    expect(changerAgeCystite(trodCystiteVide(), '15').exclusions.age).toBe(true)
    expect(changerAgeCystite(trodCystiteVide(), '30').exclusions.age).toBe(false)
    expect(changerAgeCystite(trodCystiteVide(), '70').exclusions.age).toBe(true)
  })

  it('coche les urgences selon les mesures', () => {
    expect(changerMesureCystite(trodCystiteVide(), 'temperature', '38,5').urgences.temperature).toBe(true)
    expect(changerMesureCystite(trodCystiteVide(), 'fc', '120').urgences.constantes).toBe(true)
  })

  it('bandelette : un seul résultat positif suffit', () => {
    const d = trodCystiteVide()
    expect(conclusionBandelette(d)).toBeNull()
    expect(conclusionBandelette({ ...d, leucocytes: 'positif' })).toBe('positif')
    expect(conclusionBandelette({ ...d, leucocytes: 'negatif', nitrites: 'negatif' })).toBe('negatif')
  })

  it('antibiotique : fosfomycine par défaut, seulement si TROD positif', () => {
    const d = { ...trodCystiteVide(), nitrites: 'positif' as const }
    expect(antibiotiqueChoisi(d)).toBe('fosfomycine')
    expect(antibiotiqueDelivreCystite(d)).toBe('fosfomycine')
    expect(bonDisponibleCystite(d)).toBe(true)
    expect(bonDisponibleCystite({ ...d, nitrites: 'negatif', leucocytes: 'negatif' })).toBe(false)
  })
})
