<?php

namespace Tests\Feature\Acces;

use App\Models\PermissionMetier;
use App\Models\Personne;
use App\Models\RoleMetier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class RestreindrePersonnesTest extends TestCase
{
    use RefreshDatabase;

    public function test_la_lecture_exige_membres_read(): void
    {
        $this->seConnecter($this->compteAvec(['comptes.read']));

        $this->getJson('/api/v1/personnes')->assertForbidden();
    }

    public function test_un_lecteur_ne_peut_pas_creer_une_personne(): void
    {
        $this->seConnecter($this->compteAvec(['membres.read']));

        $this->getJson('/api/v1/personnes')->assertOk();
        $this->postJson('/api/v1/personnes', [
            'nom' => 'Nuru',
            'prenom' => 'Jean',
        ])->assertForbidden();
    }

    public function test_membres_create_peut_creer_une_personne(): void
    {
        $this->seConnecter($this->compteAvec(['membres.create']));

        $this->postJson('/api/v1/identite/personnes', [
            'nom' => 'Nuru',
            'prenom' => 'Jean',
        ])->assertCreated()
            ->assertJsonPath('data.nom', 'Nuru');
    }

    public function test_modifier_et_supprimer_exigent_leur_permission(): void
    {
        $personne = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Nuru',
            'prenom' => 'Jean',
            'statut' => 'inactif',
        ]);
        $this->seConnecter($this->compteAvec(['membres.read']));

        $this->patchJson("/api/v1/personnes/{$personne->id_personne}", [
            'nom' => 'Kabila',
        ])->assertForbidden();
        $this->deleteJson("/api/v1/personnes/{$personne->id_personne}")->assertForbidden();
    }

    private function compteAvec(array $codes): User
    {
        $user = User::factory()->create();
        $role = RoleMetier::query()->create([
            'id_role' => (string) Str::uuid(),
            'code' => 'ROLE_'.strtoupper(Str::random(6)),
            'nom' => 'Rôle test',
            'actif' => true,
        ]);

        foreach ($codes as $code) {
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
        }

        $user->rolesMetier()->attach($role->id_role, ['actif' => true]);

        return $user;
    }

    private function seConnecter(User $user): void
    {
        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();
    }
}