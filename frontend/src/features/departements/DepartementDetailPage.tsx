import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, CalendarDays, User, UserPlus, UserRound, Users } from 'lucide-react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { useAccessScope } from '@/features/auth/accessScope'
import { useUnitPageAccess } from '@/features/auth/unitPageAccess'
import { usePersonnesAffectations } from '@/features/personnes/hooks'
import { cn } from '@/lib/cn'
import { PERMISSIONS } from '@/lib/permissions'
import { useCurrentUser, useHasPermission } from '@/stores/authStore'
import type { AffectationDepartement, Personne } from '@/types'
import { DepartementBanner } from './banner'
import { ChartPanel, EvolutionMembresChart } from './charts'
import { ActivitesPanel } from './ActivitesPanel'
import { BudgetPanel } from './BudgetPanel'
import { EquipePanel } from './EquipePanel'
import { IntegrationAccueilPanel } from './IntegrationAccueilPanel'
import { evolutionDepartement } from './evolution'
import { useAssignPersonneDepartement, useDepartement, useDepartements, usePersonnesDepartement, useUnassignPersonneDepartement } from './hooks'
import { DepartementLoading } from './loading'
import { personneName } from './personneName'
import { getActivitesVersion, listActivites, subscribeActivites } from './activites'
import { RapportsPanel } from './RapportsPanel'
import { isLeadershipRole, roleDepartement, ROLES_EQUIPE, type RoleDepartement } from './roles'
import { StatCard } from './StatCard'
import { ForbiddenPage } from '@/pages/ForbiddenPage'
import { PilotageSyncGate } from '@/features/pilotage/PilotageSyncGate'
import { usePilotageSyncStatus } from '@/features/pilotage/status'

const TABS = [
  { id: 'tableau', label: 'Synthèse' },
  { id: 'membres', label: 'Membres' },
  { id: 'activites', label: 'Activités', permission: PERMISSIONS.ACTIVITES_READ },
  { id: 'budget', label: 'Budget', permission: PERMISSIONS.BUDGET_READ },
  { id: 'rapports', label: 'Rapports', permission: PERMISSIONS.RAPPORTS_READ },
] as const

type TabId = (typeof TABS)[number]['id']

function ongletInitial(valeur: string | null): TabId {
  if (valeur === 'membres' || valeur === 'activites' || valeur === 'budget' || valeur === 'rapports') {
    return valeur
  }
  return 'tableau'
}

export function DepartementDetailPage() {
  const { departementId } = useParams<{ departementId: string }>()
  const [searchParams] = useSearchParams()
  const [tab, setTab] = useState<TabId>(() => ongletInitial(searchParams.get('onglet')))
  const [assignOpen, setAssignOpen] = useState(false)
  const [membreSearch, setMembreSearch] = useState('')
  const [roleDraft, setRoleDraft] = useState<RoleDepartement>('Responsable')
  const [selectedPersonneId, setSelectedPersonneId] = useState('')

  const user = useCurrentUser()
  const permissions = user?.permissions ?? []
  const { isScoped } = useAccessScope()
  const pilotageStatus = usePilotageSyncStatus()
  const pageAccess = useUnitPageAccess('departement', departementId, user?.personne.idPersonne)
  const canManageDepartements = useHasPermission(PERMISSIONS.DEPARTEMENTS_UPDATE)

  const departementQuery = useDepartement(departementId)
  const personnesQuery = usePersonnesDepartement(departementId, { page: 1, limit: 100 })
  const personnes = personnesQuery.data?.data ?? []
  const rapportDestinationsQuery = useDepartements(
    { page: 1, limit: 100 },
    !isScoped && permissions.includes(PERMISSIONS.DEPARTEMENTS_READ) && permissions.includes(PERMISSIONS.RAPPORTS_CREATE),
  )
  useSyncExternalStore(subscribeActivites, getActivitesVersion, getActivitesVersion)
  const activites = departementId ? listActivites(departementId) : []
  const personneIds = useMemo(() => personnes.map((personne) => personne.idPersonne), [personnes])
  const affectationQueries = usePersonnesAffectations(personneIds, false)

  const assignMutation = useAssignPersonneDepartement()
  const unassignMutation = useUnassignPersonneDepartement()

  const allAffectations = useMemo(() => {
    const items: AffectationDepartement[] = []
    affectationQueries.forEach((query) => {
      query.data?.forEach((affectation) => {
        if (affectation.idDepartement === departementId) items.push(affectation)
      })
    })
    return items
  }, [affectationQueries, departementId])

  const actives = allAffectations.filter((affectation) => affectation.actif)
  const membres = actives
    .map((affectation) => {
      const personne = personnes.find((item) => item.idPersonne === affectation.idPersonne)
      return personne ? { personne, affectation } : null
    })
    .filter((item): item is { personne: Personne; affectation: AffectationDepartement } => Boolean(item))
    .sort((left, right) => {
      const order = { Superviseur: 0, Chef: 1, Adjoint: 2, Responsable: 3, Membre: 4 }
      return order[roleDepartement(left.affectation.fonction)] - order[roleDepartement(right.affectation.fonction)]
    })

  const leadsHere = actives.some(
    (affectation) =>
      affectation.idPersonne === user?.personne.idPersonne && isLeadershipRole(affectation.fonction),
  )
  const canManageEquipe = useHasPermission(PERMISSIONS.EQUIPES_MANAGE) || leadsHere
  const canAssign = canManageEquipe || (canManageDepartements && !isScoped)
  const visibleTabs = TABS.filter((item) =>
    pageAccess.canView(item.id, !('permission' in item) || permissions.includes(item.permission)),
  )
  const activeTab = visibleTabs.some((item) => item.id === tab) ? tab : visibleTabs[0]?.id
  const evolution = evolutionDepartement(allAffectations)
  const chef = membres.find((item) => roleDepartement(item.affectation.fonction) === 'Chef')
  const superviseur = membres.find((item) => roleDepartement(item.affectation.fonction) === 'Superviseur')
  const hommes = membres.filter((item) => item.personne.sexe === 'M').length
  const femmes = membres.filter((item) => item.personne.sexe === 'F').length
  const activitesPlanifiees = activites
    .filter((item) => item.statut === 'planifiee')
    .sort((left, right) => left.date.localeCompare(right.date))
    .slice(0, 5)
  const pilotageReadReady = pilotageStatus.state === 'synced' || pilotageStatus.state === 'saving'
  const canWriteActivites = permissions.includes(PERMISSIONS.ACTIVITES_CREATE) || permissions.includes(PERMISSIONS.ACTIVITES_UPDATE)
  const auteur = user
    ? { idPersonne: user.personne.idPersonne, nom: personneName(user.personne) }
    : undefined

  const candidats = personnes.filter((personne) => {
    if (actives.some((affectation) => affectation.idPersonne === personne.idPersonne)) return false
    const needle = membreSearch.trim().toLowerCase()
    if (!needle) return true
    return personneName(personne).toLowerCase().includes(needle)
  })

  const applyRole = async (personneId: string, role: RoleDepartement) => {
    if (!departementId) return
    const current = actives.find((affectation) => affectation.idPersonne === personneId)

    try {
      if (current) {
        await unassignMutation.mutateAsync({ personneId, departementId })
      }
      await assignMutation.mutateAsync({
        personneId,
        payload: { idDepartement: departementId, fonction: role },
      })
      setAssignOpen(false)
      setSelectedPersonneId('')
      setMembreSearch('')
      setRoleDraft('Responsable')
    } catch {
      /* mutation error already displayed */
    }
  }

  const onAssign = (event: FormEvent) => {
    event.preventDefault()
    if (!selectedPersonneId) return
    void applyRole(selectedPersonneId, roleDraft)
  }

  if (pageAccess.isLoading) {
    return <DepartementLoading label="Vérification des accès du département…" />
  }

  if (pageAccess.error) {
    return (
      <Alert variant="error" title="Impossible de vérifier les accès du département">
        {pageAccess.error instanceof Error ? pageAccess.error.message : 'Rechargez la page ou contactez un administrateur.'}
      </Alert>
    )
  }

  if (!activeTab) return <ForbiddenPage />

  if (departementQuery.isLoading) {
    return (
      <div className="flex flex-col gap-6">
        {!isScoped && (
          <Link
            to="/departements"
            className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Tous les départements
          </Link>
        )}
        <DepartementLoading label="Chargement du département…" />
      </div>
    )
  }

  if (departementQuery.isError || !departementQuery.data) {
    return (
      <div className="flex flex-col gap-4">
        <Alert variant="error" title="Département introuvable">
          {departementQuery.error?.message ?? "Ce département n'existe pas."}
        </Alert>
        {!isScoped && (
          <Link to="/departements" className="text-sm font-medium text-brand-600 hover:text-brand-700">
            Retour aux départements
          </Link>
        )}
      </div>
    )
  }

  const departement = departementQuery.data
  const busy = assignMutation.isPending || unassignMutation.isPending

  return (
    <div className="flex flex-col gap-6">
      <div>
        {!isScoped && (
          <Link
            to="/departements"
            className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Tous les départements
          </Link>
        )}
        <div className="mt-3">
          <DepartementBanner
            prenom={user?.personne.prenom ?? ''}
            titre={departement.nom}
            message={[
              departement.mission || "Que ce ministère serve l'Église avec fidélité.",
              superviseur ? `Superviseur : ${personneName(superviseur.personne)}` : '',
              chef ? `Chef : ${personneName(chef.personne)}` : '',
            ]
              .filter(Boolean)
              .join(' · ')}
            action={
              canAssign ? (
                <Button
                  variant="glass"
                  onClick={() => {
                    assignMutation.reset()
                    setAssignOpen(true)
                  }}
                >
                  <UserPlus className="size-4" aria-hidden="true" />
                  Affecter un membre
                </Button>
              ) : undefined
            }
          />
        </div>
      </div>

      <div role="tablist" aria-label="Sections du département" className="flex flex-wrap gap-6 border-b border-slate-200">
        {visibleTabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={activeTab === item.id}
            className={cn(
              '-mb-px border-b-2 pb-3 text-sm font-medium',
              activeTab === item.id
                ? 'border-gerbe-or text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800',
            )}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {activeTab === 'tableau' && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard
              label="Membres affectés"
              value={actives.length}
              hint="Affectations en cours"
              icon={Users}
              accent
            />
            <StatCard
              label="Hommes"
              value={hommes}
              hint="Membres actuellement affectés"
              icon={User}
            />
            <StatCard
              label="Femmes"
              value={femmes}
              hint="Membres actuellement affectées"
              icon={UserRound}
            />
            <StatCard
              label="Activités"
              value={pilotageReadReady && permissions.includes(PERMISSIONS.ACTIVITES_READ) ? activites.length : '—'}
              hint={pilotageReadReady && permissions.includes(PERMISSIONS.ACTIVITES_READ) ? 'Enregistrées dans AOC' : 'Accès ou données indisponibles'}
              icon={CalendarDays}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <ChartPanel title="Évolution du département" hint="Affectations et retraits sur les 12 derniers mois.">
              <EvolutionMembresChart data={evolution} />
            </ChartPanel>
            {permissions.includes(PERMISSIONS.ACTIVITES_READ) && (
              <div className="md:col-span-2">
              <PilotageSyncGate>
                <section className="rounded-xl border border-slate-200 bg-white p-5">
                  <h2 className="text-sm font-semibold text-slate-900">Activités planifiées</h2>
                  {activitesPlanifiees.length ? (
                    <ul className="mt-3 divide-y divide-slate-100">
                      {activitesPlanifiees.map((item) => (
                        <li key={item.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                          <span className="font-medium text-slate-800">{item.titre}</span>
                          <span className="text-slate-500">
                            {new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(new Date(item.date))}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-sm text-slate-500">Aucune activité planifiée pour le moment.</p>
                  )}
                </section>
              </PilotageSyncGate>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'membres' && departementId && (
        <>
          <EquipePanel
            departementId={departement.idDepartement}
            membres={membres}
            canAssign={canAssign}
            canManage={canManageEquipe}
            isScoped={isScoped}
            busy={busy}
            unassigningId={
              unassignMutation.isPending ? unassignMutation.variables?.personneId : undefined
            }
            onApplyRole={(personneId, role) => void applyRole(personneId, role)}
            onUnassign={(personneId) =>
              unassignMutation.mutate({
                personneId,
                departementId: departement.idDepartement,
              })
            }
          />
          <IntegrationAccueilPanel
            departementId={departement.idDepartement}
            departementNom={departement.nom}
            canConfigure={canManageDepartements && !isScoped}
            canEnregistrer={canAssign}
          />
        </>
      )}

      {activeTab === 'activites' && departementId && (
        <PilotageSyncGate>
          <ActivitesPanel
            departementId={departement.idDepartement}
            nomDepartement={departement.nom}
            activites={activites}
            membres={membres.map((item) => item.personne)}
            canWrite={canWriteActivites}
            auteur={auteur}
          />
        </PilotageSyncGate>
      )}

      {activeTab === 'budget' && departementId && (
        <PilotageSyncGate>
          <BudgetPanel
            departementId={departement.idDepartement}
            nomDepartement={departement.nom}
            canRequest={permissions.includes(PERMISSIONS.BUDGET_REQUEST)}
            auteur={auteur}
          />
        </PilotageSyncGate>
      )}

      {activeTab === 'rapports' && departementId && (
        <PilotageSyncGate>
          <RapportsPanel
            departementId={departement.idDepartement}
            nomDepartement={departement.nom}
            destinataires={[
              { idUnite: departement.idDepartement, nom: departement.nom },
              ...(isScoped ? [] : (rapportDestinationsQuery.data?.data ?? [])
                .filter((item) => item.idDepartement !== departement.idDepartement)
                .map((item) => ({ idUnite: item.idDepartement, nom: item.nom }))),
            ]}
            canWrite={permissions.includes(PERMISSIONS.RAPPORTS_CREATE)}
            auteur={auteur}
          />
        </PilotageSyncGate>
      )}

      {(assignMutation.isError || unassignMutation.isError) && (
        <Alert variant="error" title="Mise à jour impossible">
          {assignMutation.error?.message ?? unassignMutation.error?.message}
        </Alert>
      )}

      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent
          title="Affecter un membre"
          description="Recherchez une personne existante, puis choisissez adjoint ou responsable."
        >
          <form onSubmit={onAssign} className="flex flex-col gap-4">
            <Input
              value={membreSearch}
              onChange={(event) => setMembreSearch(event.target.value)}
              placeholder="Rechercher une personne…"
              aria-label="Rechercher une personne à affecter"
            />
            <Select
              aria-label="Personne à affecter"
              value={selectedPersonneId}
              onChange={(event) => setSelectedPersonneId(event.target.value)}
            >
              <option value="">Choisir une personne</option>
              {candidats.map((personne) => (
                <option key={personne.idPersonne} value={personne.idPersonne}>
                  {personneName(personne)}
                </option>
              ))}
            </Select>
            {personnesQuery.isLoading && (
              <p className="text-sm text-slate-500">Chargement des personnes…</p>
            )}
            {personnesQuery.isError && (
              <Alert variant="error" title="Répertoire des personnes indisponible">
                {personnesQuery.error.message}
              </Alert>
            )}
            {personnesQuery.isSuccess && candidats.length === 0 && (
              <p className="text-sm text-slate-500">
                {membreSearch.trim()
                  ? 'Aucune personne ne correspond à cette recherche.'
                  : 'Toutes les personnes sont déjà affectées à ce département.'}
              </p>
            )}
            <Select
              aria-label="Rôle dans le département"
              value={roleDraft}
              onChange={(event) => setRoleDraft(event.target.value as RoleDepartement)}
            >
              {ROLES_EQUIPE.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </Select>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setAssignOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" isLoading={busy} disabled={!selectedPersonneId}>
                Affecter
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
