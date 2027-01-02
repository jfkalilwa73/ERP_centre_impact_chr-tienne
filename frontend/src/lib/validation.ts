import { z } from 'zod'

/**
 * Patterns de validation pour les champs texte libre.
 * Utilisés par les schémas Zod de tous les formulaires pour rejeter les
 * saisies avec caractères spéciaux ou chiffres dans les champs nom/prénom.
 */

/** Lettres (y compris accents), espaces, apostrophes, traits d'union. */
const NOM_PATTERN = /^[a-zA-ZÀ-ÿ'’\-\s]+$/

/** Au moins une lettre requise (pour rejeter les saisies 100% chiffres). */
const AU_MOINS_LETTRE = /[a-zA-ZÀ-ÿ]/

/** Numéro de téléphone : chiffres, espaces, +, -, (), . max 20 chars. */
const TELEPHONE_PATTERN = /^[\d\s+\-().]{6,20}$/

export function nomSchema(label: string, required = true) {
  let schema = z
    .string()
    .trim()
    .max(100, `${label} ne peut pas dépasser 100 caractères.`)

  if (required) {
    schema = schema.min(1, `${label} est obligatoire.`)
  }

  return schema
    .regex(NOM_PATTERN, `${label} ne peut contenir que des lettres, espaces, apostrophes ou traits d'union.`)
    .refine((value) => value === '' || AU_MOINS_LETTRE.test(value), `${label} doit contenir au moins une lettre.`)
}

export function postnomSchema() {
  return nomSchema('Le postnom', false)
}

export function telephoneSchema(required = false) {
  let schema = z.string().trim().max(20, 'Le numéro ne peut pas dépasser 20 caractères.')

  if (required) {
    schema = schema.min(1, 'Le numéro est obligatoire.')
  }

  return schema.refine(
    (value) => value === '' || TELEPHONE_PATTERN.test(value),
    'Le numéro ne peut contenir que des chiffres, espaces, +, -, () ou .',
  )
}

export function codeSchema(label = 'Le code') {
  return z
    .string()
    .trim()
    .min(1, `${label} est obligatoire.`)
    .max(20, `${label} ne peut pas dépasser 20 caractères.`)
    .regex(/^[A-Za-z0-9_\-]+$/, `${label} ne peut contenir que des lettres, chiffres, _ ou -.`)
}
