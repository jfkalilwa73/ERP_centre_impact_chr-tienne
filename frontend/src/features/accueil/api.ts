import { api } from '@/lib/apiClient'

export type AccueilUniteIndicateur = {
  id: string
  effectif: number
  entreesMois: number
}

export type AccueilIndicateurs = {
  totaux: {
    personnesTotal: number
    personnesActives: number
    nouvellesPersonnesMois: number
    responsables: number
    nouveauxResponsablesMois: number
  }
  repartition: { hommes: number; femmes: number; enfants: number; nonRenseignes: number }
  croissance: { mois: string; effectif: number }[]
  departements: AccueilUniteIndicateur[]
  familles: AccueilUniteIndicateur[]
}

export async function getAccueilIndicateurs() {
  const { data } = await api.get<{ data: AccueilIndicateurs }>('/accueil/indicateurs')
  return data.data
}
