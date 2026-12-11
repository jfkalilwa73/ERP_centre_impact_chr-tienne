<?php

namespace App\Services\Auth;

use App\Exceptions\CompteInaccessibleException;
use App\Models\User;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class SessionService
{
    private const ECHECS_AVANT_BLOCAGE = 5;

    private const ECHECS_AVANT_SUSPENSION = 10;

    private const DUREE_BLOCAGE_MINUTES = 15;

    public function login(string $email, string $password): User
    {
        $user = User::query()->where('email', $email)->first();

        if (! $user || ! Hash::check($password, $user->password)) {
            if ($user && $user->statut === 'actif') {
                $this->enregistrerEchec($user);
                $user->refresh();
                if ($user->statut === 'suspendu') {
                    $this->refuserCompte($user);
                }
            }

            throw ValidationException::withMessages([
                'email' => ['Identifiants incorrects.'],
            ]);
        }

        if ($user->statut !== 'actif') {
            $this->refuserCompte($user);
        }

        if ($user->login_locked_until?->isFuture()) {
            throw new CompteInaccessibleException(
                'ACCOUNT_LOCKED',
                'Compte temporairement bloqué après plusieurs échecs. Réessayez plus tard.',
                429,
                max(1, (int) ceil(now()->diffInSeconds($user->login_locked_until))),
            );
        }

        $user->forceFill([
            'failed_login_attempts' => 0,
            'login_locked_until' => null,
        ])->save();

        Auth::guard('web')->login($user);
        session()->regenerate();
        session(['auth_version' => (int) $user->auth_version]);

        return $user;
    }

    public function logout(): void
    {
        Auth::guard('web')->logout();
        session()->invalidate();
        session()->regenerateToken();
    }

    private function enregistrerEchec(User $user): void
    {
        $tentatives = (int) $user->failed_login_attempts + 1;
        $attributs = ['failed_login_attempts' => $tentatives];

        if ($tentatives >= self::ECHECS_AVANT_SUSPENSION) {
            $attributs['statut'] = 'suspendu';
            $attributs['date_desactivation'] = now();
            $attributs['login_locked_until'] = null;
            $attributs['auth_version'] = (int) $user->auth_version + 1;
        } elseif ($tentatives >= self::ECHECS_AVANT_BLOCAGE) {
            $attributs['login_locked_until'] = now()->addMinutes(self::DUREE_BLOCAGE_MINUTES);
        }

        $user->forceFill($attributs)->save();
    }

    private function refuserCompte(User $user): never
    {
        $suspendu = $user->statut === 'suspendu';

        throw new CompteInaccessibleException(
            $suspendu ? 'ACCOUNT_SUSPENDED' : 'ACCOUNT_DISABLED',
            $suspendu
                ? 'Votre compte est suspendu. Contactez l’administrateur pour rétablir l’accès.'
                : 'Votre compte est désactivé. Contactez l’administrateur pour rétablir l’accès.',
        );
    }
}
