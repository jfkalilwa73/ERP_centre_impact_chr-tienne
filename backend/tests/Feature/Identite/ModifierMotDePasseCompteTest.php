<?php

namespace Tests\Feature\Identite;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class ModifierMotDePasseCompteTest extends TestCase
{
    use RefreshDatabase;

    public function test_le_nouveau_mot_de_passe_est_enregistre_et_revoque_les_sessions_existantes(): void
    {
        $administrateur = User::factory()->create();
        $this->accorderDroits($administrateur, 'comptes.update');
        $compte = User::factory()->create(['password' => Hash::make('AncienPass123!')]);
        $versionInitiale = (int) $compte->auth_version;

        $this->actingAs($administrateur)
            ->patchJson("/api/v1/comptes/{$compte->id}", ['motDePasse' => 'NouveauPass123!'])
            ->assertOk()
            ->assertJsonMissingPath('motDePasse');

        $compte->refresh();
        $this->assertTrue(Hash::check('NouveauPass123!', $compte->password));
        $this->assertFalse(Hash::check('AncienPass123!', $compte->password));
        $this->assertSame($versionInitiale + 1, (int) $compte->auth_version);
        $this->assertSame(0, (int) $compte->failed_login_attempts);
        $this->assertNull($compte->login_locked_until);
    }

    public function test_un_mot_de_passe_trop_court_est_refuse(): void
    {
        $administrateur = User::factory()->create();
        $this->accorderDroits($administrateur, 'comptes.update');
        $compte = User::factory()->create();

        $this->actingAs($administrateur)
            ->patchJson("/api/v1/comptes/{$compte->id}", ['motDePasse' => 'court'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('motDePasse');

        $compte->refresh();
        $this->assertTrue(Hash::check('password', $compte->password));
    }
}
