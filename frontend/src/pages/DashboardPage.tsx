import { useSyncExternalStore, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, Navigate } from 'react-router-dom'
import { Coins, Crown, HandCoins, Heart, Layers, Users } from 'lucide-react'
import { Alert } from '@/components/ui/Alert'
import { ApparitionScroll } from '@/components/ui/ApparitionScroll'
import { ChargementCentre } from '@/components/ui/Chargement'
import { useAccessScope } from '@/features/auth/accessScope'
import { isPastoralRole } from '@/features/auth/orgRoles'
import { indicationMois } from '@/features/accueil/indicateurs'
import { getAccueilIndicateurs } from '@/features/accueil/api'
import { AccueilTableaux } from '@/features/accueil/AccueilTableaux'
import { DepartementBanner } from '@/features/departements/banner'
import {
  formatMontant,
  getBudgetVersion,
  listToutesRentrees,
  subscribeBudget,
} from '@/features/departements/budget'
import { estDime, estOffrande, sommeMois, sommeMotifs } from '@/features/accueil/indicateurs'
import { useDepartements } from '@/features/departements/hooks'
import { PilotageConsolide } from '@/features/departements/PilotageConsolide'
import { getChecklistPreparationCulte, listFamillesDisciples } from '@/features/familles-disciples/api'
import {
  getDateChecklistCulte,
  chargerProgrammationsFamilles,
  getProgrammationsFamilles,
  getProgrammationsVersion,
  subscribeDateChecklistCulte,
  subscribeFamilleProgrammee,
} from '@/features/familles-disciples/checklistDate'
import { useFamilles } from '@/features/familles/hooks'
import { getPilotageSyncStatus, shouldSyncPilotage, subscribePilotageSyncStatus } from '@/features/pilotage/sync'
import { cn } from '@/lib/cn'
import { PERMISSIONS } from '@/lib/permissions'
import { useCurrentUser, useHasPermission, useSessionProfil } from '@/stores/authStore'
import { ApiError } from '@/lib/apiError'

export function DashboardPage() {
  const user = useCurrentUser()
  const profil = useSessionProfil()
  const scope = useAccessScope()
  const permissions = user?.permissions?.length ? user.permissions : (profil?.permissions ?? [])
  const voitAccueilComplet = isPastoralRole(user)
  const hasDepartementsRead = useHasPermission(PERMISSIONS.DEPARTEMENTS_READ)
  const hasFamillesRead = useHasPermission(PERMISSIONS.FAMILLES_READ)
  const hasDisciplesRead = useHasPermission(PERMISSIONS.DISCIPLES_READ)
  const hasMembresRead = useHasPermission(PERMISSIONS.MEMBRES_READ)
  const hasBudgetRead = useHasPermission(PERMISSIONS.BUDGET_READ)
  const hasFinanceRead = useHasPermission(PERMISSIONS.FINANCE_READ)
  const canReadFinances = hasBudgetRead || hasFinanceRead
  const canDepartements = voitAccueilComplet || hasDepartementsRead
  const canFamilles = voitAccueilComplet || hasFamillesRead
  const canDisciples = voitAccueilComplet || hasDisciplesRead
  const canMembres = voitAccueilComplet || hasMembresRead
  const pilotageSync = useSyncExternalStore(
    subscribePilotageSyncStatus,
    getPilotageSyncStatus,
    getPilotageSyncStatus,
  )
  const synchronisationRequise = shouldSyncPilotage()
  const synchroDuCompteCourant = pilotageSync.userId === (user?.compte.idCompte ?? null)
  const pilotageDisponible = !synchronisationRequise || (
    synchroDuCompteCourant && pilotageSync.state === 'synced'
  )
  useSyncExternalStore(subscribeBudget, getBudgetVersion, getBudgetVersion)
  const rentrees = listToutesRentrees()
  const contributions = {
    offrandes: sommeMotifs(rentrees, estOffrande),
    dimes: sommeMotifs(rentrees, estDime),
    total: rentrees.reduce((sum, item) => sum + item.montant, 0),
    offrandesMois: sommeMois(rentrees, estOffrande),
  }
  const departementsQuery = useDepartements(
    { page: 1, limit: 100 },
    voitAccueilComplet && (canDepartements || canFamilles),
  )
  const famillesQuery = useFamilles({ page: 1, limit: 100 }, voitAccueilComplet && canFamilles)
  const famillesDisciplesQuery = useQuery({
    queryKey: ['familles-disciples'],
    queryFn: listFamillesDisciples,
    enabled: voitAccueilComplet && canDisciples,
    staleTime: 30_000,
  })
  const indicateursAccueilQuery = useQuery({
    queryKey: ['accueil', 'indicateurs', user?.compte.idCompte],
    queryFn: getAccueilIndicateurs,
    enabled: voitAccueilComplet && canMembres,
    staleTime: 60_000,
  })
  const famillesDisciples = famillesDisciplesQuery.data?.data ?? []
  const datePreparationCulte = useSyncExternalStore(
    subscribeDateChecklistCulte,
    getDateChecklistCulte,
    getDateChecklistCulte,
  )
  const versionProgrammations = useSyncExternalStore(
    subscribeFamilleProgrammee,
    getProgrammationsVersion,
    getProgrammationsVersion,
  )
  void versionProgrammations
  const lundiProgramme = new Date(`${datePreparationCulte}T12:00:00`)
  lundiProgramme.setDate(lundiProgramme.getDate() - ((lundiProgramme.getDay() + 6) % 7))
  const lundiProgrammeCle = `${lundiProgramme.getFullYear()}-${String(lundiProgramme.getMonth() + 1).padStart(2, '0')}-${String(lundiProgramme.getDate()).padStart(2, '0')}`
  const programmationsSemaineQuery = useQuery({
    queryKey: ['familles-disciples', 'programmations', lundiProgrammeCle],
    queryFn: () => chargerProgrammationsFamilles(lundiProgrammeCle, lundiProgrammeCle),
    enabled: voitAccueilComplet && canDisciples,
    staleTime: 30_000,
  })
  const familleDiscipleProgrammeeId = getProgrammationsFamilles()[lundiProgrammeCle]
  const familleDiscipleCourante = famillesDisciples.find(
    (famille) => famille.idFamilleDisciple === familleDiscipleProgrammeeId,
  )
  const checklistFamilleQuery = useQuery({
    queryKey: ['familles-disciples', familleDiscipleCourante?.idFamilleDisciple, 'checklist', datePreparationCulte],
    queryFn: () => getChecklistPreparationCulte(familleDiscipleCourante!.idFamilleDisciple, datePreparationCulte),
    enabled: canDisciples && Boolean(familleDiscipleCourante),
    staleTime: 30_000,
  })
  const departements = departementsQuery.data?.data ?? []
  const familles = famillesQuery.data?.data ?? []
  const departementsComplets = Boolean(
    departementsQuery.data && departementsQuery.data.pagination.total <= departements.length,
  )
  const famillesCompletes = Boolean(
    famillesQuery.data && famillesQuery.data.pagination.total <= familles.length,
  )
  const departementsActifs = departements.filter((item) => item.actif)
  const famillesActives = familles.filter((item) => item.actif)
  const indicateursAccueil = indicateursAccueilQuery.data
  const indicateursDepartements = new Map((indicateursAccueil?.departements ?? []).map((item) => [item.id, item]))
  const indicateursFamilles = new Map((indicateursAccueil?.familles ?? []).map((item) => [item.id, item]))
  const checklistParDepartement = new Map(
    (checklistFamilleQuery.data?.departements ?? []).map((departement) => [departement.idDepartement, departement]),
  )
  const pointsChecklistFamille = familleDiscipleCourante
    ? departementsActifs.map((departement) => ({
        id: `famille-${familleDiscipleCourante.idFamilleDisciple}-${departement.idDepartement}`,
        titre: departement.nom,
        fait: checklistParDepartement.get(departement.idDepartement)?.pret ?? false,
        contexte: familleDiscipleCourante.nom,
        vers: '/familles-disciples',
      }))
    : []
  const tousLesPointsCultes = familleDiscipleCourante ? pointsChecklistFamille : []
  const totalPointsCultes = tousLesPointsCultes.length
  const pointsCultesFaits = tousLesPointsCultes.filter((point) => point.fait).length
  const checklistsFamillesEnChargement = canDisciples && (
    famillesDisciplesQuery.isLoading || programmationsSemaineQuery.isLoading ||
    Boolean(familleDiscipleCourante && (checklistFamilleQuery.isLoading || departementsQuery.isLoading))
  )
  const checklistsFamillesEnErreur = canDisciples && (
    famillesDisciplesQuery.isError || programmationsSemaineQuery.isError ||
    Boolean(familleDiscipleCourante && (checklistFamilleQuery.isError || departementsQuery.isError))
  )
  const progressionCultes = checklistsFamillesEnChargement || checklistsFamillesEnErreur || !familleDiscipleCourante || !departementsComplets || totalPointsCultes === 0
    ? null
    : Math.round((pointsCultesFaits / totalPointsCultes) * 100)
  const datePreparationCulteLabel = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' })
    .format(new Date(`${datePreparationCulte}T00:00:00`))

  if (!user && !profil) {
    return <ChargementCentre label="Chargement de votre session…" page />
  }
  if (scope.isScoped && !voitAccueilComplet) {
    if (scope.isLoading) {
      return <ChargementCentre label="Chargement de votre espace…" page />
    }
    if (scope.homePath !== '/') {
      return <Navigate to={scope.homePath} replace />
    }
  }

  const sansRole = (user?.roles.length ?? 0) === 0
  const sansDroit = permissions.length === 0
  const personnesTotal = indicateursAccueil?.totaux.personnesTotal ?? 0
  const personnesActives = indicateursAccueil?.totaux.personnesActives ?? 0
  const responsables = indicateursAccueil?.totaux.responsables ?? 0
  const nouvellesPersonnes = indicateursAccueil?.totaux.nouvellesPersonnesMois ?? 0
  const nouveauxResponsables = indicateursAccueil?.totaux.nouveauxResponsablesMois ?? 0
  const partResponsables =
    personnesActives === 0 ? 0 : Math.round((responsables / personnesActives) * 100)
  const partPersonnesActives =
    personnesTotal === 0 ? 0 : Math.round((personnesActives / personnesTotal) * 100)
  const unites = [
    ...departementsActifs.map((item) => ({ id: item.idDepartement, nom: item.nom })),
    ...famillesActives.map((item) => ({ id: item.idFamille, nom: item.nom })),
  ]
  const donneesPersonnesEnChargement = canMembres && indicateursAccueilQuery.isLoading
  const pilotageEnChargement = voitAccueilComplet && (
    departementsQuery.isLoading || famillesQuery.isLoading || donneesPersonnesEnChargement ||
    (synchronisationRequise && (
      !synchroDuCompteCourant || ['idle', 'loading', 'saving'].includes(pilotageSync.state)
    ))
  )
  const donneesMembresDisponibles = canMembres && indicateursAccueilQuery.isSuccess
  const erreursAccueil: string[] = []
  if (synchroDuCompteCourant && pilotageSync.state === 'error') erreursAccueil.push(pilotageSync.message ?? 'La synchronisation du tableau de bord a échoué.')
  if (canMembres && indicateursAccueilQuery.isError) erreursAccueil.push('Impossible de charger les indicateurs de l’accueil.')
  if (canDepartements && departementsQuery.isError) erreursAccueil.push('Impossible de charger les départements.')
  if (canFamilles && famillesQuery.isError) erreursAccueil.push('Impossible de charger les familles d’impact.')
  if (canFamilles && famillesDisciplesQuery.isError) erreursAccueil.push('Impossible de charger les familles des Disciples et leurs programmes.')
  if (canFamilles && familleDiscipleCourante && checklistFamilleQuery.isError) {
    erreursAccueil.push(messageErreurChecklist(checklistFamilleQuery.error))
  }

  const avertissementsAccueil: string[] = []
  if (departementsQuery.isSuccess && !departementsComplets) avertissementsAccueil.push('La liste des départements est limitée aux 100 premiers résultats.')
  if (famillesQuery.isSuccess && !famillesCompletes) avertissementsAccueil.push('La liste des familles d’impact est limitée aux 100 premiers résultats.')
  if (canFamilles && programmationsSemaineQuery.isError) erreursAccueil.push('Impossible de charger la programmation des Familles des Disciples.')
  if (canFamilles && programmationsSemaineQuery.isSuccess && !getProgrammationsFamilles()[lundiProgrammeCle]) {
    avertissementsAccueil.push('Aucune programmation de Famille des Disciples n’est enregistrée pour le moment.')
  }

  return (
    <div className="flex flex-col gap-6">
      <ApparitionScroll>
        <DepartementBanner
          prenom={
            [user?.personne.prenom, user?.personne.nom].filter(Boolean).join(' ') ||
            profil?.name ||
            ''
          }
          message="Le tableau de bord de l'église."
          compact
          progressions={[
            {
              id: 'cultes',
              label: 'Préparation des cultes',
              valeur: progressionCultes,
              detail:
                checklistsFamillesEnChargement
                  ? 'Chargement des checklists des familles…'
                  : checklistsFamillesEnErreur
                  ? familleDiscipleCourante && checklistFamilleQuery.isError
                    ? messageErreurChecklist(checklistFamilleQuery.error)
                    : 'Impossible de charger les familles ou leur programmation depuis le serveur.'
                  : !departementsComplets
                  ? 'Progression indisponible : tous les départements ne sont pas chargés.'
                  : !familleDiscipleCourante
                  ? `Aucune famille des Disciples programmée pour le culte du ${datePreparationCulteLabel}.`
                  : totalPointsCultes === 0
                  ? 'Aucun point à cocher pour le moment.'
                  : `${pointsCultesFaits} / ${totalPointsCultes} départements prêts pour le culte du ${datePreparationCulteLabel}.`,
            },
          ]}
        />
      </ApparitionScroll>

      {sansDroit && (
        <ApparitionScroll>
          <Alert variant="warning" title="Vous n'avez aucun accès à l'application">
          {sansRole ? (
            <p>
              Aucun rôle n'est rattaché à votre compte. Sans rôle, vous ne pouvez rien consulter
              ni modifier. Contactez un administrateur pour qu'il vous attribue un rôle.
            </p>
          ) : (
            <p>
              Un rôle vous a été donné, mais il est inactif ou sans permission. Vous ne pouvez
              donc rien faire pour le moment. Demandez à un administrateur de réactiver ce rôle
              ou de lui ajouter des droits.
            </p>
          )}
          </Alert>
        </ApparitionScroll>
      )}

      {!pilotageEnChargement && erreursAccueil.length > 0 && (
        <ApparitionScroll>
          <Alert variant="error" title="Certaines données de l’accueil sont indisponibles">
            <ul className="list-disc pl-5">
              {erreursAccueil.map((erreur) => <li key={erreur}>{erreur}</li>)}
            </ul>
          </Alert>
        </ApparitionScroll>
      )}

      {!pilotageEnChargement && avertissementsAccueil.length > 0 && (
        <ApparitionScroll>
          <Alert variant="warning" title="Aperçu partiel des données">
            <ul className="list-disc pl-5">
              {avertissementsAccueil.map((avertissement) => <li key={avertissement}>{avertissement}</li>)}
            </ul>
          </Alert>
        </ApparitionScroll>
      )}

      {voitAccueilComplet && pilotageEnChargement && (
        <ChargementCentre label="Chargement du tableau de bord…" />
      )}

      {voitAccueilComplet && !pilotageEnChargement && pilotageDisponible && (
        <div className={cn('grid grid-cols-2 gap-4', canReadFinances ? 'xl:grid-cols-4' : 'xl:grid-cols-2')}>
          {canReadFinances && (
            <>
              <ApparitionScroll decalage={0}>
                <IndicateurCarte
                  label="Offrandes"
                  valeur={formatMontant(contributions.offrandes)}
                  indication={`+${formatMontant(contributions.offrandesMois)} ce mois`}
                  icon={HandCoins}
                  accent
                />
              </ApparitionScroll>
              <ApparitionScroll decalage={80}>
                <IndicateurCarte
                  label="Dîmes"
                  valeur={formatMontant(contributions.dimes)}
                  indication={`${
                    contributions.total === 0 ? 0 : Math.round((contributions.dimes / contributions.total) * 100)
                  }% des rentrées`}
                  icon={Coins}
                />
              </ApparitionScroll>
            </>
          )}
          {canMembres && (
            <ApparitionScroll decalage={160}>
              <IndicateurCarte
                  label="Membres actifs"
                  valeur={donneesMembresDisponibles ? String(personnesActives) : '—'}
                  indication={donneesMembresDisponibles
                    ? `${indicationMois(nouvellesPersonnes)} · ${partPersonnesActives}% de la base`
                    : 'Indicateur global indisponible'}
                icon={Users}
              />
            </ApparitionScroll>
          )}
          {canMembres && (
            <ApparitionScroll decalage={240}>
              <IndicateurCarte
                label="Responsables"
                valeur={donneesMembresDisponibles ? String(responsables) : '—'}
                indication={
                  !donneesMembresDisponibles
                    ? 'Indicateur global indisponible'
                    : personnesActives === 0
                    ? indicationMois(nouveauxResponsables)
                    : `${partResponsables}% des personnes actives (${personnesActives})`
                }
                icon={Crown}
              />
            </ApparitionScroll>
          )}
        </div>
      )}

      {voitAccueilComplet && !pilotageEnChargement && canDepartements && departements.length > 0 && (
        <UniteSection titre="Départements">
          {departements.map((departement) => (
            <UniteCarte
              key={departement.idDepartement}
              to={isPastoralRole(user) ? '/departements' : `/departements/${departement.idDepartement}`}
              nom={departement.nom}
              personnes={donneesMembresDisponibles ? indicateursDepartements.get(departement.idDepartement)?.effectif : undefined}
              inactif={!departement.actif}
              indication={donneesMembresDisponibles ? indicationMois(indicateursDepartements.get(departement.idDepartement)?.entreesMois ?? 0) : 'Effectif indisponible'}
              icon={Layers}
            />
          ))}
        </UniteSection>
      )}

      {voitAccueilComplet && !pilotageEnChargement && canFamilles && familles.length > 0 && (
        <UniteSection titre="Familles d'impact">
          {familles.map((famille) => (
            <UniteCarte
              key={famille.idFamille}
              to={isPastoralRole(user) ? '/familles' : `/familles/${famille.idFamille}`}
              nom={famille.nom}
              personnes={donneesMembresDisponibles ? indicateursFamilles.get(famille.idFamille)?.effectif : undefined}
              inactif={!famille.actif}
              indication={donneesMembresDisponibles ? indicationMois(indicateursFamilles.get(famille.idFamille)?.entreesMois ?? 0) : 'Effectif indisponible'}
              icon={Heart}
            />
          ))}
        </UniteSection>
      )}

      {voitAccueilComplet && !pilotageEnChargement && pilotageDisponible && (
        <AccueilTableaux
          departements={departementsActifs.map((item) => ({ id: item.idDepartement, nom: item.nom }))}
          familles={famillesActives.map((item) => ({
            id: item.idFamille,
            nom: item.nom,
            latitude: item.latitude,
            longitude: item.longitude,
            personnes: donneesMembresDisponibles ? indicateursFamilles.get(item.idFamille)?.effectif : undefined,
          }))}
          indicateurs={indicateursAccueil}
          showFinance={canReadFinances}
        />
      )}

      {voitAccueilComplet && !pilotageEnChargement && pilotageDisponible && unites.length > 0 && (
        <ApparitionScroll>
          <PilotageConsolide unites={unites} entete={false} />
        </ApparitionScroll>
      )}
    </div>
  )
}

function IndicateurCarte({
  label,
  valeur,
  indication,
  icon: Icon,
  accent = false,
}: {
  label: string
  valeur: string
  indication: string
  icon: typeof Layers
  accent?: boolean
}) {
  return (
    <section
      className={cn(
        'px-5 py-4 shadow-[0_8px_24px_rgba(15,23,42,0.06)]',
        accent ? 'bg-brand-500 text-white' : 'border border-slate-100 bg-white',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className={cn('text-sm', accent ? 'text-white/80' : 'text-slate-500')}>{label}</p>
        <span
          className={cn(
            'flex size-8 shrink-0 items-center justify-center',
            accent ? 'bg-white/20 text-white' : 'bg-amber-50 text-amber-400',
          )}
        >
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </div>
      <p className={cn('mt-3 text-3xl font-semibold tracking-tight', accent ? 'text-white' : 'text-slate-900')}>
        {valeur}
      </p>
      <p className={cn('mt-3 text-sm font-medium', accent ? 'text-emerald-200' : 'text-emerald-600')}>
        {indication}
      </p>
    </section>
  )
}

function messageErreurChecklist(error: unknown) {
  if (!(error instanceof ApiError)) {
    return 'Checklist indisponible : vérifiez que le backend et sa migration de checklist sont à jour.'
  }

  if (error.status === 0) return 'Checklist indisponible : le backend ne répond pas.'
  if (error.status === 401) return 'Checklist indisponible : votre session a expiré.'
  if (error.status === 403) return 'Checklist indisponible : votre compte ne peut pas consulter les Familles des Disciples.'
  if (error.status === 404) return 'Checklist indisponible : l’API ou la famille programmée est introuvable. Vérifiez que le backend est à jour.'
  if (error.status === 422) return 'Checklist indisponible : la date du culte n’est pas acceptée par le serveur.'
  return 'Checklist indisponible : vérifiez que la migration de stockage checklist a été appliquée dans la base erp_eglise.'
}

function UniteSection({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <ApparitionScroll>
      <h2 className="text-sm font-semibold text-slate-900">{titre}</h2>
      <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{children}</div>
    </ApparitionScroll>
  )
}

function UniteCarte({
  to,
  nom,
  personnes,
  inactif,
  indication,
  icon: Icon,
}: {
  to: string
  nom: string
  personnes?: number
  inactif: boolean
  indication: string
  icon: typeof Layers
}) {
  return (
    <Link
      to={to}
      className="border border-slate-100 bg-white px-5 py-4 shadow-[0_8px_24px_rgba(15,23,42,0.06)] transition-colors hover:border-brand-200"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-slate-500">{nom}</p>
        <span className="flex size-8 shrink-0 items-center justify-center bg-amber-50 text-amber-400">
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">{personnes ?? '—'}</p>
      <p className="mt-3 text-sm font-medium text-emerald-600">
        {inactif ? `Inactif · ${indication}` : indication}
      </p>
    </Link>
  )
}
