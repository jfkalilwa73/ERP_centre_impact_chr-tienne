<?php

namespace App\Services\Acces;

use App\Models\AffecterRoleMetier;
use App\Models\RoleMetier;
use App\Models\User;

class AffectationRoleService
{
    public function attribuer(User $user, array $donnees, ?User $acteur = null): AffecterRoleMetier
    {
        if ($acteur && (int) $acteur->id === (int) $user->id) {
            abort(403, 'Vous ne pouvez pas modifier les rôles de votre propre compte.');
        }

        $role = RoleMetier::query()->find($donnees['id_role']);

        if (! $role) {
            abort(404, 'Rôle introuvable.');
        }

        $dejaActif = AffecterRoleMetier::query()
            ->where('user_id', $user->id)
            ->where('id_role', $role->id_role)
            ->where('actif', true)
            ->exists();

        if ($dejaActif) {
            abort(409, 'Ce rôle est déjà attribué à ce compte.');
        }

        return AffecterRoleMetier::create([
            'user_id' => $user->id,
            'id_role' => $role->id_role,
            'date_debut' => $donnees['date_debut'] ?? now(),
            'date_fin' => $donnees['date_fin'] ?? null,
            'actif' => true,
        ]);
    }
    public function lister(string $compteId)
    {
        $compte = User::query()->find($compteId);

        if ($compte === null) {
            abort(404, 'Compte introuvable.');
        }

        return AffecterRoleMetier::query()
            ->where('user_id', $compte->id)
            ->orderByDesc('date_debut')
            ->get();
    }

    public function retirer(string $compteId, string $roleId, ?int $acteurId = null): void
    {
        if ($acteurId !== null && (int) $compteId === $acteurId) {
            abort(403, 'Vous ne pouvez pas modifier les rôles de votre propre compte.');
        }

        $affectation = AffecterRoleMetier::query()->where('user_id', $compteId)->where('id_role', $roleId)->where('actif', true)->first();
        if ($affectation === null) abort(404, 'Affectation de rôle introuvable.');
        AffecterRoleMetier::query()
            ->where('user_id', $compteId)
            ->where('id_role', $roleId)
            ->where('date_debut', $affectation->date_debut)
            ->update(['actif' => false, 'date_fin' => now()]);
    }
}
