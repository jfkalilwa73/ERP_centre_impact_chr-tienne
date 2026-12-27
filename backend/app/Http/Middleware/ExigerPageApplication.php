<?php

namespace App\Http\Middleware;

use App\Services\Acces\AccesPageService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ExigerPageApplication
{
    public function __construct(private AccesPageService $accesPages) {}

    public function handle(Request $request, Closure $next, string ...$pages): Response
    {
        $supportUnite = false;
        if ($pages !== [] && end($pages) === 'unite') {
            $supportUnite = true;
            array_pop($pages);
        }

        $this->accesPages->exigerPagesApplication($request->user(), $pages, $supportUnite);

        return $next($request);
    }
}
