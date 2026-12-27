<?php

namespace Tests\Feature\Acces;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class VerifierDroitTest extends TestCase
{
    use RefreshDatabase;

    public function test_sans_session_est_refuse(): void
    {
        $this->getJson('/api/v1/acces/comptes/1/permissions/finances.read')
            ->assertUnauthorized();
    }

    public function test_compte_introuvable(): void
    {
        $this->seConnecter();

        $this->getJson('/api/v1/acces/comptes/99999/permissions/finances.read')
            ->assertNotFound();
    }

    public function test_sans_droit_autorise_est_faux(): void
    {
        $user = $this->seConnecter();

        $this->getJson("/api/v1/acces/comptes/{$user->id}/permissions/finances.read")
            ->assertOk()
            ->assertJsonPath('compteId', (string) $user->id)
            ->assertJsonPath('permissionCode', 'finances.read')
            ->assertJsonPath('autorise', false)
            ->assertJsonPath('rolesSource', []);
    }

    public function test_avec_chaine_complete_autorise_est_vrai(): void
    {
        $user = User::factory()->create();
        $this->accorderDroits($user, 'comptes.read', 'finances.read');
        $this->seConnecter($user);

        $this->getJson("/api/v1/comptes/{$user->id}/permissions/finances.read")
            ->assertOk()
            ->assertJsonPath('autorise', true)
            ->assertJsonPath('permissionCode', 'finances.read');

        $this->assertNotEmpty(
            $this->getJson("/api/v1/acces/comptes/{$user->id}/permissions/finances.read")
                ->assertOk()
                ->json('rolesSource')
        );
    }

    private function seConnecter(?User $user = null): User
    {
        $user ??= User::factory()->create();
        if ($user->rolesMetier()->doesntExist()) {
            $this->accorderDroits($user, 'comptes.read');
        }

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        return $user;
    }
}