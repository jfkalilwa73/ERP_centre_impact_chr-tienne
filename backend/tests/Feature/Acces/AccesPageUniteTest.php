<?php

namespace Tests\Feature\Acces;

use App\Models\Departement;
use App\Models\PermissionMetier;
use App\Models\Personne;
use App\Models\RoleMetier;
use App\Models\Site;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class AccesPageUniteTest extends TestCase
{
    use RefreshDatabase;

    public function test_une_regle_est_enregistree_et_limite_la_fiche(): void
    {
        $user = $this->compteAvec(['roles.manage', 'membres.read']);
        $personne = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Nuru',
            'prenom' => 'Jean',
            'statut' => 'actif',
            'user_id' => $user->id,
        ]);
        $departement = $this->departement();

        $this->seConnecter($user);

        $this->putJson("/api/v1/personnes/{$personne->id_personne}/acces-pages/departement/{$departement->id_departement}", [
            'pages' => ['membres'],
            'pagesApplicationConfigurees' => true,
        ])->assertOk()
            ->assertJsonPath('pages.0', 'membres');

        $this->getJson("/api/v1/departements/{$departement->id_departement}")->assertForbidden();

        $this->putJson("/api/v1/personnes/{$personne->id_personne}/acces-pages/departement/{$departement->id_departement}", [
            'pages' => ['tableau', 'membres'],
            'pagesApplicationConfigurees' => true,
        ])->assertOk();

        $this->getJson("/api/v1/departements/{$departement->id_departement}")->assertOk();
        $this->getJson("/api/v1/personnes/{$personne->id_personne}/acces-pages")
            ->assertOk()
            ->assertJsonPath('data.0.typeUnite', 'departement')
            ->assertJsonPath('data.0.pagesApplicationConfigurees', true);
    }

    public function test_sans_permission_de_gestion_l_ecriture_est_refusee(): void
    {
        $user = $this->compteAvec(['membres.read']);
        $personne = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Kabila',
            'prenom' => 'Jean',
            'statut' => 'actif',
            'user_id' => $user->id,
        ]);

        $this->seConnecter($user);

        $this->putJson("/api/v1/personnes/{$personne->id_personne}/acces-pages/departement/".Str::uuid(), [
            'pages' => ['tableau'],
            'pagesApplicationConfigurees' => false,
        ])->assertForbidden();
    }

    private function departement(): Departement
    {
        $site = Site::query()->create([
            'id_site' => (string) Str::uuid(),
            'code' => 'SITE-PAGE',
            'nom' => 'Site pages',
            'telephone' => '+243810000009',
            'actif' => true,
        ]);

        return Departement::query()->create([
            'id_departement' => (string) Str::uuid(),
            'code' => 'DEPT-PAGE',
            'nom' => 'Accueil',
            'id_site' => $site->id_site,
            'actif' => true,
        ]);
    }

    private function compteAvec(array $codes): User
    {
        $user = User::factory()->create();
        $role = RoleMetier::query()->create([
            'id_role' => (string) Str::uuid(),
            'code' => 'ROLE_'.strtoupper(Str::random(6)),
            'nom' => 'Rôle pages',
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
