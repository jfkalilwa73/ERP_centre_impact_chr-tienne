<?php

namespace Tests;

use App\Models\PermissionMetier;
use App\Models\RoleMetier;
use App\Models\User;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Str;

abstract class TestCase extends BaseTestCase
{
    public function createApplication()
    {
        // Le processus `artisan test` charge déjà .env. On force la base de test
        // avant le bootstrap, sinon RefreshDatabase efface la base de l'application.
        foreach ([
            'APP_ENV' => 'testing',
            'DB_CONNECTION' => 'pgsql',
            'DB_HOST' => 'postgres',
            'DB_PORT' => '5432',
            'DB_DATABASE' => 'erp_eglise_test',
            'DB_USERNAME' => 'erp_user',
        ] as $key => $value) {
            putenv($key.'='.$value);
            $_ENV[$key] = $value;
            $_SERVER[$key] = $value;
        }

        $motDePasse = $_ENV['DB_PASSWORD'] ?? getenv('DB_PASSWORD');
        if (! is_string($motDePasse) || $motDePasse === '') {
            throw new \RuntimeException('DB_PASSWORD doit être défini pour les tests.');
        }

        putenv('DB_URL');
        unset($_ENV['DB_URL'], $_SERVER['DB_URL']);

        $app = parent::createApplication();

        // Un cache de config fige le nom de la base. On le corrige avant RefreshDatabase.
        $app['config']->set('database.connections.pgsql.database', 'erp_eglise_test');
        $app['db']->purge('pgsql');

        return $app;
    }

    protected function accorderDroits(User $user, string ...$codes): void
    {
        $role = RoleMetier::query()->create([
            'id_role' => (string) Str::uuid(),
            'code' => 'ROLE_'.strtoupper(Str::random(6)),
            'nom' => 'Rôle test',
            'actif' => true,
        ]);

        foreach ($codes as $code) {
            [$module, $action] = explode('.', $code, 2);
            $permission = PermissionMetier::query()->firstOrCreate(
                ['code' => $code],
                [
                    'id_permission' => (string) Str::uuid(),
                    'module' => $module,
                    'action' => $action,
                    'description' => $code,
                    'actif' => true,
                ],
            );
            $role->permissions()->attach($permission->id_permission);
        }

        $user->rolesMetier()->attach($role->id_role, ['actif' => true]);
    }

    protected function accorderRolePastoral(User $user, string $code = 'PASTEUR'): void
    {
        $role = RoleMetier::query()->firstOrCreate(
            ['code' => $code],
            [
                'id_role' => (string) Str::uuid(),
                'nom' => $code === 'CONSEIL_PASTORAL' ? 'Conseil pastoral' : 'Pasteur',
                'actif' => true,
            ],
        );

        $user->rolesMetier()->syncWithoutDetaching([
            $role->id_role => ['actif' => true],
        ]);
    }
}
