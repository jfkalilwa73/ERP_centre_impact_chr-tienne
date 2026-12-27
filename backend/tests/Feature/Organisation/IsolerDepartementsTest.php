<?php

namespace Tests\Feature\Organisation;

use App\Models\AffecterDepartement;
use App\Models\Departement;
use App\Models\PermissionMetier;
use App\Models\Personne;
use App\Models\RoleMetier;
use App\Models\Site;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class IsolerDepartementsTest extends TestCase
{
    use RefreshDatabase;

    public function test_compte_limite_ne_voit_que_ses_departements(): void
    {
        [$deptA, $deptB] = $this->deuxDepartements();
        $user = $this->compteSansAccesLarge();
        $personne = $this->lierPersonne($user);

        AffecterDepartement::query()->create([
            'id_personne' => $personne->id_personne,
            'id_departement' => $deptA->id_departement,
            'fonction' => 'Chef',
            'date_debut' => now(),
            'actif' => true,
        ]);

        $this->seConnecter($user);

        $liste = $this->getJson('/api/v1/departements')->assertOk();
        $ids = collect($liste->json('data'))->pluck('idDepartement')->all();
        $this->assertSame([$deptA->id_departement], $ids);

        $this->getJson("/api/v1/departements/{$deptA->id_departement}")->assertOk();
        $this->getJson("/api/v1/departements/{$deptB->id_departement}")
            ->assertForbidden();
    }

    public function test_compte_acces_large_voit_tous_les_departements(): void
    {
        [$deptA, $deptB] = $this->deuxDepartements();
        $user = $this->compteAvecPermission('membres.read');
        $this->seConnecter($user);

        $liste = $this->getJson('/api/v1/departements')->assertOk();
        $ids = collect($liste->json('data'))->pluck('idDepartement')->sort()->values()->all();
        $this->assertSame(
            collect([$deptA->id_departement, $deptB->id_departement])->sort()->values()->all(),
            $ids,
        );

        $this->getJson("/api/v1/departements/{$deptB->id_departement}")->assertOk();
    }

    public function test_sans_permission_de_catalogue_la_liste_est_refusee(): void
    {
        $this->deuxDepartements();
        $user = $this->compteAvecPermission('budget.read');
        $this->seConnecter($user);

        $this->getJson('/api/v1/departements')->assertForbidden();
    }

    public function test_familles_read_ne_ouvre_pas_un_acces_large(): void
    {
        [$deptA] = $this->deuxDepartements();
        $user = $this->compteAvecPermission('familles.read');
        $this->seConnecter($user);

        $liste = $this->getJson('/api/v1/departements')->assertOk();
        $this->assertSame([], collect($liste->json('data'))->pluck('idDepartement')->all());

        $this->getJson("/api/v1/departements/{$deptA->id_departement}")->assertForbidden();
    }

    private function deuxDepartements(): array
    {
        $site = Site::query()->create([
            'id_site' => (string) Str::uuid(),
            'code' => 'SITE-ISO',
            'nom' => 'Site isolation',
            'actif' => true,
        ]);

        $deptA = Departement::query()->create([
            'id_departement' => (string) Str::uuid(),
            'code' => 'DEPT-A',
            'nom' => 'Accueil',
            'id_site' => $site->id_site,
            'actif' => true,
        ]);
        $deptB = Departement::query()->create([
            'id_departement' => (string) Str::uuid(),
            'code' => 'DEPT-B',
            'nom' => 'Louange',
            'id_site' => $site->id_site,
            'actif' => true,
        ]);

        return [$deptA, $deptB];
    }

    private function compteSansAccesLarge(): User
    {
        return $this->compteAvecPermission('departements.read');
    }

    private function compteAvecPermission(string $code): User
    {
        $user = User::factory()->create();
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

        return $user;
    }

    private function lierPersonne(User $user): Personne
    {
        return Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Chef',
            'prenom' => 'Test',
            'statut' => 'actif',
            'user_id' => $user->id,
        ]);
    }

    private function seConnecter(User $user): void
    {
        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();
    }

    public function test_superviseur_liste_mais_pas_la_fiche_individuelle(): void
    {
        [$deptA, $deptB] = $this->deuxDepartements();
        $user = $this->compteSansAccesLarge();
        $personne = $this->lierPersonne($user);

        foreach ([$deptA, $deptB] as $dept) {
            AffecterDepartement::query()->create([
                'id_personne' => $personne->id_personne,
                'id_departement' => $dept->id_departement,
                'fonction' => 'Superviseur',
                'date_debut' => now(),
                'actif' => true,
            ]);
        }

        $this->seConnecter($user);

        $liste = $this->getJson('/api/v1/departements')->assertOk();
        $ids = collect($liste->json('data'))->pluck('idDepartement')->sort()->values()->all();
        $this->assertSame(
            collect([$deptA->id_departement, $deptB->id_departement])->sort()->values()->all(),
            $ids,
        );

        $this->getJson("/api/v1/departements/{$deptA->id_departement}")->assertForbidden();
        $this->getJson("/api/v1/departements/{$deptB->id_departement}")->assertForbidden();
    }
}
