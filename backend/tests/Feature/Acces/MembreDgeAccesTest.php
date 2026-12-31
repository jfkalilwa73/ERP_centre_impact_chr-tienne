<?php

namespace Tests\Feature\Acces;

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

class MembreDgeAccesTest extends TestCase
{
    use RefreshDatabase;

    public function test_le_membre_dge_voit_les_listes_mais_pas_les_fiches(): void
    {
        $this->seConnecter($this->compteDge());

        $site = Site::query()->create([
            'id_site' => (string) Str::uuid(),
            'nom' => 'Site Test',
            'code' => 'ST',
            'actif' => true,
        ]);
        $departement = Departement::query()->create([
            'id_departement' => (string) Str::uuid(),
            'code' => 'ACC',
            'nom' => 'Accueil',
            'id_site' => $site->id_site,
            'actif' => true,
        ]);
        $famille = FamilleImpact::query()->create([
            'id_famille' => (string) Str::uuid(),
            'code' => 'SION',
            'nom' => 'SION',
            'actif' => true,
        ]);
        $familleDisciple = FamilleDisciple::query()->create([
            'id_famille_disciple' => (string) Str::uuid(),
            'nom' => 'Famille Lumière',
            'periode_debut' => '2026-01-01',
            'statut' => 'actif',
        ]);
        $personne = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Nkulu',
            'prenom' => 'Sarah',
            'statut' => 'actif',
        ]);

        $this->getJson('/api/v1/personnes')->assertOk();
        $this->getJson('/api/v1/personnes/'.$personne->id_personne)->assertOk();
        $this->getJson('/api/v1/departements')->assertOk();
        $this->getJson('/api/v1/familles-impact')->assertOk();
        $this->getJson('/api/v1/familles-disciples')->assertOk();

        $this->getJson('/api/v1/departements/'.$departement->id_departement)->assertForbidden();
        $this->getJson('/api/v1/departements/'.$departement->id_departement.'/personnes')->assertForbidden();
        $this->getJson('/api/v1/familles-impact/'.$famille->id_famille)->assertForbidden();
        $this->getJson('/api/v1/familles-disciples/'.$familleDisciple->id_famille_disciple)->assertForbidden();
        $this->getJson('/api/v1/familles-disciples/'.$familleDisciple->id_famille_disciple.'/candidats')->assertForbidden();
    }

    private function compteDge(): User
    {
        $user = User::factory()->create();
        $this->accorderDroits(
            $user,
            'membres.read', 'membres.create', 'membres.update', 'membres.delete',
            'departements.read', 'departements.create', 'departements.update', 'departements.delete',
            'familles.read', 'familles.create', 'familles.update', 'familles.delete',
            'disciples.read', 'disciples.create', 'disciples.update',
            'activites.read', 'finance.read', 'projets.read', 'rapports.read',
        );

        $role = RoleMetier::query()->firstOrCreate(
            ['code' => 'MEMBRE_DGE'],
            [
                'id_role' => (string) Str::uuid(),
                'nom' => 'Membre de la DGE',
                'actif' => true,
            ],
        );
        $user->rolesMetier()->syncWithoutDetaching([
            $role->id_role => ['actif' => true],
        ]);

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
