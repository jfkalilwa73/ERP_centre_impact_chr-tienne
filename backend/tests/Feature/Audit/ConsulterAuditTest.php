<?php

namespace Tests\Feature\Audit;

use App\Models\User;
use App\Services\Audit\AuditLogService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use App\Models\PermissionMetier;
use App\Models\RoleMetier;
use Tests\TestCase;

class ConsulterAuditTest extends TestCase
{
    use RefreshDatabase;

    public function test_sans_session_est_refuse(): void
    {
        $this->getJson('/api/v1/audit/logs')->assertUnauthorized();
    }

    public function test_liste_vide_reussit(): void
    {
        $this->seConnecter();

        $this->getJson('/api/v1/audit/logs')
            ->assertOk()
            ->assertJsonPath('data', []);
    }

    public function test_liste_les_traces_existantes(): void
    {
        $user = $this->seConnecter();
        $idEntite = (string) Str::uuid();

        app(AuditLogService::class)->enregistrer([
            'user_id' => $user->id,
            'action' => 'SEEDER_TEST',
            'entite_type' => 'personne',
            'id_entite' => $idEntite,
            'nouvelles_valeurs' => ['nom' => 'Nuru'],
        ]);

        $response = $this->getJson('/api/v1/audit/logs');

        $response->assertOk()
            ->assertJsonPath('data.0.action', 'SEEDER_TEST')
            ->assertJsonPath('data.0.entiteType', 'personne')
            ->assertJsonPath('data.0.idEntite', $idEntite)
            ->assertJsonPath('data.0.idCompte', (string) $user->id);

            $this->assertNotEmpty($response->json('data.0.idAudit'));
    }

    public function test_sans_audit_read_est_refuse(): void
    {
        $user = User::factory()->create();

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        $this->getJson('/api/v1/audit-logs')->assertForbidden();
        $this->getJson('/api/v1/audit/logs')->assertForbidden();
    }

    private function seConnecter(): User
    {
        $user = User::factory()->create();
        $this->accorder($user, 'audit.read');

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        return $user;
    }

    private function accorder(User $user, string $code): void
    {
        $role = RoleMetier::query()->create([
            'id_role' => (string) Str::uuid(),
            'code' => 'ROLE_'.strtoupper(Str::random(6)),
            'nom' => 'Rôle test',
            'actif' => true,
        ]);
        [$module, $action] = explode('.', $code, 2);
        $permission = PermissionMetier::query()->create([
            'id_permission' => (string) Str::uuid(),
            'code' => $code,
            'module' => $module,
            'action' => $action,
            'description' => $code,
            'actif' => true,
        ]);
        $role->permissions()->attach($permission->id_permission);
        $user->rolesMetier()->attach($role->id_role, ['actif' => true]);
    }
}