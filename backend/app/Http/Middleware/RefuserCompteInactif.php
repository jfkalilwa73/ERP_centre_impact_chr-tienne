<?php

namespace App\Http\Middleware;

use App\Exceptions\CompteInaccessibleException;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class RefuserCompteInactif
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if (! $user) {
            return $next($request);
        }

        $user->refresh();

        if ($user->statut === 'suspendu' || $user->statut === 'desactive') {
            $this->fermerSession($request);

            throw new CompteInaccessibleException(
                $user->statut === 'suspendu' ? 'ACCOUNT_SUSPENDED' : 'ACCOUNT_DISABLED',
                $user->statut === 'suspendu'
                    ? 'Votre compte est suspendu. Contactez l’administrateur pour rétablir l’accès.'
                    : 'Votre compte est désactivé. Contactez l’administrateur pour rétablir l’accès.',
            );
        }

        if ($request->hasSession()) {
            $versionSession = $request->session()->get('auth_version');
            if ($versionSession !== null && (int) $versionSession !== (int) $user->auth_version) {
                $this->fermerSession($request);
                abort(401, 'Session expirée.');
            }
        }

        return $next($request);
    }

    private function fermerSession(Request $request): void
    {
        try {
            Auth::guard('web')->logout();
        } catch (\Throwable) {
            Auth::forgetGuards();
        }

        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }
    }
}
