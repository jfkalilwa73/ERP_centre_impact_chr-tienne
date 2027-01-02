import { z } from 'zod'
import type { PersonneCreate, PersonneUpdate } from '@/types'
import { nomSchema, postnomSchema, telephoneSchema } from '@/lib/validation'

const sexeSchema = z.enum(['M', 'F'])
const statutSchema = z.enum(['actif', 'inactif', 'archive'])

/**
 * Reflète PersonneCreate / PersonneUpdate du contrat : nom et prénom obligatoires,
 * téléphone ≤ 20, statut parmi actif / inactif / archive.
 */
export const personneSchema = z.object({
  nom: nomSchema('Le nom'),
  prenom: nomSchema('Le prénom'),
  postnom: postnomSchema(),
  dateNaissance: z.string(),
  sexe: z.union([z.literal(''), sexeSchema]),
  telephone: telephoneSchema(),
  adresse: z.string().trim(),
  statut: statutSchema,
})

export type PersonneFormValues = z.input<typeof personneSchema>

export const emptyPersonneForm: PersonneFormValues = {
  nom: '',
  prenom: '',
  postnom: '',
  dateNaissance: '',
  sexe: '',
  telephone: '',
  adresse: '',
  statut: 'actif',
}

export const personneEditSchema = personneSchema.extend({ idFamille: z.string() })

export type PersonneEditFormValues = z.input<typeof personneEditSchema>

export const emptyPersonneEditForm: PersonneEditFormValues = {
  ...emptyPersonneForm,
  idFamille: '',
}

function optionalText(value: string): string | undefined {
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

export function toPersonneCreate(values: PersonneFormValues): PersonneCreate {
  return {
    nom: values.nom.trim(),
    prenom: values.prenom.trim(),
    postnom: optionalText(values.postnom),
    dateNaissance: optionalText(values.dateNaissance),
    sexe: values.sexe === '' ? undefined : values.sexe,
    telephone: optionalText(values.telephone),
    adresse: optionalText(values.adresse),
    statut: values.statut,
  }
}

export function toPersonneUpdate(values: PersonneFormValues): PersonneUpdate {
  return toPersonneCreate(values)
}

export const affectationSchema = z.object({
  idDepartement: z.string().trim().min(1, 'Le département est obligatoire.'),
  fonction: z.enum(['Superviseur', 'Chef', 'Adjoint', 'Responsable', 'Membre']),
})

export type AffectationFormValues = z.input<typeof affectationSchema>
