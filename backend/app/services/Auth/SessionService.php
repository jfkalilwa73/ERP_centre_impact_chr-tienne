<?php

namespace App\Services\Auth;

use App\Exceptions\CompteInaccessibleException;
use App\Models\User;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class SessionService
{
    private const ECHECS_AVANT_BLOCAGE = 5;

    private const ECHECS_AVANT_SUSPENSION = 10;

    private const DUREE_BLOCAGE_SECONDES = 60;

    public function __construct(private MfaService $mfa) {}

    public function login(string $email, string $password, ?string $codeTotp = null): User
    {
        [$user, $failure] = DB::transaction(function () use ($email, $password, $codeTotp): array {
            $user = User::query()
                ->where('email', $email)
                ->lockForUpdate()
                ->first();

            if (! $user) {
                return [null, $this->identifiantsInvalides()];
            }

            if (! Hash::check($password, $user->password)) {
                if ($user->statut === 'actif' && ! $user->login_locked_until?->isFuture()) {
                    $this->enregistrerEchec($user);
                }

                return [null, $this->identifiantsInvalides()];
            }

            if ($user->statut === 'actif' && $user->login_locked_until?->isFuture()) {
                return [null, $this->erreurCompteBloque($user)];
            }

            if ($user->statut !== 'actif') {
                return [null, $this->erreurCompteInaccessible($user)];
            }

            if ($this->mfa->exigee($user) && ! $this->mfa->codeValide($user, $codeTotp)) {
                return [null, new CompteInaccessibleException(
                    'MFA_REQUIRED',
                    'Un code de vérification est requis pour ouvrir la session.',
                )];
            }

            $user->forceFill([
                'failed_login_attempts' => 0,
                'login_locked_until' => null,
            ])->save();

            return [$user, null];
        });

        if ($failure instanceof \Throwable) {
            throw $failure;
        }

        if (! $user instanceof User) {
            throw new \LogicException('La connexion ne possède pas de compte utilisateur.');
        }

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
        } elseif ($tentatives === self::ECHECS_AVANT_BLOCAGE) {
            $attributs['login_locked_until'] = now()->addSeconds(self::DUREE_BLOCAGE_SECONDES);
        }

        $user->forceFill($attributs)->save();
    }

    private function identifiantsInvalides(): ValidationException
    {
        return ValidationException::withMessages([
            'email' => ['Identifiants incorrects.'],
        ]);
    }

    private function erreurCompteBloque(User $user): CompteInaccessibleException
    {
        $dateDeDeblocage = $user->login_locked_until;
        $retryAfterSeconds = $dateDeDeblocage
            ? max(1, (int) ceil(now()->diffInSeconds($dateDeDeblocage)))
            : self::DUREE_BLOCAGE_SECONDES;

        return new CompteInaccessibleException(
            'ACCOUNT_LOCKED',
            'Compte temporairement bloqué après cinq échecs. Respectez le délai affiché avant de réessayer.',
            429,
            $retryAfterSeconds,
        );
    }

    private function erreurCompteSuspendu(): CompteInaccessibleException
    {
        return new CompteInaccessibleException(
            'ACCOUNT_SUSPENDED',
            'Votre compte est suspendu après plusieurs échecs. Contactez l’administrateur pour rétablir l’accès.',
        );
    }

    private function erreurCompteInaccessible(User $user): CompteInaccessibleException
    {
        $suspendu = $user->statut === 'suspendu';

        return new CompteInaccessibleException(
            $suspendu ? 'ACCOUNT_SUSPENDED' : 'ACCOUNT_DISABLED',
            $suspendu
                ? 'Votre compte est suspendu. Contactez l’administrateur pour rétablir l’accès.'
                : 'Votre compte est désactivé. Contactez l’administrateur pour rétablir l’accès.',
        );
    }
}
