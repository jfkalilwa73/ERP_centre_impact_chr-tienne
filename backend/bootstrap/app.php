<?php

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
            'permission' => \App\Http\Middleware\ExigerPermission::class,
            'page' => \App\Http\Middleware\ExigerPageApplication::class,
            'compte.actif' => \App\Http\Middleware\RefuserCompteInactif::class,
            'documentation.locale' => \App\Http\Middleware\DocumentationLocale::class,
        ]);

        $middleware->append(\App\Http\Middleware\EnTetesSecurite::class);
        $middleware->statefulApi();
        $middleware->throttleApi('api');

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

        $exceptions->respond(function ($response, \Throwable $e, Request $request) {
            if ((! $request->is('api/*') && ! $request->expectsJson()) || $response->getStatusCode() < 500) {
                return $response;
            }

            return response()->json(['message' => 'Une erreur interne est survenue.'], $response->getStatusCode());
        });

        $exceptions->render(function (\App\Exceptions\CompteInaccessibleException $e, Request $request) {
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
