<?php

namespace Tests\Feature\Famille;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class FamilleImpactHeureReunionTest extends TestCase
{
    use RefreshDatabase;

    public function test_heure_reunion_est_persistee_et_serialisee_sans_date(): void
    {
        $user = User::factory()->create();
        $this->accorderDroits($user, 'familles.create');

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        $response = $this->postJson('/api/v1/familles-impact', [
            'code' => 'HEURE-TEST',
            'nom' => 'Famille test heure réunion',
            'heureReunion' => '18:45',
        ])->assertCreated()
            ->assertJsonPath('heureReunion', '18:45');

        $this->assertSame(
            '18:45:00',
            DB::table('famille_impact')
                ->where('id_famille', $response->json('idFamille'))
                ->value('heure_reunion'),
        );
    }
}
