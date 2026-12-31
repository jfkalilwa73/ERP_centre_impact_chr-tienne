<?php

namespace Tests\Feature\Organisation;

use App\Models\AffecterDepartement;
use App\Models\Personne;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class AffecterDepartementTest extends TestCase
{
    use RefreshDatabase;

    public function test_sans_session_est_refuse(): void
    {
        $this->postJson('/api/v1/personnes/'.Str::uuid().'/departements', [
            'id_departement' => (string) Str::uuid(),
        ])->assertUnauthorized();
    }

    public function test_id_departement_est_obligatoire(): void
    {
        $this->seConnecter();
        $idPersonne = $this->creerPersonne();

        $this->postJson("/api/v1/personnes/{$idPersonne}/departements", [])
            ->assertUnprocessable();
    }

    public function test_personne_introuvable(): void
    {
        $this->seConnecter();

        $this->postJson('/api/v1/personnes/'.Str::uuid().'/departements', [
            'id_departement' => (string) Str::uuid(),
        ])->assertNotFound();
    }

    public function test_departement_introuvable(): void
    {
        $this->seConnecter();
        $idPersonne = $this->creerPersonne();

        $this->postJson("/api/v1/personnes/{$idPersonne}/departements", [
            'id_departement' => (string) Str::uuid(),
        ])->assertNotFound();
    }

    public function test_affecter_une_personne_reussit(): void
    {
        $this->seConnecter();
        $idPersonne = $this->creerPersonne();
        $idDepartement = $this->creerDepartement();

        $response = $this->postJson("/api/v1/personnes/{$idPersonne}/departements", [
            'id_departement' => $idDepartement,
            'fonction' => 'Responsable accueil',
        ]);

        $response->assertCreated()
            ->assertJsonPath('idPersonne', $idPersonne)
            ->assertJsonPath('idDepartement', $idDepartement)
            ->assertJsonPath('fonction', 'Responsable accueil')
            ->assertJsonPath('actif', true);

        $this->assertDatabaseHas('affecter_departement', [
            'id_personne' => $idPersonne,
            'id_departement' => $idDepartement,
            'actif' => true,
        ]);
    }

    public function test_affectation_deja_active_est_refusee(): void
    {
        $this->seConnecter();
        $idPersonne = $this->creerPersonne();
        $idDepartement = $this->creerDepartement();

        $this->postJson("/api/v1/personnes/{$idPersonne}/departements", [
            'id_departement' => $idDepartement,
        ])->assertCreated();

        $this->postJson("/api/v1/personnes/{$idPersonne}/departements", [
            'id_departement' => $idDepartement,
        ])->assertStatus(409);
    }

    public function test_les_candidats_sont_listes_sans_droit_membres_read(): void
    {
        $this->seConnecter();
        $candidat = $this->creerPersonne();
        $idDepartement = $this->creerDepartement();

        $this->postJson('/api/v1/auth/logout')->assertNoContent();
        $this->app['auth']->forgetGuards();

        $gestionnaire = User::factory()->create();
        $this->accorderDroits($gestionnaire, 'departements.read', 'equipes.manage');
        Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'user_id' => $gestionnaire->id,
            'nom' => 'Mwamba',
            'prenom' => 'Pierre',
            'statut' => 'actif',
        ]);
        AffecterDepartement::query()->create([
            'id_personne' => Personne::query()->where('user_id', $gestionnaire->id)->value('id_personne'),
            'id_departement' => $idDepartement,
            'fonction' => 'Chef',
            'actif' => true,
        ]);

        $this->postJson('/api/v1/auth/login', [
            'email' => $gestionnaire->email,
            'password' => 'password',
        ])->assertOk();

        $this->getJson('/api/v1/personnes')->assertForbidden();

        $this->getJson("/api/v1/departements/{$idDepartement}/personnes")
            ->assertOk()
            ->assertJsonPath('pagination.total', 2)
            ->assertJsonFragment(['idPersonne' => $candidat]);
    }

    private function seConnecter(): User
    {
        $user = User::factory()->create();
        $this->accorderDroits(
            $user,
            'membres.create',
            'membres.read',
            'sites.create',
            'departements.create',
            'departements.update',
        );

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        return $user;
    }

    private function creerPersonne(): string
    {
        $response = $this->postJson('/api/v1/personnes', [
            'nom' => 'Karagi',
            'prenom' => 'Bienvenu',
        ])->assertCreated();

        return $response->json('data.idPersonne');
    }

    private function creerDepartement(): string
    {
        $site = $this->postJson('/api/v1/sites', [
            'code' => 'SITE-GOMBE-01',
            'nom' => 'Site Gombe',
            'telephone' => '+243810000002',
        ])->assertCreated();

        $departement = $this->postJson('/api/v1/departements', [
            'code' => 'DEPT-ACCUEIL',
            'nom' => 'Département Accueil',
            'id_site' => $site->json('idSite'),
        ])->assertCreated();

        return $departement->json('idDepartement');
    }
}
