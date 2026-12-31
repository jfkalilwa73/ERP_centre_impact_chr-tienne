import { useEffect, useMemo, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Alert } from '@/components/ui/Alert'
import { ChargementCentre } from '@/components/ui/Chargement'
import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent } from '@/components/ui/Dialog'
import { FormField } from '@/components/ui/FormField'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { useDepartements } from '@/features/departements/hooks'
import { useFamilles } from '@/features/familles/hooks'
import { roleFamille } from '@/features/familles/roles'
import {
  useFamillesDiscipleResponsable,
  useFamillesDisciples,
  usePersonneFamillesDisciples,
} from '@/features/familles-disciples/hooks'
import { usePersonneAffectations, usePersonneFamilles } from '@/features/personnes/hooks'
import { errorId } from '@/lib/form'
import { PERMISSIONS } from '@/lib/permissions'
import { canonicalRoleCode, ROLE_CODES } from '@/lib/roleCodes'
import { useCurrentUser, useHasPermission } from '@/stores/authStore'
import type { Compte, Personne, Role } from '@/types'
import { useCompteRoles } from './hooks'
import { compteSchema, emptyCompteForm, type CompteFormValues } from './schema'

function isChefAssignment(fonction?: string) {
  const normalized = (fonction ?? '').trim().toLowerCase()
  return normalized === 'chef' || normalized.includes('chef de département')
}

type CompteFormDialogProps = {
  open: boolean
  compte?: Compte | null
  personnes: Personne[]
  roles: Role[]
  rolesError?: string
  errorMessage?: string
  isSubmitting: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (values: CompteFormValues) => void | Promise<void>
}

export function CompteFormDialog({
  open,
  compte,
  personnes,
  roles,
  rolesError,
  errorMessage,
  isSubmitting,
  onOpenChange,
  onSubmit,
}: CompteFormDialogProps) {
  const isEditing = Boolean(compte)
  const user = useCurrentUser()
  const assignedQuery = useCompteRoles(open && isEditing ? compte?.idCompte : undefined)
  const chefRoleId = roles.find((role) => canonicalRoleCode(role) === ROLE_CODES.CHEF_DEPARTEMENT)?.idRole
  const superviseurRoleId = roles.find((role) => canonicalRoleCode(role) === ROLE_CODES.SUPERVISEUR)?.idRole
  const responsableDisciplesRoleId = roles.find(
    (role) => canonicalRoleCode(role) === ROLE_CODES.RESPONSABLE_DISCIPLES,
  )?.idRole
  const chefFamilleRoleId = roles.find(
    (role) => canonicalRoleCode(role) === ROLE_CODES.CHEF_FAMILLE,
  )?.idRole
  const scopedRoleIds = useMemo(
    () => ({
      chefDepartement: chefRoleId,
      superviseur: superviseurRoleId,
      responsableDisciples: responsableDisciplesRoleId,
      chefFamille: chefFamilleRoleId,
    }),
    [chefRoleId, superviseurRoleId, responsableDisciplesRoleId, chefFamilleRoleId],
  )
  const resolver = useMemo(
    () => zodResolver(compteSchema(isEditing, scopedRoleIds)),
    [isEditing, scopedRoleIds],
  )
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<CompteFormValues>({
    resolver,
    defaultValues: emptyCompteForm,
  })

  const idRoles = watch('idRoles')
  const targetPersonId = isEditing ? compte?.idPersonne : watch('idPersonne')
  const affectationsQuery = usePersonneAffectations(open ? targetPersonId : undefined)
  const wantsChefRole = Boolean(chefRoleId && idRoles.includes(chefRoleId))
  const wantsSuperviseurRole = Boolean(superviseurRoleId && idRoles.includes(superviseurRoleId))
  const wantsResponsableDisciples = Boolean(
    responsableDisciplesRoleId && idRoles.includes(responsableDisciplesRoleId),
  )
  const wantsChefFamille = Boolean(chefFamilleRoleId && idRoles.includes(chefFamilleRoleId))
  const canReadDisciples = useHasPermission(PERMISSIONS.DISCIPLES_READ)
  const canReadFamilles = useHasPermission(PERMISSIONS.FAMILLES_READ)
  const departementsQuery = useDepartements(
    { page: 1, limit: 100 },
    open && (wantsChefRole || wantsSuperviseurRole),
  )
  const famillesDisciplesQuery = useFamillesDisciples(open && wantsResponsableDisciples && canReadDisciples)
  const affectationsDisciplesQuery = usePersonneFamillesDisciples(
    open ? targetPersonId : undefined,
    open && wantsResponsableDisciples && canReadDisciples,
  )
  const famillesResponsableQuery = useFamillesDiscipleResponsable(
    open ? targetPersonId : undefined,
    open && canReadDisciples,
  )
  const famillesImpactQuery = useFamilles(
    { page: 1, limit: 100 },
    open && wantsChefFamille && canReadFamilles,
  )
  const affectationsImpactQuery = usePersonneFamilles(
    open ? targetPersonId : undefined,
    open && canReadFamilles,
  )
  const createPersonneInitialisee = useRef<string | null>(null)
  const roleDepartments = watch('roleDepartments')
  const famillesDisciples = watch('famillesDisciples') ?? []
  const familleImpactId = watch('familleImpactId')
  const chefFamilleAffectation = (affectationsImpactQuery.data ?? []).find(
    (affectation) => affectation.actif && roleFamille(affectation.fonction) === 'Chef',
  )
  const departementsChef = roleDepartments?.chefDepartement ?? []
  const departementsSuperviseur = roleDepartments?.superviseur ?? []
  const famillesDisciplesDisponibles = (famillesDisciplesQuery.data?.data ?? []).filter(
    (famille) => famille.statut === 'actif',
  )
  const famillesImpactDisponibles = (famillesImpactQuery.data?.data ?? []).filter(
    (famille) => famille.actif,
  )
  const departementsDisponibles = (departementsQuery.data?.data ?? []).filter((departement) => departement.actif)

  useEffect(() => {
    if (!open) {
      createPersonneInitialisee.current = null
      return
    }
    if (!isEditing) {
      reset(emptyCompteForm)
    }
  }, [isEditing, open, reset])

  useEffect(() => {
    if (
      !open ||
      !compte ||
      assignedQuery.isLoading ||
      affectationsQuery.isLoading ||
      affectationsDisciplesQuery.isLoading ||
      famillesResponsableQuery.isLoading ||
      affectationsImpactQuery.isLoading
    ) {
      return
    }
    const idRolesActifs = (assignedQuery.data ?? [])
      .filter((affectation) => affectation.actif)
      .map((affectation) => affectation.idRole)
    const affectationsActives = (affectationsQuery.data ?? []).filter(
      (affectation) => affectation.actif,
    )
    reset({
      idPersonne: compte.idPersonne,
      email: compte.email,
      motDePasse: '',
      confirmationMotDePasse: '',
      statut: compte.statut,
      mfaActive: compte.mfaActive ? 'true' : 'false',
      idRoles: idRolesActifs,
      roleDepartments: {
        chefDepartement: affectationsActives
          .filter((affectation) => isChefAssignment(affectation.fonction))
          .map((affectation) => affectation.idDepartement),
        superviseur: affectationsActives
          .filter((affectation) =>
            (affectation.fonction ?? '').trim().toLowerCase().includes('superviseur'),
          )
          .map((affectation) => affectation.idDepartement),
      },
      famillesDisciples: [
        ...new Set([
          ...(affectationsDisciplesQuery.data ?? [])
            .filter((affectation) => affectation.actif)
            .map((affectation) => affectation.idFamilleDisciple),
          ...(famillesResponsableQuery.data ?? []).map((famille) => famille.idFamilleDisciple),
        ]),
      ],
      familleImpactId:
        (affectationsImpactQuery.data ?? []).find(
          (affectation) => affectation.actif && roleFamille(affectation.fonction) === 'Chef',
        )?.idFamille ?? '',
    })
  }, [
    affectationsQuery.data,
    affectationsQuery.isLoading,
    affectationsDisciplesQuery.data,
    affectationsDisciplesQuery.isLoading,
    affectationsImpactQuery.data,
    affectationsImpactQuery.isLoading,
    famillesResponsableQuery.data,
    famillesResponsableQuery.isLoading,
    assignedQuery.data,
    assignedQuery.isLoading,
    compte,
    open,
    reset,
  ])

  useEffect(() => {
    if (!open || isEditing || !targetPersonId || affectationsQuery.isLoading) return
    if (createPersonneInitialisee.current === targetPersonId) return
    createPersonneInitialisee.current = targetPersonId
    const affectationsActives = (affectationsQuery.data ?? []).filter(
      (affectation) => affectation.actif,
    )
    setValue(
      'roleDepartments',
      {
        chefDepartement: affectationsActives
          .filter((affectation) => isChefAssignment(affectation.fonction))
          .map((affectation) => affectation.idDepartement),
        superviseur: affectationsActives
          .filter((affectation) =>
            (affectation.fonction ?? '').trim().toLowerCase().includes('superviseur'),
          )
          .map((affectation) => affectation.idDepartement),
      },
      { shouldValidate: true },
    )
  }, [affectationsQuery.data, affectationsQuery.isLoading, isEditing, open, setValue, targetPersonId])

  const initialisedDisciplesScope = useRef<string | null>(null)
  useEffect(() => {
    if (!open) {
      initialisedDisciplesScope.current = null
      return
    }
    if (!wantsResponsableDisciples || !targetPersonId || affectationsDisciplesQuery.isLoading || famillesResponsableQuery.isLoading) return
    const cle = `${targetPersonId}:${isEditing ? 'edition' : 'creation'}`
    if (initialisedDisciplesScope.current === cle) return
    initialisedDisciplesScope.current = cle
    const idsAffectations = (affectationsDisciplesQuery.data ?? [])
      .filter((affectation) => affectation.actif)
      .map((affectation) => affectation.idFamilleDisciple)
    const idsResponsable = (famillesResponsableQuery.data ?? []).map(
      (famille) => famille.idFamilleDisciple,
    )
    setValue('famillesDisciples', [...new Set([...idsAffectations, ...idsResponsable])], {
      shouldValidate: true,
    })
  }, [
    affectationsDisciplesQuery.data,
    affectationsDisciplesQuery.isLoading,
    famillesResponsableQuery.data,
    famillesResponsableQuery.isLoading,
    isEditing,
    open,
    setValue,
    targetPersonId,
    wantsResponsableDisciples,
  ])

  const initialisedImpactScope = useRef<string | null>(null)
  useEffect(() => {
    if (!open) {
      initialisedImpactScope.current = null
      return
    }
    if (!wantsChefFamille || !targetPersonId || affectationsImpactQuery.isLoading) return
    const cle = `${targetPersonId}:${isEditing ? 'edition' : 'creation'}`
    if (initialisedImpactScope.current === cle) return
    initialisedImpactScope.current = cle
    setValue('familleImpactId', chefFamilleAffectation?.idFamille ?? '', {
      shouldValidate: true,
    })
  }, [
    affectationsImpactQuery.data,
    affectationsImpactQuery.isLoading,
    chefFamilleAffectation,
    isEditing,
    open,
    setValue,
    targetPersonId,
    wantsChefFamille,
  ])

  const toggleRole = (idRole: string, checked: boolean) => {
    const next = checked ? [...idRoles, idRole] : idRoles.filter((id) => id !== idRole)
    setValue('idRoles', next, { shouldDirty: true, shouldValidate: true })
  }

  const toggleDepartment = (kind: 'chefDepartement' | 'superviseur', departmentId: string) => {
    const selected = kind === 'chefDepartement' ? departementsChef : departementsSuperviseur
    const next = selected.includes(departmentId)
      ? selected.filter((id) => id !== departmentId)
      : [...selected, departmentId]
    setValue(`roleDepartments.${kind}`, next, { shouldDirty: true, shouldValidate: true })
  }

  const toggleFamilleDisciple = (familleDiscipleId: string) => {
    const next = famillesDisciples.includes(familleDiscipleId)
      ? famillesDisciples.filter((id) => id !== familleDiscipleId)
      : [...famillesDisciples, familleDiscipleId]
    setValue('famillesDisciples', next, { shouldDirty: true, shouldValidate: true })
  }

  const rolesActifs = [...roles]
    .filter((role) => role.actif || idRoles.includes(role.idRole))
    .sort((left, right) => left.nom.localeCompare(right.nom, 'fr'))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={isEditing ? 'Modifier le compte' : 'Nouveau compte'}
        description="Attribuez un ou plusieurs rôles : sans rôle, la personne ne peut rien faire dans l’application."
      >
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
          {errorMessage && (
            <Alert variant="error" title="Enregistrement impossible">
              {errorMessage}
            </Alert>
          )}

          {!isEditing && (
            <FormField id="compte-personne" label="Personne rattachée" error={errors.idPersonne?.message}>
              <Select
                id="compte-personne"
                hasError={Boolean(errors.idPersonne)}
                aria-describedby={errors.idPersonne ? errorId('compte-personne') : undefined}
                {...register('idPersonne')}
              >
                <option value="">Choisir une personne</option>
                {personnes.map((personne) => (
                  <option key={personne.idPersonne} value={personne.idPersonne}>
                    {personne.prenom} {personne.nom}
                  </option>
                ))}
              </Select>
            </FormField>
          )}

          <FormField id="compte-email" label="Adresse e-mail" error={errors.email?.message}>
            <Input
              id="compte-email"
              type="email"
              autoComplete="email"
              placeholder="jean@eglise.org"
              hasError={Boolean(errors.email)}
              aria-describedby={errors.email ? errorId('compte-email') : undefined}
              {...register('email')}
            />
          </FormField>

          <FormField id="compte-mot-de-passe" label={isEditing ? 'Nouveau mot de passe' : 'Mot de passe'} error={errors.motDePasse?.message}>
            <Input
              id="compte-mot-de-passe"
              type="password"
              autoComplete="new-password"
              hasError={Boolean(errors.motDePasse)}
              aria-describedby={errors.motDePasse ? errorId('compte-mot-de-passe') : undefined}
              {...register('motDePasse')}
            />
          </FormField>

          {isEditing && (
            <>
              <p className="-mt-2 text-xs text-slate-500">
                Laissez vide pour conserver le mot de passe actuel.
              </p>
              <FormField
                id="compte-confirmation-mot-de-passe"
                label="Confirmer le nouveau mot de passe"
                error={errors.confirmationMotDePasse?.message}
              >
                <Input
                  id="compte-confirmation-mot-de-passe"
                  type="password"
                  autoComplete="new-password"
                  hasError={Boolean(errors.confirmationMotDePasse)}
                  aria-describedby={
                    errors.confirmationMotDePasse
                      ? errorId('compte-confirmation-mot-de-passe')
                      : undefined
                  }
                  {...register('confirmationMotDePasse')}
                />
              </FormField>
            </>
          )}

          <FormField id="compte-statut" label="Statut" error={errors.statut?.message}>
            <Select
              id="compte-statut"
              hasError={Boolean(errors.statut)}
              aria-describedby={errors.statut ? errorId('compte-statut') : undefined}
              {...register('statut')}
            >
              <option value="actif">Actif</option>
              <option value="suspendu">Suspendu</option>
              <option value="desactive">Désactivé</option>
            </Select>
          </FormField>

          {isEditing && (
            <FormField
              id="compte-mfa"
              label="Double authentification"
              error={errors.mfaActive?.message}
            >
              <Select
                id="compte-mfa"
                hasError={Boolean(errors.mfaActive)}
                aria-describedby={errors.mfaActive ? errorId('compte-mfa') : undefined}
                {...register('mfaActive')}
              >
                <option value="false">Désactivée</option>
                <option value="true">Activée</option>
              </Select>
            </FormField>
          )}

          <fieldset className="flex flex-col gap-2">
            <legend id="compte-roles-legend" className="text-sm font-medium text-slate-800">
              Rôles d’accès
            </legend>
            <p className="text-xs text-slate-500">
              Cochez les rôles que ce compte peut utiliser. Le changement prend effet tout de suite.
            </p>
            {rolesError && (
              <Alert variant="error" title="Impossible de charger les rôles">
                {rolesError}
              </Alert>
            )}
            {isEditing && assignedQuery.isLoading && (
              <ChargementCentre label="Chargement des rôles actuels…" compact />
            )}
            {isEditing && assignedQuery.isError && (
              <Alert variant="error" title="Impossible de charger les rôles du compte">
                {assignedQuery.error.message}
              </Alert>
            )}
            {errors.idRoles?.message && (
              <p id={errorId('compte-roles')} role="alert" className="text-sm text-red-600">
                {errors.idRoles.message}
              </p>
            )}
            <div
              className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/80 p-3"
              role="group"
              aria-labelledby="compte-roles-legend"
              aria-describedby={errors.idRoles ? errorId('compte-roles') : undefined}
            >
              {rolesActifs.length === 0 ? (
                <p className="text-sm text-slate-500">Aucun rôle actif dans le catalogue.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {rolesActifs.map((role) => {
                    const checked = idRoles.includes(role.idRole)
                    const bloqueAdmin =
                      Boolean(compte) &&
                      compte?.idCompte === user?.compte.idCompte &&
                      role.code === ROLE_CODES.ADMIN_FONCTIONNEL &&
                      checked
                    return (
                      <li key={role.idRole}>
                        <label className="flex cursor-pointer items-start gap-2 text-sm text-slate-700">
                          <input
                            type="checkbox"
                            className="mt-0.5 size-4 rounded border-slate-300 text-brand-600"
                            checked={checked}
                            disabled={bloqueAdmin}
                            onChange={(event) => toggleRole(role.idRole, event.target.checked)}
                          />
                          <span>
                            <span className="font-medium text-slate-900">{role.nom}</span>
                            <span className="block text-xs text-slate-500">{role.code}</span>
                          </span>
                        </label>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </fieldset>

          {(wantsChefRole || wantsSuperviseurRole) && (
            <section className="flex flex-col gap-3 rounded-lg border border-brand-200 bg-brand-50/40 p-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Départements à gérer</h3>
                <p className="mt-1 text-xs text-slate-600">
                  Sélection obligatoire : ces rôles s’appliquent uniquement aux départements cochés.
                </p>
              </div>

              {departementsQuery.isLoading && <ChargementCentre label="Chargement des départements…" compact />}
              {departementsQuery.isError && (
                <Alert variant="error" title="Départements indisponibles">
                  {departementsQuery.error.message}
                </Alert>
              )}
              {departementsQuery.isSuccess && departementsDisponibles.length === 0 && (
                <p className="text-sm text-slate-600">Aucun département actif n’est disponible.</p>
              )}

              {departementsDisponibles.map((departement) => (
                <label
                  key={`scope-${departement.idDepartement}`}
                  className="flex items-start gap-3 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <span className="min-w-0 flex-1">
                    <span className="font-medium text-slate-900">{departement.nom}</span>
                    <span className="ml-2 text-xs text-slate-500">{departement.code}</span>
                  </span>
                  {wantsChefRole && (
                    <span className="flex items-center gap-1.5 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={departementsChef.includes(departement.idDepartement)}
                        onChange={() => toggleDepartment('chefDepartement', departement.idDepartement)}
                        className="size-4 rounded border-slate-300 text-brand-600"
                        aria-label={`${departement.nom} — Chef de département`}
                      />
                      Chef
                    </span>
                  )}
                  {wantsSuperviseurRole && (
                    <span className="flex items-center gap-1.5 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={departementsSuperviseur.includes(departement.idDepartement)}
                        onChange={() => toggleDepartment('superviseur', departement.idDepartement)}
                        className="size-4 rounded border-slate-300 text-brand-600"
                        aria-label={`${departement.nom} — Superviseur`}
                      />
                      Superviseur
                    </span>
                  )}
                </label>
              ))}
              {errors.roleDepartments?.chefDepartement?.message && (
                <p role="alert" className="text-sm text-red-600">{errors.roleDepartments.chefDepartement.message}</p>
              )}
              {errors.roleDepartments?.superviseur?.message && (
                <p role="alert" className="text-sm text-red-600">{errors.roleDepartments.superviseur.message}</p>
              )}
            </section>
          )}

          {wantsResponsableDisciples && (
            <section className="flex flex-col gap-3 rounded-lg border border-brand-200 bg-brand-50/40 p-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Familles des disciples à gérer</h3>
                <p className="mt-1 text-xs text-slate-600">
                  Sélection obligatoire : cochez les familles des disciples confiées à ce responsable.
                </p>
              </div>

              {!canReadDisciples && (
                <Alert variant="error" title="Droits insuffisants">
                  Vous n’avez pas le droit de consulter les familles des disciples.
                </Alert>
              )}
              {canReadDisciples && famillesDisciplesQuery.isLoading && (
                <ChargementCentre label="Chargement des familles des disciples…" compact />
              )}
              {canReadDisciples && famillesDisciplesQuery.isError && (
                <Alert variant="error" title="Familles des disciples indisponibles">
                  {famillesDisciplesQuery.error.message}
                </Alert>
              )}
              {canReadDisciples &&
                famillesDisciplesQuery.isSuccess &&
                famillesDisciplesDisponibles.length === 0 && (
                  <p className="text-sm text-slate-600">Aucune famille des disciples active.</p>
                )}

              {famillesDisciplesDisponibles.map((famille) => (
                <label
                  key={`famille-disciple-${famille.idFamilleDisciple}`}
                  className="flex items-start gap-3 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={famillesDisciples.includes(famille.idFamilleDisciple)}
                    onChange={() => toggleFamilleDisciple(famille.idFamilleDisciple)}
                    className="mt-0.5 size-4 rounded border-slate-300 text-brand-600"
                    aria-label={`${famille.nom} — Responsable des disciples`}
                  />
                  <span className="font-medium text-slate-900">{famille.nom}</span>
                </label>
              ))}
              {affectationsDisciplesQuery.isLoading && (
                <ChargementCentre label="Chargement des affectations actuelles…" compact />
              )}
              {affectationsDisciplesQuery.isError && (
                <Alert variant="error" title="Affectations indisponibles">
                  {affectationsDisciplesQuery.error.message}
                </Alert>
              )}
              {errors.famillesDisciples?.message && (
                <p role="alert" className="text-sm text-red-600">{errors.famillesDisciples.message}</p>
              )}
            </section>
          )}

          {wantsChefFamille && (
            <section className="flex flex-col gap-3 rounded-lg border border-brand-200 bg-brand-50/40 p-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Famille d’impact à gérer</h3>
                <p className="mt-1 text-xs text-slate-600">
                  Sélection obligatoire : une personne ne peut appartenir qu’à une seule famille
                  d’impact active, avec la fonction de chef.
                </p>
              </div>

              {!canReadFamilles && (
                <Alert variant="error" title="Droits insuffisants">
                  Vous n’avez pas le droit de consulter les familles d’impact.
                </Alert>
              )}
              {canReadFamilles && famillesImpactQuery.isLoading && (
                <ChargementCentre label="Chargement des familles d’impact…" compact />
              )}
              {canReadFamilles && famillesImpactQuery.isError && (
                <Alert variant="error" title="Familles d’impact indisponibles">
                  {famillesImpactQuery.error.message}
                </Alert>
              )}
              {canReadFamilles &&
                famillesImpactQuery.isSuccess &&
                famillesImpactDisponibles.length === 0 && (
                  <p className="text-sm text-slate-600">Aucune famille d’impact active.</p>
                )}

              {famillesImpactDisponibles.map((famille) => (
                <label
                  key={`famille-impact-${famille.idFamille}`}
                  className="flex items-start gap-3 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <input
                    type="radio"
                    name="famille-impact-compte"
                    checked={familleImpactId === famille.idFamille}
                    onChange={() =>
                      setValue('familleImpactId', famille.idFamille, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                    className="mt-0.5 size-4 border-slate-300 text-brand-600"
                    aria-label={`${famille.nom} — Chef de famille d’impact`}
                  />
                  <span className="font-medium text-slate-900">{famille.nom}</span>
                  <span className="text-xs text-slate-500">{famille.code}</span>
                </label>
              ))}
              {errors.familleImpactId?.message && (
                <p role="alert" className="text-sm text-red-600">{errors.familleImpactId.message}</p>
              )}
            </section>
          )}

          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Annuler
            </Button>
            <Button
              type="submit"
              isLoading={isSubmitting}
              disabled={isEditing && (assignedQuery.isLoading || assignedQuery.isError)}
            >
              {isEditing ? 'Enregistrer' : 'Créer le compte'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
