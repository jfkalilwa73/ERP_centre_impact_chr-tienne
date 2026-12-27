<?php

namespace Tests\Feature\Identite;

use App\Models\NotePastorale;
use App\Models\PermissionMetier;
use App\Models\Personne;
use App\Models\RoleMetier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class NotesPastoralesTest extends TestCase
{
    use RefreshDatabase;

    public function test_sans_session_est_refuse(): void
    {
        $personneId = $this->creerPersonne();

        $this->getJson("/api/v1/personnes/{$personneId}/notes-pastorales")
            ->assertUnauthorized();
    }

    public function test_sans_permission_pastorale_notes_est_refuse(): void
    {
        $user = User::factory()->create();
        $this->accorder($user, 'membres.read');
        $this->seConnecter($user);
        $personneId = $this->creerPersonne();

        $this->getJson("/api/v1/personnes/{$personneId}/notes-pastorales")
            ->assertForbidden();

        $this->postJson("/api/v1/personnes/{$personneId}/notes-pastorales", [
            'contenu' => 'Note confidentielle',
        ])->assertForbidden();
    }

    public function test_creer_et_lister_les_notes(): void
    {
        $user = User::factory()->create(['name' => 'Pasteur Test']);
        $this->accorder($user, 'pastorale.notes');
        $this->accorderRolePastoral($user);
        $this->seConnecter($user);
        $personneId = $this->creerPersonne();

        $this->postJson("/api/v1/personnes/{$personneId}/notes-pastorales", [
            'contenu' => 'Premier suivi pastoral',
        ])->assertCreated()
            ->assertJsonPath('contenu', 'Premier suivi pastoral')
            ->assertJsonPath('auteurNom', 'Pasteur Test');

        $this->postJson("/api/v1/personnes/{$personneId}/notes-pastorales", [
            'contenu' => 'Deuxième note',
        ])->assertCreated();

        $reponse = $this->getJson("/api/v1/personnes/{$personneId}/notes-pastorales")
            ->assertOk();

        $this->assertCount(2, $reponse->json());
        $contenus = array_column($reponse->json(), 'contenu');
        sort($contenus);
        $this->assertSame(['Deuxième note', 'Premier suivi pastoral'], $contenus);
    }

    public function test_le_contenu_est_chiffre_en_base(): void
    {
        $user = User::factory()->create();
        $this->accorder($user, 'pastorale.notes');
        $this->accorderRolePastoral($user);
        $this->seConnecter($user);
        $personneId = $this->creerPersonne();

        $this->postJson("/api/v1/personnes/{$personneId}/notes-pastorales", [
            'contenu' => 'Secret très confidentiel',
        ])->assertCreated();

        $brut = DB::table('note_pastorale')->value('contenu');
        $this->assertIsString($brut);
        $this->assertStringNotContainsString('Secret très confidentiel', $brut);
        $this->assertSame('Secret très confidentiel', NotePastorale::query()->first()->contenu);
    }

    public function test_supprimer_une_note(): void
    {
        $user = User::factory()->create();
        $this->accorder($user, 'pastorale.notes');
        $this->accorderRolePastoral($user);
        $this->seConnecter($user);
        $personneId = $this->creerPersonne();

        $noteId = $this->postJson("/api/v1/personnes/{$personneId}/notes-pastorales", [
            'contenu' => 'À supprimer',
        ])->assertCreated()->json('id');

        $this->deleteJson("/api/v1/personnes/{$personneId}/notes-pastorales/{$noteId}")
            ->assertNoContent();

        $this->assertDatabaseMissing('note_pastorale', ['id_note' => $noteId]);
    }

    public function test_contenu_obligatoire(): void
    {
        $user = User::factory()->create();
        $this->accorder($user, 'pastorale.notes');
        $this->accorderRolePastoral($user);
        $this->seConnecter($user);
        $personneId = $this->creerPersonne();

        $this->postJson("/api/v1/personnes/{$personneId}/notes-pastorales", [])
            ->assertUnprocessable();
    }

    public function test_pastorale_notes_sans_role_pastoral_est_refuse(): void
    {
        $user = User::factory()->create();
        $this->accorder($user, 'pastorale.notes');
        $this->seConnecter($user);
        $personneId = $this->creerPersonne();

        $this->getJson("/api/v1/personnes/{$personneId}/notes-pastorales")
            ->assertForbidden();

        $this->postJson("/api/v1/personnes/{$personneId}/notes-pastorales", [
            'contenu' => 'Note confidentielle',
        ])->assertForbidden();
    }

    private function seConnecter(User $user): void
    {
        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();
    }

    private function creerPersonne(): string
    {
        $personne = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Kabila',
            'prenom' => 'Jean',
            'statut' => 'actif',
        ]);

        return $personne->id_personne;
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
