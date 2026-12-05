import { describe, expect, it } from 'vitest'
import {
  CRITERES_EXCLUSION,
  antibiotiqueDelivre,
  SIGNES_GRAVITE,
  antibiotiquesProposes,
  bonDisponible,
  calculerDoseEnfant,
  changerAge,
  changerAllergie,
  changerBon,
  changerMesure,
  doseEnTexte,
  indicationMacIsaac,
  normaliserTrodAngine,
  pointAgeMacIsaac,
  pointsCriteresMacIsaac,
  scoreMacIsaac,
  trodAngineVide,
  typeBonEffectif,
} from '@/lib/trod-angine'

describe('fiche vide et validation', () => {
  it('reprend les 7 signes de gravité et les 14 critères d’exclusion du bon', () => {
    expect(SIGNES_GRAVITE).toHaveLength(7)
    expect(CRITERES_EXCLUSION).toHaveLength(14)
  })

  it('reconstruit une fiche valide depuis une entrée quelconque', () => {
    const fiche = normaliserTrodAngine({
      patient: { nom: 'Dupont', age: '12 ans', sexe: 'femme', heure: '9h', date: 'pas une date' },
      trod: 'peut-être',
      antibiotique: 'poison',
      allergie: 'penicillines',
      test: { marque: ' Strep A ', lot: 'L1', peremption: '06/2027' },
      gravite: { trismus: true, inconnu: true },
    })
    expect(fiche.patient.nom).toBe('Dupont')
    expect(fiche.patient.age).toBe('12')
    expect(fiche.patient.sexe).toBe('femme')
    expect(fiche.patient.heure).toBe('')
    expect(fiche.patient.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(fiche.trod).toBeNull()
    expect(fiche.antibiotique).toBeNull()
    expect(fiche.allergie).toBe('penicillines')
    expect(fiche.test).toEqual({ marque: ' Strep A ', lot: 'L1', peremption: '06/2027' })
    expect(fiche.gravite.trismus).toBe(true)
    expect(Object.keys(fiche.gravite)).toHaveLength(7)
  })

  it('tolère null et les types inattendus', () => {
    expect(normaliserTrodAngine(null)).toEqual(trodAngineVide())
    expect(normaliserTrodAngine('texte').trod).toBeNull()
  })
})

describe('pré-cochage', () => {
  it('coche « âge < 10 ans » selon l’âge saisi', () => {
    let d = changerAge(trodAngineVide(), '8')
    expect(d.exclusions.age).toBe(true)
    d = changerAge(d, '10')
    expect(d.exclusions.age).toBe(false)
    d = changerAge(d, '')
    expect(d.exclusions.age).toBe(false)
  })

  it('coche la température > 39,5 °C et les constantes hors seuils', () => {
    let d = changerMesure(trodAngineVide(), 'temperature', '39,6')
    expect(d.gravite.temperature).toBe(true)
    d = changerMesure(d, 'temperature', '39,5')
    expect(d.gravite.temperature).toBe(false)
    d = changerMesure(d, 'fc', '111')
    expect(d.gravite.constantes).toBe(true)
    d = changerMesure(d, 'fc', '80')
    expect(d.gravite.constantes).toBe(false)
    d = changerMesure(d, 'pas', '89')
    expect(d.gravite.constantes).toBe(true)
    d = changerMesure(d, 'pas', '120')
    d = changerMesure(d, 'fr', '21')
    expect(d.gravite.constantes).toBe(true)
  })

  it('une mesure vide ne décoche pas une case cochée à la main', () => {
    let d = trodAngineVide()
    d = { ...d, gravite: { ...d.gravite, constantes: true } }
    d = changerMesure(d, 'fc', '')
    expect(d.gravite.constantes).toBe(true)
  })
})

describe('bon et antibiotique', () => {
  it('choisit enfant / adulte d’après l’âge, sauf correction manuelle', () => {
    expect(typeBonEffectif(changerAge(trodAngineVide(), '12'))).toBe('enfant')
    expect(typeBonEffectif(changerAge(trodAngineVide(), '15'))).toBe('adulte')
    expect(typeBonEffectif(trodAngineVide())).toBe('adulte')
    expect(typeBonEffectif(changerBon(changerAge(trodAngineVide(), '12'), 'adulte'))).toBe('adulte')
  })

  it('propose les antibiotiques du bon selon l’allergie', () => {
    expect(antibiotiquesProposes('aucune', 'adulte')).toEqual(['amoxicilline'])
    expect(antibiotiquesProposes('penicillines', 'adulte')).toEqual(['cefuroxime', 'cefpodoxime'])
    // Pas de céfuroxime sur le bon enfant.
    expect(antibiotiquesProposes('penicillines', 'enfant')).toEqual(['cefpodoxime'])
    expect(antibiotiquesProposes('betalactamines', 'enfant')).toEqual(['azithromycine', 'clarithromycine', 'josamycine'])
    expect(antibiotiquesProposes('betalactamines', 'adulte')).toEqual(['azithromycine', 'clarithromycine', 'josamycine'])
  })

  it('préselectionne l’antibiotique à l’allergie et le revoit si le choix devient impossible', () => {
    let d = changerAge(trodAngineVide(), '30')
    d = changerAllergie(d, 'aucune')
    expect(d.antibiotique).toBe('amoxicilline')
    d = changerAllergie(d, 'penicillines')
    expect(d.antibiotique).toBe('cefpodoxime')
    d = { ...d, antibiotique: 'cefuroxime' }
    d = changerAllergie(d, 'penicillines')
    expect(d.antibiotique).toBe('cefuroxime')
    d = changerBon(d, 'enfant')
    expect(d.antibiotique).toBe('cefpodoxime')
  })
})

describe('doses enfant', () => {
  it('amoxicilline : 50 mg/kg/j en 2 prises, plafonné à 2 g/j', () => {
    expect(calculerDoseEnfant('amoxicilline', 24)).toMatchObject({ parJour: 1200, parPrise: 600, plafonne: false })
    expect(calculerDoseEnfant('amoxicilline', 45)).toMatchObject({ parJour: 2000, parPrise: 1000, plafonne: true })
  })

  it('cefpodoxime : 8 mg/kg/j, plafonné à 200 mg/j', () => {
    expect(calculerDoseEnfant('cefpodoxime', 20)).toMatchObject({ parJour: 160, parPrise: 80, plafonne: false })
    expect(calculerDoseEnfant('cefpodoxime', 30)).toMatchObject({ parJour: 200, parPrise: 100, plafonne: true })
  })

  it('clarithromycine : 15 mg/kg/j en 2 prises', () => {
    expect(calculerDoseEnfant('clarithromycine', 30)).toMatchObject({ parJour: 450, parPrise: 225, depasseAdulte: false })
  })

  it('pas de dose sans poids exploitable ni pour un antibiotique adulte seulement', () => {
    expect(calculerDoseEnfant('amoxicilline', null)).toBeNull()
    expect(calculerDoseEnfant('cefuroxime', 30)).toBeNull()
  })

  it('texte de dose uniquement sur le bon enfant', () => {
    let d = changerAge(trodAngineVide(), '8')
    d = { ...d, patient: { ...d.patient, poids: '24,5' } }
    expect(doseEnTexte(d, 'amoxicilline')).toBe(
      'Poids 24,5 kg : 1 225 mg/j en 2 prises par jour, soit 613 mg par prise, 6 jours'
    )
    expect(doseEnTexte(changerBon(d, 'adulte'), 'amoxicilline')).toBeNull()
    expect(doseEnTexte({ ...d, patient: { ...d.patient, poids: '' } }, 'amoxicilline')).toBeNull()
  })
})

describe('score de Mac Isaac', () => {
  function avec(age: string, criteres: Partial<Record<'temperature' | 'sans_toux' | 'adenopathie' | 'amygdales', boolean>>) {
    const d = changerAge(trodAngineVide(), age)
    return { ...d, macisaac: { ...d.macisaac, criteres: { ...d.macisaac.criteres, ...criteres } } }
  }

  it('point d’âge FSPP : 3-14 ans = +1, 15-44 ans = 0, 45 ans et plus = −1', () => {
    expect(pointAgeMacIsaac(changerAge(trodAngineVide(), '3'))).toBe(1)
    expect(pointAgeMacIsaac(changerAge(trodAngineVide(), '14'))).toBe(1)
    expect(pointAgeMacIsaac(changerAge(trodAngineVide(), '15'))).toBe(0)
    expect(pointAgeMacIsaac(changerAge(trodAngineVide(), '44'))).toBe(0)
    expect(pointAgeMacIsaac(changerAge(trodAngineVide(), '45'))).toBe(-1)
    expect(pointAgeMacIsaac(changerAge(trodAngineVide(), '2'))).toBeNull()
  })

  it('enfant : le point d’âge compte dans le score', () => {
    const d = avec('12', { temperature: true, sans_toux: true })
    expect(scoreMacIsaac(d)).toBe(3)
  })

  it('âge inconnu : pas de score', () => {
    expect(scoreMacIsaac(trodAngineVide())).toBeNull()
  })

  it('score < 2 : pas d’antibiotique ; score ≥ 2 : TROD indiqué', () => {
    expect(indicationMacIsaac(avec('30', { temperature: true }))).toBe('pas_antibiotique')
    expect(indicationMacIsaac(avec('30', { temperature: true, sans_toux: true }))).toBe('trod_indique')
    // 60 ans : −1 au point d’âge, 3 critères = 2.
    expect(scoreMacIsaac(avec('60', { temperature: true, sans_toux: true, adenopathie: true }))).toBe(2)
    expect(indicationMacIsaac(avec('60', { temperature: true, sans_toux: true }))).toBe('pas_antibiotique')
  })

  it('points par critère pour l’attestation', () => {
    const d = avec('30', { temperature: true, sans_toux: true })
    expect(pointsCriteresMacIsaac(d)).toEqual({ temperature: 1, sans_toux: 1, adenopathie: 0, amygdales: 0 })
  })

  it('la fiche reconstruite garde score, précision et pharmacien, et ignore le reste', () => {
    const f = normaliserTrodAngine({
      macisaac: { criteres: { temperature: true, inconnu: true } },
      pharmacien: 'Dr Martin',
      gravite_precision: 'amygdale déviée',
    })
    expect(f.macisaac.criteres.temperature).toBe(true)
    expect(f.pharmacien).toBe('Dr Martin')
    expect(f.gravite_precision).toBe('amygdale déviée')
  })
})

describe('antibiotique délivré et bon', () => {
  function positif() {
    let d = changerAge(trodAngineVide(), '30')
    d = { ...d, trod: 'positif' as const }
    return changerAllergie(d, 'aucune')
  }

  it('TROD positif : l’allergie « aucune » propose et choisit l’amoxicilline, le bon est disponible', () => {
    const d = positif()
    expect(d.antibiotique).toBe('amoxicilline')
    expect(antibiotiqueDelivre(d)).toBe('amoxicilline')
    expect(bonDisponible(d)).toBe(true)
  })

  it('sans TROD positif : ni molécule ni bon', () => {
    const d = { ...positif(), trod: null }
    expect(antibiotiqueDelivre(d)).toBeNull()
    expect(bonDisponible(d)).toBe(false)
    expect(bonDisponible({ ...d, trod: 'negatif' })).toBe(false)
  })
})
