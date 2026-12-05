<?php

namespace Tests\Feature\Identite;

use App\Models\PermissionMetier;
use App\Models\RoleMetier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class CreerPersonneTest extends TestCase
{
    use RefreshDatabase;

    public function test_sans_session_est_refuse(): void
    {
        $this->postJson('/api/v1/identite/personnes', [
            'nom' => 'Nuru',
            'prenom' => 'Jean',
        ])->assertUnauthorized();
    }

    public function test_nom_et_prenom_sont_obligatoires(): void
    {
        $user = User::factory()->create();
        $this->accorder($user, 'membres.create');

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        $this->postJson('/api/v1/identite/personnes', [])
            ->assertUnprocessable();
    }

    public function test_creer_une_personne_reussit(): void
    {
        $user = User::factory()->create();
        $this->accorder($user, 'membres.create');

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        $response = $this->postJson('/api/v1/identite/personnes', [
            'nom' => 'Nuru',
            'prenom' => 'Jean',
            'postnom' => 'Mbuyi',
            'date_naissance' => '1990-05-15',
            'sexe' => 'M',
            'telephone' => '+243819999999',
            'adresse' => 'Mont-Ngafula, Kinshasa',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.nom', 'Nuru')
            ->assertJsonPath('data.prenom', 'Jean')
            ->assertJsonPath('data.postnom', 'Mbuyi')
            ->assertJsonPath('data.statut', 'actif');

        $this->assertNotEmpty($response->json('data.idPersonne'));
        $this->assertDatabaseHas('personne', [
            'id_personne' => $response->json('data.idPersonne'),
            'postnom' => 'Mbuyi',
        ]);
    }

    private function accorder(User $user, string $code): void
    {
        $role = RoleMetier::query()->create([
            'id_role' => (string) Str::uuid(),
            'code' => 'ROLE_'.strtoupper(Str::random(6)),
            'nom' => 'Rôle test',
            'actif' => true,
        ]);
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
        $user->rolesMetier()->attach($role->id_role, ['actif' => true]);
    }
}