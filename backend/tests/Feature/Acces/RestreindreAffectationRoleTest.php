<?php

namespace Tests\Feature\Acces;

use App\Models\PermissionMetier;
use App\Models\RoleMetier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class RestreindreAffectationRoleTest extends TestCase
{
    use RefreshDatabase;

    public function test_voir_les_roles_exige_comptes_read(): void
    {
        $cible = User::factory()->create();
        $this->seConnecter($this->compteAvec(['membres.read']));

        $this->getJson("/api/v1/comptes/{$cible->id}/roles")->assertForbidden();
    }

    public function test_un_lecteur_de_comptes_ne_peut_pas_attribuer_un_role(): void
    {
        $cible = User::factory()->create();
        $role = $this->role();
        $this->seConnecter($this->compteAvec(['comptes.read']));

        $this->getJson("/api/v1/comptes/{$cible->id}/roles")->assertOk();
        $this->postJson("/api/v1/comptes/{$cible->id}/roles", [
            'idRole' => $role->id_role,
        ])->assertForbidden();
    }

    public function test_roles_manage_peut_attribuer_un_role(): void
    {
        $cible = User::factory()->create();
        $role = $this->role();
        $this->seConnecter($this->compteAvec(['roles.manage']));

        $this->postJson("/api/v1/comptes/{$cible->id}/roles", [
            'idRole' => $role->id_role,
        ])->assertCreated();
    }

    private function role(): RoleMetier
    {
        return RoleMetier::query()->create([
            'id_role' => (string) Str::uuid(),
            'code' => 'ROLE_CIBLE',
            'nom' => 'Rôle cible',
            'actif' => true,
        ]);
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