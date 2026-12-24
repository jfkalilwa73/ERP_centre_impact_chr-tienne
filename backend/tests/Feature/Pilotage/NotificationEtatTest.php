<?php

namespace Tests\Feature\Pilotage;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class NotificationEtatTest extends TestCase
{
    use RefreshDatabase;

    public function test_notification_etat_sans_session_est_refuse(): void
    {
        $this->getJson('/api/v1/notifications/etat')->assertUnauthorized();
        $this->putJson('/api/v1/notifications/etat', ['lus' => ['c:abc']])->assertUnauthorized();
    }

    public function test_un_compte_sans_droit_pilotage_peut_lire_et_ecrire_son_etat(): void
    {
        $user = User::factory()->create();
        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        $this->getJson('/api/v1/notifications/etat')
            ->assertOk()
            ->assertJsonPath('data.lus', [])
            ->assertJsonPath('data.masques', []);

        $this->putJson('/api/v1/notifications/etat', [
            'lus' => ['c:compte-rendu:dept-a:act-1', 'd:9f8e7d6c'],
            'masques' => ['c:presence-faible:dept-a:p1'],
        ])->assertOk()
            ->assertJsonPath('data.lus.0', 'c:compte-rendu:dept-a:act-1')
            ->assertJsonPath('data.masques.0', 'c:presence-faible:dept-a:p1');

        $this->getJson('/api/v1/notifications/etat')
            ->assertOk()
            ->assertJsonPath('data.lus.1', 'd:9f8e7d6c');
    }

    public function test_l_etat_est_propre_a_chaque_compte(): void
    {
        $premier = User::factory()->create();
        $second = User::factory()->create();

        $this->postJson('/api/v1/auth/login', [
            'email' => $premier->email,
            'password' => 'password',
        ])->assertOk();

        $this->putJson('/api/v1/notifications/etat', [
            'lus' => ['c:shared-key'],
            'masques' => [],
        ])->assertOk();

        $this->postJson('/api/v1/auth/logout')->assertNoContent();
        $this->app['auth']->forgetGuards();

        $this->postJson('/api/v1/auth/login', [
            'email' => $second->email,
            'password' => 'password',
        ])->assertOk();

        $this->getJson('/api/v1/notifications/etat')
            ->assertOk()
            ->assertJsonPath('data.lus', [])
            ->assertJsonPath('data.masques', []);

        $this->putJson('/api/v1/notifications/etat', [
            'lus' => [],
            'masques' => ['c:shared-key'],
        ])->assertOk();

        $this->postJson('/api/v1/auth/logout')->assertNoContent();
        $this->app['auth']->forgetGuards();

        $this->postJson('/api/v1/auth/login', [
            'email' => $premier->email,
            'password' => 'password',
        ])->assertOk();

        $this->getJson('/api/v1/notifications/etat')
            ->assertOk()
            ->assertJsonPath('data.lus.0', 'c:shared-key')
            ->assertJsonPath('data.masques', []);
    }
}
