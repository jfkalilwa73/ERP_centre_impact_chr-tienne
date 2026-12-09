import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { useDepartements } from '@/features/departements/hooks'
import { useFamilles } from '@/features/familles/hooks'
import { usePersonneAffectations, usePersonneFamilles, usePersonnes } from '@/features/personnes/hooks'
import {
  APPLICATION_PAGES,
  UNIT_DETAIL_PAGES,
  type ApplicationPageId,
  type UnitAccessKind,
  type UnitDetailPageId,
  type UnitPageId,
} from '@/features/auth/unitPageAccess'
import { useDeletePersonneUnitPageRule, usePersonneUnitPageRules, useSavePersonneUnitPageRule } from './unitAccessHooks'

function fullName(personne: { prenom: string; postnom?: string | null; nom: string }) {
  return [personne.prenom, personne.postnom, personne.nom].filter(Boolean).join(' ')
}

const DETAIL_PAGE_IDS = new Set<string>(UNIT_DETAIL_PAGES.map((page) => page.id))

export function UnitPageAccessManager() {
  const [typeUnite, setTypeUnite] = useState<UnitAccessKind>('departement')
  const [rechercheUnite, setRechercheUnite] = useState('')
  const [uniteId, setUniteId] = useState('')
  const [recherchePersonne, setRecherchePersonne] = useState('')
  const [personneId, setPersonneId] = useState('')
  const [pagesUnite, setPagesUnite] = useState<UnitDetailPageId[]>([])
  const [pagesApplication, setPagesApplication] = useState<ApplicationPageId[]>([])
  const [applicationConfiguree, setApplicationConfiguree] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')

  const departementsQuery = useDepartements(
    { page: 1, limit: 100, q: rechercheUnite.trim() || undefined },
    typeUnite === 'departement',
  )
  const famillesQuery = useFamilles(
    { page: 1, limit: 100, q: rechercheUnite.trim() || undefined },
    typeUnite === 'famille',
  )
  const personnesQuery = usePersonnes({
    page: 1,
    limit: 100,
    q: recherchePersonne.trim() || undefined,
  })
  const rulesQuery = usePersonneUnitPageRules(personneId || undefined)
  const departementAffectationsQuery = usePersonneAffectations(
    personneId || undefined,
    Boolean(personneId) && typeUnite === 'departement',
  )
  const familleAffectationsQuery = usePersonneFamilles(
    personneId || undefined,
    Boolean(personneId) && typeUnite === 'famille',
  )
  const saveMutation = useSavePersonneUnitPageRule()
  const deleteMutation = useDeletePersonneUnitPageRule()

  const unites = typeUnite === 'departement'
    ? (departementsQuery.data?.data ?? []).map((item) => ({ id: item.idDepartement, nom: item.nom, actif: item.actif }))
    : (famillesQuery.data?.data ?? []).map((item) => ({ id: item.idFamille, nom: item.nom, actif: item.actif }))
  const personneOptions = personnesQuery.data?.data ?? []
  const selectedRule = useMemo(
    () => rulesQuery.data?.find((rule) => rule.typeUnite === typeUnite && rule.idUnite === uniteId),
    [rulesQuery.data, typeUnite, uniteId],
  )
  const affectationQuery = typeUnite === 'departement'
    ? departementAffectationsQuery
    : familleAffectationsQuery
  const isAffecte = typeUnite === 'departement'
    ? departementAffectationsQuery.data?.some((item) => item.idDepartement === uniteId && item.actif) ?? false
    : familleAffectationsQuery.data?.some((item) => item.idFamille === uniteId && item.actif) ?? false
  const peutEnregistrer = Boolean(
    personneId && uniteId && isAffecte && !affectationQuery.isLoading && !rulesQuery.isLoading && !rulesQuery.isError,
  )
  const pageQueryError = departementsQuery.error ?? famillesQuery.error ?? personnesQuery.error ?? rulesQuery.error
  const affectationError = affectationQuery.error
  const mutationError = saveMutation.error ?? deleteMutation.error

  useEffect(() => {
    const pageIds = selectedRule?.pages ?? []
    setPagesUnite(pageIds.filter((page): page is UnitDetailPageId => DETAIL_PAGE_IDS.has(page) && page !== 'tableau'))
    setPagesApplication(pageIds.filter((page): page is ApplicationPageId => !DETAIL_PAGE_IDS.has(page) && page !== 'accueil'))
    setApplicationConfiguree(selectedRule?.pagesApplicationConfigurees ?? false)
  }, [selectedRule])

  const toggleUnitPage = (page: UnitDetailPageId, checked: boolean) => {
    setPagesUnite((current) => checked ? [...new Set([...current, page])] : current.filter((item) => item !== page))
    setSuccessMessage('')
  }

  const toggleApplicationPage = (page: ApplicationPageId, checked: boolean) => {
    setPagesApplication((current) => checked ? [...new Set([...current, page])] : current.filter((item) => item !== page))
    setSuccessMessage('')
  }

  const onSave = (event: FormEvent) => {
    event.preventDefault()
    if (!peutEnregistrer) return
    saveMutation.mutate(
      {
        personneId,
        typeUnite,
        uniteId,
        payload: {
          pages: [
            ...(pagesUnite.length > 0 ? ['tableau' as const] : []),
            ...pagesUnite,
            ...(applicationConfiguree ? pagesApplication : []),
          ] as UnitPageId[],
          pagesApplicationConfigurees: applicationConfiguree,
        },
      },
      { onSuccess: () => setSuccessMessage('Les accès ont été enregistrés dans AOC.') },
    )
  }

  const resetSelection = () => {
    setUniteId('')
    setPersonneId('')
    setPagesUnite([])
    setPagesApplication([])
    setApplicationConfiguree(false)
    setSuccessMessage('')
    saveMutation.reset()
    deleteMutation.reset()
  }

  return (
    <section className="flex flex-col gap-5 rounded-xl border border-slate-200 bg-white p-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Accès aux pages par unité</h2>
        <p className="mt-1 text-sm text-slate-500">
          Choisissez une personne affectée à une unité, puis sélectionnez les pages de cette unité et, si besoin, les pages générales.
        </p>
      </div>

      <Alert variant="warning" title="Vérification côté serveur à compléter">
        Les règles sont enregistrées dans AOC. Le backend vérifie actuellement l’accès à la synthèse des unités; JF doit encore appliquer les règles à chaque onglet et aux API des pages générales, et limiter la lecture des règles aux personnes concernées ou aux gestionnaires habilités.
      </Alert>
      <Alert variant="info" title="Synthèse requise par l’API actuelle">
        Si vous ouvrez au moins un onglet d’unité, la Synthèse reste accessible pour que l’API puisse charger la fiche. JF devra ensuite faire vérifier par le backend l’onglet réellement demandé.
      </Alert>

      {pageQueryError && (
        <Alert variant="error" title="Impossible de charger les données d’accès">
          {pageQueryError.message}
        </Alert>
      )}
      {affectationError && (
        <Alert variant="error" title="Impossible de vérifier l’affectation de cette personne">
          {affectationError.message}
        </Alert>
      )}
      {mutationError && (
        <Alert variant="error" title="Enregistrement impossible">
          {mutationError.message}
        </Alert>
      )}
      {successMessage && <Alert variant="success" title="Accès mis à jour">{successMessage}</Alert>}

      <form onSubmit={onSave} className="flex flex-col gap-5">
        <div className="grid gap-4 lg:grid-cols-3">
          <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
            Type d’unité
            <Select
              value={typeUnite}
              onChange={(event) => {
                setTypeUnite(event.target.value as UnitAccessKind)
                resetSelection()
              }}
            >
              <option value="departement">Département</option>
              <option value="famille">Famille d’impact</option>
            </Select>
          </label>

          <div className="flex flex-col gap-2 text-sm font-medium text-slate-700">
            Rechercher une unité
            <Input
              value={rechercheUnite}
              aria-label="Rechercher une unité"
              onChange={(event) => {
                setRechercheUnite(event.target.value)
                setUniteId('')
                setSuccessMessage('')
              }}
              placeholder={typeUnite === 'departement' ? 'Nom ou code du département' : 'Nom ou code de la famille'}
            />
            <Select
              aria-label="Unité à configurer"
              value={uniteId}
              onChange={(event) => {
                setUniteId(event.target.value)
                setSuccessMessage('')
              }}
            >
              <option value="">Choisir une unité</option>
              {unites.map((unite) => (
                <option key={unite.id} value={unite.id}>
                  {unite.nom}{unite.actif ? '' : ' (inactive)'}
                </option>
              ))}
            </Select>
            {((typeUnite === 'departement' ? departementsQuery.data?.pagination : famillesQuery.data?.pagination)?.total ?? 0) > unites.length && (
              <span className="text-xs font-normal text-slate-500">Affinez la recherche pour trouver les autres unités.</span>
            )}
          </div>

          <div className="flex flex-col gap-2 text-sm font-medium text-slate-700">
            Rechercher une personne
            <Input
              value={recherchePersonne}
              aria-label="Rechercher une personne"
              onChange={(event) => {
                setRecherchePersonne(event.target.value)
                setPersonneId('')
                setSuccessMessage('')
              }}
              placeholder="Nom, prénom ou téléphone"
            />
            <Select
              aria-label="Personne affectée"
              value={personneId}
              onChange={(event) => {
                setPersonneId(event.target.value)
                setSuccessMessage('')
              }}
            >
              <option value="">Choisir une personne</option>
              {personneOptions.map((personne) => (
                <option key={personne.idPersonne} value={personne.idPersonne}>
                  {fullName(personne)}
                </option>
              ))}
            </Select>
            {(personnesQuery.data?.pagination.total ?? 0) > personneOptions.length && (
              <span className="text-xs font-normal text-slate-500">Affinez la recherche pour trouver les autres personnes.</span>
            )}
          </div>
        </div>

        {Boolean(personneId && uniteId) && !affectationQuery.isLoading && !affectationError && !isAffecte && (
          <Alert variant="warning" title="Personne non affectée à cette unité">
            Seule une affectation active peut recevoir une règle d’accès.
          </Alert>
        )}

        {Boolean(personneId && uniteId && affectationQuery.isLoading) && (
          <p className="text-sm text-slate-500">Vérification de l’affectation…</p>
        )}

        {peutEnregistrer && (
          <>
            {rulesQuery.isLoading ? (
              <p className="text-sm text-slate-500">Chargement de la configuration enregistrée…</p>
            ) : (
              <>
                <fieldset disabled={saveMutation.isPending || deleteMutation.isPending} className="flex flex-col gap-3">
                  <legend className="mb-1 font-semibold text-slate-900">Pages de l’unité</legend>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {UNIT_DETAIL_PAGES.map((page) => (
                      <label key={page.id} className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-sm text-slate-700">
                        <input
                          type="checkbox"
                          checked={page.id === 'tableau' ? pagesUnite.length > 0 : pagesUnite.includes(page.id)}
                          disabled={page.id === 'tableau'}
                          onChange={(event) => toggleUnitPage(page.id, event.target.checked)}
                        />
                        {page.id === 'tableau' ? 'Synthèse (incluse avec les onglets)' : page.label}
                      </label>
                    ))}
                  </div>

                  <label className="mt-2 flex items-start gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={applicationConfiguree}
                      onChange={(event) => {
                        setApplicationConfiguree(event.target.checked)
                        setSuccessMessage('')
                      }}
                    />
                    <span>Configurer aussi les pages générales de l’application pour cette unité.</span>
                  </label>
                  {applicationConfiguree && (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {APPLICATION_PAGES.filter((page) => page.id !== 'accueil').map((page) => (
                        <label key={page.id} className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-sm text-slate-700">
                          <input
                            type="checkbox"
                            checked={pagesApplication.includes(page.id)}
                            onChange={(event) => toggleApplicationPage(page.id, event.target.checked)}
                          />
                          {page.label}
                        </label>
                      ))}
                    </div>
                  )}
                </fieldset>

                <div className="flex flex-wrap justify-end gap-2">
                  {selectedRule && (
                    <Button
                      type="button"
                      variant="secondary"
                      isLoading={deleteMutation.isPending}
                      disabled={saveMutation.isPending}
                      onClick={() => {
                        setSuccessMessage('')
                        deleteMutation.mutate({ personneId, typeUnite, uniteId }, {
                          onSuccess: () => {
                            setPagesUnite([])
                            setPagesApplication([])
                            setApplicationConfiguree(false)
                            setSuccessMessage('La règle a été supprimée. Les droits standards du rôle s’appliquent de nouveau.')
                          },
                        })
                      }}
                    >
                      Supprimer la règle
                    </Button>
                  )}
                  <Button type="submit" isLoading={saveMutation.isPending} disabled={!peutEnregistrer || deleteMutation.isPending}>
                    Enregistrer les accès
                  </Button>
                </div>
              </>
            )}
          </>
        )}
      </form>
    </section>
  )
}
