import { z } from 'zod'

/** Reflète le contrat de connexion : e-mail valide et mot de passe renseigné. */
export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "L'adresse e-mail est obligatoire.")
    .pipe(z.email('Saisissez une adresse e-mail valide.')),
  motDePasse: z
    .string()
    .min(1, 'Le mot de passe est obligatoire.'),
})

export type LoginFormValues = z.input<typeof loginSchema>
export type LoginPayload = z.output<typeof loginSchema>
