import { api } from '@/lib/apiClient'
import type {
  AffectationDepartement,
  AffectationDepartementCreate,
  AffectationFamille,
  AffectationFamilleCreate,
  Personne,
  PersonneCreate,
  PersonnePage,
  PersonneStatut,
  PersonneUpdate,
} from '@/types'

export type ListPersonnesParams = {
  page?: number
  limit?: number
  q?: string
  statut?: PersonneStatut
}

export async function listPersonnes(params: ListPersonnesParams = {}): Promise<PersonnePage> {
  const { data } = await api.get<PersonnePage>('/personnes', { params })
  return data
}

export async function getPersonne(personneId: string): Promise<Personne> {
  const { data } = await api.get<Personne>(`/personnes/${personneId}`)
  return data
}

export async function createPersonne(payload: PersonneCreate): Promise<Personne> {
  const { data } = await api.post<Personne>('/personnes', payload)
  return data
}

export async function updatePersonne(personneId: string, payload: PersonneUpdate): Promise<Personne> {
  const { data } = await api.patch<Personne>(`/personnes/${personneId}`, payload)
  return data
}

export async function uploadPersonnePhoto(personneId: string, photo: File): Promise<Personne> {
  const formData = new FormData()
  formData.append('photo', photo)
  // Ne pas forcer Content-Type : le navigateur doit ajouter le boundary multipart.
  const { data } = await api.post<Personne>(`/personnes/${personneId}/photo`, formData)
  return data
}

export async function deletePersonne(personneId: string): Promise<void> {
  await api.delete(`/personnes/${personneId}`)
}

export async function listPersonneDepartements(
  personneId: string,
  actif?: boolean,
): Promise<AffectationDepartement[]> {
  const { data } = await api.get<AffectationDepartement[]>(`/personnes/${personneId}/departements`, {
    params: actif === undefined ? undefined : { actif },
  })
  return data
}

export async function assignPersonneDepartement(
  personneId: string,
  payload: AffectationDepartementCreate,
): Promise<AffectationDepartement> {
  const { data } = await api.post<AffectationDepartement>(
    `/personnes/${personneId}/departements`,
    payload,
  )
  return data
}

export async function unassignPersonneDepartement(
  personneId: string,
  departementId: string,
): Promise<void> {
  await api.delete(`/personnes/${personneId}/departements/${departementId}`)
}

export async function listPersonneFamilles(
  personneId: string,
  actif?: boolean,
): Promise<AffectationFamille[]> {
  const { data } = await api.get<AffectationFamille[]>(`/personnes/${personneId}/familles-impact`, {
    params: actif === undefined ? undefined : { actif },
  })
  return data
}

export async function assignPersonneFamille(
  personneId: string,
  payload: AffectationFamilleCreate,
): Promise<AffectationFamille> {
  const { data } = await api.post<AffectationFamille>(
    `/personnes/${personneId}/familles-impact`,
    payload,
  )
  return data
}

export async function unassignPersonneFamille(personneId: string, familleId: string): Promise<void> {
  await api.delete(`/personnes/${personneId}/familles-impact/${familleId}`)
}

export type NotePastorale = {
  id: string
  contenu: string
  auteurId: number | null
  auteurNom?: string | null
  dateCreation?: string | null
  dateModification?: string | null
}

export async function listNotesPastorales(personneId: string): Promise<NotePastorale[]> {
  const { data } = await api.get<NotePastorale[]>(`/personnes/${personneId}/notes-pastorales`)
  return data
}

export async function addNotePastorale(personneId: string, contenu: string): Promise<NotePastorale> {
  const { data } = await api.post<NotePastorale>(`/personnes/${personneId}/notes-pastorales`, { contenu })
  return data
}

export async function deleteNotePastorale(personneId: string, noteId: string): Promise<void> {
  await api.delete(`/personnes/${personneId}/notes-pastorales/${noteId}`)
}
