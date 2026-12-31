import { api } from '@/lib/apiClient'

export type CompositionFamilleDisciple = {
  idComposition: string
  idMembre?: string | null
  idPersonne?: string
  numeroMembre?: string | null
  telephone?: string | null
  prenom?: string | null
  nom?: string | null
  commentaireIntegration?: string | null
  nouveauVenu?: boolean
  suiviFamilialTermine?: boolean
  dateAccueil?: string | null
  departementOrigineId: string | null
  departementOrigineNom: string
  actif: boolean
}

export type FamilleDisciple = {
  idFamilleDisciple: string
  nom: string
  periodeDebut: string
  periodeFin?: string | null
  responsableId?: string | null
  responsableNom?: string | null
  statut: 'actif' | 'termine' | 'archive'
  nbDepartementsRepresentes?: number
  nbDepartementsActifsTotal?: number
  statutCompletude?: 'COMPLET' | 'INCOMPLET'
  compositions?: CompositionFamilleDisciple[]
  modeSimulation?: boolean
}

export type FamillesDisciplesPage = {
  data: FamilleDisciple[]
  pagination?: { page: number; limit: number; total: number }
  modeSimulation?: boolean
}

export type PersonneFamilleDisciple = {
  idFamilleDisciple: string
  nomFamilleDisciple: string
  dateAccueil: string
  nouveauVenu: boolean
  statut: 'actif' | 'termine' | 'archive'
  modeSimulation?: boolean
}

export type TypeCulte = 'dimanche' | 'mercredi' | 'vendredi'
export type StatutPresenceDisciple = 'a_confirmer' | 'present' | 'absent' | 'excuse'

export type SuiviPresenceDisciple = {
  idPersonne: string
  prenom: string
  nom: string
  telephone?: string | null
  nouveauVenu: boolean
  dateAccueil?: string | null
  statutPresence: StatutPresenceDisciple
  justificationAbsence?: string | null
  presenceDimancheSuivant?: boolean | null
}

export type SuiviPresenceCulte = {
  typeCulte: TypeCulte
  dateCulte: string
  dateDimancheSuivant?: string | null
  membres: SuiviPresenceDisciple[]
  modeSimulation?: boolean
}

export type ChecklistDepartementCulte = {
  idDepartement: string
  nomDepartement: string
  pret: boolean
  commentaire?: string | null
}

export type ChecklistPreparationCulte = {
  dateCulte: string
  departements: ChecklistDepartementCulte[]
  modeSimulation?: boolean
}

export type AffectationFamilleDisciple = {
  idPersonne: string
  idFamilleDisciple: string
  fonction?: string | null
  dateDebut?: string | null
  dateFin?: string | null
  actif: boolean
}

export type AffectationFamilleDiscipleCreate = {
  idFamilleDisciple: string
  fonction?: string
}

export type ProgrammationFamilleDisciple = {
  semaineDebut: string
  familleId: string
  familleNom: string
}

export async function listFamillesDisciples(): Promise<FamillesDisciplesPage> {
  const { data } = await api.get<FamillesDisciplesPage>('/familles-disciples')
  return data
}

export async function listProgrammationsFamillesDisciples(dateDebut: string, dateFin: string) {
  const { data } = await api.get<{ data: ProgrammationFamilleDisciple[] }>(
    '/familles-disciples/programmations',
    { params: { dateDebut, dateFin } },
  )
  return data.data
}

export async function enregistrerProgrammationFamilleDisciple(semaineDebut: string, familleId: string | null) {
  const { data } = await api.put<{ data: ProgrammationFamilleDisciple | null }>(
    `/familles-disciples/programmations/${semaineDebut}`,
    { familleId },
  )
  return data.data
}

export async function getFamilleDisciple(id: string): Promise<FamilleDisciple> {
  const { data } = await api.get<FamilleDisciple>(`/familles-disciples/${id}`)
  return data
}

export async function creerFamilleDisciple(input: { nom: string; periodeDebut: string }) {
  const { data } = await api.post<FamilleDisciple>('/familles-disciples', input)
  return data
}

export async function supprimerFamilleDisciple(familleId: string) {
  await api.delete(`/familles-disciples/${familleId}`)
}

export type CandidatFamilleDisciple = {
  idPersonne: string
  prenom: string
  nom: string
  postnom?: string | null
  telephone?: string | null
  statut?: string | null
  statutMembre?: string | null
}

export async function listCandidatsFamilleDisciple(
  familleId: string,
  type: 'membre' | 'nouveau_venu' = 'membre',
) {
  const { data } = await api.get<{ data: CandidatFamilleDisciple[] }>(
    `/familles-disciples/${familleId}/candidats`,
    { params: { type } },
  )
  return data.data
}

export async function admettreNouveauVenu(
  familleId: string,
  payload: {
    idPersonne?: string
    dateAccueil: string
    nouveauVenu?: boolean
    prenom?: string
    nom?: string
    postnom?: string
    dateNaissance?: string
    sexe?: string
    telephone?: string
    adresse?: string
    commentaireIntegration?: string
    departementOrigineId?: string
    accueilId?: string
  },
) {
  const { data } = await api.post<CompositionFamilleDisciple>(
    `/familles-disciples/${familleId}/membres`,
    {
      ...(payload.idPersonne ? { idPersonne: payload.idPersonne } : {}),
      dateAccueil: payload.dateAccueil,
      nouveauVenu: payload.nouveauVenu ?? true,
      ...(payload.prenom ? { prenom: payload.prenom } : {}),
      ...(payload.nom ? { nom: payload.nom } : {}),
      ...(payload.postnom ? { postnom: payload.postnom } : {}),
      ...(payload.dateNaissance ? { dateNaissance: payload.dateNaissance } : {}),
      ...(payload.sexe ? { sexe: payload.sexe } : {}),
      ...(payload.telephone ? { telephone: payload.telephone } : {}),
      ...(payload.adresse ? { adresse: payload.adresse } : {}),
      ...(payload.commentaireIntegration
        ? { commentaireIntegration: payload.commentaireIntegration }
        : {}),
      ...(payload.departementOrigineId ? { departementOrigineId: payload.departementOrigineId } : {}),
      ...(payload.accueilId ? { accueilId: payload.accueilId } : {}),
    },
  )
  return data
}

export async function retirerMembreFamille(familleId: string, compositionId: string) {
  await api.delete(`/familles-disciples/${familleId}/membres/${compositionId}`)
  return true
}

export async function modifierStatutMembreFamille(
  familleId: string,
  compositionId: string,
  payload: { nouveauVenu: boolean; suiviFamilialTermine: boolean },
) {
  const { data } = await api.patch<CompositionFamilleDisciple>(
    `/familles-disciples/${familleId}/membres/${compositionId}`,
    payload,
  )
  return data
}

export async function listPersonneFamillesDisciples(
  personneId: string,
  actif?: boolean,
): Promise<AffectationFamilleDisciple[]> {
  const { data } = await api.get<AffectationFamilleDisciple[]>(
    `/personnes/${personneId}/familles-disciples`,
    { params: actif === undefined ? undefined : { actif } },
  )
  return data
}

export async function assignPersonneFamilleDisciple(
  personneId: string,
  payload: AffectationFamilleDiscipleCreate,
): Promise<AffectationFamilleDisciple> {
  const { data } = await api.post<AffectationFamilleDisciple>(
    `/personnes/${personneId}/familles-disciples`,
    { id_famille_disciple: payload.idFamilleDisciple, fonction: payload.fonction },
  )
  return data
}

export async function unassignPersonneFamilleDisciple(
  personneId: string,
  familleDiscipleId: string,
): Promise<void> {
  await api.delete(`/personnes/${personneId}/familles-disciples/${familleDiscipleId}`)
}

export async function getFamilleDiscipleDePersonne(personneId: string) {
  const { data } = await api.get<PersonneFamilleDisciple | null>(
    `/personnes/${personneId}/famille-disciple`,
  )
  return data
}

export async function listFamillesDiscipleResponsable(personneId: string) {
  const { data } = await api.get<PersonneFamilleDisciple[]>(
    `/personnes/${personneId}/famille-disciple-responsable`,
  )
  return data
}

export async function getSuiviPresenceCulte(
  familleId: string,
  params: { dateCulte: string; typeCulte: TypeCulte },
): Promise<SuiviPresenceCulte> {
  const { data } = await api.get<SuiviPresenceCulte>(
    `/familles-disciples/${familleId}/presences`,
    { params },
  )
  return data
}

export async function enregistrerSuiviPresenceCulte(
  familleId: string,
  payload: SuiviPresenceCulte,
): Promise<SuiviPresenceCulte> {
  const { data } = await api.put<SuiviPresenceCulte>(
    `/familles-disciples/${familleId}/presences`,
    payload,
  )
  return data
}

export type RapportSuiviCulte = {
  idReunion: string
  typeCulte: TypeCulte
  dateCulte?: string | null
  titre?: string | null
  total: number
  comptes: Record<StatutPresenceDisciple, number>
  enregistrePar?: string | null
  enregistreLe?: string | null
}

export type RapportSuiviCulteDetail = Omit<RapportSuiviCulte, 'total' | 'comptes'> & {
  membres: SuiviPresenceDisciple[]
}

export async function listRapportsSuiviCulte(familleId: string): Promise<RapportSuiviCulte[]> {
  const { data } = await api.get<{ data: RapportSuiviCulte[] }>(
    `/familles-disciples/${familleId}/rapports`,
  )
  return data.data
}

export async function getRapportSuiviCulte(
  familleId: string,
  reunionId: string,
): Promise<RapportSuiviCulteDetail> {
  const { data } = await api.get<RapportSuiviCulteDetail>(
    `/familles-disciples/${familleId}/rapports/${reunionId}`,
  )
  return data
}

export async function getChecklistPreparationCulte(familleId: string, dateCulte: string) {
  const { data } = await api.get<ChecklistPreparationCulte>(
    `/familles-disciples/${familleId}/checklist-culte`,
    { params: { dateCulte } },
  )
  return data
}

export async function enregistrerChecklistPreparationCulte(
  familleId: string,
  payload: ChecklistPreparationCulte,
) {
  const { data } = await api.put<ChecklistPreparationCulte>(
    `/familles-disciples/${familleId}/checklist-culte`,
    payload,
  )
  return data
}
