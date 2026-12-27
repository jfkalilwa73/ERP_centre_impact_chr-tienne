<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DocumentationLocaleTest extends TestCase
{
    use RefreshDatabase;

    public function test_la_documentation_sans_session_est_introuvable(): void
    {
        $this->get('/api/documentation')->assertNotFound();
        $this->get('/docs')->assertNotFound();
    }

    public function test_la_documentation_avec_session_reste_disponible_en_test(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->get('/api/documentation')
            ->assertOk();
    }
}
