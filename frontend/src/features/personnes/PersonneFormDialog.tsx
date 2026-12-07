import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent } from '@/components/ui/Dialog'
import { FormField } from '@/components/ui/FormField'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { errorId } from '@/lib/form'
import type { FamilleImpact, Personne } from '@/types'
import { familleLabel } from './familles'
import {
  emptyPersonneEditForm,
  personneEditSchema,
  type PersonneEditFormValues,
} from './schema'

type PersonneFormDialogProps = {
  open: boolean
  personne?: Personne | null
  familles?: FamilleImpact[]
  currentFamilleId?: string
  errorMessage?: string
  isSubmitting: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (values: PersonneEditFormValues) => void
}

function valuesFromPersonne(personne: Personne, currentFamilleId?: string): PersonneEditFormValues {
  return {
    nom: personne.nom,
    prenom: personne.prenom,
    postnom: personne.postnom ?? '',
    dateNaissance: personne.dateNaissance ?? '',
    sexe: personne.sexe ?? '',
    telephone: personne.telephone ?? '',
    adresse: personne.adresse ?? '',
    statut: personne.statut ?? 'actif',
    idFamille: currentFamilleId ?? '',
  }
}

export function PersonneFormDialog({
  open,
  personne,
  familles = [],
  currentFamilleId,
  errorMessage,
  isSubmitting,
  onOpenChange,
  onSubmit,
}: PersonneFormDialogProps) {
  const isEditing = Boolean(personne)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PersonneEditFormValues>({
    resolver: zodResolver(personneEditSchema),
    defaultValues: emptyPersonneEditForm,
  })
  useEffect(() => {
    if (!open) return
    reset(
      personne
        ? valuesFromPersonne(personne, currentFamilleId)
        : emptyPersonneEditForm,
    )
  }, [currentFamilleId, open, personne, reset])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={isEditing ? 'Modifier la personne' : 'Nouvelle personne'}
        description={
          isEditing
            ? 'Les champs ci-dessous sont enregistrés sur la fiche de la personne.'
            : "L'identité physique est distincte du compte de connexion, qui sera créé ensuite."
        }
        className={isEditing ? 'max-h-[90vh] max-w-2xl overflow-y-auto' : undefined}
      >
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
          {errorMessage && (
            <Alert variant="error" title="Enregistrement impossible">
              {errorMessage}
            </Alert>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="personne-nom" label="Nom" error={errors.nom?.message}>
              <Input
                id="personne-nom"
                autoComplete="family-name"
                placeholder="KABILA"
                hasError={Boolean(errors.nom)}
                aria-describedby={errors.nom ? errorId('personne-nom') : undefined}
                {...register('nom')}
              />
            </FormField>
            <FormField id="personne-prenom" label="Prénom" error={errors.prenom?.message}>
              <Input
                id="personne-prenom"
                autoComplete="given-name"
                placeholder="Jean"
                hasError={Boolean(errors.prenom)}
                aria-describedby={errors.prenom ? errorId('personne-prenom') : undefined}
                {...register('prenom')}
              />
            </FormField>
            <FormField id="personne-postnom" label="Postnom" error={errors.postnom?.message}>
              <Input
                id="personne-postnom"
                autoComplete="additional-name"
                placeholder="Mbuyi"
                hasError={Boolean(errors.postnom)}
                aria-describedby={errors.postnom ? errorId('personne-postnom') : undefined}
                {...register('postnom')}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="personne-naissance" label="Date de naissance" error={errors.dateNaissance?.message}>
              <Input
                id="personne-naissance"
                type="date"
                hasError={Boolean(errors.dateNaissance)}
                aria-describedby={errors.dateNaissance ? errorId('personne-naissance') : undefined}
                {...register('dateNaissance')}
              />
            </FormField>
            <FormField id="personne-sexe" label="Sexe" error={errors.sexe?.message}>
              <Select
                id="personne-sexe"
                hasError={Boolean(errors.sexe)}
                aria-describedby={errors.sexe ? errorId('personne-sexe') : undefined}
                {...register('sexe')}
              >
                <option value="">Non renseigné</option>
                <option value="M">Homme</option>
                <option value="F">Femme</option>
              </Select>
            </FormField>
          </div>

          <FormField id="personne-telephone" label="Téléphone" error={errors.telephone?.message}>
            <Input
              id="personne-telephone"
              type="tel"
              autoComplete="tel"
              placeholder="+243810000000"
              hasError={Boolean(errors.telephone)}
              aria-describedby={errors.telephone ? errorId('personne-telephone') : undefined}
              {...register('telephone')}
            />
          </FormField>

          <FormField id="personne-adresse" label="Adresse" error={errors.adresse?.message}>
            <Input
              id="personne-adresse"
              autoComplete="street-address"
              placeholder="Kinshasa"
              hasError={Boolean(errors.adresse)}
              aria-describedby={errors.adresse ? errorId('personne-adresse') : undefined}
              {...register('adresse')}
            />
          </FormField>

          <FormField id="personne-statut" label="Statut" error={errors.statut?.message}>
            <Select
              id="personne-statut"
              hasError={Boolean(errors.statut)}
              aria-describedby={errors.statut ? errorId('personne-statut') : undefined}
              {...register('statut')}
            >
              <option value="actif">Actif</option>
              <option value="inactif">Inactif</option>
              <option value="archive">Archivé</option>
            </Select>
          </FormField>

          <FormField id="personne-famille" label="Famille d'impact">
            <Select id="personne-famille" {...register('idFamille')}>
              <option value="">Non affectée</option>
              {familles.map((famille) => (
                <option key={famille.idFamille} value={famille.idFamille}>
                  {familleLabel(famille)}
                </option>
              ))}
            </Select>
          </FormField>

          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Annuler
            </Button>
            <Button type="submit" isLoading={isSubmitting}>
              {isEditing ? 'Enregistrer' : 'Créer la personne'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
