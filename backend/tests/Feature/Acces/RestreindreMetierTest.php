<?php

namespace Tests\Feature\Acces;

use App\Models\Personne;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class RestreindreMetierTest extends TestCase
{
    use RefreshDatabase;

    public function test_ecrire_un_departement_ou_une_affectation_exige_le_droit(): void
    {
        $this->seConnecter($this->compteAvec(['sites.read']));
        $personne = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Nuru',
            'prenom' => 'Jean',
            'statut' => 'actif',
        ]);
        $id = (string) Str::uuid();

        $this->postJson('/api/v1/departements', [])->assertForbidden();
        $this->patchJson("/api/v1/departements/{$id}", [])->assertForbidden();
        $this->deleteJson("/api/v1/departements/{$id}")->assertForbidden();
        $this->getJson("/api/v1/personnes/{$personne->id_personne}/departements")->assertForbidden();
        $this->postJson("/api/v1/personnes/{$personne->id_personne}/departements", [])->assertForbidden();
        $this->deleteJson("/api/v1/personnes/{$personne->id_personne}/departements/{$id}")->assertForbidden();
    }

    public function test_departements_create_passe_le_verrou(): void
    {
        $this->seConnecter($this->compteAvec(['departements.create']));

        $this->postJson('/api/v1/departements', [])->assertUnprocessable();
    }

    public function test_les_familles_exigent_leur_permission(): void
    {
        $this->seConnecter($this->compteAvec(['sites.read']));
        $id = (string) Str::uuid();

        $this->getJson('/api/v1/familles-impact')->assertForbidden();
        $this->postJson('/api/v1/familles-impact', [])->assertForbidden();
        $this->getJson("/api/v1/familles-impact/{$id}")->assertForbidden();
        $this->patchJson("/api/v1/familles-impact/{$id}", [])->assertForbidden();
        $this->deleteJson("/api/v1/familles-impact/{$id}")->assertForbidden();
        $this->getJson("/api/v1/personnes/{$id}/familles-impact")->assertForbidden();
        $this->postJson("/api/v1/personnes/{$id}/familles-impact", [])->assertForbidden();
        $this->deleteJson("/api/v1/personnes/{$id}/familles-impact/{$id}")->assertForbidden();
        $this->getJson("/api/v1/familles-impact/{$id}/presences")->assertForbidden();
        $this->putJson("/api/v1/familles-impact/{$id}/presences", [])->assertForbidden();
        $this->postJson("/api/v1/familles-impact/{$id}/suivi")->assertForbidden();
        $this->getJson('/api/v1/familles-disciples')->assertForbidden();
        $this->postJson('/api/v1/familles-disciples', [])->assertForbidden();
        $this->getJson("/api/v1/familles-disciples/{$id}")->assertForbidden();
        $this->postJson("/api/v1/familles-disciples/{$id}/membres", [])->assertForbidden();
        $this->getJson("/api/v1/personnes/{$id}/famille-disciple")->assertForbidden();
    }

    public function test_les_membres_et_regroupements_exigent_leur_permission(): void
    {
        $this->seConnecter($this->compteAvec(['sites.read']));
        $id = (string) Str::uuid();

        $this->getJson('/api/v1/membres')->assertForbidden();
        $this->getJson("/api/v1/membres/{$id}")->assertForbidden();
        $this->postJson("/api/v1/personnes/{$id}/membre", [])->assertForbidden();
        $this->putJson("/api/v1/membres/{$id}", [])->assertForbidden();
        $this->patchJson("/api/v1/membres/{$id}", [])->assertForbidden();
        $this->deleteJson("/api/v1/membres/{$id}")->assertForbidden();
        $this->postJson("/api/v1/membres/{$id}/merge", [])->assertForbidden();
        $this->getJson("/api/v1/membres/{$id}/historique")->assertForbidden();
        $this->getJson('/api/v1/regroupements')->assertForbidden();
        $this->postJson('/api/v1/regroupements', [])->assertForbidden();
        $this->getJson("/api/v1/personnes/{$id}/regroupement")->assertForbidden();
    }

    public function test_verifier_un_droit_exige_comptes_read(): void
    {
        $cible = User::factory()->create();
        $this->seConnecter($this->compteAvec(['sites.read']));

        $this->getJson("/api/v1/comptes/{$cible->id}/permissions/membres.read")->assertForbidden();
        $this->getJson("/api/v1/acces/comptes/{$cible->id}/permissions/membres.read")->assertForbidden();
    }

    public function test_le_pilotage_reste_refuse_sans_droit_de_lecture(): void
    {
        $this->seConnecter($this->compteAvec(['sites.read']));

        $this->getJson('/api/v1/pilotage')->assertForbidden();
        $this->putJson('/api/v1/pilotage', [])->assertForbidden();
    }

    private function compteAvec(array $codes): User
    {
        $user = User::factory()->create();
        $this->accorderDroits($user, ...$codes);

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
