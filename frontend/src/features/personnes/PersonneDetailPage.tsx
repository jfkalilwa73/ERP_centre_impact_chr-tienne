import { useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle, ArrowLeft, Camera, FileDown, Heart, Pencil, Plus, Trash2 } from 'lucide-react'
import { Alert } from '@/components/ui/Alert'
import { ChargementCentre } from '@/components/ui/Chargement'
import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent } from '@/components/ui/Dialog'
import { FormField } from '@/components/ui/FormField'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { useComptes } from '@/features/comptes/hooks'
import { useDepartements } from '@/features/departements/hooks'
import { useFamille, useFamilles } from '@/features/familles/hooks'
import { cn } from '@/lib/cn'
import { errorId } from '@/lib/form'
import { PERMISSIONS } from '@/lib/permissions'
import { showSuccessFeedback } from '@/lib/successFeedback'
import { useHasPermission } from '@/stores/authStore'
import type { AffectationDepartement, Personne } from '@/types'
import { PersonneFormDialog } from './PersonneFormDialog'
import { initials, personneDisplayName } from './duplicates'
import { activeFamilleId, familleLabel } from './familles'
import { criteresFiche, emptyFicheComplement, memberCode, type FicheComplement, type FicheEvenement } from './fiche'
import {
  useAddNotePastorale,
  useAssignDepartement,
  useAssignFamille,
  useDeleteNotePastorale,
  useDeletePersonne,
  useNotesPastorales,
  usePersonne,
  usePersonneAffectations,
  usePersonneFamilles,
  usePersonnes,
  useUnassignDepartement,
  useUnassignFamille,
  useUpdatePersonne,
  useUploadPersonnePhoto,
} from './hooks'
import { ROLES_DEPARTEMENT, roleDepartement } from '@/features/departements/roles'
import { MembrePanel } from '@/features/sprint1/MembrePanel'
import { FamilleDisciplePersonneCard } from '@/features/familles-disciples/FamilleDiscipleOperations'
import { useEnregistrerLien, useMembre, useRegroupement } from '@/features/sprint1/hooks'
import { TYPE_RELATION_LABELS, type TypeRelation } from '@/features/sprint1/types'
import { formatDate, formatDateLong, STATUT_LABELS, statutBadgeClass } from './labels'
import { PersonneAvatar } from './PersonneAvatar'
import { validateProfilePhoto } from './photos'
import { exportFichePdf } from './printFiche'
import {
  affectationSchema,
  toPersonneUpdate,
  type AffectationFormValues,
  type PersonneEditFormValues,
} from './schema'

const TABS = [
  { id: 'general', label: 'Informations Générales' },
  { id: 'famille', label: 'Liens Familiaux' },
  { id: 'ministeres', label: 'Responsabilités & Ministères' },
  { id: 'historique', label: 'Historique' },
] as const

type TabId = (typeof TABS)[number]['id']

const TYPES_LIEN = ['Conjoint', 'Enfant', 'Parent', 'Frère ou sœur'] as const

function inverseRelation(type: TypeRelation): TypeRelation {
  if (type === 'parent') return 'enfant'
  if (type === 'enfant') return 'parent'
  return type
}

function labelLien(type: TypeRelation) {
  if (type === 'frere_soeur') return 'Frère ou sœur'
  return TYPE_RELATION_LABELS[type]
}

function Card({
  title,
  children,
  action,
  icon,
}: {
  title: string
  children: ReactNode
  action?: ReactNode
  icon?: ReactNode
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          {icon}
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-sm text-slate-900">{value}</p>
    </div>
  )
}

function ProfilePhoto({
  personne,
  canUpdate,
  onImported,
}: {
  personne: Personne
  canUpdate: boolean
  onImported: (file: File) => Promise<void>
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string>()
  const [uploading, setUploading] = useState(false)

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      validateProfilePhoto(file)
      setUploading(true)
      await onImported(file)
      setError(undefined)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible d'importer la photo.")
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="relative size-16">
        <PersonneAvatar
          personne={personne}
          className="size-16 text-lg"
          initialsClassName="bg-slate-900 text-white"
        />
        {canUpdate && (
          <>
            <button
              type="button"
              className="absolute -right-1 -bottom-1 flex size-7 items-center justify-center rounded-full bg-brand-600 text-white shadow-sm hover:bg-brand-700"
              aria-label="Importer une photo de profil"
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
            >
              <Camera className="size-3.5" aria-hidden="true" />
            </button>
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              aria-label="Fichier photo de profil"
              className="sr-only"
              disabled={uploading}
              onChange={onFile}
            />
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="max-w-40 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}

function FicheImpression({
  personne,
  photoSrc,
  email,
  sexeLabel,
  famille,
  complement,
  personnes,
  affectationsActives,
  nomDepartement,
}: {
  personne: Personne
  photoSrc?: string
  email?: string
  sexeLabel: string
  famille?: string
  complement: FicheComplement
  personnes: Personne[]
  affectationsActives: AffectationDepartement[]
  nomDepartement: (id: string) => string
}) {
  return (
    <article id="fiche-impression" className="hidden print:block" aria-hidden="true">
      <header className="mb-6 border-b border-slate-200 pb-4">
        <img
          src="/logo-icc.png"
          alt="Impact Centre Chrétien"
          className="mb-4 h-10 w-auto"
        />
        <div className="flex items-center gap-4">
          {photoSrc ? (
            <img src={photoSrc} alt="" className="size-20 rounded-full object-cover" />
          ) : (
            <span className="flex size-20 items-center justify-center rounded-full bg-slate-900 text-xl font-semibold text-white">
              {initials(personne)}
            </span>
          )}
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">
              {personneDisplayName(personne)}
            </h1>
          </div>
        </div>
      </header>

      <section className="mb-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Coordonnées</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Téléphone" value={personne.telephone ?? '—'} />
          <Field label="Email" value={email ?? '—'} />
          <Field label="Adresse Principale" value={personne.adresse ?? '—'} />
        </div>
      </section>

      <section className="mb-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Détails Civils & Ecclésiastiques</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Date de Naissance"
            value={personne.dateNaissance ? formatDateLong(personne.dateNaissance) : '—'}
          />
          <Field label="Date d'Intégration" value={formatDateLong(personne.dateCreation)} />
          <Field label="Sexe" value={sexeLabel} />
          <Field label="Famille d'impact" value={famille ?? '—'} />
        </div>
      </section>

      <section className="mb-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Liens Familiaux</h2>
        {complement.liens.length === 0 ? (
          <p className="text-sm text-slate-500">Aucun lien familial renseigné.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {complement.liens.map((lien) => {
              const proche = personnes.find((item) => item.idPersonne === lien.idPersonne)
              return (
                <li key={lien.idPersonne} className="text-sm text-slate-900">
                  {proche ? `${proche.prenom} ${proche.nom}` : 'Personne liée'} — {lien.lien}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Responsabilités & Ministères</h2>
        {affectationsActives.length === 0 ? (
          <p className="text-sm text-slate-500">Aucune affectation départementale.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {affectationsActives.map((affectation) => (
              <li key={`${affectation.idDepartement}-${affectation.dateDebut}`} className="text-sm text-slate-900">
                {nomDepartement(affectation.idDepartement)}
                {affectation.fonction ? ` — ${affectation.fonction}` : ''}
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  )
}

export function PersonneDetailPage() {
  const { personneId } = useParams<{ personneId: string }>()
  const navigate = useNavigate()
  const [tab, setTab] = useState<TabId>('general')
  const [assignOpen, setAssignOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [editError, setEditError] = useState<string>()
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [lienSearch, setLienSearch] = useState('')
  const [lienErreur, setLienErreur] = useState<string | null>(null)

  const canUpdate = useHasPermission(PERMISSIONS.MEMBRES_UPDATE)
  const canManageRoles = useHasPermission(PERMISSIONS.ROLES_MANAGE)
  const canAssignDepartement = canUpdate || canManageRoles
  const canDeletePersonne = useHasPermission(PERMISSIONS.MEMBRES_DELETE)
  const canDelete = canDeletePersonne || canManageRoles
  const canReadDepartementsBase = useHasPermission(PERMISSIONS.DEPARTEMENTS_READ)
  const canReadDepartements = canReadDepartementsBase || canManageRoles
  const canReadFamilles = useHasPermission(PERMISSIONS.FAMILLES_READ)
  const canReadDisciples = useHasPermission(PERMISSIONS.DISCIPLES_READ)
  const canReadComptes = useHasPermission(PERMISSIONS.COMPTES_READ)

  const personneQuery = usePersonne(personneId)
  const membreQuery = useMembre(personneId)
  const regroupementQuery = useRegroupement(personneId)
  const enregistrerLien = useEnregistrerLien(personneId ?? '')
  const catalogQuery = usePersonnes({ page: 1, limit: 100, q: lienSearch.trim() || undefined })
  const affectationsQuery = usePersonneAffectations(personneId)
  const famillesAffectationsQuery = usePersonneFamilles(personneId)
  const departementsQuery = useDepartements({ page: 1, limit: 100 }, canReadDepartements)
  const famillesQuery = useFamilles({ page: 1, limit: 100 }, canReadFamilles)
  const comptesQuery = useComptes({ page: 1, limit: 100 }, canReadComptes)

  const assignMutation = useAssignDepartement(personneId ?? '')
  const unassignMutation = useUnassignDepartement(personneId ?? '')
  const assignFamilleMutation = useAssignFamille(personneId ?? '')
  const unassignFamilleMutation = useUnassignFamille(personneId ?? '')
  const updateMutation = useUpdatePersonne()
  const uploadPhotoMutation = useUploadPersonnePhoto(personneId ?? '')
  const deleteMutation = useDeletePersonne()

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AffectationFormValues>({
    resolver: zodResolver(affectationSchema),
    defaultValues: { idDepartement: '', fonction: 'Membre' },
  })

  const personne = personneQuery.data
  const affectations = affectationsQuery.data ?? []
  const affectationsActives = affectations.filter((affectation) => affectation.actif)
  const departements = departementsQuery.data?.data ?? []
  const famillesImpact = famillesQuery.data?.data ?? []
  const currentFamilleId = activeFamilleId(famillesAffectationsQuery.data)
  const familleQuery = useFamille(currentFamilleId, !famillesImpact.some((item) => item.idFamille === currentFamilleId))
  const famille = famillesImpact.find((item) => item.idFamille === currentFamilleId) ?? familleQuery.data
  const personnes = catalogQuery.data?.data ?? []
  const departementNames = new Map(
    departements.map((departement) => [
      departement.idDepartement,
      `${departement.nom} (${departement.code})`,
    ]),
  )
  const nomDepartement = (id: string) =>
    departementNames.get(id) ?? (canReadDepartements ? 'Département' : id.slice(0, 8))
  const email = useMemo(() => {
    if (!canReadComptes || !personne) return undefined
    return comptesQuery.data?.data.find((compte) => compte.idPersonne === personne.idPersonne)?.email
  }, [canReadComptes, comptesQuery.data?.data, personne])

  const displayedPhoto = personne?.photoUrl
  const liens = useMemo(() => {
    if (!personne) return []
    return (regroupementQuery.data?.relations ?? [])
      .filter((relation) => relation.actif)
      .flatMap((relation) => {
        const isFirst = relation.idPersonne1 === personne.idPersonne
        const isSecond = relation.idPersonne2 === personne.idPersonne
        if (!isFirst && !isSecond) return []
        const relationType = isFirst ? relation.typeRelation : inverseRelation(relation.typeRelation)
        const label = labelLien(relationType)
        if (!TYPES_LIEN.includes(label as (typeof TYPES_LIEN)[number])) return []
        return [{
          idPersonne: isFirst ? relation.idPersonne2 : relation.idPersonne1,
          lien: label,
          dateAjout: relation.dateDebut ?? '',
        }]
      })
  }, [personne, regroupementQuery.data?.relations])
  const complement = useMemo(() => ({ ...emptyFicheComplement, liens }), [liens])
  const qualite = personne ? criteresFiche({ personne, idFamille: currentFamilleId }) : null

  const historique = useMemo(() => {
    if (!personne) return []
    const events: FicheEvenement[] = [
      {
        id: 'creation',
        date: personne.dateCreation,
        categorie: 'creation',
        libelle: 'Création de la fiche',
      },
      ...liens.map((lien) => {
        const proche = personnes.find((item) => item.idPersonne === lien.idPersonne)
        return {
          id: `lien-${lien.idPersonne}`,
          date: lien.dateAjout,
          categorie: 'lien' as const,
          libelle: `Lien familial enregistré : ${proche ? personneDisplayName(proche) : 'personne liée'} (${lien.lien})`,
        }
      }),
      ...affectations.flatMap((affectation) => {
        const added: FicheEvenement = {
          id: `resp-${affectation.idDepartement}-${affectation.dateDebut}`,
          date: affectation.dateDebut,
          categorie: 'responsabilite',
          libelle: `Responsabilité ajoutée : ${nomDepartement(affectation.idDepartement)}${
            affectation.fonction ? ` — ${affectation.fonction}` : ''
          }`,
        }
        if (!affectation.dateFin) return [added]
        const removed: FicheEvenement = {
          id: `resp-fin-${affectation.idDepartement}-${affectation.dateFin}`,
          date: affectation.dateFin,
          categorie: 'responsabilite',
          libelle: `Responsabilité retirée : ${nomDepartement(affectation.idDepartement)}`,
        }
        return [added, removed]
      }),
    ]
    return events.sort((left, right) => right.date.localeCompare(left.date))
  }, [personne, liens, affectations, personnes, nomDepartement])

  const onAssign = handleSubmit((values) => {
    assignMutation.mutate(
      {
        idDepartement: values.idDepartement,
        fonction: values.fonction.trim() || undefined,
      },
      {
        onSuccess: () => {
          setAssignOpen(false)
          reset({ idDepartement: '', fonction: 'Membre' })
        },
      },
    )
  })

  const onEdit = async (values: PersonneEditFormValues) => {
    if (!personne) return
    setEditError(undefined)
    let ficheEnregistree = false
    try {
      await updateMutation.mutateAsync({
        personneId: personne.idPersonne,
        payload: toPersonneUpdate(values),
      })
      ficheEnregistree = true
      const nextFamilyId = values.idFamille || undefined
      if (currentFamilleId !== nextFamilyId) {
        if (currentFamilleId) await unassignFamilleMutation.mutateAsync(currentFamilleId)
        if (nextFamilyId) {
          await assignFamilleMutation.mutateAsync({ idFamille: nextFamilyId, fonction: 'Membre' })
        }
      }
      setEditOpen(false)
      showSuccessFeedback('La fiche de la personne a bien été mise à jour.')
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Erreur inconnue.'
      setEditError(
        ficheEnregistree
          ? `La fiche est enregistrée, mais le changement de famille a échoué. Vérifie l’affectation avant de réessayer. ${detail}`
          : `Les modifications de la fiche n’ont pas été enregistrées. ${detail}`,
      )
    }
  }

  const onPhotoImported = async (file: File) => {
    if (!personne) return
    await uploadPhotoMutation.mutateAsync(file)
    showSuccessFeedback('La photo de profil a bien été mise à jour.')
  }

  const onChangeLien = async (idProche: string, typeLien: string) => {
    if (!personne) return
    try {
      await enregistrerLien.mutateAsync({ personne, autreId: idProche, lien: typeLien })
      setLienErreur(null)
    } catch (error) {
      setLienErreur(error instanceof Error ? error.message : 'Impossible d’enregistrer ce lien.')
    }
  }

  const openEdit = () => {
    setEditError(undefined)
    updateMutation.reset()
    assignFamilleMutation.reset()
    unassignFamilleMutation.reset()
    setEditOpen(true)
  }

  if (personneQuery.isLoading) {
    return <ChargementCentre label="Chargement de la fiche…" page />
  }

  if (personneQuery.isError || !personne || !qualite) {
    return (
      <div className="flex flex-col gap-4">
        <Alert variant="error" title="Fiche introuvable">
          {personneQuery.error?.message ?? 'Cette personne n’existe pas.'}
        </Alert>
        <Link to="/personnes" className="text-sm font-medium text-brand-600 hover:text-brand-700">
          Retour aux personnes
        </Link>
      </div>
    )
  }

  const statut = personne.statut ?? 'actif'
  const sexeLabel = personne.sexe === 'M' ? 'Homme' : personne.sexe === 'F' ? 'Femme' : '—'
  const prochesCatalog = personnes.filter((item) => item.idPersonne !== personne.idPersonne)
  const prochesFiltres = prochesCatalog

  return (
    <div className="flex flex-col gap-4">
      <div className="print:hidden">
        <Link
          to="/personnes"
          aria-label="Retour aux personnes"
          className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Personnes
        </Link>

        <section className="mt-4 border-t-2 border-gerbe-or bg-white px-5 py-5 shadow-[0_8px_24px_rgba(15,23,42,0.06)]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-center gap-4">
              <ProfilePhoto personne={personne} canUpdate={canUpdate} onImported={onPhotoImported} />
              <div>
                <h1 className="text-2xl font-semibold text-slate-900">
                  {personneDisplayName(personne)}
                </h1>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
                  <span>ID: {membreQuery.data?.numeroMembre ?? memberCode(personne)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Membre depuis {formatDateLong(membreQuery.data?.dateIntegration ?? personne.dateCreation)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={statutBadgeClass(statut)}>{STATUT_LABELS[statut]}</span>
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {canUpdate && (
                  <Button variant="secondary" onClick={openEdit}>
                  <Pencil className="size-4" aria-hidden="true" />
                  Modifier
                </Button>
              )}
              {canDelete && (
                <Button
                  variant="danger"
                  onClick={() => {
                    deleteMutation.reset()
                    setDeleteOpen(true)
                  }}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  Supprimer
                </Button>
              )}
              <Button
                onClick={() =>
                  exportFichePdf({
                    personne,
                    photoSrc: displayedPhoto,
                    email,
                    sexeLabel,
                    famille: famille ? familleLabel(famille) : undefined,
                    complement,
                    personnes,
                    affectationsActives,
                    nomDepartement,
                    formatDateLong,
                  })
                }
              >
                <FileDown className="size-4" aria-hidden="true" />
                Exporter PDF
              </Button>
            </div>
          </div>
        </section>

        <div
          role="tablist"
          aria-label="Sections de la fiche"
          className="mt-4 flex flex-wrap gap-6 border-b border-slate-200 px-1"
        >
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              id={`fiche-tab-${item.id}`}
              className={cn(
                '-mb-px border-b-2 pb-3 text-sm font-medium',
                tab === item.id
                  ? 'border-gerbe-or text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-800',
              )}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'general' && (
          <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(18rem,1fr)]">
            <div className="flex flex-col gap-4">
              {canReadDisciples && <FamilleDisciplePersonneCard personneId={personne.idPersonne} personne={personne} />}
              <MembrePanel personneId={personne.idPersonne} canUpdate={canUpdate} />
              <Card title="Coordonnées">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Téléphone" value={personne.telephone ?? '—'} />
                  <Field label="Email" value={email ?? '—'} />
                  <div className="sm:col-span-2">
                    <Field label="Adresse Principale" value={personne.adresse ?? '—'} />
                  </div>
                </div>
              </Card>

              <Card title="Informations de la personne">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    label="Date de Naissance"
                    value={personne.dateNaissance ? formatDateLong(personne.dateNaissance) : '—'}
                  />
                  <Field label="Date d'Intégration" value={formatDateLong(personne.dateCreation)} />
                  <Field label="Sexe" value={sexeLabel} />
                  <Field label="Famille d'impact" value={famille ? familleLabel(famille) : '—'} />
                </div>
              </Card>

              <Card title="Liens Familiaux (Aperçu)">
                {liens.length === 0 ? (
                  <p className="text-sm text-slate-500">Aucun lien familial renseigné.</p>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {liens.slice(0, 2).map((lien) => {
                      const proche = personnes.find((item) => item.idPersonne === lien.idPersonne)
                      return (
                        <li key={lien.idPersonne} className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <Heart className="size-4 text-slate-400" aria-hidden="true" />
                            <div>
                              <p className="text-sm font-medium text-slate-900">
                                {proche ? personneDisplayName(proche) : 'Personne liée'}
                              </p>
                              <p className="text-xs text-slate-500">{lien.lien}</p>
                            </div>
                          </div>
                          <Link
                            to={`/personnes/${lien.idPersonne}`}
                            className="text-sm font-medium text-slate-600 hover:text-brand-700"
                          >
                            Voir fiche
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </Card>
            </div>

            <div className="flex flex-col gap-4">
              <Card title="Qualité de la fiche">
                <p className="text-3xl font-semibold text-slate-900">
                  {qualite.completude}%{' '}
                  <span className="text-sm font-normal text-slate-500">complétude</span>
                </p>
                <div
                  className="mt-3 h-1.5 bg-slate-100"
                  role="progressbar"
                  aria-label="Complétude de la fiche"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={qualite.completude}
                >
                  <div
                    className="h-full bg-gerbe-or transition-[width] duration-500"
                    style={{ width: `${qualite.completude}%` }}
                  />
                </div>
                {qualite.manquants.length > 0 && (
                  <div className="mt-4">
                    <p className="text-sm text-slate-500">Données manquantes :</p>
                    <ul className="mt-2 flex flex-col gap-1.5">
                      {qualite.manquants.map((item) => (
                        <li key={item.id} className="flex items-start gap-2 text-sm text-red-600">
                          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                          {item.label}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {canUpdate && (
                  <Button
                    variant="secondary"
                    className="mt-4 w-full"
                    onClick={openEdit}
                  >
                    Modifier les informations
                  </Button>
                )}
              </Card>

              <NotesPastoralesCard personneId={personne.idPersonne} />
            </div>
          </div>
        )}

        {tab === 'famille' && (
          <div className="mt-4 flex flex-col gap-4">
            {lienErreur && (
              <Alert variant="error" title="Lien non enregistré">
                {lienErreur}
              </Alert>
            )}
            {regroupementQuery.isError && (
              <Alert variant="error" title="Impossible de charger les liens familiaux">
                {regroupementQuery.error.message}
              </Alert>
            )}
            {regroupementQuery.isLoading && <ChargementCentre label="Chargement des liens familiaux…" />}
            {regroupementQuery.data && (
              <Card title={regroupementQuery.data.nomFamille}>
                {regroupementQuery.data.relations.filter((relation) => relation.actif).length === 0 ? (
                  <p className="text-sm text-slate-500">Aucune relation enregistrée.</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {regroupementQuery.data.relations.filter((relation) => relation.actif).map((relation) => (
                      <li key={relation.idRelation} className="text-sm text-slate-700">
                        {personnes.find((item) => item.idPersonne === relation.idPersonne1)
                          ? personneDisplayName(personnes.find((item) => item.idPersonne === relation.idPersonne1)!)
                          : [relation.prenom1, relation.nom1].filter(Boolean).join(' ')}
                        {' · '}{TYPE_RELATION_LABELS[relation.typeRelation]}{' · '}
                        {personnes.find((item) => item.idPersonne === relation.idPersonne2)
                          ? personneDisplayName(personnes.find((item) => item.idPersonne === relation.idPersonne2)!)
                          : [relation.prenom2, relation.nom2].filter(Boolean).join(' ')}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )}
            <Card title="Personnes existantes">
              <p className="mb-4 text-sm text-slate-500">
                Choisissez un lien dans la liste pour rattacher une personne déjà enregistrée.
              </p>
              <Input
                value={lienSearch}
                onChange={(event) => setLienSearch(event.target.value)}
                placeholder="Rechercher une personne…"
                aria-label="Rechercher une personne à lier"
                className="mb-4 max-w-sm"
              />
              <div className="overflow-x-auto border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3 font-medium">Identité</th>
                      <th className="px-4 py-3 font-medium">Statut</th>
                      <th className="px-4 py-3 font-medium">Lien familial</th>
                    </tr>
                  </thead>
                  <tbody>
                    {prochesFiltres.map((proche) => {
                      const lienActuel = liens.find((lien) => lien.idPersonne === proche.idPersonne)
                      return (
                        <tr key={proche.idPersonne} className="border-b border-slate-100 last:border-0">
                          <td className="px-4 py-3">
                            <Link
                              to={`/personnes/${proche.idPersonne}`}
                              className="font-medium text-slate-900 hover:text-brand-700"
                            >
                              {personneDisplayName(proche)}
                            </Link>
                          </td>
                          <td className="px-4 py-3">
                            <span className={statutBadgeClass(proche.statut)}>{STATUT_LABELS[proche.statut ?? 'actif']}</span>
                          </td>
                          <td className="px-4 py-3">
                            {canUpdate ? (
                              <Select
                                aria-label={`Lien familial avec ${personneDisplayName(proche)}`}
                                value={lienActuel?.lien ?? ''}
                                onChange={(event) => onChangeLien(proche.idPersonne, event.target.value)}
                                disabled={enregistrerLien.isPending}
                              >
                                <option value="">Aucun</option>
                                {TYPES_LIEN.map((type) => (
                                  <option key={type} value={type}>
                                    {type}
                                  </option>
                                ))}
                              </Select>
                            ) : (
                              <span className="text-slate-600">{lienActuel?.lien ?? '—'}</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}

        {tab === 'ministeres' && (
          <div className="mt-4 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900">Responsabilités & Ministères</h2>
              {canAssignDepartement && (
                <Button
                  size="sm"
                  onClick={() => {
                    assignMutation.reset()
                    setAssignOpen(true)
                  }}
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Affecter
                </Button>
              )}
            </div>

            {affectationsQuery.isError && (
              <Alert variant="error" title="Impossible de charger les affectations">
                {affectationsQuery.error.message}
              </Alert>
            )}

            {affectationsQuery.isSuccess && affectationsActives.length === 0 && (
              <p className="border border-dashed border-slate-300 bg-white px-6 py-8 text-center text-sm text-slate-500">
                Aucune affectation départementale.
              </p>
            )}

            {affectationsActives.length > 0 && (
              <div className="overflow-x-auto border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3 font-medium">Département</th>
                      <th className="px-4 py-3 font-medium">Rôle</th>
                      <th className="px-4 py-3 font-medium">Depuis</th>
                      {canUpdate && <th className="px-4 py-3 text-right font-medium">Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {affectationsActives.map((affectation) => (
                      <tr
                        key={`${affectation.idDepartement}-${affectation.dateDebut}`}
                        className="border-b border-slate-100 last:border-0"
                      >
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {nomDepartement(affectation.idDepartement)}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{roleDepartement(affectation.fonction)}</td>
                        <td className="px-4 py-3 text-slate-600">{formatDate(affectation.dateDebut)}</td>
                        {canUpdate && (
                          <td className="px-4 py-3 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-red-600 hover:bg-red-50 hover:text-red-700"
                              isLoading={
                                unassignMutation.isPending &&
                                unassignMutation.variables === affectation.idDepartement
                              }
                              onClick={() => unassignMutation.mutate(affectation.idDepartement)}
                            >
                              Retirer
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {unassignMutation.isError && (
              <Alert variant="error" title="Retrait impossible">
                {unassignMutation.error.message}
              </Alert>
            )}
          </div>
        )}

        {tab === 'historique' && (
          <Card title="Historique">
            {historique.length === 0 ? (
              <p className="text-sm text-slate-500">Aucun événement enregistré.</p>
            ) : (
              <ol className="flex flex-col gap-3">
                {historique.map((event) => (
                  <li key={event.id} className="border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                    <p className="text-sm font-medium text-slate-900">{event.libelle}</p>
                    <p className="mt-1 text-xs text-slate-500">{formatDateLong(event.date)}</p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        )}
      </div>

      <FicheImpression
        personne={personne}
        photoSrc={displayedPhoto}
        email={email}
        sexeLabel={sexeLabel}
        famille={famille ? familleLabel(famille) : undefined}
        complement={complement}
        personnes={personnes}
        affectationsActives={affectationsActives}
        nomDepartement={nomDepartement}
      />

      <Dialog
        open={deleteOpen}
        onOpenChange={(open) => {
          setDeleteOpen(open)
          if (!open) deleteMutation.reset()
        }}
      >
        <DialogContent
          title="Supprimer cette personne ?"
          description="Une personne active ne peut pas être supprimée."
        >
          {deleteMutation.isError && (
            <Alert variant="error" title="Suppression impossible">
              {deleteMutation.error.message}
            </Alert>
          )}
          <p className="text-sm text-slate-600">
            {personneDisplayName(personne)} est au statut {STATUT_LABELS[statut]}.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              Annuler
            </Button>
            <Button
              variant="danger"
              isLoading={deleteMutation.isPending}
              onClick={() => {
                deleteMutation.mutate(personne.idPersonne, {
                  onSuccess: () => navigate('/personnes'),
                })
              }}
            >
              Supprimer
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <PersonneFormDialog
        open={editOpen}
        personne={personne}
        familles={
          famille && !famillesImpact.some((item) => item.idFamille === famille.idFamille)
            ? [...famillesImpact, famille]
            : famillesImpact
        }
        currentFamilleId={currentFamilleId}
        errorMessage={editError ?? updateMutation.error?.message}
        isSubmitting={updateMutation.isPending || assignFamilleMutation.isPending || unassignFamilleMutation.isPending}
        onOpenChange={setEditOpen}
        onSubmit={onEdit}
      />

      <Dialog
        open={assignOpen}
        onOpenChange={(open) => {
          setAssignOpen(open)
          if (!open) assignMutation.reset()
        }}
      >
        <DialogContent
          title="Affecter à un département"
          description="Une personne peut être affectée à plusieurs départements. Le retrait d'une responsabilité est disponible dans le tableau."
        >
          <form onSubmit={onAssign} noValidate className="flex flex-col gap-4">
            {assignMutation.isError && (
              <Alert variant="error" title="Affectation impossible">
                {assignMutation.error.message}
              </Alert>
            )}
            <FormField id="affectation-departement" label="Département" error={errors.idDepartement?.message}>
              <Select
                id="affectation-departement"
                hasError={Boolean(errors.idDepartement)}
                aria-describedby={errors.idDepartement ? errorId('affectation-departement') : undefined}
                {...register('idDepartement')}
              >
                <option value="">Choisir un département</option>
                {departements.map((departement) => (
                  <option key={departement.idDepartement} value={departement.idDepartement}>
                    {departement.nom} ({departement.code})
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField id="affectation-fonction" label="Rôle" error={errors.fonction?.message}>
              <Select
                id="affectation-fonction"
                hasError={Boolean(errors.fonction)}
                aria-describedby={errors.fonction ? errorId('affectation-fonction') : undefined}
                {...register('fonction')}
              >
                {ROLES_DEPARTEMENT.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </Select>
            </FormField>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setAssignOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" isLoading={assignMutation.isPending}>
                Enregistrer l'affectation
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

    </div>
  )
}

function NotesPastoralesCard({ personneId }: { personneId: string }) {
  const canNotes = useHasPermission(PERMISSIONS.PASTORALE_NOTES)
  const [contenu, setContenu] = useState('')
  const notesQuery = useNotesPastorales(personneId, canNotes)
  const addMutation = useAddNotePastorale(personneId)
  const deleteMutation = useDeleteNotePastorale(personneId)
  const notes = notesQuery.data ?? []

  const onSubmit = async () => {
    const texte = contenu.trim()
    if (!texte) return
    try {
      await addMutation.mutateAsync(texte)
      setContenu('')
    } catch {
      // L'erreur est affichée via addMutation.error.
    }
  }

  return (
    <Card
      title="Notes Pastorales"
      icon={<AlertTriangle className="size-4 text-amber-500" aria-hidden="true" />}
    >
      {!canNotes ? (
        <p className="text-sm text-slate-600">
          Notes pastorales confidentielles — accès réservé aux pasteurs et au conseil pastoral.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {notesQuery.isLoading && (
            <p className="text-sm text-slate-500">Chargement des notes…</p>
          )}
          {notesQuery.isError && (
            <Alert variant="error" title="Impossible de charger les notes">
              {notesQuery.error.message}
            </Alert>
          )}
          {notesQuery.isSuccess && notes.length === 0 && (
            <p className="text-sm text-slate-500">Aucune note pastorale pour le moment.</p>
          )}
          {notes.length > 0 && (
            <ul className="flex flex-col gap-3">
              {notes.map((note) => (
                <li
                  key={note.id}
                  className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs text-slate-500">
                      {note.dateCreation ? formatDate(note.dateCreation) : ''}
                      {note.auteurNom ? ` · ${note.auteurNom}` : ''}
                    </p>
                    <button
                      type="button"
                      aria-label="Supprimer cette note"
                      className="shrink-0 text-slate-400 hover:text-red-600"
                      disabled={deleteMutation.isPending}
                      onClick={() => deleteMutation.mutate(note.id)}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <p className="mt-1.5 text-sm whitespace-pre-wrap text-slate-800">{note.contenu}</p>
                </li>
              ))}
            </ul>
          )}
          {deleteMutation.isError && (
            <Alert variant="error" title="Suppression impossible">
              {deleteMutation.error.message}
            </Alert>
          )}
          <div className="flex flex-col gap-2">
            <textarea
              value={contenu}
              onChange={(event) => setContenu(event.target.value)}
              rows={3}
              maxLength={5000}
              placeholder="Ajouter une note pastorale…"
              aria-label="Contenu de la note pastorale"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
            {addMutation.isError && (
              <p role="alert" className="text-xs text-red-600">
                {addMutation.error.message}
              </p>
            )}
            <Button
              size="sm"
              className="self-end"
              isLoading={addMutation.isPending}
              disabled={!contenu.trim()}
              onClick={() => void onSubmit()}
            >
              Ajouter la note
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}
