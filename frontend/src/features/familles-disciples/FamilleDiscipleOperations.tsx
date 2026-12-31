import { useEffect, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Check, ChevronLeft, ChevronRight, ClipboardCheck, Pencil, Save, Sparkles, UserMinus, UserPlus, UsersRound, X } from 'lucide-react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Link } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { useFamilles } from '@/features/familles/hooks'
import { usePersonnesFamilles } from '@/features/personnes/hooks'
import { useCurrentUser, useHasPermission } from '@/stores/authStore'
import { isSupervisionDisciple } from '@/features/auth/orgRoles'
import { PERMISSIONS } from '@/lib/permissions'
import { syncAlertes } from '@/features/notifications/alertes'
import {
  getIntegrationVersion,
  listerAccueillis,
  marquerAccueilliAdmis,
  subscribeIntegration,
} from '@/features/departements/integration'
import {
  admettreNouveauVenu,
  enregistrerChecklistPreparationCulte,
  enregistrerSuiviPresenceCulte,
  getChecklistPreparationCulte,
  getFamilleDiscipleDePersonne,
  getRapportSuiviCulte,
  getSuiviPresenceCulte,
  listCandidatsFamilleDisciple,
  listRapportsSuiviCulte,
  modifierStatutMembreFamille,
  type ChecklistPreparationCulte,
  type ChecklistDepartementCulte,
  type CompositionFamilleDisciple,
  type FamilleDisciple,
  type RapportSuiviCulte,
  type StatutPresenceDisciple,
  type SuiviPresenceDisciple,
  type TypeCulte,
  retirerMembreFamille,
} from './api'
import { estChecklistVerrouillee } from './checklistDeadline'
import { useFamillesDisciples } from './hooks'
import { chargerProgrammationsFamilles, getDateChecklistCulte, getFamilleProgrammee, getProgrammationsFamilles, getProgrammationsVersion, setDateChecklistCulte, subscribeDateChecklistCulte, subscribeFamilleProgrammee } from './checklistDate'

const SERVICES_CULTE: { id: TypeCulte; label: string }[] = [
  { id: 'dimanche', label: 'Dimanche' },
  { id: 'mercredi', label: 'Mercredi' },
  { id: 'vendredi', label: 'Vendredi' },
]

const PRESENCE_LABELS: Record<StatutPresenceDisciple, string> = {
  a_confirmer: 'À confirmer',
  present: 'Présent',
  absent: 'Absent',
  excuse: 'Absent avec justification',
}

const PRESENCE_LABELS_COURTES: Record<StatutPresenceDisciple, string> = {
  a_confirmer: 'À confirmer',
  present: 'Présent',
  absent: 'Absent',
  excuse: 'Excusé',
}

function dateLocale() {
  const date = new Date()
  const decalage = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - decalage).toISOString().slice(0, 10)
}

function cleDateLocale(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function dateLisible(value?: string | null) {
  if (!value) return null
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(date)
}

function normaliserRecherche(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr-FR').trim()
}

function Tag({ children, tone = 'blue', title }: { children: ReactNode; tone?: 'blue' | 'green' | 'amber'; title?: string }) {
  const tones = {
    blue: 'bg-sky-50 text-sky-800',
    green: 'bg-emerald-50 text-emerald-800',
    amber: 'bg-amber-50 text-amber-900',
  }
  return <span title={title} className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${tones[tone]}`}>{children}</span>
}

export type TypeRattachementDisciple = 'membre' | 'nouveau_venu'

type OptionAdmission = {
  cle: string
  idPersonne?: string
  accueilId?: string
  prenom: string
  nom: string
  telephone?: string | null
  dateAccueil?: string
  statut?: string | null
  statutMembre?: string | null
}

const STATUTS_NON_ACTIFS: Record<string, string> = {
  en_attente: 'membre en attente',
  inactif: 'membre inactif',
  archive: 'membre archivé',
}

const STATUTS_PERSONNE: Record<string, string> = {
  inactif: 'personne inactive',
  archive: 'personne archivée',
}

function libelleStatutsCandidat(item: { statut?: string | null; statutMembre?: string | null }) {
  const labels = [
    item.statutMembre && item.statutMembre !== 'actif' ? STATUTS_NON_ACTIFS[item.statutMembre] : null,
    item.statut && item.statut !== 'actif' ? STATUTS_PERSONNE[item.statut] : null,
  ].filter(Boolean)
  return labels.length > 0 ? ` · ${labels.join(' · ')}` : ''
}

const TYPES_RATTACHEMENT: { id: TypeRattachementDisciple; label: string }[] = [
  { id: 'membre', label: 'Membre de l’église' },
  { id: 'nouveau_venu', label: 'Nouveau venu' },
]

export function RattacherMembreDialog({
  open,
  onOpenChange,
  famille,
  personne,
  typeFixe,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  famille?: Pick<FamilleDisciple, 'idFamilleDisciple' | 'nom'>
  personne?: { idPersonne: string; prenom?: string | null; nom: string }
  typeFixe?: TypeRattachementDisciple
}) {
  const queryClient = useQueryClient()
  const integrationVersion = useSyncExternalStore(subscribeIntegration, getIntegrationVersion, getIntegrationVersion)
  void integrationVersion
  const accueillis = listerAccueillis()
  const [familleId, setFamilleId] = useState(famille?.idFamilleDisciple ?? '')
  const [search, setSearch] = useState('')
  const [personneId, setPersonneId] = useState(personne?.idPersonne ?? '')
  const [type, setType] = useState<TypeRattachementDisciple>(typeFixe ?? 'membre')
  const [dateAccueil, setDateAccueil] = useState(dateLocale())

  const famillesQuery = useFamillesDisciples(open && !famille)
  const famillesDisponibles = (famillesQuery.data?.data ?? []).filter((item) => item.statut === 'actif')
  const familleNom =
    famille?.nom ??
    famillesDisponibles.find((item) => item.idFamilleDisciple === familleId)?.nom ??
    'cette famille'

  const candidatsQuery = useQuery({
    queryKey: ['familles-disciples', familleId, 'candidats', 'membre'],
    queryFn: () => listCandidatsFamilleDisciple(familleId, 'membre'),
    enabled: open && !personne && type === 'membre' && Boolean(familleId),
  })

  const optionsAdmission: OptionAdmission[] =
    type === 'membre'
      ? (candidatsQuery.data ?? []).map((item) => ({
          cle: item.idPersonne,
          idPersonne: item.idPersonne,
          prenom: item.prenom ?? '',
          nom: item.nom,
          telephone: item.telephone ?? null,
          statut: item.statut ?? null,
          statutMembre: item.statutMembre ?? null,
        }))
      : accueillis
          .filter((item) => item.idFamilleDisciple === familleId && !item.admis)
          .map((item) => ({
            cle: `accueil:${item.id}`,
            accueilId: item.id,
            prenom: item.prenom,
            nom: item.nom,
            telephone: item.telephone || null,
            dateAccueil: item.dateAccueil,
          }))

  const personneFixe = personne
    ? { idPersonne: personne.idPersonne, prenom: personne.prenom ?? '', nom: personne.nom }
    : null
  const optionChoisie = optionsAdmission.find((item) => item.cle === personneId) ?? null
  const personneChoisie =
    personneFixe ??
    (optionChoisie?.idPersonne
      ? { idPersonne: optionChoisie.idPersonne, prenom: optionChoisie.prenom, nom: optionChoisie.nom }
      : null)

  const admission = useMutation({
    mutationFn: async () => {
      if (optionChoisie?.accueilId) {
        const accueil = accueillis.find((item) => item.id === optionChoisie.accueilId)
        const composition = await admettreNouveauVenu(familleId, {
          dateAccueil,
          nouveauVenu: true,
          prenom: accueil?.prenom,
          nom: accueil?.nom,
          postnom: accueil?.postnom,
          dateNaissance: accueil?.dateNaissance,
          sexe: accueil?.sexe,
          telephone: accueil?.telephone,
          adresse: accueil?.adresse,
          commentaireIntegration: accueil?.commentaire,
          departementOrigineId: accueil?.idDepartementIntegration,
          accueilId: accueil?.id,
        })
        marquerAccueilliAdmis(optionChoisie.accueilId)
        return composition
      }
      return admettreNouveauVenu(familleId, {
        idPersonne: optionChoisie?.idPersonne ?? personneId,
        dateAccueil,
        nouveauVenu: type === 'nouveau_venu',
        prenom: personneChoisie?.prenom,
        nom: personneChoisie?.nom,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['familles-disciples'] })
      void queryClient.invalidateQueries({ queryKey: ['personnes', 'famille-disciple', personneId] })
      onOpenChange(false)
    },
  })

  const choix = optionsAdmission.filter((item) => {
    const nom = `${item.prenom} ${item.nom}`.toLowerCase()
    return nom.includes(search.trim().toLowerCase())
  })
  const listeMembres = type === 'membre'

  const titre = type === 'nouveau_venu' ? 'Accueillir un nouveau venu' : 'Rattacher un membre de l’église'
  const peutSoumettre =
    Boolean(familleId) &&
    Boolean(personneId) &&
    Boolean(dateAccueil) &&
    (Boolean(personne) || !listeMembres || candidatsQuery.isSuccess)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={titre}
        description={
          personneFixe
            ? `${personneFixe.prenom ? `${personneFixe.prenom} ` : ''}${personneFixe.nom} sera rattachée à « ${familleNom} ».`
            : `Choisissez une personne déjà enregistrée dans le répertoire. Elle sera rattachée à « ${familleNom} ».`
        }
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            admission.mutate()
          }}
        >
          {admission.isError && <Alert variant="error" title="Admission impossible">{admission.error.message}</Alert>}
          {!famille && (
            <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
              Famille des disciples
              {famillesQuery.isLoading && <p role="status" className="text-xs font-normal text-slate-500">Chargement des familles…</p>}
              {famillesQuery.isError && <Alert variant="error" title="Familles indisponibles">{famillesQuery.error.message}</Alert>}
              <Select value={familleId} onChange={(event) => { setFamilleId(event.target.value); if (!personne) setPersonneId('') }} required>
                <option value="">Choisir une famille</option>
                {famillesDisponibles.map((item) => (
                  <option key={item.idFamilleDisciple} value={item.idFamilleDisciple}>{item.nom}</option>
                ))}
              </Select>
              {famillesQuery.isSuccess && famillesDisponibles.length === 0 && (
                <p className="text-xs font-normal text-slate-500">Aucune famille active à votre périmètre.</p>
              )}
            </label>
          )}
          {!typeFixe && (
            <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
              Type de rattachement
              <Select value={type} onChange={(event) => { setType(event.target.value as TypeRattachementDisciple); if (!personne) setPersonneId('') }}>
                {TYPES_RATTACHEMENT.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </Select>
            </label>
          )}
          {personneFixe ? (
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
              Personne : <span className="font-medium">{personneFixe.prenom ? `${personneFixe.prenom} ` : ''}{personneFixe.nom}</span>
            </p>
          ) : (
            <>
              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
                Rechercher une personne
                <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nom ou prénom" disabled={!familleId} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
                {type === 'nouveau_venu' ? 'Nouvel accueilli à intégrer' : 'Personne à rattacher'}
                <Select
                  value={personneId}
                  onChange={(event) => {
                    const valeur = event.target.value
                    setPersonneId(valeur)
                    const option = optionsAdmission.find((item) => item.cle === valeur)
                    if (option?.dateAccueil) setDateAccueil(option.dateAccueil)
                  }}
                  required
                  disabled={!familleId}
                >
                  <option value="">{familleId ? 'Choisir une personne' : 'Choisissez d’abord une famille'}</option>
                  {choix.map((item) => (
                    <option key={item.cle} value={item.cle}>
                      {item.prenom ? `${item.prenom} ` : ''}{item.nom}{item.telephone ? ` · ${item.telephone}` : ''}{libelleStatutsCandidat(item)}
                    </option>
                  ))}
                </Select>
              </label>
              {!familleId && <p className="text-xs text-slate-500">Sélectionnez d’abord la famille pour voir les personnes disponibles.</p>}
              {familleId && listeMembres && candidatsQuery.isLoading && <p role="status" className="text-sm text-slate-600">Chargement des personnes disponibles…</p>}
              {familleId && listeMembres && candidatsQuery.isError && <Alert variant="error" title="Répertoire des personnes indisponible">{candidatsQuery.error.message}</Alert>}
              {familleId && choix.length === 0 && !(listeMembres && (candidatsQuery.isLoading || candidatsQuery.isError)) && (
                <p className="text-sm text-slate-600">
                  {type === 'nouveau_venu'
                    ? 'Aucun nouvel accueilli attribué à cette famille. Enregistrez-le d’abord dans le registre « Nouveaux accueillis » du département d’accueil.'
                    : 'Aucune personne du répertoire à rattacher.'}
                </p>
              )}
            </>
          )}
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
            Date d’entrée dans la famille
            <Input type="date" value={dateAccueil} onChange={(event) => setDateAccueil(event.target.value)} required />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" isLoading={admission.isPending} disabled={!peutSoumettre}>
              <UserPlus className="size-4" />{type === 'nouveau_venu' ? 'Accueillir le nouveau venu' : 'Rattacher le membre'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function FamilleMembresPanel({ famille, onAdmettre }: { famille: FamilleDisciple; onAdmettre: (type: TypeRattachementDisciple) => void }) {
  const membres = famille.compositions ?? []
  const queryClient = useQueryClient()
  const user = useCurrentUser()
  const permissionUpdate = useHasPermission(PERMISSIONS.DISCIPLES_UPDATE)
  const permissionAccueillir = useHasPermission(PERMISSIONS.DISCIPLES_ACCUEILLIR)
  const peutRattacher = permissionUpdate || isSupervisionDisciple(user)
  const peutAccueillir = peutRattacher || permissionAccueillir
  const [vue, setVue] = useState<'eglise' | 'nouveaux'>('eglise')
  const [membreARetirer, setMembreARetirer] = useState<CompositionFamilleDisciple | null>(null)
  const [membreAEditer, setMembreAEditer] = useState<CompositionFamilleDisciple | null>(null)
  const [nouveauVenuEdition, setNouveauVenuEdition] = useState(true)
  const [suiviFamilialTermineEdition, setSuiviFamilialTermineEdition] = useState(false)
  const [recherche, setRecherche] = useState('')
  const [departementFiltre, setDepartementFiltre] = useState('')
  const [familleImpactFiltre, setFamilleImpactFiltre] = useState('')
  const [situationEgliseFiltre, setSituationEgliseFiltre] = useState('')
  const lignesDeLaVue = vue === 'eglise'
    ? membres.filter((membre) => !membre.nouveauVenu)
    : membres.filter((membre) => membre.nouveauVenu)
  const personneIds = [...new Set(membres.map((membre) => membre.idPersonne).filter((id): id is string => Boolean(id)))]
  const affectationsFamilleQueries = usePersonnesFamilles(personneIds, false)
  const affectationsFamille = affectationsFamilleQueries.flatMap((query) => query.data ?? [])
  const famillesImpactQuery = useFamilles({ page: 1, limit: 100 })
  const famillesImpact = famillesImpactQuery.data?.data ?? []
  const nomsFamillesImpact = new Map(famillesImpact.map((item) => [item.idFamille, item.nom]))
  const famillesImpactParPersonne = new Map<string, string[]>()
  for (const affectation of affectationsFamille) {
    if (!affectation.actif) continue
    const ids = famillesImpactParPersonne.get(affectation.idPersonne) ?? []
    ids.push(affectation.idFamille)
    famillesImpactParPersonne.set(affectation.idPersonne, ids)
  }
  const departements = [...new Map(membres.filter((membre) => membre.departementOrigineId).map((membre) => [membre.departementOrigineId as string, membre.departementOrigineNom])).entries()]
    .map(([id, nom]) => ({ id, nom }))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
  const termeRecherche = normaliserRecherche(recherche)
  const membresFiltres = lignesDeLaVue.filter((membre) => {
    const famillesMembre = famillesImpactParPersonne.get(membre.idPersonne ?? '') ?? []
    const texteRecherche = normaliserRecherche([
      membre.prenom,
      membre.nom,
      membre.numeroMembre,
      membre.departementOrigineNom,
      membre.telephone,
      membre.commentaireIntegration,
      ...famillesMembre.map((id) => nomsFamillesImpact.get(id)),
    ].filter(Boolean).join(' '))
    return (!termeRecherche || texteRecherche.includes(termeRecherche))
      && (!departementFiltre || membre.departementOrigineId === departementFiltre)
      && (!familleImpactFiltre || famillesMembre.includes(familleImpactFiltre))
      && (!situationEgliseFiltre || (membre.nouveauVenu ? 'nouveau' : 'membre') === situationEgliseFiltre)
  })
  const modifierStatut = useMutation({
    mutationFn: () => modifierStatutMembreFamille(famille.idFamilleDisciple, membreAEditer!.idComposition, {
      nouveauVenu: nouveauVenuEdition,
      suiviFamilialTermine: suiviFamilialTermineEdition,
    }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['familles-disciples'] })
      if (membreAEditer?.idPersonne) {
        await queryClient.invalidateQueries({ queryKey: ['personnes', 'famille-disciple', membreAEditer.idPersonne] })
      }
      setMembreAEditer(null)
    },
  })
  const retrait = useMutation({
    mutationFn: () => retirerMembreFamille(famille.idFamilleDisciple, membreARetirer!.idComposition),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['familles-disciples'] })
      setMembreARetirer(null)
    },
  })

  return (
    <>
      <section className="overflow-hidden border border-slate-100 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.06)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
          <div role="tablist" aria-label="Type de personne suivie" className="flex flex-wrap gap-2">
            <button type="button" role="tab" aria-selected={vue === 'eglise'} onClick={() => { setVue('eglise'); setSituationEgliseFiltre('') }} className={`rounded-lg px-3 py-2 text-sm font-medium ${vue === 'eglise' ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-50'}`}>Membres déjà à l’église ({membres.filter((item) => !item.nouveauVenu).length})</button>
            <button type="button" role="tab" aria-selected={vue === 'nouveaux'} onClick={() => { setVue('nouveaux'); setSituationEgliseFiltre('') }} className={`rounded-lg px-3 py-2 text-sm font-medium ${vue === 'nouveaux' ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-50'}`}>Nouveaux venus ({membres.filter((item) => item.nouveauVenu).length})</button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {peutRattacher && (
              <Button type="button" size="sm" variant="secondary" className="h-10 whitespace-nowrap px-3 text-sm" onClick={() => onAdmettre('membre')}>
                <UserPlus className="size-4" />Rattacher un membre
              </Button>
            )}
            {peutAccueillir && (
              <Button type="button" size="sm" className="h-10 whitespace-nowrap px-3 text-sm" onClick={() => onAdmettre('nouveau_venu')}>
                <Sparkles className="size-4" />Accueillir un nouveau venu
              </Button>
            )}
          </div>
        </div>
        <div className="grid min-w-0 gap-3 border-b border-slate-100 bg-slate-50 px-5 py-4 sm:grid-cols-2 2xl:grid-cols-[minmax(11rem,1.2fr)_minmax(10rem,1fr)_minmax(16rem,1.5fr)_minmax(10rem,1fr)]">
          <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-600">
            Rechercher un membre
            <Input
              type="search"
              value={recherche}
              onChange={(event) => setRecherche(event.target.value)}
              placeholder="Nom, numéro ou département"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-600">
            Département d’origine
            <Select value={departementFiltre} onChange={(event) => setDepartementFiltre(event.target.value)}>
              <option value="">Tous les départements</option>
              {departements.map((departement) => <option key={departement.id} value={departement.id}>{departement.nom}</option>)}
            </Select>
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-600">
            Famille d’impact
            <Select value={familleImpactFiltre} onChange={(event) => setFamilleImpactFiltre(event.target.value)}>
              <option value="">Toutes les familles d’impact</option>
              {famillesImpact.filter((item) => item.actif).map((item) => <option key={item.idFamille} value={item.idFamille}>{item.nom}</option>)}
            </Select>
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-600">
            Situation à l’église
            <Select value={situationEgliseFiltre} onChange={(event) => setSituationEgliseFiltre(event.target.value)}>
              <option value="">Tous les statuts</option>
              <option value="nouveau">Nouveaux venus</option>
              <option value="membre">Déjà membres de l’église</option>
            </Select>
          </label>
        </div>
        {retrait.isError && <div className="p-4"><Alert variant="error" title="Impossible de retirer ce membre">{retrait.error.message}</Alert></div>}
        {membresFiltres.length === 0 ? (
          <div className="p-8 text-center">
            <UsersRound className="mx-auto size-8 text-slate-400" aria-hidden="true" />
            <p className="mt-3 text-sm text-slate-600">{vue === 'eglise' ? 'Aucun membre de l’église ne correspond à ces critères.' : 'Aucun nouveau venu enregistré dans cette famille ne correspond à ces critères.'}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] table-fixed text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="w-[14%] px-4 py-3 font-semibold">Membre</th>
                  <th scope="col" className="w-[15%] px-4 py-3 font-semibold">Département d’origine</th>
                  <th scope="col" className="w-[20%] px-4 py-3 font-semibold">Famille d’impact</th>
                  <th scope="col" className="w-[27%] px-4 py-3 font-semibold">Situation à l’église</th>
                  <th scope="col" className="w-[24%] px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {membresFiltres.length === 0 ? (
                  <tr><td colSpan={5} className="px-5 py-8 text-center text-sm text-slate-500">Aucun résultat dans cette liste.</td></tr>
                ) : membresFiltres.map((membre) => (
                  <tr key={membre.idComposition}>
                    <td className="whitespace-nowrap px-4 py-4 font-medium text-slate-900">
                      {membre.idPersonne ? <Link className="hover:text-brand-700 hover:underline" to={`/personnes/${membre.idPersonne}`}>{[membre.prenom, membre.nom].filter(Boolean).join(' ') || membre.numeroMembre || 'Membre'}</Link> : [membre.prenom, membre.nom].filter(Boolean).join(' ') || membre.numeroMembre || 'Membre'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-slate-600">{membre.departementOrigineNom || '—'}</td>
                    <td className="px-4 py-4 text-slate-600">
                      {(famillesImpactParPersonne.get(membre.idPersonne ?? '') ?? [])
                        .map((id) => nomsFamillesImpact.get(id))
                        .filter(Boolean)
                        .join(', ') || 'Aucune famille d’impact'}
                    </td>
                    <td className="px-4 py-4">
                      {membre.nouveauVenu
                          ? <div className="flex flex-col items-start gap-1"><Tag tone="green">Nouveau venu</Tag><span className="text-xs text-slate-500">Entrée dans la famille : {membre.dateAccueil || 'date à préciser'}</span></div>
                        : <Tag title="Personne déjà membre de l’église avant son rattachement à cette famille.">Déjà membre de l’église</Tag>}
                    </td>
                    <td className="px-3 py-4 text-right">
                      <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                        <>
                          <Button type="button" size="sm" className="px-2" variant="secondary" title="Modifier la situation à l’église et le suivi familial" aria-label={`Modifier les statuts de ${membre.prenom ?? ''} ${membre.nom ?? ''}`} onClick={() => {
                            setMembreAEditer(membre)
                            setNouveauVenuEdition(Boolean(membre.nouveauVenu))
                            setSuiviFamilialTermineEdition(Boolean(membre.suiviFamilialTermine))
                            modifierStatut.reset()
                          }}>
                            <Pencil className="size-4" />Modifier
                          </Button>
                          <Button type="button" size="sm" className="px-2" variant="secondary" title="Retirer de la famille" aria-label={`Retirer ${membre.prenom ?? ''} ${membre.nom ?? ''} de la famille`} onClick={() => { setMembreARetirer(membre); retrait.reset() }}>
                            <UserMinus className="size-4" />Retirer
                          </Button>
                        </>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="grid gap-4 border-t border-slate-100 p-5 lg:grid-cols-10">
          <div className="lg:col-span-6">
            <CalendrierCultesFamille familleId={famille.idFamilleDisciple} familleNom={famille.nom} />
          </div>
          <div className="lg:col-span-4">
            <GraphiqueCroissanceFamille membres={membres} />
          </div>
        </div>
      </section>
      <Dialog open={Boolean(membreARetirer)} onOpenChange={(open) => { if (!open) { setMembreARetirer(null); retrait.reset() } }}>
        <DialogContent
          title="Retirer de la famille ?"
          description={`${[membreARetirer?.prenom, membreARetirer?.nom].filter(Boolean).join(' ') || 'Ce membre'} ne fera plus partie de ${famille.nom}. Sa fiche de personne ne sera pas supprimée.`}
        >
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setMembreARetirer(null)}>Annuler</Button>
            <Button type="button" isLoading={retrait.isPending} onClick={() => retrait.mutate()} disabled={!membreARetirer}>
              <UserMinus className="size-4" />Retirer de cette famille
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(membreAEditer)} onOpenChange={(open) => { if (!open) { setMembreAEditer(null); modifierStatut.reset() } }}>
        <DialogContent
          title="Modifier les statuts"
          description={`Mettez à jour séparément la situation à l’église et le suivi familial de ${[membreAEditer?.prenom, membreAEditer?.nom].filter(Boolean).join(' ') || 'ce membre'}.`}
        >
          {modifierStatut.isError && <Alert variant="error" title="Statuts non enregistrés">{modifierStatut.error.message}</Alert>}
          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
              Situation à l’église
              <Select value={nouveauVenuEdition ? 'nouveau' : 'membre'} onChange={(event) => setNouveauVenuEdition(event.target.value === 'nouveau')}>
                <option value="nouveau">Nouveau venu</option>
                <option value="membre">Déjà membre de l’église</option>
              </Select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
              Suivi familial
              <Select value={suiviFamilialTermineEdition ? 'termine' : 'actif'} onChange={(event) => setSuiviFamilialTermineEdition(event.target.value === 'termine')}>
                <option value="actif">En cours</option>
                <option value="termine">Terminé</option>
              </Select>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setMembreAEditer(null)}>Annuler</Button>
              <Button type="button" isLoading={modifierStatut.isPending} onClick={() => modifierStatut.mutate()} disabled={!membreAEditer}>
                <Save className="size-4" />Enregistrer les statuts
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

function CalendrierCultesFamille({ familleId, familleNom }: { familleId: string; familleNom: string }) {
  const jours = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
  const services = [
    { id: 'dimanche', jour: 0, nom: 'Culte du dimanche', couleur: '#1e3a5f' },
    { id: 'mercredi', jour: 3, nom: 'Culte du mercredi', couleur: '#c4a035' },
    { id: 'vendredi', jour: 5, nom: 'Culte du vendredi', couleur: '#3c0173' },
  ] as const
  const [moisVisible, setMoisVisible] = useState(() => {
    const maintenant = new Date()
    return new Date(maintenant.getFullYear(), maintenant.getMonth(), 1)
  })
  const [dateSurvolee, setDateSurvolee] = useState('')
  const [dateEpinglee, setDateEpinglee] = useState('')
  const debutCalendrier = new Date(moisVisible.getFullYear(), moisVisible.getMonth(), 1, 12)
  debutCalendrier.setDate(debutCalendrier.getDate() - ((debutCalendrier.getDay() + 6) % 7))
  const finCalendrier = new Date(moisVisible.getFullYear(), moisVisible.getMonth() + 1, 0, 12)
  finCalendrier.setDate(finCalendrier.getDate() + (6 - ((finCalendrier.getDay() + 6) % 7)))
  const dateDebutProgrammations = cleDateLocale(debutCalendrier)
  const dateFinProgrammations = cleDateLocale(finCalendrier)
  const programmationsQuery = useQuery({
    queryKey: ['familles-disciples', 'programmations', dateDebutProgrammations, dateFinProgrammations],
    queryFn: () => chargerProgrammationsFamilles(dateDebutProgrammations, dateFinProgrammations),
    staleTime: 30_000,
  })
  const versionProgrammations = useSyncExternalStore(
    subscribeFamilleProgrammee,
    getProgrammationsVersion,
    getProgrammationsVersion,
  )
  void versionProgrammations
  const dimanchesProgrammes = new Set(
    Object.entries(getProgrammationsFamilles()).flatMap(([lundi, idFamille]) => {
      if (idFamille !== familleId) return []
      const dimanche = new Date(`${lundi}T12:00:00`)
      if (Number.isNaN(dimanche.getTime())) return []
      dimanche.setDate(dimanche.getDate() + 6)
      return [`${dimanche.getFullYear()}-${String(dimanche.getMonth() + 1).padStart(2, '0')}-${String(dimanche.getDate()).padStart(2, '0')}`]
    }),
  )
  const premierJour = new Date(moisVisible.getFullYear(), moisVisible.getMonth(), 1)
  const decalage = (premierJour.getDay() + 6) % 7
  const nombreJours = new Date(moisVisible.getFullYear(), moisVisible.getMonth() + 1, 0).getDate()
  const nombreCases = Math.ceil((decalage + nombreJours) / 7) * 7
  const maintenant = new Date()
  const libelleMois = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(moisVisible)
  const cases = Array.from({ length: nombreCases }, (_, index) => {
    const date = new Date(moisVisible.getFullYear(), moisVisible.getMonth(), index - decalage + 1)
    const dansMois = date.getMonth() === moisVisible.getMonth()
    const culte = dansMois ? services.find((service) => service.jour === date.getDay()) : undefined
    const cleDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    const programmee = dansMois && dimanchesProgrammes.has(cleDate)
    const aujourdhui = date.toDateString() === maintenant.toDateString()
    return { cle: `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`, date, dansMois, culte, programmee, aujourdhui }
  })

  return (
    <section className="flex min-w-0 flex-col rounded-2xl border border-slate-100 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.06)]" aria-label="Calendrier mensuel des cultes de la famille">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Calendrier des cultes — {libelleMois}</h3>
          <p className="mt-1 text-xs text-slate-500">Vue mensuelle des cultes de la famille.</p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="flex size-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
            aria-label="Mois précédent"
            onClick={() => setMoisVisible((courant) => new Date(courant.getFullYear(), courant.getMonth() - 1, 1))}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="flex size-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
            aria-label="Mois suivant"
            onClick={() => setMoisVisible((courant) => new Date(courant.getFullYear(), courant.getMonth() + 1, 1))}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      {programmationsQuery.isError && <p role="status" className="mt-2 text-sm text-rose-700">Impossible de charger les programmations familiales de ce mois.</p>}
      <div className="mt-4 grid grid-cols-7 text-center text-xs text-slate-400">
        {jours.map((jour) => <div key={jour} className="py-2 font-medium tracking-wide uppercase">{jour}</div>)}
        {cases.map((jour, index) => {
          const colonne = index % 7
          const ancragePopup = colonne === 6
            ? 'right-0 translate-x-0'
            : 'left-0 translate-x-0 sm:left-1/2 sm:-translate-x-1/2'
          const dateLisible = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full' }).format(jour.date)
          const actif = dateSurvolee === jour.cle
          return (
            <div
              key={jour.cle}
              className="relative flex h-12 items-center justify-center border-t border-slate-100"
              onMouseEnter={() => { if (!dateEpinglee) setDateSurvolee(jour.cle) }}
              onMouseLeave={() => { if (!dateEpinglee) setDateSurvolee('') }}
            >
              <button
                type="button"
                aria-label={`${dateLisible}${jour.culte ? ` · ${jour.culte.nom}` : ''}${jour.programmee ? ` · ${familleNom} programmée` : ''}`}
                aria-haspopup="dialog"
                aria-expanded={actif}
                onFocus={() => setDateSurvolee(jour.cle)}
                onClick={() => {
                  if (dateEpinglee === jour.cle) {
                    setDateEpinglee('')
                    setDateSurvolee('')
                  } else {
                    setDateEpinglee(jour.cle)
                    setDateSurvolee(jour.cle)
                  }
                }}
                className={`flex h-full w-full flex-col items-center justify-center text-sm transition-colors focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 ${jour.dansMois ? 'text-slate-800 hover:bg-brand-50' : 'text-slate-300 hover:bg-slate-50'} ${jour.aujourdhui ? 'font-semibold text-slate-950' : ''} ${actif ? 'bg-brand-50' : ''}`}
              >
                <span>{jour.date.getDate()}</span>
                {jour.culte && <span className="mt-1 h-0.5 w-4 rounded-full" style={{ backgroundColor: jour.culte.couleur }} aria-hidden="true" />}
                {jour.programmee && <span className="mt-1 size-2 rounded-full bg-violet-600" aria-hidden="true" />}
              </button>
              {actif && <div
                role="dialog"
                aria-label={`Informations du ${dateLisible}`}
                onKeyDown={(event) => { if (event.key === 'Escape') { setDateEpinglee(''); setDateSurvolee('') } }}
                className={`absolute top-full z-40 mt-1 max-h-64 w-[min(16rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 text-left text-xs text-slate-700 shadow-xl ${ancragePopup}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold capitalize text-slate-900">{dateLisible}</p>
                  <button type="button" aria-label="Fermer les informations de la date" onClick={() => { setDateEpinglee(''); setDateSurvolee('') }} className="rounded p-0.5 text-slate-500 hover:bg-slate-100"><X className="size-3.5" /></button>
                </div>
                {jour.culte && <p className="mt-2 font-medium">{jour.culte.nom}</p>}
                {jour.programmee && <p className="mt-2 flex min-w-0 items-start gap-2 font-medium"><span className="mt-1 size-2 shrink-0 rounded-full bg-violet-600" /><span className="min-w-0 break-words">{familleNom} est programmée pour la préparation du culte cette semaine.</span></p>}
                {!jour.culte && !jour.programmee && <p className="mt-2 text-slate-500">Aucun culte ni programmation de cette famille à cette date.</p>}
              </div>}
            </div>
          )
        })}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
        {services.map((service) => (
          <li key={service.id} className="flex items-center gap-2 text-xs text-slate-500">
            <span className="size-2 rounded-full" style={{ backgroundColor: service.couleur }} aria-hidden="true" />
            {service.nom}
          </li>
        ))}
        <li className="flex items-center gap-2 text-xs text-slate-500">
          <span className="size-2 rounded-full bg-violet-600" aria-hidden="true" />
          Famille programmée
        </li>
      </ul>
    </section>
  )
}

export function GraphiqueCroissanceFamille({ membres, compact = false }: { membres: CompositionFamilleDisciple[]; compact?: boolean }) {
  const maintenant = new Date()
  const premierMois = new Date(maintenant.getFullYear(), maintenant.getMonth() - 11, 1)
  const dateDebut = `${premierMois.getFullYear()}-${String(premierMois.getMonth() + 1).padStart(2, '0')}-01`
  const dateAujourdHui = dateLocale()
  const actifs = membres.filter((membre) => membre.actif)
  const sansDateOuAnciens = actifs.filter((membre) => !membre.dateAccueil || membre.dateAccueil < dateDebut).length
  let effectifCumule = sansDateOuAnciens
  const croissance = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(maintenant.getFullYear(), maintenant.getMonth() - 11 + index, 1)
    const cle = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    effectifCumule += actifs.filter((membre) => membre.dateAccueil && membre.dateAccueil <= dateAujourdHui && membre.dateAccueil.slice(0, 7) === cle).length
    return { mois: cle, effectif: effectifCumule }
  })

  return (
    <section className={`flex min-w-0 flex-col rounded-2xl border border-slate-100 bg-white ${compact ? 'p-4' : 'p-5 shadow-[0_8px_24px_rgba(15,23,42,0.06)]'}`} aria-label="Évolution de l’effectif de la famille">
      <div>
        <h3 className="text-base font-semibold text-slate-900">Croissance de la famille</h3>
        <p className="mt-1 text-xs text-slate-500">Effectif cumulé sur les douze derniers mois.</p>
      </div>
      <div className={`mt-4 ${compact ? 'h-40' : 'h-64'}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={croissance}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="mois" tick={{ fontSize: 12 }} tickFormatter={libelleMoisCourt} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
            <Tooltip />
            <Line type="monotone" dataKey="effectif" name="Membres" stroke="#3c0173" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-xs text-slate-500">Les dates d’accueil manquantes sont comptées comme des membres déjà présents au début de la période.</p>
    </section>
  )
}

function libelleMoisCourt(mois: string) {
  const [annee = 0, numeroMois = 1] = mois.split('-').map(Number)
  const libelle = new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(new Date(annee, numeroMois - 1, 1)).replace('.', '')
  return libelle.charAt(0).toUpperCase() + libelle.slice(1)
}

function SuiviCultesPanel({
  familleId,
  dateCulte,
  onDateCulteChange,
  typeCulte,
  onTypeCulteChange,
}: {
  familleId: string
  dateCulte: string
  onDateCulteChange: (date: string) => void
  typeCulte: TypeCulte
  onTypeCulteChange: (type: TypeCulte) => void
}) {
  const queryClient = useQueryClient()
  const [membres, setMembres] = useState<SuiviPresenceDisciple[]>([])
  const [rechercheMembre, setRechercheMembre] = useState('')
  const [filtreSuivi, setFiltreSuivi] = useState('tous')
  const [pageMembres, setPageMembres] = useState(1)
  const [modeSelection, setModeSelection] = useState(false)
  const [personnesSelectionnees, setPersonnesSelectionnees] = useState<Set<string>>(() => new Set())
  const [personneEnEditionId, setPersonneEnEditionId] = useState<string | null>(null)
  const [erreurJustification, setErreurJustification] = useState(false)
  const [messageActionMasse, setMessageActionMasse] = useState('')
  const membresParPage = 20
  const presenceQuery = useQuery({
    queryKey: ['familles-disciples', familleId, 'presences', typeCulte, dateCulte],
    queryFn: () => getSuiviPresenceCulte(familleId, { typeCulte, dateCulte }),
    enabled: Boolean(dateCulte),
  })
  useEffect(() => {
    setMembres(presenceQuery.data?.membres ?? [])
    setPageMembres(1)
    setPersonnesSelectionnees(new Set())
    setModeSelection(false)
    setPersonneEnEditionId(null)
  }, [presenceQuery.data])
  const enregistrement = useMutation({
    mutationFn: () => enregistrerSuiviPresenceCulte(familleId, { typeCulte, dateCulte, membres }),
    onSuccess: (resultat) => {
      setMembres(resultat.membres)
      setPersonneEnEditionId(null)
      setErreurJustification(false)
      setMessageActionMasse('')
      queryClient.setQueryData(['familles-disciples', familleId, 'presences', typeCulte, dateCulte], resultat)
      void queryClient.invalidateQueries({ queryKey: ['familles-disciples', familleId, 'presences'] })
    },
  })
  const nouveaux = membres.filter((membre) => membre.nouveauVenu)
  const absents = membres.filter((membre) => membre.statutPresence === 'absent' || membre.statutPresence === 'excuse')
  const aConfirmerDimanche = nouveaux.filter((membre) => membre.presenceDimancheSuivant == null).length
  const termeMembre = normaliserRecherche(rechercheMembre)
  const membresFiltres = membres.filter((membre) => {
    const nom = normaliserRecherche(`${membre.prenom} ${membre.nom} ${membre.telephone ?? ''}`)
    const correspondRecherche = !termeMembre || nom.includes(termeMembre)
    const correspondFiltre = filtreSuivi === 'tous'
      || (filtreSuivi === 'nouveaux' && membre.nouveauVenu)
      || (filtreSuivi === 'absents' && (membre.statutPresence === 'absent' || membre.statutPresence === 'excuse'))
      || (filtreSuivi === 'a_confirmer' && membre.nouveauVenu && membre.presenceDimancheSuivant == null)
    return correspondRecherche && correspondFiltre
  }).sort((a, b) => Number(b.nouveauVenu) - Number(a.nouveauVenu)
    || normaliserRecherche(`${a.prenom} ${a.nom}`).localeCompare(normaliserRecherche(`${b.prenom} ${b.nom}`), 'fr-FR'))
  const nombrePages = Math.max(1, Math.ceil(membresFiltres.length / membresParPage))
  const pageCourante = Math.min(pageMembres, nombrePages)
  const membresVisibles = membresFiltres.slice((pageCourante - 1) * membresParPage, pageCourante * membresParPage)
  const personneEnEdition = membres.find((membre) => membre.idPersonne === personneEnEditionId) ?? null
  const personnesVisiblesIds = membresVisibles.map((membre) => membre.idPersonne)
  const pageEntiereSelectionnee = personnesVisiblesIds.length > 0
    && personnesVisiblesIds.every((idPersonne) => personnesSelectionnees.has(idPersonne))

  function updateMember(idPersonne: string, update: Partial<SuiviPresenceDisciple>) {
    setMembres((courant) => courant.map((membre) => membre.idPersonne === idPersonne ? { ...membre, ...update } : membre))
  }

  function basculerSelectionPersonne(idPersonne: string) {
    setPersonnesSelectionnees((courant) => {
      const prochain = new Set(courant)
      if (prochain.has(idPersonne)) prochain.delete(idPersonne)
      else prochain.add(idPersonne)
      return prochain
    })
  }

  function basculerSelectionPage(selectionner: boolean) {
    setPersonnesSelectionnees((courant) => {
      const prochain = new Set(courant)
      for (const idPersonne of personnesVisiblesIds) {
        if (selectionner) prochain.add(idPersonne)
        else prochain.delete(idPersonne)
      }
      return prochain
    })
  }

  function marquerTousPresents() {
    const nombreAMarquer = membres.filter((membre) => membre.statutPresence === 'a_confirmer').length
    setMembres((courant) => courant.map((membre) => membre.statutPresence === 'a_confirmer'
      ? { ...membre, statutPresence: 'present', justificationAbsence: null }
      : membre))
    setErreurJustification(false)
    setMessageActionMasse(nombreAMarquer > 0
      ? `${nombreAMarquer} personnes à confirmer sont marquées présentes. Les absences déjà saisies restent inchangées. Enregistre le suivi pour valider.`
      : 'Aucune présence à confirmer. Les statuts déjà saisis restent inchangés.')
  }

  function marquerSelectionPresents() {
    const idsSelectionnes = new Set(personnesSelectionnees)
    const nombreSelectionne = idsSelectionnes.size
    setMembres((courant) => courant.map((membre) => idsSelectionnes.has(membre.idPersonne)
      ? { ...membre, statutPresence: 'present', justificationAbsence: null }
      : membre))
    setErreurJustification(false)
    setMessageActionMasse(`${nombreSelectionne} personne(s) sélectionnée(s) marquée(s) présente(s). Enregistre le suivi pour valider.`)
    setPersonnesSelectionnees(new Set())
  }

  function enregistrer() {
    const justificatifManquant = membres.some((membre) =>
      (membre.statutPresence === 'absent' || membre.statutPresence === 'excuse') && !membre.justificationAbsence?.trim(),
    )
    setErreurJustification(justificatifManquant)
    if (!justificatifManquant) enregistrement.mutate()
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-semibold text-slate-950">Présences et suivi des nouveaux venus</h2>
          <p className="mt-1 text-sm text-slate-600">Suivi des cultes du dimanche, du mercredi et du vendredi, avec confirmation pour le dimanche suivant.</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-sm text-slate-700"><CalendarDays className="size-4" />
            <Input aria-label="Date du culte" type="date" value={dateCulte} onChange={(event) => onDateCulteChange(event.target.value)} />
          </label>
          <Select aria-label="Jour du culte" value={typeCulte} onChange={(event) => onTypeCulteChange(event.target.value as TypeCulte)}>
            {SERVICES_CULTE.map((culte) => <option key={culte.id} value={culte.id}>{culte.label}</option>)}
          </Select>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Membres suivis</p><p className="mt-1 text-xl font-semibold text-slate-900">{membres.length}</p></div>
        <div className="rounded-xl bg-amber-50 p-3"><p className="text-xs text-amber-800">Absences à justifier</p><p className="mt-1 text-xl font-semibold text-amber-900">{absents.length}</p></div>
        <div className="rounded-xl bg-sky-50 p-3"><p className="text-xs text-sky-800">Nouveaux venus à confirmer pour dimanche</p><p className="mt-1 text-xl font-semibold text-sky-900">{aConfirmerDimanche}</p></div>
      </div>

      {presenceQuery.data?.dateDimancheSuivant && nouveaux.length > 0 && (
        <p className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
          Prochain objectif de présence des nouveaux venus : le dimanche {dateLisible(presenceQuery.data.dateDimancheSuivant)}.
        </p>
      )}

      {presenceQuery.isError && <Alert variant="error" title="Impossible de charger le suivi">{presenceQuery.error.message}</Alert>}
      {enregistrement.isError && <Alert variant="error" title="Suivi non enregistré">{enregistrement.error.message}</Alert>}
      {erreurJustification && <Alert variant="warning" title="Justification requise">Ajoutez une justification pour chaque membre absent ou excusé.</Alert>}
      {!presenceQuery.isLoading && membres.length > 0 && (
        <div className="flex flex-wrap items-end gap-3 rounded-xl bg-slate-50 p-3">
          <label className="flex min-w-[13rem] flex-[1_1_13rem] flex-col gap-1.5 text-xs font-medium text-slate-600">
            Rechercher une personne
            <Input type="search" value={rechercheMembre} onChange={(event) => { setRechercheMembre(event.target.value); setPageMembres(1) }} placeholder="Nom, prénom ou téléphone" />
          </label>
          <label className="flex min-w-[13rem] flex-[1_1_13rem] flex-col gap-1.5 text-xs font-medium text-slate-600">
            Filtrer le suivi
            <Select value={filtreSuivi} onChange={(event) => { setFiltreSuivi(event.target.value); setPageMembres(1) }}>
              <option value="tous">Toutes les personnes</option>
              <option value="nouveaux">Nouveaux venus</option>
              <option value="absents">Absents ou excusés</option>
              <option value="a_confirmer">Présence à confirmer</option>
            </Select>
          </label>
          <p className="whitespace-nowrap pb-2 text-xs text-slate-500" aria-live="polite">
            {membresFiltres.length === 0 ? 'Aucun résultat' : `${(pageCourante - 1) * membresParPage + 1}–${Math.min(pageCourante * membresParPage, membresFiltres.length)} sur ${membresFiltres.length}`}
          </p>
          <Button type="button" variant="secondary" size="sm" className="h-10 whitespace-nowrap" onClick={() => {
            if (modeSelection) setPersonnesSelectionnees(new Set())
            setModeSelection(!modeSelection)
          }}>
            {modeSelection ? 'Terminer' : 'Mode sélection'}
          </Button>
          {modeSelection && (
            <label className="flex h-10 items-center gap-2 whitespace-nowrap px-1 text-sm text-slate-700">
              <input type="checkbox" checked={pageEntiereSelectionnee} onChange={(event) => basculerSelectionPage(event.target.checked)} className="size-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500" />
              Cette page
            </label>
          )}
          {modeSelection && personnesSelectionnees.size > 0 && (
            <>
              <span className="whitespace-nowrap text-xs font-medium text-slate-600" aria-live="polite">{personnesSelectionnees.size} choisie(s)</span>
              <Button type="button" size="sm" className="h-10 whitespace-nowrap" title="Marquer les personnes sélectionnées comme présentes" onClick={marquerSelectionPresents} disabled={enregistrement.isPending}>
                <Check className="size-4" />Marquer présents
              </Button>
            </>
          )}
          <Button type="button" variant="secondary" size="sm" className="h-10 whitespace-nowrap" onClick={marquerTousPresents} disabled={enregistrement.isPending}>
              <Check className="size-4" />Confirmer les présences
          </Button>
        </div>
      )}
      {messageActionMasse && <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-800" role="status">{messageActionMasse}</p>}
      {presenceQuery.isLoading ? <p className="py-6 text-center text-sm text-slate-500">Chargement des présences…</p> : membres.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">Aucun membre actif à suivre pour ce culte.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {membresFiltres.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">Aucune personne ne correspond à ces critères.</p>
          ) : (
            <>
          <div className="overflow-hidden rounded-xl border border-slate-200 divide-y divide-slate-100">
            {membresVisibles.map((membre) => (
              <div key={membre.idPersonne} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50">
                {modeSelection && <input type="checkbox" aria-label={`Sélectionner ${membre.prenom} ${membre.nom}`} checked={personnesSelectionnees.has(membre.idPersonne)} onChange={() => basculerSelectionPersonne(membre.idPersonne)} className="size-4 shrink-0 rounded border-slate-300 text-brand-700 focus:ring-brand-500" />}
                <button type="button" onClick={() => { setPersonneEnEditionId(membre.idPersonne); enregistrement.reset() }} className="flex min-w-0 flex-1 items-center justify-between gap-4 text-left">
                  <span className="flex min-w-0 flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3">
                    <span className="truncate font-medium text-slate-900">{membre.prenom} {membre.nom}</span>
                    {membre.nouveauVenu && <Tag tone="green">Nouveau venu</Tag>}
                    {membre.telephone && <span className="text-xs text-slate-500">{membre.telephone}</span>}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <Tag tone={membre.statutPresence === 'present' ? 'green' : membre.statutPresence === 'a_confirmer' ? 'blue' : 'amber'}>{PRESENCE_LABELS_COURTES[membre.statutPresence]}</Tag>
                    <ChevronRight className="size-4 text-slate-400" aria-hidden="true" />
                  </span>
                </button>
              </div>
            ))}
          </div>
          {nombrePages > 1 && (
            <nav className="flex flex-wrap items-center justify-between gap-3 pt-1" aria-label="Pagination des personnes suivies">
              <p className="text-sm text-slate-500">Page {pageCourante} sur {nombrePages}</p>
              <div className="flex items-center gap-2">
                <Button type="button" variant="secondary" size="sm" onClick={() => setPageMembres(pageCourante - 1)} disabled={pageCourante <= 1}>
                  Précédent
                </Button>
                <Button type="button" variant="secondary" size="sm" onClick={() => setPageMembres(pageCourante + 1)} disabled={pageCourante >= nombrePages}>
                  Suivant
                </Button>
              </div>
            </nav>
          )}
            </>
          )}
          <div className="flex justify-end pt-1">
            <Button type="button" onClick={enregistrer} isLoading={enregistrement.isPending}><Save className="size-4" />Enregistrer le suivi</Button>
          </div>
        </div>
      )}
      <Dialog open={Boolean(personneEnEdition)} onOpenChange={(open) => { if (!open) { setPersonneEnEditionId(null); enregistrement.reset() } }}>
        {personneEnEdition && (
          <DialogContent
            title={`Suivi de ${personneEnEdition.prenom} ${personneEnEdition.nom}`}
            description={`${SERVICES_CULTE.find((culte) => culte.id === typeCulte)?.label ?? 'Culte'} du ${dateLisible(dateCulte)}.`}
          >
            {enregistrement.isError && <Alert variant="error" title="Suivi non enregistré">{enregistrement.error.message}</Alert>}
            {erreurJustification && <Alert variant="warning" title="Justification requise">Ajoutez une justification pour chaque membre absent ou excusé.</Alert>}
            <div className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
                Présence au culte
                <Select aria-label={`Présence de ${personneEnEdition.prenom} ${personneEnEdition.nom}`} value={personneEnEdition.statutPresence} onChange={(event) => {
                  const statutPresence = event.target.value as StatutPresenceDisciple
                  updateMember(personneEnEdition.idPersonne, {
                    statutPresence,
                    ...(statutPresence === 'present' ? { justificationAbsence: null } : {}),
                  })
                }}>
                  {(Object.keys(PRESENCE_LABELS) as StatutPresenceDisciple[]).map((statut) => <option key={statut} value={statut}>{PRESENCE_LABELS[statut]}</option>)}
                </Select>
              </label>
              {(personneEnEdition.statutPresence === 'absent' || personneEnEdition.statutPresence === 'excuse') && (
                <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
                  Rapport / justification de l’absence
                  <textarea aria-label={`Rapport d’absence de ${personneEnEdition.prenom} ${personneEnEdition.nom}`} rows={3} value={personneEnEdition.justificationAbsence ?? ''} onChange={(event) => updateMember(personneEnEdition.idPersonne, { justificationAbsence: event.target.value })} placeholder="Motif et compte rendu du suivi" className="min-h-24 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20" />
                </label>
              )}
              {personneEnEdition.nouveauVenu && (
                <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
                  Présence dimanche prochain
                  <Select aria-label={`Confirmation dimanche prochain de ${personneEnEdition.prenom} ${personneEnEdition.nom}`} value={personneEnEdition.presenceDimancheSuivant == null ? '' : personneEnEdition.presenceDimancheSuivant ? 'oui' : 'non'} onChange={(event) => updateMember(personneEnEdition.idPersonne, { presenceDimancheSuivant: event.target.value === '' ? null : event.target.value === 'oui' })}>
                    <option value="">À confirmer</option><option value="oui">Confirmée</option><option value="non">Pas encore confirmée</option>
                  </Select>
                </label>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" onClick={() => { setPersonneEnEditionId(null); enregistrement.reset() }}>Fermer</Button>
                <Button type="button" onClick={enregistrer} isLoading={enregistrement.isPending}><Save className="size-4" />Enregistrer le suivi</Button>
              </div>
              <p className="text-xs text-slate-500">L’enregistrement applique les changements au suivi de ce culte pour toute la famille.</p>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </section>
  )
}

const CULTE_RAPPORT_LABELS: Record<TypeCulte, string> = {
  dimanche: 'Culte du dimanche',
  mercredi: 'Culte du mercredi',
  vendredi: 'Culte du vendredi',
}

function dateHeureLisible(value?: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function RapportAuditPanel({ familleId }: { familleId: string }) {
  const [rapportOuvert, setRapportOuvert] = useState<RapportSuiviCulte | null>(null)
  const rapportsQuery = useQuery({
    queryKey: ['familles-disciples', familleId, 'rapports'],
    queryFn: () => listRapportsSuiviCulte(familleId),
  })
  const detailQuery = useQuery({
    queryKey: ['familles-disciples', familleId, 'rapports', rapportOuvert?.idReunion],
    queryFn: () => getRapportSuiviCulte(familleId, rapportOuvert!.idReunion),
    enabled: Boolean(rapportOuvert),
  })
  const rapports = rapportsQuery.data ?? []
  const detail = detailQuery.data
  const membresDetail = detail?.membres ?? []

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div>
        <h2 className="font-semibold text-slate-950">Historique des rapports de suivi</h2>
        <p className="mt-1 text-sm text-slate-600">Suivis des présences enregistrés pour cette famille, du plus récent au plus ancien.</p>
      </div>
      {rapportsQuery.isError && <Alert variant="error" title="Impossible de charger les rapports">{rapportsQuery.error.message}</Alert>}
      {rapportsQuery.isLoading ? (
        <p className="py-6 text-center text-sm text-slate-500">Chargement des rapports…</p>
      ) : rapports.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">Aucun rapport enregistré pour le moment. Les suivis de culte enregistrés apparaîtront ici.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Date du culte</th>
                <th scope="col" className="px-4 py-3 font-semibold">Culte</th>
                <th scope="col" className="px-4 py-3 font-semibold">Présents</th>
                <th scope="col" className="px-4 py-3 font-semibold">Absents</th>
                <th scope="col" className="px-4 py-3 font-semibold">Excusés</th>
                <th scope="col" className="px-4 py-3 font-semibold">À confirmer</th>
                <th scope="col" className="px-4 py-3 font-semibold">Total</th>
                <th scope="col" className="px-4 py-3 font-semibold">Enregistré le</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">Détail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rapports.map((rapport) => (
                <tr key={rapport.idReunion} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">{dateLisible(rapport.dateCulte)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">{CULTE_RAPPORT_LABELS[rapport.typeCulte] ?? rapport.typeCulte}</td>
                  <td className="px-4 py-3 text-slate-700">{rapport.comptes.present}</td>
                  <td className="px-4 py-3 text-slate-700">{rapport.comptes.absent}</td>
                  <td className="px-4 py-3 text-slate-700">{rapport.comptes.excuse}</td>
                  <td className="px-4 py-3 text-slate-700">{rapport.comptes.a_confirmer}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{rapport.total}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                    {dateHeureLisible(rapport.enregistreLe)}
                    {rapport.enregistrePar ? <span className="block text-xs text-slate-500">{rapport.enregistrePar}</span> : null}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button type="button" size="sm" variant="secondary" onClick={() => setRapportOuvert(rapport)}>Détail</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Dialog open={Boolean(rapportOuvert)} onOpenChange={(open) => { if (!open) setRapportOuvert(null) }}>
        {rapportOuvert && (
          <DialogContent
            title={rapportOuvert.titre ?? 'Rapport de suivi'}
            description={`${CULTE_RAPPORT_LABELS[rapportOuvert.typeCulte] ?? rapportOuvert.typeCulte} du ${dateLisible(rapportOuvert.dateCulte)} · ${membresDetail.length} personne(s) suivie(s).`}
          >
            {detailQuery.isLoading && <p className="py-4 text-center text-sm text-slate-500">Chargement du rapport…</p>}
            {detailQuery.isError && <Alert variant="error" title="Rapport indisponible">{detailQuery.error.message}</Alert>}
            {detail && (
              <div className="flex flex-col gap-3">
                <p className="text-xs text-slate-500">
                  Enregistré le {dateHeureLisible(detail.enregistreLe)}{detail.enregistrePar ? ` par ${detail.enregistrePar}` : ''}.
                </p>
                {membresDetail.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-sm text-slate-600">Aucune personne dans ce rapport.</p>
                ) : (
                  <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                    {membresDetail.map((membre) => (
                      <div key={membre.idPersonne} className="flex items-start justify-between gap-3 px-4 py-3">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-900">{membre.prenom} {membre.nom}</p>
                          {membre.justificationAbsence && <p className="mt-1 text-xs text-slate-600">{membre.justificationAbsence}</p>}
                          {membre.nouveauVenu && membre.presenceDimancheSuivant != null && (
                            <p className="mt-1 text-xs text-slate-500">
                              Dimanche suivant : {membre.presenceDimancheSuivant ? 'confirmée' : 'non confirmée'}
                            </p>
                          )}
                        </div>
                        <Tag tone={membre.statutPresence === 'present' ? 'green' : membre.statutPresence === 'a_confirmer' ? 'blue' : 'amber'}>
                          {PRESENCE_LABELS[membre.statutPresence]}
                        </Tag>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </DialogContent>
        )}
      </Dialog>
    </section>
  )
}

function PreparationCultePanel({
  familleId,
  dateCulte,
  onDateCulteChange,
  familleProgrammee,
}: {
  familleId: string
  dateCulte: string
  onDateCulteChange: (date: string) => void
  familleProgrammee: boolean
}) {
  const queryClient = useQueryClient()
  const [maintenant, setMaintenant] = useState(() => new Date())
  const verrouillee = estChecklistVerrouillee(dateCulte, maintenant)
  const lectureSeule = verrouillee || !familleProgrammee
  const checklistQueryKey = ['familles-disciples', familleId, 'checklist', dateCulte] as const
  const checklistQuery = useQuery({
    queryKey: checklistQueryKey,
    queryFn: () => getChecklistPreparationCulte(familleId, dateCulte),
    enabled: Boolean(dateCulte),
  })
  useEffect(() => {
    const intervalle = window.setInterval(() => setMaintenant(new Date()), 1_000)
    return () => window.clearInterval(intervalle)
  }, [])
  useEffect(() => {
    if (checklistQuery.data) syncAlertes()
  }, [checklistQuery.data, verrouillee])
  const departements = checklistQuery.data?.departements ?? []
  const enregistrer = useMutation({
    mutationFn: () => enregistrerChecklistPreparationCulte(familleId, { dateCulte, departements }),
    onSuccess: (resultat) => {
      queryClient.setQueryData(checklistQueryKey, resultat)
      void queryClient.invalidateQueries({ queryKey: ['familles-disciples', familleId, 'checklist'] })
    },
  })
  function modifier(idDepartement: string, update: Partial<ChecklistDepartementCulte>) {
    if (lectureSeule) return
    const actualises = departements.map((item) => item.idDepartement === idDepartement ? { ...item, ...update } : item)
    queryClient.setQueryData<ChecklistPreparationCulte>(checklistQueryKey, (courante) => ({
      dateCulte,
      departements: actualises,
      ...(courante?.modeSimulation === undefined ? {} : { modeSimulation: courante.modeSimulation }),
    }))
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-semibold text-slate-950">Préparation du culte</h2>
          <p className="mt-1 text-sm text-slate-600">Cochez la préparation de chaque département pour le culte choisi.</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700"><CalendarDays className="size-4" />
          <Input aria-label="Date du culte à préparer" type="date" value={dateCulte} onChange={(event) => onDateCulteChange(event.target.value)} />
        </label>
      </div>
      {checklistQuery.isError && <Alert variant="error" title="Impossible de charger la checklist">{checklistQuery.error.message}</Alert>}
      {enregistrer.isError && <Alert variant="error" title="Checklist non enregistrée">{enregistrer.error.message}</Alert>}
      {!familleProgrammee && <Alert variant="info" title="Checklist en consultation seule">
        <p>Cette famille n’est pas programmée pour le culte du {dateCulte}. Elle peut consulter les étapes, mais seule la famille programmée peut les modifier.</p>
      </Alert>}
      {verrouillee && !checklistQuery.isLoading && <Alert variant={departements.some((item) => !item.pret) ? 'warning' : 'success'} title="Checklist verrouillée à 8 h">
        <p>La checklist est verrouillée depuis 8 h (heure de Kinshasa). Les éléments ne peuvent plus être modifiés.</p>
        {departements.some((item) => !item.pret) && <p className="mt-1">Départements non prêts : {departements.filter((item) => !item.pret).map((item) => item.nomDepartement).join(', ')}. Une alerte leur a été associée pour les responsables concernés.</p>}
      </Alert>}
      {checklistQuery.isLoading ? <p className="py-6 text-center text-sm text-slate-500">Chargement des départements…</p> : departements.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">Aucun département actif à préparer.</p>
      ) : (
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {departements.map((item) => (
            <div key={item.idDepartement} className="grid gap-3 p-4 sm:grid-cols-[minmax(14rem,1fr)_minmax(16rem,1.4fr)] sm:items-center">
              <label className="flex items-center gap-3 text-sm font-medium text-slate-900">
                <input type="checkbox" checked={item.pret} disabled={lectureSeule} onChange={(event) => modifier(item.idDepartement, { pret: event.target.checked })} className="size-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-60" />
                <span>{item.nomDepartement}</span>
                {item.pret && <Check className="size-4 text-emerald-700" aria-hidden="true" />}
              </label>
              <Input aria-label={`Commentaire ${item.nomDepartement}`} value={item.commentaire ?? ''} disabled={lectureSeule} onChange={(event) => modifier(item.idDepartement, { commentaire: event.target.value })} placeholder="Commentaire ou point à régler" />
            </div>
          ))}
        </div>
      )}
      <div className="flex justify-end">
        {!lectureSeule && <Button type="button" onClick={() => enregistrer.mutate()} isLoading={enregistrer.isPending} disabled={departements.length === 0}><ClipboardCheck className="size-4" />Enregistrer la checklist</Button>}
      </div>
    </section>
  )
}

export function FamilleDiscipleOperations({
  famille,
  datePreparationCulte: datePreparationCulteControlee,
  onDatePreparationCulteChange,
}: {
  famille: FamilleDisciple
  datePreparationCulte?: string
  onDatePreparationCulteChange?: (date: string) => void
}) {
  const [section, setSection] = useState<'membres' | 'suivi' | 'preparation' | 'audit'>('membres')
  const [admissionOpen, setAdmissionOpen] = useState(false)
  const [admissionType, setAdmissionType] = useState<TypeRattachementDisciple>('membre')
  const [dateCulte, setDateCulte] = useState(dateLocale())
  const [typeCulte, setTypeCulte] = useState<TypeCulte>('dimanche')
  const datePreparationPartagee = useSyncExternalStore(
    subscribeDateChecklistCulte,
    getDateChecklistCulte,
    getDateChecklistCulte,
  )
  const datePreparationCulte = datePreparationCulteControlee ?? datePreparationPartagee
  const changerDatePreparationCulte = onDatePreparationCulteChange ?? setDateChecklistCulte
  const familleProgrammeeId = useSyncExternalStore(
    subscribeFamilleProgrammee,
    () => getFamilleProgrammee(datePreparationCulte),
    () => '',
  )
  const tabs = [
    { id: 'membres' as const, label: 'Membres et accueil' },
    { id: 'suivi' as const, label: 'Suivi des cultes' },
    { id: 'preparation' as const, label: 'Préparation du culte' },
    { id: 'audit' as const, label: 'Rapport d’audit' },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label="Gestion de la Famille des Disciples" className="flex flex-wrap gap-2 border-b border-slate-200">
        {tabs.map((tab) => (
          <button key={tab.id} type="button" role="tab" aria-selected={section === tab.id} onClick={() => setSection(tab.id)} className={`border-b-2 px-3 py-3 text-sm font-medium ${section === tab.id ? 'border-gerbe-or text-slate-950' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
            {tab.label}
          </button>
        ))}
      </div>
      {section === 'membres' && <FamilleMembresPanel famille={famille} onAdmettre={(type) => { setAdmissionType(type); setAdmissionOpen(true) }} />}
      {section === 'suivi' && <SuiviCultesPanel familleId={famille.idFamilleDisciple} dateCulte={dateCulte} onDateCulteChange={setDateCulte} typeCulte={typeCulte} onTypeCulteChange={setTypeCulte} />}
      {section === 'preparation' && <PreparationCultePanel familleId={famille.idFamilleDisciple} dateCulte={datePreparationCulte} onDateCulteChange={changerDatePreparationCulte} familleProgrammee={familleProgrammeeId === famille.idFamilleDisciple} />}
      {section === 'audit' && <RapportAuditPanel familleId={famille.idFamilleDisciple} />}
      <RattacherMembreDialog key={admissionOpen ? 'ouvert' : 'ferme'} famille={famille} open={admissionOpen} onOpenChange={setAdmissionOpen} typeFixe={admissionType} />
    </div>
  )
}

export function FamilleDisciplePersonneCard({
  personneId,
  personne,
}: {
  personneId: string
  personne?: { prenom?: string | null; nom: string }
}) {
  const permissionUpdate = useHasPermission(PERMISSIONS.DISCIPLES_UPDATE)
  const permissionAccueillir = useHasPermission(PERMISSIONS.DISCIPLES_ACCUEILLIR)
  const permissionRattacher = useHasPermission(PERMISSIONS.DISCIPLES_RATACHER)
  const peutRattacher = permissionUpdate || permissionAccueillir || permissionRattacher
  const [rattachementOpen, setRattachementOpen] = useState(false)
  const query = useQuery({
    queryKey: ['personnes', 'famille-disciple', personneId],
    queryFn: () => getFamilleDiscipleDePersonne(personneId),
  })
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-slate-950">Famille des Disciples d’accueil</h2>
        {peutRattacher && (
          <Button type="button" size="sm" variant="secondary" onClick={() => setRattachementOpen(true)}>
            <UserPlus className="size-4" />Rattacher à une famille
          </Button>
        )}
      </div>
      {query.isLoading && <p className="mt-2 text-sm text-slate-500">Chargement de la famille d’accueil…</p>}
      {query.isError && <Alert className="mt-3" variant="error" title="Famille d’accueil indisponible">{query.error.message}</Alert>}
      {query.isSuccess && query.data && (
        <div className="mt-3">
          <p className="text-sm font-medium text-slate-900">{query.data.nomFamilleDisciple}</p>
          {query.data.nouveauVenu && <p className="mt-1 text-xs text-emerald-700">Nouveau venu accueilli le {query.data.dateAccueil}</p>}
          {query.data.modeSimulation && <p className="mt-1 text-xs font-medium text-sky-700">Donnée de démonstration · non enregistrée</p>}
        </div>
      )}
      {query.isSuccess && !query.data && <p className="mt-2 text-sm text-slate-600">Aucune famille d’accueil enregistrée pour cette personne.</p>}
      <RattacherMembreDialog
        key={rattachementOpen ? 'ouvert' : 'ferme'}
        open={rattachementOpen}
        onOpenChange={setRattachementOpen}
        personne={{
          idPersonne: personneId,
          prenom: personne?.prenom ?? null,
          nom: personne?.nom ?? 'cette personne',
        }}
      />
    </section>
  )
}
