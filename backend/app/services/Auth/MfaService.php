<?php

namespace App\Services\Auth;

use App\Models\User;
use Illuminate\Support\Facades\Crypt;

class MfaService
{
    public function __construct(private TotpService $totp) {}

    public function exigee(User $user): bool
    {
        return (bool) $user->mfa_active && is_string($user->mfa_secret) && $user->mfa_secret !== '';
    }

    public function codeValide(User $user, ?string $code): bool
    {
        if (! is_string($code) || ! is_string($user->mfa_secret) || $user->mfa_secret === '') {
            return false;
        }

        return $this->totp->verifier(Crypt::decryptString($user->mfa_secret), $code);
    }

    /** @return array{secret: string, uri: string} */
    public function preparer(User $user): array
    {
        $secret = $this->totp->genererSecret();
        $user->forceFill([
            'mfa_secret' => Crypt::encryptString($secret),
            'mfa_confirmed_at' => null,
            'mfa_active' => false,
        ])->save();

        return [
            'secret' => $secret,
            'uri' => $this->totp->uri($user->email, $secret),
        ];
    }

    public function confirmer(User $user, string $code): void
    {
        if (! $this->codeValide($user, $code)) {
            abort(422, 'Le code de vérification est invalide.');
        }

        $user->forceFill([
            'mfa_active' => true,
            'mfa_confirmed_at' => now(),
        ])->save();
    }
}
