<?php

namespace App\Services\Acces;

use App\Models\AffecterDepartement;
use App\Models\AppartenirFamille;
use App\Models\User;

class PerimetreAccesService
{
    /** Aligné sur le front (hasWideAccess) + pilotage large. */
    private const ACCES_LARGE = [
        'membres.read',
        'comptes.read',
        'roles.read',
        'roles.manage',
        'audit.read',
        'systeme.manage',
    ];

    public function estAccesLarge(User $user): bool
    {
        return array_intersect($this->codes($user), self::ACCES_LARGE) !== [];
    }

    /** IDs des départements autorisés (vide = aucun, sauf accès large). */
    public function idsDepartementsAutorises(User $user): array
    {
        if ($this->estAccesLarge($user)) {
            return [];
        }

        $personneId = $user->personne?->id_personne;
        if (! $personneId) {
            return [];
        }

        return AffecterDepartement::query()
            ->where('id_personne', $personneId)
            ->where('actif', true)
            ->pluck('id_departement')
            ->unique()
            ->values()
            ->all();
    }

    public function peutVoirFamille(User $user, string $familleId): bool
    {
        if ($this->estAccesLarge($user) || $this->aRolePastoral($user)) {
            return true;
        }

        $personneId = $user->personne?->id_personne;
        if (! $personneId) {
            return false;
        }

        $fonctions = AppartenirFamille::query()
            ->where('id_personne', $personneId)
            ->where('id_famille', $familleId)
            ->where('actif', true)
            ->pluck('fonction');

        foreach ($fonctions as $fonction) {
            if ($this->estFonctionFamilleAutorisee($fonction)) {
                return true;
            }
        }

        return false;
    }

    /** @return list<string>|null null = toutes les familles */
    public function idsFamillesAutorisees(User $user): ?array
    {
        if ($this->estAccesLarge($user) || $this->aRolePastoral($user)) {
            return null;
        }

        $personneId = $user->personne?->id_personne;
        if (! $personneId) {
            return [];
        }

        return AppartenirFamille::query()
            ->where('id_personne', $personneId)
            ->where('actif', true)
            ->get(['id_famille', 'fonction'])
            ->filter(fn ($affectation) => $this->estFonctionFamilleAutorisee($affectation->fonction))
            ->pluck('id_famille')
            ->unique()
            ->values()
            ->all();
    }

    public function peutVoirDepartement(User $user, string $departementId): bool
    {
        if ($this->estAccesLarge($user)) {
            return true;
        }

        $personneId = $user->personne?->id_personne;
        if (! $personneId) {
            return false;
        }

        $affectations = AffecterDepartement::query()
            ->where('id_personne', $personneId)
            ->where('id_departement', $departementId)
            ->where('actif', true)
            ->get(['fonction']);

        foreach ($affectations as $affectation) {
            if ($this->estFonctionDepartementAutorisee($affectation->fonction)) {
                return true;
            }
        }

        return false;
    }

    /** Chef / Adjoint / Superviseur : accès à la fiche individuelle du département affecté. */
    private function estFonctionDepartementAutorisee(?string $fonction): bool
    {
        $valeur = mb_strtolower(trim((string) $fonction));
        if ($valeur === '') {
            return false;
        }
        if ($valeur === 'chef' || str_contains($valeur, 'chef de')) {
            return true;
        }
        if (str_contains($valeur, 'adjoint')) {
            return true;
        }
        if (str_contains($valeur, 'superviseur')) {
            return true;
        }

        return false;
    }

    public function aRolePastoral(User $user): bool
    {
        return $user->rolesMetier()
            ->where('role_metier.actif', true)
            ->whereIn('role_metier.code', ['PASTEUR', 'CONSEIL_PASTORAL'])
            ->exists();
    }

    /** DGE, admin et pastorale : désignent les superviseurs de département. */
    public function aRoleSupervision(User $user): bool
    {
        return $user->rolesMetier()
            ->where('role_metier.actif', true)
            ->whereIn('role_metier.code', ['PASTEUR', 'CONSEIL_PASTORAL', 'ADMIN_FONCTIONNEL', 'MEMBRE_DGE'])
            ->exists();
    }

    private function estFonctionFamilleAutorisee(?string $fonction): bool
    {
        $valeur = mb_strtolower(trim((string) $fonction));

        return $valeur !== '' && (
            str_contains($valeur, 'superviseur')
            || str_contains($valeur, 'responsable')
            || str_contains($valeur, 'adjoint')
            || $valeur === 'chef'
            || str_contains($valeur, 'chef de')
        );
    }

    private function codes(User $user): array
    {
        $user->loadMissing('rolesMetier.permissions');

        return $user->rolesMetier
            ->filter(fn ($role) => (bool) $role->actif)
            ->flatMap(fn ($role) => $role->permissions)
            ->filter(fn ($permission) => (bool) $permission->actif)
            ->pluck('code')
            ->unique()
            ->values()
            ->all();
    }
}
