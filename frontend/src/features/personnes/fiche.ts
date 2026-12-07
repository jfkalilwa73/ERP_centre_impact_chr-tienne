import type { Personne } from '@/types'

export type LienFamilial = {
  idPersonne: string
  lien: string
  dateAjout: string
}

export type FicheEvenement = {
  id: string
  date: string
  categorie: 'creation' | 'lien' | 'responsabilite'
  libelle: string
}

export type FicheComplement = {
  liens: LienFamilial[]
}

export type CritereFiche = {
  id: string
  label: string
  renseigne: boolean
}

export const emptyFicheComplement: FicheComplement = { liens: [] }

export function memberCode(personne: Personne) {
  const year = new Date(personne.dateCreation).getFullYear()
  const suffix = personne.idPersonne.replace(/-/g, '').slice(-4).toUpperCase()
  return `MEM-${year}-${suffix}`
}

/** La complétude ne porte que sur les champs effectivement fournis par l'API personnes. */
export function criteresFiche(input: { personne: Personne; idFamille?: string }) {
  const { personne } = input
  const criteres: CritereFiche[] = [
    { id: 'telephone', label: 'Téléphone', renseigne: Boolean(personne.telephone) },
    { id: 'adresse', label: 'Adresse principale', renseigne: Boolean(personne.adresse) },
    { id: 'naissance', label: 'Date de naissance', renseigne: Boolean(personne.dateNaissance) },
    { id: 'sexe', label: 'Sexe', renseigne: Boolean(personne.sexe) },
    { id: 'famille', label: "Famille d'impact", renseigne: Boolean(input.idFamille) },
  ]
  const completes = criteres.filter((item) => item.renseigne).length
  return {
    criteres,
    manquants: criteres.filter((item) => !item.renseigne),
    completude: Math.round((completes / criteres.length) * 100),
  }
}
