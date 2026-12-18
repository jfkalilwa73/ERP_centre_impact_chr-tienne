<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Tests\TestCase;

class ProtectionConnexionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(ThrottleRequests::class);
    }

    public function test_cinq_echecs_bloquent_le_compte_une_minute_et_renvoient_le_delai(): void
    {
        $user = User::factory()->create(['statut' => 'actif']);

        for ($i = 0; $i < 4; $i++) {
            $this->postJson('/api/v1/auth/login', [
                'email' => $user->email,
                'password' => 'mauvais',
            ])->assertUnprocessable();
        }

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'mauvais',
        ])->assertStatus(429)
            ->assertJsonPath('code', 'ACCOUNT_LOCKED')
            ->assertJsonPath('retryAfterSeconds', 60)
            ->assertHeader('Retry-After', '60');

        $user->refresh();
        $this->assertSame(5, $user->failed_login_attempts);
        $this->assertTrue($user->login_locked_until?->isFuture());
        $this->assertSame('actif', $user->statut);

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertStatus(429)
            ->assertJsonPath('code', 'ACCOUNT_LOCKED');

        $this->getJson('/api/v1/auth/me')->assertUnauthorized();
    }

    public function test_le_blocage_expire_et_une_connexion_reussie_remet_le_compteur_a_zero(): void
    {
        $user = User::factory()->create(['statut' => 'actif']);
        $user->forceFill([
            'failed_login_attempts' => 5,
            'login_locked_until' => now()->subMinute(),
        ])->save();

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        $user->refresh();
        $this->assertSame(0, $user->failed_login_attempts);
        $this->assertNull($user->login_locked_until);
        $this->getJson('/api/v1/auth/me')->assertOk();
    }

    public function test_dix_echecs_suspendent_le_compte(): void
    {
        $user = User::factory()->create(['statut' => 'actif']);

        for ($i = 0; $i < 4; $i++) {
            $this->postJson('/api/v1/auth/login', [
                'email' => $user->email,
                'password' => 'mauvais',
            ])->assertUnprocessable();
        }

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'mauvais',
        ])->assertStatus(429)
            ->assertJsonPath('code', 'ACCOUNT_LOCKED');

        $user->forceFill(['login_locked_until' => now()->subSecond()])->save();

        for ($i = 0; $i < 4; $i++) {
            $this->postJson('/api/v1/auth/login', [
                'email' => $user->email,
                'password' => 'mauvais',
            ])->assertUnprocessable();
        }

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'mauvais',
        ])->assertForbidden()
            ->assertJsonPath('code', 'ACCOUNT_SUSPENDED');

        $user->refresh();
        $this->assertSame('suspendu', $user->statut);
        $this->assertSame(10, $user->failed_login_attempts);
        $this->assertSame(1, $user->auth_version);

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertForbidden()
            ->assertJsonPath('code', 'ACCOUNT_SUSPENDED');

        $this->getJson('/api/v1/auth/me')->assertUnauthorized();
    }

    public function test_un_compte_suspendu_ou_desactive_n_ouvre_pas_de_session(): void
    {
        $suspendu = User::factory()->create(['statut' => 'suspendu']);
        $desactive = User::factory()->create(['statut' => 'desactive']);

        $this->postJson('/api/v1/auth/login', [
            'email' => $suspendu->email,
            'password' => 'password',
        ])->assertForbidden()
            ->assertJsonPath('code', 'ACCOUNT_SUSPENDED');

        $this->postJson('/api/v1/auth/login', [
            'email' => $desactive->email,
            'motDePasse' => 'password',
        ])->assertForbidden()
            ->assertJsonPath('code', 'ACCOUNT_DISABLED');

        $this->getJson('/api/v1/auth/me')->assertUnauthorized();
    }

    public function test_une_session_deja_ouverte_est_coupee_si_le_compte_est_suspendu(): void
    {
        $user = User::factory()->create(['statut' => 'actif']);

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        $user->forceFill([
            'statut' => 'suspendu',
            'auth_version' => 1,
        ])->save();

        $this->getJson('/api/v1/auth/me')
            ->assertForbidden()
            ->assertJsonPath('code', 'ACCOUNT_SUSPENDED');

        $this->app['auth']->forgetGuards();

        $this->getJson('/api/v1/auth/me')->assertUnauthorized();
    }

    public function test_mot_de_passe_seul_ouvre_la_session(): void
    {
        $user = User::factory()->create(['statut' => 'actif']);

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'motDePasse' => 'password',
        ])->assertOk()
            ->assertJsonPath('data.email', $user->email)
            ->assertJsonMissingPath('token');
    }
}
