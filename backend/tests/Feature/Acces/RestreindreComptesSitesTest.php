<?php

namespace Tests\Feature\Acces;

use App\Models\PermissionMetier;
use App\Models\RoleMetier;
use App\Models\Site;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class RestreindreComptesSitesTest extends TestCase
{
    use RefreshDatabase;

    public function test_lecture_seule_ne_peut_pas_ecrire_comptes_ni_sites(): void
    {
        $lecteur = $this->compteAvec(['comptes.read', 'sites.read']);
        $cible = User::factory()->create();
        $site = Site::query()->create([
            'id_site' => (string) Str::uuid(),
            'code' => 'SITE-LECTURE',
            'nom' => 'Site lecture',
            'telephone' => '+243810000001',
            'actif' => true,
        ]);

        $this->seConnecter($lecteur);

        $this->getJson('/api/v1/comptes')->assertOk();
        $this->getJson('/api/v1/sites')->assertOk();

        $this->postJson('/api/v1/comptes', [])->assertForbidden();
        $this->postJson('/api/v1/identite/comptes', [])->assertForbidden();
        $this->patchJson("/api/v1/comptes/{$cible->id}", [])->assertForbidden();
        $this->deleteJson("/api/v1/comptes/{$cible->id}")->assertForbidden();

        $this->postJson('/api/v1/sites', [])->assertForbidden();
        $this->patchJson("/api/v1/sites/{$site->id_site}", [])->assertForbidden();
        $this->deleteJson("/api/v1/sites/{$site->id_site}")->assertForbidden();
    }

    public function test_sans_droit_de_lecture_les_listes_sont_refusees(): void
    {
        $user = $this->compteAvec(['membres.read']);
        $this->seConnecter($user);

        $this->getJson('/api/v1/comptes')->assertForbidden();
        $this->getJson('/api/v1/sites')->assertForbidden();
    }

    private function compteAvec(array $codes): User
    {
        $user = User::factory()->create();
        $role = RoleMetier::query()->create([
            'id_role' => (string) Str::uuid(),
            'code' => 'ROLE_'.strtoupper(Str::random(6)),
            'nom' => 'Lecture seule',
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
