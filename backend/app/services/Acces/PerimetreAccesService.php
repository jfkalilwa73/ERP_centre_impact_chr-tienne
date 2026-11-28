<?php

namespace App\Services\Acces;

use App\Models\AffecterDepartement;
use App\Models\User;

class PerimetreAccesService
{
    /** Aligné sur le front (hasWideAccess) + pilotage large. */
    private const ACCES_LARGE = [
        'membres.read',
        'familles.read',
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

    public function peutVoirDepartement(User $user, string $departementId): bool
    {
        if ($this->estAccesLarge($user)) {
            return true;
        }

        return in_array($departementId, $this->idsDepartementsAutorises($user), true);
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