<?php

namespace Tests\Feature\Famille;

use App\Models\FamilleDisciple;
use App\Models\RoleMetier;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class ProgrammationFamilleDiscipleTest extends TestCase
{
    use RefreshDatabase;

    public function test_le_pastoral_peut_enregistrer_lire_et_retirer_un_programme(): void
    {
        $user = $this->comptePastoral();
        $famille = FamilleDisciple::query()->create([
            'id_famille_disciple' => (string) Str::uuid(),
            'nom' => 'Famille test',
            'periode_debut' => CarbonImmutable::today()->toDateString(),
            'statut' => 'actif',
        ]);
        $lundi = CarbonImmutable::today()->next(CarbonImmutable::MONDAY)->toDateString();
        $this->actingAs($user);

        $this->putJson("/api/v1/familles-disciples/programmations/{$lundi}", [
            'familleId' => $famille->id_famille_disciple,
        ])->assertOk()
            ->assertJsonPath('data.semaineDebut', $lundi)
            ->assertJsonPath('data.familleNom', 'Famille test');

        $this->getJson('/api/v1/familles-disciples/programmations?dateDebut='.$lundi.'&dateFin='.$lundi)
            ->assertOk()
            ->assertJsonPath('data.0.familleId', $famille->id_famille_disciple);

        $this->putJson("/api/v1/familles-disciples/programmations/{$lundi}", ['familleId' => null])
            ->assertOk()
            ->assertJsonPath('data', null);

        $this->assertDatabaseMissing('programmation_famille_disciple', ['semaine_debut' => $lundi]);
    }

    public function test_une_semaine_non_lundi_est_refusee(): void
    {
        $this->actingAs($this->comptePastoral());
        $dimanche = CarbonImmutable::today()->next(CarbonImmutable::MONDAY)->addDay()->toDateString();

        $this->putJson("/api/v1/familles-disciples/programmations/{$dimanche}", ['familleId' => null])
            ->assertUnprocessable();
    }

    public function test_un_utilisateur_en_lecture_peut_lire_mais_pas_modifier_la_programmation(): void
    {
        $user = User::factory()->create();
        $this->accorderDroits($user, 'disciples.read');
        $this->actingAs($user);
        $lundi = CarbonImmutable::today()->next(CarbonImmutable::MONDAY)->toDateString();

        $this->getJson('/api/v1/familles-disciples/programmations?dateDebut='.$lundi.'&dateFin='.$lundi)
            ->assertOk()
            ->assertJsonPath('data', []);

        $this->putJson("/api/v1/familles-disciples/programmations/{$lundi}", ['familleId' => null])
            ->assertForbidden();
    }

    public function test_un_role_non_pastoral_ne_peut_pas_modifier_sans_permission(): void
    {
        $user = User::factory()->create();
        $role = RoleMetier::query()->create([
            'id_role' => (string) Str::uuid(),
            'code' => 'LECTURE_SEULE',
            'nom' => 'Lecture seule',
            'actif' => true,
        ]);
        $user->rolesMetier()->attach($role->id_role, ['actif' => true]);
        $lundi = CarbonImmutable::today()->next(CarbonImmutable::MONDAY)->toDateString();
        $this->actingAs($user);

        $this->putJson("/api/v1/familles-disciples/programmations/{$lundi}", ['familleId' => null])
            ->assertForbidden();
    }

    private function comptePastoral(): User
    {
        $user = User::factory()->create();
        $role = RoleMetier::query()->create([
            'id_role' => (string) Str::uuid(),
            'code' => 'PASTEUR',
            'nom' => 'Pasteur',
            'actif' => true,
        ]);
        $user->rolesMetier()->attach($role->id_role, ['actif' => true]);
        $this->accorderDroits($user, 'disciples.read', 'disciples.update', 'disciples.create');

        return $user;
    }
}
