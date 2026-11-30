<?php

namespace App\Http\Middleware;

use App\Services\Acces\VerifierDroitService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ExigerPermission
{
    public function __construct(private VerifierDroitService $droits) {}

    public function handle(Request $request, Closure $next, string $permissionCode): Response
    {
        $this->droits->exiger($request->user(), $permissionCode);

        return $next($request);
    }
}
