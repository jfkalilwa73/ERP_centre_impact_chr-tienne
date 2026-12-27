import { describe, expect, it } from 'vitest'
import type { Personne } from '@/types'
import { criteresFiche, memberCode } from './fiche'

const personne: Personne = {
  idPersonne: 'b2d4f6a8-0004-4000-8000-000000000099',
  nom: 'TEST',
  prenom: 'Fiche',
  dateNaissance: '1990-01-01',
  sexe: 'F',
  telephone: '+243810000099',
  adresse: 'Kinshasa',
  statut: 'actif',
  dateCreation: '2026-01-01T00:00:00.000Z',
  dateModification: '2026-01-01T00:00:00.000Z',
}

describe('qualité de la fiche', () => {
  it('reste incomplète lorsqu’aucune famille n’est liée', () => {
    const qualite = criteresFiche({ personne })
    expect(qualite.completude).toBeLessThan(100)
    expect(qualite.manquants.map((item) => item.id)).toEqual(['famille'])
  })

  it('atteint 100 % avec une famille liée', () => {
    const qualite = criteresFiche({ personne, idFamille: 'famille-1' })
    expect(qualite.completude).toBe(100)
    expect(qualite.manquants).toEqual([])
  })

  it('génère le code membre depuis les données de la personne', () => {
    expect(memberCode(personne)).toBe('MEM-2026-0099')
  })
})
