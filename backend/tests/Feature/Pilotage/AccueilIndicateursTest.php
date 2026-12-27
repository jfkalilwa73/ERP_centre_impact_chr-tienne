<?php

namespace Tests\Feature\Pilotage;

use App\Models\RoleMetier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class AccueilIndicateursTest extends TestCase
{
    use RefreshDatabase;

    public function test_les_indicateurs_globaux_sont_reserves_aux_roles_pastoraux(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user)->getJson('/api/v1/accueil/indicateurs')->assertForbidden();

        $role = RoleMetier::query()->create([
            'id_role' => (string) Str::uuid(),
            'code' => 'CONSEIL_PASTORAL',
            'nom' => 'Conseil pastoral',
            'actif' => true,
        ]);
        $user->rolesMetier()->attach($role->id_role, ['actif' => true]);

        $this->actingAs($user)->getJson('/api/v1/accueil/indicateurs')
            ->assertOk()
            ->assertJsonStructure([
                'data' => [
                    'totaux' => ['personnesTotal', 'personnesActives', 'nouvellesPersonnesMois', 'responsables', 'nouveauxResponsablesMois'],
                    'repartition' => ['hommes', 'femmes', 'enfants'],
                    'croissance',
                    'departements',
                    'familles',
                ],
            ])
            ->assertJsonCount(12, 'data.croissance');
    }
}
