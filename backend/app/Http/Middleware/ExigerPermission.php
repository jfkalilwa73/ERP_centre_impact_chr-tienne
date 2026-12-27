<?php

namespace App\Http\Middleware;

use App\Services\Acces\VerifierDroitService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ExigerPermission
{
    public function __construct(private VerifierDroitService $droits) {}

    public function handle(Request $request, Closure $next, string ...$permissionCodes): Response
    {
        $user = $request->user();
        foreach ($permissionCodes as $permissionCode) {
            if ($user && $this->droits->verifier($user, $permissionCode)['autorise']) {
                return $next($request);
            }
        }

        abort(403, 'Permission requise : '.implode(' ou ', $permissionCodes).'.');
    }
}
