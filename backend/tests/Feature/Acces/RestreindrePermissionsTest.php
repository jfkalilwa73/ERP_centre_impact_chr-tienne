<?php

namespace Tests\Feature\Acces;

use App\Models\PermissionMetier;
use App\Models\RoleMetier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class RestreindrePermissionsTest extends TestCase
{
    use RefreshDatabase;

    public function test_la_lecture_exige_roles_read(): void
    {
        $this->seConnecter($this->compteAvec(['membres.read']));

        $this->getJson('/api/v1/permissions')->assertForbidden();
    }

    public function test_un_lecteur_ne_peut_pas_creer_une_permission(): void
    {
        $this->seConnecter($this->compteAvec(['roles.read']));

        $this->getJson('/api/v1/permissions')->assertOk();
        $this->postJson('/api/v1/permissions', [
            'code' => 'accueil.read',
            'module' => 'accueil',
            'action' => 'read',
        ])->assertForbidden();
    }

    public function test_roles_manage_peut_creer_une_permission(): void
    {
        $this->seConnecter($this->compteAvec(['roles.manage']));

        $this->postJson('/api/v1/permissions', [
            'code' => 'accueil.read',
            'module' => 'accueil',
            'action' => 'read',
        ])->assertCreated()
            ->assertJsonPath('code', 'accueil.read');
    }

    private function compteAvec(array $codes): User
    {
        $user = User::factory()->create();
        $role = RoleMetier::query()->create([
            'id_role' => (string) Str::uuid(),
            'code' => 'ROLE_'.strtoupper(Str::random(6)),
            'nom' => 'Rôle test',
            'actif' => true,
        ]);

        foreach ($codes as $code) {
            [$module, $action] = explode('.', $code, 2);
            $permission = PermissionMetier::query()->create([
                'id_permission' => (string) Str::uuid(),
                'code' => $code,
                'module' => $module,
                'action' => $action,
                'description' => $code,
                'actif' => true,
            ]);
            $role->permissions()->attach($permission->id_permission);
        }

        $user->rolesMetier()->attach($role->id_role, ['actif' => true]);

        return $user;
    }

    private function seConnecter(User $user): void
    {
        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();
    }
}