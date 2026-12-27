import { api } from '@/lib/apiClient'
import type { UnitAccessKind, UnitPageId } from '@/features/auth/unitPageAccess'

export type UnitPageAccessRule = {
  idRegle: string
  typeUnite: UnitAccessKind
  idUnite: string
  idPersonne: string
  pages: UnitPageId[]
  pagesApplicationConfigurees: boolean
}

export type UnitPageAccessPayload = {
  pages: UnitPageId[]
  pagesApplicationConfigurees: boolean
}

export async function listPersonneUnitPageRules(personneId: string): Promise<UnitPageAccessRule[]> {
  const { data } = await api.get<{ data: UnitPageAccessRule[] }>(
    `/personnes/${personneId}/acces-pages`,
  )
  return data.data
}

export async function savePersonneUnitPageRule(
  personneId: string,
  typeUnite: UnitAccessKind,
  uniteId: string,
  payload: UnitPageAccessPayload,
): Promise<UnitPageAccessRule> {
  const { data } = await api.put<UnitPageAccessRule>(
    `/personnes/${personneId}/acces-pages/${typeUnite}/${uniteId}`,
    payload,
  )
  return data
}

export async function deletePersonneUnitPageRule(
  personneId: string,
  typeUnite: UnitAccessKind,
  uniteId: string,
): Promise<void> {
  await api.delete(`/personnes/${personneId}/acces-pages/${typeUnite}/${uniteId}`)
}

