import { describe, expect, it } from 'vitest'
import {
  TRANCHES_PREVENTION,
  calculerAge,
  donneesPreventionVides,
  dupliquerPrevention,
  normaliserPrevention,
  planDuBilan,
  planModele,
  trancheDepuisAge,
  trancheDuBilan,
} from '@/lib/prevention'
import { genererPlanPrevention, genererQuestionnairePrevention } from '@/lib/prevention-pdf'

describe('calculerAge', () => {
  it('compte les années révolues à la date du bilan', () => {
    expect(calculerAge('1975-04-02', '2026-04-01')).toBe(50)
    expect(calculerAge('1975-04-02', '2026-04-02')).toBe(51)
  })
  it('renvoie null pour des dates invalides ou incohérentes', () => {
    expect(calculerAge('', '2026-04-02')).toBeNull()
    expect(calculerAge('2030-01-01', '2026-04-02')).toBeNull()
  })
})

describe('trancheDepuisAge', () => {
  it('reconnaît les 4 tranches et leurs bornes', () => {
    expect([18, 25, 45, 50, 60, 75].map(trancheDepuisAge)).toEqual(['18-25', '18-25', '45-50', '45-50', '60-65', '70-75'])
    expect([17, 30, 76, null].map(trancheDepuisAge)).toEqual([null, null, null, null])
  })
})

const bilan = (naissance: string, extra: object = {}) =>
  normaliserPrevention({ patient: { nom: 'Test', naissance, date: '2026-12-31' }, ...extra })

describe('plan du bilan', () => {
  it('pré-remplit et fige le plan de la tranche d’âge', () => {
    const d = bilan('1964-01-01')
    expect(d.plans['60-65']).toEqual(planModele('60-65'))
  })
  it('hors tranche : modèle choisi à la main, sinon aucun plan', () => {
    expect(planDuBilan(bilan('1990-01-01'))).toBeNull()
    expect(trancheDuBilan(bilan('1990-01-01', { trancheChoisie: '45-50' }))).toBe('45-50')
  })
  it('garde les modifications et ignore les lignes inconnues', () => {
    const d = bilan('2004-01-01', {
      plans: { '18-25': { lignes: [{ id: 'bucco', retenue: false, conseils: 'x' }, { id: 'pirate' }], suivi: '' } },
    })
    const plan = d.plans['18-25']!
    expect(plan.lignes.map((l) => l.id)).toEqual(planModele('18-25').lignes.map((l) => l.id))
    expect(plan.lignes.find((l) => l.id === 'bucco')).toMatchObject({ retenue: false, conseils: 'x' })
    expect(plan.suivi).toBe('')
  })
})

describe('normaliserPrevention', () => {
  it('limite à 3 thèmes connus', () => {
    const d = normaliserPrevention({ questionnaire: { themes: ['violences', 'x', 'tabac', 'alcool', 'sommeil'] } })
    expect(d.questionnaire.themes).toEqual(['tabac', 'alcool', 'sommeil'])
  })
  it('donne une fiche vierge à partir de n’importe quoi', () => {
    expect(normaliserPrevention(null)).toEqual(donneesPreventionVides())
  })
  it('la duplication ne garde que l’identité', () => {
    const d = dupliquerPrevention(bilan('1964-01-01', { opposition: true }))
    expect(d.patient.nom).toBe('Test')
    expect(d.plans).toEqual({})
    expect(d.opposition).toBe(false)
  })
})

describe('PDF', () => {
  it('génère le questionnaire et le plan de chaque tranche', async () => {
    const vide = donneesPreventionVides()
    expect((await genererQuestionnairePrevention(vide)).length).toBeGreaterThan(1000)
    expect(await genererPlanPrevention(vide)).toBeNull()
    for (const trancheChoisie of TRANCHES_PREVENTION) {
      const pdf = await genererPlanPrevention({ ...vide, trancheChoisie })
      expect(pdf!.length).toBeGreaterThan(1000)
    }
  })
})
