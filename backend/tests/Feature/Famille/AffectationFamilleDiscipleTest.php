<?php

namespace Tests\Feature\Famille;

use App\Models\AffecterFamilleDisciple;
use App\Models\FamilleDisciple;
use App\Models\Personne;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class AffectationFamilleDiscipleTest extends TestCase
{
    use RefreshDatabase;

    public function test_sans_session_est_refuse(): void
    {
        $this->getJson('/api/v1/personnes/'.Str::uuid().'/familles-disciples')->assertUnauthorized();
        $this->postJson('/api/v1/personnes/'.Str::uuid().'/familles-disciples', [
            'id_famille_disciple' => (string) Str::uuid(),
        ])->assertUnauthorized();
    }

    public function test_affecter_lister_et_cloturer(): void
    {
        $this->seConnecter();
        $idPersonne = $this->personne();
        $idFamille = $this->familleDisciple();

        $this->postJson("/api/v1/personnes/{$idPersonne}/familles-disciples", [
            'id_famille_disciple' => $idFamille,
            'fonction' => 'Responsable',
        ])->assertCreated()
            ->assertJsonPath('idFamilleDisciple', $idFamille)
            ->assertJsonPath('fonction', 'Responsable')
            ->assertJsonPath('actif', true);

        $this->assertDatabaseHas('affecter_famille_disciple', [
            'id_personne' => $idPersonne,
            'id_famille_disciple' => $idFamille,
            'actif' => true,
        ]);

        $liste = $this->getJson("/api/v1/personnes/{$idPersonne}/familles-disciples?actif=true")
            ->assertOk();
        $this->assertCount(1, $liste->json());

        $this->deleteJson("/api/v1/personnes/{$idPersonne}/familles-disciples/{$idFamille}")
            ->assertNoContent();

        $this->assertDatabaseMissing('affecter_famille_disciple', [
            'id_personne' => $idPersonne,
            'id_famille_disciple' => $idFamille,
            'actif' => true,
        ]);
    }

    public function test_responsable_voit_la_famille_qui_lui_est_attribuee(): void
    {
        $user = User::factory()->create();
        $this->accorderDroits($user, 'disciples.read');
        $idPersonne = $this->personne($user->id);
        $idFamilleAttribuee = $this->familleDisciple('Famille X');
        $idSecondeFamille = $this->familleDisciple('Famille Y');

        foreach ([$idFamilleAttribuee, $idSecondeFamille] as $idFamille) {
            AffecterFamilleDisciple::query()->create([
                'id_personne' => $idPersonne,
                'id_famille_disciple' => $idFamille,
                'fonction' => 'Responsable',
                'date_debut' => now(),
                'actif' => true,
            ]);
        }

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        $this->getJson("/api/v1/personnes/{$idPersonne}/famille-disciple-responsable")
            ->assertOk()
            ->assertJsonCount(2)
            ->assertJsonPath('0.idFamilleDisciple', $idFamilleAttribuee)
            ->assertJsonPath('0.nomFamilleDisciple', 'Famille X')
            ->assertJsonPath('1.idFamilleDisciple', $idSecondeFamille)
            ->assertJsonPath('1.nomFamilleDisciple', 'Famille Y');

        $liste = $this->getJson('/api/v1/familles-disciples')->assertOk();
        $this->assertEqualsCanonicalizing(
            [$idFamilleAttribuee, $idSecondeFamille],
            collect($liste->json('data'))->pluck('idFamilleDisciple')->all(),
        );
    }

    public function test_affecter_responsable_remplit_puis_cloturer_nettoie_responsable_id(): void
    {
        $this->seConnecter();
        $idPersonne = $this->personne();
        $idFamille = $this->familleDisciple();

        $this->postJson("/api/v1/personnes/{$idPersonne}/familles-disciples", [
            'id_famille_disciple' => $idFamille,
            'fonction' => 'Responsable',
        ])->assertCreated();

        $this->assertDatabaseHas('famille_disciple', [
            'id_famille_disciple' => $idFamille,
            'responsable_id' => $idPersonne,
        ]);

        $this->deleteJson("/api/v1/personnes/{$idPersonne}/familles-disciples/{$idFamille}")
            ->assertNoContent();

        $this->assertDatabaseHas('famille_disciple', [
            'id_famille_disciple' => $idFamille,
            'responsable_id' => null,
        ]);
    }

    public function test_cloturer_nettoie_responsable_id_meme_sans_affectation(): void
    {
        $this->seConnecter();
        $idPersonne = $this->personne();
        $idFamille = FamilleDisciple::query()->create([
            'id_famille_disciple' => (string) Str::uuid(),
            'nom' => 'Famille responsable direct',
            'responsable_id' => $idPersonne,
            'periode_debut' => now()->toDateString(),
            'statut' => 'actif',
        ])->id_famille_disciple;

        $this->deleteJson("/api/v1/personnes/{$idPersonne}/familles-disciples/{$idFamille}")
            ->assertNoContent();

        $this->assertDatabaseHas('famille_disciple', [
            'id_famille_disciple' => $idFamille,
            'responsable_id' => null,
        ]);
    }

    public function test_sans_permission_disciples_est_refuse(): void
    {
        $user = User::factory()->create();
        $this->accorderDroits($user, 'membres.read');
        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        $this->postJson('/api/v1/personnes/'.Str::uuid().'/familles-disciples', [
            'id_famille_disciple' => (string) Str::uuid(),
        ])->assertForbidden();
    }

    private function seConnecter(): User
    {
        $user = User::factory()->create();
        $this->accorderDroits($user, 'disciples.read', 'disciples.update', 'disciples.create');
        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        return $user;
    }

    private function personne(?int $userId = null): string
    {
        return Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'user_id' => $userId,
            'nom' => 'Nkulu',
            'prenom' => 'Sarah',
            'statut' => 'actif',
        ])->id_personne;
    }

    private function familleDisciple(string $nom = 'Famille test'): string
    {
        return FamilleDisciple::query()->create([
            'id_famille_disciple' => (string) Str::uuid(),
            'nom' => $nom,
            'periode_debut' => now()->toDateString(),
            'statut' => 'actif',
        ])->id_famille_disciple;
    }
}
