import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useSyncExternalStore } from 'react'
import { ArrowLeft, Building2, CalendarDays, Check, ChevronLeft, ChevronRight, CircleAlert, Circle, ClipboardCheck, Plus, Search, Trash2, UsersRound, UserRoundPlus } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { ChargementCentre } from '@/components/ui/Chargement'
import { ApparitionScroll } from '@/components/ui/ApparitionScroll'
import { Dialog, DialogContent } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { DepartementBanner } from '@/features/departements/banner'
import { isPastoralRole, isSupervisionDisciple } from '@/features/auth/orgRoles'
import { useAccessScope } from '@/features/auth/accessScope'
import { useDepartements } from '@/features/departements/hooks'
import { useCurrentUser, useHasPermission } from '@/stores/authStore'
import { PERMISSIONS } from '@/lib/permissions'
import { showSuccessFeedback } from '@/lib/successFeedback'
import { syncAlertes } from '@/features/notifications/alertes'
import { chargerProgrammationsFamilles, getDateChecklistCulte, getFamilleProgrammee, getProgrammationsFamilles, programmationFamilleDisponible, setDateChecklistCulte, setFamilleProgrammee, subscribeDateChecklistCulte, subscribeFamilleProgrammee } from './checklistDate'
import { creerFamilleDisciple, getChecklistPreparationCulte, getFamilleDisciple, listFamillesDiscipleResponsable, listFamillesDisciples, supprimerFamilleDisciple, type FamilleDisciple } from './api'
import { FamilleDiscipleOperations, GraphiqueCroissanceFamille } from './FamilleDiscipleOperations'

const queryKeys = {
  all: ['familles-disciples'] as const,
  detail: (id: string) => ['familles-disciples', id] as const,
}

function dateLabel(value?: string | null) {
  if (!value) return 'Non définie'
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(parsed)
}

function periodeLabel(famille: FamilleDisciple) {
  return `${dateLabel(famille.periodeDebut)} – ${dateLabel(famille.periodeFin)}`
}

function Badge({ children, good = false }: { children: string; good?: boolean }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${good ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}
    >
      {children}
    </span>
  )
}

export function FamillesDisciplesPage() {
  const user = useCurrentUser()
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: queryKeys.all, queryFn: listFamillesDisciples })
  const allFamilies = (query.data?.data ?? []).filter((item) => item.statut === 'actif')
  const responsableFamilleQuery = useQuery({
    queryKey: ['famille-disciple-responsable', user?.personne.idPersonne],
    queryFn: () => listFamillesDiscipleResponsable(user?.personne.idPersonne ?? ''),
    enabled: Boolean(user?.personne.idPersonne),
    staleTime: 30_000,
  })
  const userFamilyIds = new Set(
    (responsableFamilleQuery.data ?? []).map((famille) => famille.idFamilleDisciple),
  )

  // Un responsable de famille spécifique ne voit QUE ses familles, même s'il a les permissions de création/modification
  // Seuls les rôles de supervision (pastoral, admin fonctionnel, DGE) peuvent voir toutes les familles
  const canViewAllFamilies = isSupervisionDisciple(user)

  const families = canViewAllFamilies
    ? allFamilies
    : allFamilies.filter((family) => userFamilyIds.has(family.idFamilleDisciple))
  const [recherche, setRecherche] = useState('')
  const [creationOuverte, setCreationOuverte] = useState(false)
  const [nomNouvelleFamille, setNomNouvelleFamille] = useState('')
  const [messageCreation, setMessageCreation] = useState('')
  const [dateDebutNouvelleFamille, setDateDebutNouvelleFamille] = useState(() => new Date().toISOString().slice(0, 10))
  const pastoralRole = isPastoralRole(user)
  const peutCreer = useHasPermission(PERMISSIONS.DISCIPLES_CREATE) || pastoralRole
  const peutProgrammer = useHasPermission(PERMISSIONS.DISCIPLES_UPDATE) || pastoralRole
  const estResponsableUnique = !canViewAllFamilies && families.length === 1
  const detailQueries = useQueries({
    queries: families.map((family) => ({
      queryKey: queryKeys.detail(family.idFamilleDisciple),
      queryFn: () => getFamilleDisciple(family.idFamilleDisciple),
      staleTime: 30_000,
    })),
  })
  const famillesDetaillees = families.map((family, index) => detailQueries[index]?.data ?? family)
  const dateCulte = useSyncExternalStore(
    subscribeDateChecklistCulte,
    getDateChecklistCulte,
    getDateChecklistCulte,
  )
  const familleProgrammeeId = useSyncExternalStore(
    subscribeFamilleProgrammee,
    () => getFamilleProgrammee(dateCulte),
    () => '',
  )
  const familleProgrammee = families.find((family) => family.idFamilleDisciple === familleProgrammeeId)
  const departementsQuery = useDepartements({ page: 1, limit: 100 })
  const checklistQueries = useQueries({
    queries: families.map((family) => ({
      queryKey: ['familles-disciples', family.idFamilleDisciple, 'checklist', dateCulte],
      queryFn: () => getChecklistPreparationCulte(family.idFamilleDisciple, dateCulte),
      staleTime: 30_000,
    })),
  })
  const famillesAvecSuivi = famillesDetaillees.map((family, index) => {
    const composition = (family.compositions ?? []).filter((member) => member.actif)
    const sauvegardes = new Map((checklistQueries[index]?.data?.departements ?? []).map((item) => [item.idDepartement, item]))
    const checklist = (departementsQuery.data?.data ?? []).filter((item) => item.actif).map((item) =>
      sauvegardes.get(item.idDepartement) ?? {
        idDepartement: item.idDepartement,
        nomDepartement: item.nom,
        pret: false,
        commentaire: '',
      },
    )
    const prets = checklist.filter((item) => item.pret).length
    const totalChecklist = checklist.length
    const nouveaux = composition.filter((member) => member.nouveauVenu)
    const couverture = family.nbDepartementsActifsTotal
      ? Math.round(((family.nbDepartementsRepresentes ?? 0) / family.nbDepartementsActifsTotal) * 100)
      : 0
    return {
      family,
      composition,
      nouveaux,
      prets,
      totalChecklist,
      checklist,
      progression: totalChecklist ? Math.round((prets / totalChecklist) * 100) : 0,
      couverture,
      checklistChargee: (checklistQueries[index]?.isSuccess ?? false) && departementsQuery.isSuccess,
      checklistErreur: (checklistQueries[index]?.isError ?? false) || departementsQuery.isError,
    }
  })
  const famillesFiltrees = useMemo(() => {
    const terme = recherche.trim().toLocaleLowerCase('fr-FR')
    if (!terme) return famillesAvecSuivi
    return famillesAvecSuivi.filter(({ family }) =>
      `${family.nom} ${family.responsableNom ?? ''}`.toLocaleLowerCase('fr-FR').includes(terme),
    )
  }, [famillesAvecSuivi, recherche])
  const totalMembres = famillesAvecSuivi.reduce((total, item) => total + item.composition.length, 0)
  const totalNouveaux = famillesAvecSuivi.reduce((total, item) => total + item.nouveaux.length, 0)
  const familleProgrammeeSuivi = famillesAvecSuivi.find((item) => item.family.idFamilleDisciple === familleProgrammeeId)
  const famillesAlerte = famillesAvecSuivi.filter((item) =>
    !item.family.responsableNom || item.family.statutCompletude === 'INCOMPLET' || (item.totalChecklist > 0 && item.prets < item.totalChecklist),
  ).length
  const couvertureGlobale = famillesAvecSuivi.length
    ? Math.round(famillesAvecSuivi.reduce((total, item) => total + item.couverture, 0) / famillesAvecSuivi.length)
    : 0
  const creationMutation = useMutation({
    mutationFn: () => creerFamilleDisciple({ nom: nomNouvelleFamille.trim(), periodeDebut: dateDebutNouvelleFamille }),
    onSuccess: async () => {
      setMessageCreation('Famille créée et enregistrée.')
      await queryClient.invalidateQueries({ queryKey: queryKeys.all })
      setCreationOuverte(false)
      setNomNouvelleFamille('')
    },
  })
  const aDroitCreation = useHasPermission(PERMISSIONS.DISCIPLES_CREATE)
  const peutArchiver = canViewAllFamilies || aDroitCreation
  const [familleAArchiver, setFamilleAArchiver] = useState<FamilleDisciple | null>(null)
  const suppression = useMutation({
    mutationFn: (famille: FamilleDisciple) => supprimerFamilleDisciple(famille.idFamilleDisciple),
    onSuccess: async () => {
      setFamilleAArchiver(null)
      await queryClient.invalidateQueries({ queryKey: queryKeys.all })
      showSuccessFeedback('La famille a bien été archivée.')
    },
  })

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
      <ApparitionScroll>
        <DepartementBanner
          prenom={user?.personne.prenom || 'à vous'}
          titre={estResponsableUnique && families.length > 0 ? `Tableau de bord · ${families[0]?.nom || 'Votre famille'}` : 'Tableau de bord · Familles des Disciples'}
          compact
          message={estResponsableUnique && families.length > 0 ? 'Vous êtes responsable de cette famille.' : ''}
          action={(families.length > 0 || peutCreer) && (
            <div className="flex flex-wrap items-center gap-3 text-sm text-white/90">
              {families.length > 0 && <span><span className="text-white/65">Culte suivi :</span>{' '}<strong className="font-semibold">{dateLabel(dateCulte)}</strong></span>}
              {familleProgrammee && <span><span className="text-white/65">Famille programmée :</span>{' '}<strong className="font-semibold">{familleProgrammee.nom}</strong></span>}
              {!estResponsableUnique && peutCreer && <Button type="button" variant="glass" onClick={() => { creationMutation.reset(); setCreationOuverte(true) }}><Plus className="size-4" />Créer une famille</Button>}
            </div>
          )}
          progressions={familleProgrammeeSuivi ? [{
            id: 'preparation-culte-famille',
            label: `Préparation · ${familleProgrammeeSuivi.family.nom}`,
            valeur: familleProgrammeeSuivi.totalChecklist ? familleProgrammeeSuivi.progression : 0,
            detail: familleProgrammeeSuivi.checklistChargee
              ? `${familleProgrammeeSuivi.prets} / ${familleProgrammeeSuivi.totalChecklist} étapes terminées pour le ${dateLabel(dateCulte)}.`
              : familleProgrammeeSuivi.checklistErreur ? 'Checklist indisponible.' : 'Chargement de la checklist…',
          }] : undefined}
        />
      </ApparitionScroll>

      {query.isLoading && <ChargementCentre label="Chargement du tableau de bord des familles…" page />}
      {query.isError && (
        <Alert variant="error" title="Impossible de charger les Familles des Disciples">
          {query.error.message}
        </Alert>
      )}
      {messageCreation && <Alert variant="info" title="Famille ajoutée">{messageCreation}</Alert>}
      {query.isSuccess && families.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <UsersRound className="mx-auto size-8 text-slate-400" aria-hidden="true" />
          <h2 className="mt-3 font-semibold text-slate-900">Aucune famille active</h2>
          <p className="mt-1 text-sm text-slate-600">Les familles apparaîtront ici dès qu’elles seront activées.</p>
        </div>
      )}

      {families.length > 0 && <>
        <ApparitionScroll>
          <section aria-label="Indicateurs des familles" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <IndicateurCarte label="Familles actives" valeur={families.length} detail="Équipes en suivi" icon={UsersRound} />
            <IndicateurCarte label="Membres suivis" valeur={totalMembres} detail="Membres actifs des familles" icon={UserRoundPlus} />
            <IndicateurCarte label="Nouveaux accueillis" valeur={totalNouveaux} detail="À accompagner vers l’intégration" icon={UserRoundPlus} />
            <IndicateurCarte label="Couverture moyenne" valeur={`${couvertureGlobale}%`} detail="Départements représentés" icon={Building2} />
          </section>
        </ApparitionScroll>

        <ApparitionScroll>
          <section aria-label="Suivi des familles" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Suivi des familles</h2>
              <p className="mt-1 text-sm text-slate-600">Responsables, membres, départements et préparation du culte sélectionné.</p>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <label className="flex min-w-64 flex-1 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5 focus-within:border-brand-500">
                <Search className="size-4 text-slate-400" aria-hidden="true" />
                <span className="sr-only">Rechercher une famille ou un responsable</span>
                <input value={recherche} onChange={(event) => setRecherche(event.target.value)} placeholder="Rechercher une famille ou un responsable" className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400" />
              </label>
              <p className="flex items-center gap-2 text-sm text-slate-600">
                {famillesAlerte > 0 ? <CircleAlert className="size-4 text-amber-600" aria-hidden="true" /> : <Check className="size-4 text-emerald-600" aria-hidden="true" />}
                {famillesAlerte > 0 ? `${famillesAlerte} famille(s) à suivre` : 'Aucune alerte de suivi'}
              </p>
            </div>

            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              {famillesFiltrees.map(({ family, composition, nouveaux, prets, totalChecklist, checklist, progression, couverture, checklistChargee, checklistErreur }) => (
                <article key={family.idFamilleDisciple} className="rounded-xl border border-slate-200 bg-white p-5 transition-shadow hover:shadow-md">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">{family.nom}</h3>
                      <p className="mt-1 text-sm text-slate-600">Responsable : {family.responsableNom || 'À désigner'}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge good={Boolean(family.responsableNom) && family.statutCompletude !== 'INCOMPLET'}>{family.idFamilleDisciple === familleProgrammeeId ? 'Programmée' : family.statutCompletude === 'INCOMPLET' ? 'À compléter' : family.responsableNom ? 'Active' : 'Responsable à désigner'}</Badge>
                      {peutArchiver && (
                        <button
                          type="button"
                          aria-label={`Supprimer ${family.nom}`}
                          title="Supprimer la famille"
                          onClick={() => { suppression.reset(); setFamilleAArchiver(family) }}
                          className="inline-flex size-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Membres actifs</p><p className="mt-1 font-semibold text-slate-900">{composition.length}</p></div>
                    <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Nouveaux à accompagner</p><p className="mt-1 font-semibold text-slate-900">{nouveaux.length}</p></div>
                  </div>
                  <div className="mt-4">
                    <div className="flex justify-between gap-3 text-sm"><span className="text-slate-600">Départements représentés</span><span className="font-medium text-slate-800">{family.nbDepartementsRepresentes ?? 0}{family.nbDepartementsActifsTotal === undefined ? '' : ` / ${family.nbDepartementsActifsTotal}`}</span></div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${couverture}%` }} /></div>
                  </div>
                  <div className="mt-4 rounded-lg border border-slate-100 p-3">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex items-center gap-2 text-slate-700"><ClipboardCheck className="size-4" aria-hidden="true" />Checklist du {dateLabel(dateCulte)}</span>
                      <span className="font-semibold text-slate-900">{checklistChargee ? `${prets} / ${totalChecklist}` : checklistErreur ? 'Indisponible' : 'Chargement…'}</span>
                    </div>
                    {checklistChargee && totalChecklist > 0 && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${progression}%` }} /></div>}
                    {checklistChargee && totalChecklist > 0 && <details className="mt-3 text-sm">
                      <summary className="checklist-steps-toggle cursor-pointer font-semibold underline decoration-2 underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">Voir les étapes ({prets} cochées · {totalChecklist - prets} restantes)</summary>
                      <ul className="mt-2 flex flex-col gap-2">
                        {checklist.map((item) => <li key={item.idDepartement} className="flex items-start gap-2 text-slate-700">
                          {item.pret ? <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-label="Prêt" /> : <Circle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-label="À préparer" />}
                          <span>{item.nomDepartement}{item.commentaire?.trim() && <span className="block text-xs text-slate-500">{item.commentaire}</span>}</span>
                        </li>)}
                      </ul>
                    </details>}
                  </div>
                  <div className="mt-4"><GraphiqueCroissanceFamille membres={family.compositions ?? []} compact /></div>
                </article>
              ))}
            </div>
            {famillesFiltrees.length === 0 && <p className="py-10 text-center text-sm text-slate-500">Aucune famille ne correspond à cette recherche.</p>}
          </section>
        </ApparitionScroll>

        <ApparitionScroll>
          <section aria-label="Programmation de la préparation des repas" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <CalendrierProgrammationFamilles families={families} dateCulte={dateCulte} peutProgrammer={peutProgrammer} onDateSelect={setDateChecklistCulte} />
          </section>
        </ApparitionScroll>
      </>}
      <Dialog open={creationOuverte} onOpenChange={setCreationOuverte}>
        <DialogContent title="Créer une famille des Disciples" description="Ajoutez une famille au tableau de bord. Vous pourrez ensuite ouvrir sa fiche pour compléter son suivi.">
          <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); creationMutation.mutate() }}>
            {creationMutation.isError && <Alert variant="error" title="Création impossible">{creationMutation.error.message}</Alert>}
            <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">Nom de la famille<Input value={nomNouvelleFamille} onChange={(event) => setNomNouvelleFamille(event.target.value)} required maxLength={100} placeholder="Ex. Famille Grâce" /></label>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">Date de début<Input type="date" value={dateDebutNouvelleFamille} onChange={(event) => setDateDebutNouvelleFamille(event.target.value)} required /></label>
            <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setCreationOuverte(false)}>Annuler</Button><Button type="submit" isLoading={creationMutation.isPending} disabled={!nomNouvelleFamille.trim() || !dateDebutNouvelleFamille}><Plus className="size-4" />Créer la famille</Button></div>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(familleAArchiver)} onOpenChange={(open) => !open && setFamilleAArchiver(null)}>
        <DialogContent
          title={`Supprimer « ${familleAArchiver?.nom ?? ''} » ?`}
          description="La famille sera archivée : elle disparaîtra des listes et ne sera plus accessible, mais son historique (membres, cultes, rapports) est conservé."
        >
          {suppression.isError && (
            <Alert variant="error" title="Suppression impossible">
              {suppression.error.message}
            </Alert>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setFamilleAArchiver(null)}>
              Annuler
            </Button>
            <Button
              type="button"
              isLoading={suppression.isPending}
              className="bg-red-600 hover:bg-red-700"
              onClick={() => familleAArchiver && suppression.mutate(familleAArchiver)}
            >
              Supprimer
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  )
}

function cleDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function dateDepuisCle(value: string) {
  return new Date(`${value}T12:00:00`)
}

function debutSemaine(value: string) {
  const date = dateDepuisCle(value)
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
  return cleDate(date)
}

function dimancheSemaine(lundi: string) {
  const date = dateDepuisCle(lundi)
  date.setDate(date.getDate() + 6)
  return cleDate(date)
}

function dateAujourdhuiKinshasa() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Kinshasa', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date())
  const valeur = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return `${valeur('year')}-${valeur('month')}-${valeur('day')}`
}

function CalendrierProgrammationFamilles({
  families,
  dateCulte,
  peutProgrammer,
  onDateSelect,
}: {
  families: FamilleDisciple[]
  dateCulte: string
  peutProgrammer: boolean
  onDateSelect: (date: string) => void
}) {
  const queryClient = useQueryClient()
  const [semaineSelectionnee, setSemaineSelectionnee] = useState(() => debutSemaine(dateCulte))
  const [moisAffiche, setMoisAffiche] = useState(() => {
    const date = dateDepuisCle(dateCulte)
    return new Date(date.getFullYear(), date.getMonth(), 1, 12)
  })
  const [programmationsVersion, setProgrammationsVersion] = useState(0)
  const [sauvegardeProgrammation, setSauvegardeProgrammation] = useState(false)
  const [erreurProgrammation, setErreurProgrammation] = useState('')
  useEffect(() => subscribeFamilleProgrammee(() => setProgrammationsVersion((version) => version + 1)), [])
  void programmationsVersion

  const debutMoisCalendrier = new Date(moisAffiche.getFullYear(), moisAffiche.getMonth(), 1, 12)
  debutMoisCalendrier.setDate(debutMoisCalendrier.getDate() - ((debutMoisCalendrier.getDay() + 6) % 7))
  const finMoisCalendrier = new Date(moisAffiche.getFullYear(), moisAffiche.getMonth() + 1, 0, 12)
  finMoisCalendrier.setDate(finMoisCalendrier.getDate() + (6 - ((finMoisCalendrier.getDay() + 6) % 7)))
  const dateDebutCalendrier = cleDate(debutMoisCalendrier)
  const dateFinCalendrier = cleDate(finMoisCalendrier)
  const programmationsQuery = useQuery({
    queryKey: ['familles-disciples', 'programmations', dateDebutCalendrier, dateFinCalendrier],
    queryFn: () => chargerProgrammationsFamilles(dateDebutCalendrier, dateFinCalendrier),
    staleTime: 30_000,
  })

  const programmations = getProgrammationsFamilles()
  const joursDansMois = new Date(moisAffiche.getFullYear(), moisAffiche.getMonth() + 1, 0).getDate()
  const decalageDebut = (new Date(moisAffiche.getFullYear(), moisAffiche.getMonth(), 1).getDay() + 6) % 7
  const cellules = [...Array<null>(decalageDebut).fill(null), ...Array.from({ length: joursDansMois }, (_, index) => index + 1)]
  while (cellules.length % 7 !== 0) cellules.push(null)
  const semaines = Array.from({ length: cellules.length / 7 }, (_, index) => {
    const jours = cellules.slice(index * 7, index * 7 + 7)
    const premierJour = jours.find((jour): jour is number => jour !== null)
    const lundi = premierJour === undefined
      ? ''
      : cleDate(new Date(moisAffiche.getFullYear(), moisAffiche.getMonth(), premierJour - ((index === 0) ? decalageDebut : 0), 12))
    const lundiDate = lundi ? dateDepuisCle(lundi) : new Date(moisAffiche.getFullYear(), moisAffiche.getMonth(), 1, 12)
    lundiDate.setDate(lundiDate.getDate() - ((lundiDate.getDay() + 6) % 7))
    return { jours, lundi: cleDate(lundiDate) }
  })
  const joursSemaine = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(2026, 0, 5 + index, 12)
    return new Intl.DateTimeFormat('fr-FR', { weekday: 'short' }).format(date)
  })
  const libelleMois = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(moisAffiche)
  const familleSelectionnee = programmations[semaineSelectionnee] ?? ''
  const weekEnded = dimancheSemaine(semaineSelectionnee) < dateAujourdhuiKinshasa()
  const lundiSelectionne = dateDepuisCle(semaineSelectionnee)
  const dimancheSelectionne = dateDepuisCle(dimancheSemaine(semaineSelectionnee))
  const libelleSemaineSelectionnee = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).formatRange(lundiSelectionne, dimancheSelectionne)

  function changerMois(decalage: number) {
    const moisSuivant = new Date(moisAffiche.getFullYear(), moisAffiche.getMonth() + decalage, 1, 12)
    setMoisAffiche(moisSuivant)
    const lundi = debutSemaine(cleDate(moisSuivant))
    setSemaineSelectionnee(lundi)
    onDateSelect(dimancheSemaine(lundi))
  }

  function selectionnerSemaine(lundi: string) {
    setSemaineSelectionnee(lundi)
    onDateSelect(dimancheSemaine(lundi))
  }

  async function affecterFamille(familleId: string) {
    if (weekEnded || sauvegardeProgrammation) return
    setSauvegardeProgrammation(true)
    setErreurProgrammation('')
    try {
      await setFamilleProgrammee(semaineSelectionnee, familleId)
      await queryClient.invalidateQueries({ queryKey: ['familles-disciples', 'programmations'] })
      onDateSelect(dimancheSemaine(semaineSelectionnee))
      syncAlertes()
    } catch {
      setErreurProgrammation('La programmation n’a pas pu être enregistrée. Réessayez.')
    } finally {
      setSauvegardeProgrammation(false)
    }
  }

  return (
    <section className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4" aria-label="Calendrier de programmation des familles">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <h3 className="flex items-center gap-2 font-semibold text-slate-900"><CalendarDays className="size-5 text-brand-700" aria-hidden="true" />Calendrier hebdomadaire</h3>
          <p className="mt-1 text-sm text-slate-600">Chaque ligne représente une semaine complète.</p>
        </div>
        <div className="w-full sm:max-w-xs">
          <p className="mb-1 text-xs font-semibold text-slate-600">Famille responsable · semaine du {libelleSemaineSelectionnee}</p>
          {peutProgrammer ? (
            <select aria-label={`Famille responsable pour la semaine du ${libelleSemaineSelectionnee}`} value={familleSelectionnee} onChange={(event) => void affecterFamille(event.target.value)} disabled={weekEnded || !programmationFamilleDisponible || sauvegardeProgrammation || programmationsQuery.isLoading || programmationsQuery.isError} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500">
              <option value="">Aucune famille programmée</option>
              {families.map((family) => <option key={family.idFamilleDisciple} value={family.idFamilleDisciple}>{family.nom}</option>)}
            </select>
          ) : <p className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800">{families.find((family) => family.idFamilleDisciple === familleSelectionnee)?.nom ?? 'Aucune famille programmée'}</p>}
          {programmationsQuery.isLoading && <p role="status" className="mt-1 text-xs text-slate-600">Chargement des programmations enregistrées…</p>}
          {programmationsQuery.isError && <p role="alert" className="mt-1 text-xs text-rose-700">Impossible de charger les programmations enregistrées.</p>}
          {erreurProgrammation && <p role="alert" className="mt-1 text-xs text-rose-700">{erreurProgrammation}</p>}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-end gap-2">
        <Button type="button" variant="secondary" size="sm" aria-label="Mois précédent" onClick={() => changerMois(-1)}><ChevronLeft className="size-4" /></Button>
        <span className="min-w-36 text-center text-sm font-semibold capitalize text-slate-800">{libelleMois}</span>
        <Button type="button" variant="secondary" size="sm" aria-label="Mois suivant" onClick={() => changerMois(1)}><ChevronRight className="size-4" /></Button>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1 sm:gap-1.5">
        {joursSemaine.map((jour) => <div key={jour} className="py-1 text-center text-xs font-semibold uppercase text-slate-500">{jour}</div>)}
        {semaines.map(({ jours, lundi }) => {
          const nomFamille = families.find((family) => family.idFamilleDisciple === programmations[lundi])?.nom
          const selectionnee = lundi === semaineSelectionnee
          const dimanche = dateDepuisCle(dimancheSemaine(lundi))
          const semainePassee = dimancheSemaine(lundi) < dateAujourdhuiKinshasa()
          const libelleSemaine = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).formatRange(dateDepuisCle(lundi), dimanche)
          return <div key={lundi} className={`planning-week-row col-span-7 rounded-lg border p-1.5 sm:p-2 ${selectionnee ? 'planning-week-selected border-brand-300 bg-brand-50/70' : 'border-slate-200 bg-white'}`}>
            <button type="button" onClick={() => selectionnerSemaine(lundi)} aria-pressed={selectionnee} disabled={semainePassee} className="flex min-h-8 w-full items-center justify-between gap-2 rounded px-1.5 text-left text-xs hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed">
              <span className="shrink-0 font-semibold text-slate-700">Semaine {libelleSemaine}{semainePassee ? ' · passée' : ''}</span>
              <span className={`truncate text-right ${nomFamille ? 'planning-family-name font-semibold text-brand-800' : 'text-slate-500'}`}>{nomFamille ?? (peutProgrammer ? 'À planifier' : 'Aucune famille')}</span>
            </button>
            <div className="grid grid-cols-7 gap-1">
              {jours.map((jour, index) => {
                const cleJour = jour === null ? '' : cleDate(new Date(moisAffiche.getFullYear(), moisAffiche.getMonth(), jour, 12))
                return jour === null
                  ? <div key={`vide-${index}`} className="h-7" aria-hidden="true" />
                  : <button key={cleJour} type="button" onClick={() => selectionnerSemaine(lundi)} disabled={semainePassee} aria-label={`${new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full' }).format(dateDepuisCle(cleJour))}, sélectionner la semaine`} className={`h-7 rounded text-xs disabled:cursor-not-allowed ${selectionnee ? 'bg-brand-700 font-semibold text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{jour}</button>
              })}
            </div>
          </div>
        })}
      </div>
      {weekEnded && <p className="mt-2 text-sm font-medium text-amber-800">Cette semaine est déjà passée : elle ne peut plus être programmée.</p>}
      <p className="mt-2 text-xs text-slate-500">La famille choisie est responsable de la checklist du dimanche de cette semaine.</p>
    </section>
  )
}

function IndicateurCarte({
  label,
  valeur,
  detail,
  icon: Icon,
}: {
  label: string
  valeur: number | string
  detail: string
  icon: typeof UsersRound
}) {
  return (
    <section className="border border-slate-100 bg-white px-5 py-4 shadow-[0_8px_24px_rgba(15,23,42,0.06)]">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-slate-500">{label}</p>
        <span className="flex size-8 shrink-0 items-center justify-center bg-amber-50 text-amber-400">
          <Icon className="size-5" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">{valeur}</p>
      <p className="mt-3 text-sm font-medium text-emerald-600">{detail}</p>
    </section>
  )
}

export function FamilleDiscipleDetailPage() {
  const { familleDiscipleId = '' } = useParams()
  const user = useCurrentUser()
  const scope = useAccessScope()
  const query = useQuery({
    queryKey: queryKeys.detail(familleDiscipleId),
    queryFn: () => getFamilleDisciple(familleDiscipleId),
    enabled: Boolean(familleDiscipleId),
  })
  const dateChecklist = useSyncExternalStore(
    subscribeDateChecklistCulte,
    getDateChecklistCulte,
    getDateChecklistCulte,
  )
  const familleProgrammeeId = useSyncExternalStore(
    subscribeFamilleProgrammee,
    () => getFamilleProgrammee(dateChecklist),
    () => '',
  )
  const familleEstProgrammee = familleProgrammeeId === familleDiscipleId
  const departementsQuery = useDepartements(
    { page: 1, limit: 100 },
    Boolean(familleEstProgrammee),
  )
  const checklistQuery = useQuery({
    queryKey: ['familles-disciples', familleDiscipleId, 'checklist', dateChecklist],
    queryFn: () => getChecklistPreparationCulte(familleDiscipleId, dateChecklist),
    enabled: Boolean(familleDiscipleId && dateChecklist && familleEstProgrammee),
    staleTime: 30_000,
  })
  const famille = query.data
  const sauvegardesChecklist = new Map(
    (checklistQuery.data?.departements ?? []).map((departement) => [departement.idDepartement, departement]),
  )
  const checklist = (departementsQuery.data?.data ?? [])
    .filter((departement) => departement.actif)
    .map((departement) => sauvegardesChecklist.get(departement.idDepartement) ?? {
      idDepartement: departement.idDepartement,
      nomDepartement: departement.nom,
      pret: false,
      commentaire: '',
    })
  const pointsPrets = checklist.filter((departement) => departement.pret).length
  const totalChecklist = checklist.length
  const progressionChecklist = totalChecklist ? Math.round((pointsPrets / totalChecklist) * 100) : 0
  const detailChecklist = checklistQuery.isLoading || departementsQuery.isLoading
    ? `Chargement de la checklist du ${dateLabel(dateChecklist)}…`
    : checklistQuery.isError || departementsQuery.isError
      ? 'Checklist du culte momentanément indisponible.'
      : totalChecklist
        ? `${pointsPrets} / ${totalChecklist} départements cochés pour le ${dateLabel(dateChecklist)}.`
        : 'Aucun département dans cette checklist.'
  const statutProgrammation = familleProgrammeeId
    ? familleEstProgrammee
      ? `Programmée pour le culte du ${dateLabel(dateChecklist)}.`
      : `Non programmée pour le culte du ${dateLabel(dateChecklist)}.`
    : `Aucune famille programmée pour le culte du ${dateLabel(dateChecklist)}.`

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
      {!scope.isLoading && !scope.isResponsableFamilleDisciple && (
        <Link
          to="/familles-disciples"
          className="inline-flex h-10 w-fit items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
        >
          <ArrowLeft className="size-4" />Retour aux familles
        </Link>
      )}
      {query.isLoading && <ChargementCentre label="Chargement de la famille…" page />}
      {query.isError && <Alert variant="error" title="Impossible de charger cette famille">{query.error.message}</Alert>}
      {famille && (
        <>
          <DepartementBanner
            prenom={user?.personne.prenom || 'à vous'}
            titre={`Tableau de bord · ${famille.nom}`}
            message={`Période : ${periodeLabel(famille)} · Responsable : ${famille.responsableNom || 'À désigner'} · ${statutProgrammation}`}
            progressions={familleEstProgrammee ? [
              {
                id: `checklist-${famille.idFamilleDisciple}`,
                label: `Préparation du culte · ${famille.nom}`,
                valeur: progressionChecklist,
                detail: detailChecklist,
              },
            ] : undefined}
          />
          <FamilleDiscipleOperations famille={famille} />
        </>
      )}
    </main>
  )
}
