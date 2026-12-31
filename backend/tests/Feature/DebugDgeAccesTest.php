<?php

namespace Tests\Feature;

use App\Models\Departement;
use App\Models\FamilleDisciple;
use App\Models\FamilleImpact;
use App\Models\Personne;
use App\Models\RoleMetier;
use App\Models\Site;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class DebugDgeAccesTest extends TestCase
{
    use RefreshDatabase;

    public function test_dge_reel_peut_voir_les_fiches_detaillees(): void
    {
        $user = User::factory()->create();
        $personne = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'user_id' => $user->id,
            'nom' => 'Paulin',
            'prenom' => 'Test',
            'statut' => 'actif',
        ]);

        $role = RoleMetier::query()->firstOrCreate(
            ['code' => 'MEMBRE_DGE'],
            ['id_role' => (string) Str::uuid(), 'nom' => 'Membre DGE', 'actif' => true],
        );
        foreach ([
            'membres.read', 'membres.create', 'membres.update', 'membres.delete',
            'departements.read', 'departements.create', 'departements.update', 'departements.delete',
            'familles.read', 'familles.create', 'familles.update', 'familles.delete',
            'disciples.read', 'disciples.create', 'disciples.update',
            'activites.read', 'projets.read', 'finance.read', 'rapports.read',
        ] as $code) {
            [$module, $action] = explode('.', $code, 2);
            $permission = \App\Models\PermissionMetier::query()->firstOrCreate(
                ['code' => $code],
                ['id_permission' => (string) Str::uuid(), 'module' => $module, 'action' => $action, 'actif' => true],
            );
            $role->permissions()->syncWithoutDetaching($permission->id_permission);
        }
        $user->rolesMetier()->attach($role->id_role, ['actif' => true]);

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        $siteId = Site::query()->create([
            'id_site' => (string) Str::uuid(), 'nom' => 'Site', 'code' => 'ST', 'actif' => true,
        ])->id_site;
        $depId = Departement::query()->create([
            'id_departement' => (string) Str::uuid(), 'code' => 'ACC', 'nom' => 'Accueil',
            'id_site' => $siteId, 'actif' => true,
        ])->id_departement;
        $familleId = FamilleDisciple::query()->create([
            'id_famille_disciple' => (string) Str::uuid(), 'nom' => 'Lumière',
            'periode_debut' => now()->toDateString(), 'statut' => 'actif',
        ])->id_famille_disciple;
        $familleImpactId = FamilleImpact::query()->create([
            'id_famille' => (string) Str::uuid(), 'code' => 'SION', 'nom' => 'Sion', 'actif' => true,
        ])->id_famille;
        $autrePersonne = Personne::query()->create([
            'id_personne' => (string) Str::uuid(), 'nom' => 'Membre', 'prenom' => 'Test', 'statut' => 'actif',
        ])->id_personne;

        // Endpoints appelés par les pages détail
        $this->getJson('/api/v1/personnes?page=1&limit=100')->assertOk();
        $this->getJson("/api/v1/personnes/{$personne->id_personne}/acces-pages")->assertOk();
        $this->getJson("/api/v1/personnes/{$autrePersonne}/departements")->assertOk();
        $this->getJson("/api/v1/personnes/{$autrePersonne}/familles-impact")->assertOk();
        $this->getJson("/api/v1/departements/{$depId}")->assertOk();
        $this->getJson("/api/v1/departements/{$depId}/personnes")->assertOk();
        $this->getJson("/api/v1/familles-impact/{$familleImpactId}")->assertOk();
        $this->getJson("/api/v1/familles-impact/{$familleImpactId}/presences")->assertOk();
        $this->getJson("/api/v1/familles-disciples/{$familleId}")->assertOk();
        $this->getJson("/api/v1/familles-disciples/{$familleId}/presences?typeCulte=dimanche&dateCulte=2026-12-01")->assertOk();
        $this->getJson("/api/v1/familles-disciples/{$familleId}/checklist-culte?dateCulte=2026-12-01")->assertOk();
        $this->getJson("/api/v1/familles-disciples/{$familleId}/rapports")->assertOk();
        $this->getJson('/api/v1/familles-disciples/programmations?dateDebut=2026-12-01&dateFin=2026-12-31')->assertOk();
        $this->getJson('/api/v1/pilotage')->assertOk();
    }
}
