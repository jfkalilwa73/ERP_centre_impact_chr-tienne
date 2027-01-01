<?php

use App\Exceptions\CompteInaccessibleException;
use App\Http\Middleware\DocumentationLocale;
use App\Http\Middleware\EnTetesSecurite;
use App\Http\Middleware\ExigerPageApplication;
use App\Http\Middleware\ExigerPermission;
use App\Http\Middleware\RefuserCompteInactif;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'permission' => ExigerPermission::class,
            'page' => ExigerPageApplication::class,
            'compte.actif' => RefuserCompteInactif::class,
            'documentation.locale' => DocumentationLocale::class,
        ]);

        $middleware->append(EnTetesSecurite::class);
        $middleware->statefulApi();
        $middleware->throttleApi('api');

        $middleware->trustProxies(
            at: ['127.0.0.1', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'],
            headers: Request::HEADER_X_FORWARDED_FOR
                | Request::HEADER_X_FORWARDED_HOST
                | Request::HEADER_X_FORWARDED_PORT
                | Request::HEADER_X_FORWARDED_PROTO
                | Request::HEADER_X_FORWARDED_PREFIX,
        );

        $middleware->redirectGuestsTo(function (Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                return null;
            }

            return '/';
        });
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        $exceptions->respond(function ($response, Throwable $e, Request $request) {
            if ((! $request->is('api/*') && ! $request->expectsJson()) || $response->getStatusCode() < 500) {
                return $response;
            }

            return response()->json(['message' => 'Une erreur interne est survenue.'], $response->getStatusCode());
        });

        $exceptions->render(function (CompteInaccessibleException $e, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            $payload = [
                'status' => $e->getStatusCode(),
                'code' => $e->errorCode,
                'message' => $e->getMessage(),
            ];

            if ($e->retryAfter !== null) {
                $payload['retryAfterSeconds'] = $e->retryAfter;
            }

            $response = response()->json($payload, $e->getStatusCode());

            if ($e->retryAfter !== null) {
                $response->headers->set('Retry-After', (string) $e->retryAfter);
            }

            return $response;
        });
    })->create();
