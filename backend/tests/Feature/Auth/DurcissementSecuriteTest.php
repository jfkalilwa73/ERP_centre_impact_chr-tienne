<?php

namespace Tests\Feature\Auth;

use App\Models\Departement;
use App\Models\FamilleDisciple;
use App\Models\FamilleImpact;
use App\Models\NotePastorale;
use App\Models\Personne;
use App\Models\Site;
use App\Models\User;
use App\Services\Auth\TotpService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Str;
use Tests\TestCase;

class DurcissementSecuriteTest extends TestCase
{
    use RefreshDatabase;

    public function test_un_compte_bloque_ne_revele_pas_son_etat_sans_le_bon_mot_de_passe(): void
    {
        $user = User::factory()->create(['statut' => 'actif']);
        $user->forceFill([
            'failed_login_attempts' => 5,
            'login_locked_until' => now()->addMinute(),
        ])->save();

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'mauvais',
        ])->assertUnprocessable()
            ->assertJsonMissingPath('code');
    }

    public function test_une_connexion_mfa_exige_le_code(): void
    {
        $secret = app(TotpService::class)->genererSecret();
        $user = User::factory()->create([
            'mfa_active' => true,
            'mfa_secret' => Crypt::encryptString($secret),
            'mfa_confirmed_at' => now(),
        ]);

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertForbidden()
            ->assertJsonPath('code', 'MFA_REQUIRED');

        $code = $this->codeTotp($secret);

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
            'codeTotp' => $code,
        ])->assertOk();
    }

    public function test_une_erreur_api_ne_renvoie_pas_la_pile(): void
    {
        $this->getJson('/api/v1/route-inexistante-audit')
            ->assertNotFound()
            ->assertJsonMissingPath('exception')
            ->assertJsonMissingPath('trace');
    }

    public function test_la_checklist_d_une_autre_famille_est_refusee(): void
    {
        $user = User::factory()->create();
        $this->accorderDroits($user, 'disciples.read', 'disciples.update');
        Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'user_id' => $user->id,
            'nom' => 'Chef',
            'prenom' => 'Local',
            'statut' => 'actif',
        ]);
        $famille = FamilleDisciple::query()->create([
            'id_famille_disciple' => (string) Str::uuid(),
            'nom' => 'Autre famille',
            'periode_debut' => now()->toDateString(),
            'statut' => 'actif',
        ]);

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        $this->getJson('/api/v1/familles-disciples/'.$famille->id_famille_disciple.'/checklist-culte?dateCulte=2026-12-27')
            ->assertForbidden();
    }

    public function test_une_famille_hors_perimetre_est_refusee(): void
    {
        $user = User::factory()->create();
        $this->accorderDroits($user, 'familles.read', 'familles.update');
        Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'user_id' => $user->id,
            'nom' => 'Chef',
            'prenom' => 'Local',
            'statut' => 'actif',
        ]);
        $famille = FamilleImpact::query()->create([
            'id_famille' => (string) Str::uuid(),
            'code' => 'HORS',
            'nom' => 'Famille hors périmètre',
            'actif' => true,
        ]);

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        $this->getJson('/api/v1/familles-impact/'.$famille->id_famille)->assertForbidden();
        $this->getJson('/api/v1/familles-impact')->assertOk()->assertJsonPath('pagination.total', 0);
    }

    public function test_seul_l_auteur_supprime_sa_note_pastorale(): void
    {
        $auteur = User::factory()->create();
        $autre = User::factory()->create();
        $this->accorderDroits($auteur, 'pastorale.notes');
        $this->accorderDroits($autre, 'pastorale.notes');
        $this->accorderRolePastoral($auteur);
        $this->accorderRolePastoral($autre);
        $personne = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Kabila',
            'prenom' => 'Jean',
            'statut' => 'actif',
        ]);
        $note = NotePastorale::query()->create([
            'id_note' => (string) Str::uuid(),
            'id_personne' => $personne->id_personne,
            'contenu' => 'Note confidentielle',
            'auteur_id' => $auteur->id,
        ]);

        $this->postJson('/api/v1/auth/login', [
            'email' => $autre->email,
            'password' => 'password',
        ])->assertOk();

        $this->deleteJson('/api/v1/personnes/'.$personne->id_personne.'/notes-pastorales/'.$note->id_note)
            ->assertForbidden();
    }

    public function test_une_photo_url_ne_peut_pas_etre_modifiee_par_la_fiche(): void
    {
        $user = User::factory()->create();
        $this->accorderDroits($user, 'membres.update');
        $personne = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Kabila',
            'prenom' => 'Jean',
            'statut' => 'actif',
        ]);

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        $this->patchJson('/api/v1/personnes/'.$personne->id_personne, [
            'photoUrl' => 'personnes/'.$personne->id_personne.'/portrait.jpg',
        ])->assertUnprocessable();
    }

    public function test_la_mfa_ne_peut_pas_etre_activee_sans_confirmation(): void
    {
        $admin = User::factory()->create();
        $cible = User::factory()->create(['mfa_active' => false]);
        $this->accorderDroits($admin, 'comptes.update');

        $this->postJson('/api/v1/auth/login', [
            'email' => $admin->email,
            'password' => 'password',
        ])->assertOk();

        $this->patchJson('/api/v1/comptes/'.$cible->id, [
            'mfaActive' => true,
        ])->assertUnprocessable();

        $this->assertFalse((bool) $cible->fresh()->mfa_active);
    }

    public function test_la_desactivation_mfa_invalide_les_sessions(): void
    {
        $admin = User::factory()->create();
        $cible = User::factory()->create();
        $cible->forceFill([
            'mfa_active' => true,
            'mfa_confirmed_at' => now(),
            'auth_version' => 1,
        ])->save();
        $this->accorderDroits($admin, 'comptes.update');

        $this->postJson('/api/v1/auth/login', [
            'email' => $admin->email,
            'password' => 'password',
        ])->assertOk();

        $this->patchJson('/api/v1/comptes/'.$cible->id, [
            'mfaActive' => false,
        ])->assertOk()->assertJsonPath('mfaActive', false);

        $cible->refresh();
        $this->assertFalse((bool) $cible->mfa_active);
        $this->assertSame(2, (int) $cible->auth_version);
    }

    public function test_un_compte_ne_peut_pas_s_attribuer_un_role(): void
    {
        $user = User::factory()->create();
        $this->accorderDroits($user, 'roles.manage');
        $role = \App\Models\RoleMetier::query()->create([
            'id_role' => (string) Str::uuid(),
            'code' => 'ROLE_SELF',
            'nom' => 'Rôle auto-attribution',
            'actif' => true,
        ]);

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        $this->postJson('/api/v1/comptes/'.$user->id.'/roles', [
            'idRole' => $role->id_role,
        ])->assertForbidden();
    }

    public function test_un_mot_de_passe_sans_complexite_est_refuse(): void
    {
        $user = User::factory()->create();
        $this->accorderDroits($user, 'comptes.create');
        $personne = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Kabila',
            'prenom' => 'Jean',
            'statut' => 'actif',
        ]);

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        $this->postJson('/api/v1/comptes', [
            'idPersonne' => $personne->id_personne,
            'email' => 'nouveau@eglise.test',
            'password' => 'password',
        ])->assertUnprocessable();
    }

    public function test_une_affectation_de_departement_hors_perimetre_est_refusee(): void
    {
        $user = User::factory()->create();
        $this->accorderDroits($user, 'departements.update');
        Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'user_id' => $user->id,
            'nom' => 'Chef',
            'prenom' => 'Local',
            'statut' => 'actif',
        ]);
        $cible = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Cible',
            'prenom' => 'Membre',
            'statut' => 'actif',
        ]);
        $site = Site::query()->create([
            'id_site' => (string) Str::uuid(),
            'code' => 'SITE-SEC',
            'nom' => 'Site sécurité',
            'actif' => true,
        ]);
        $departement = Departement::query()->create([
            'id_departement' => (string) Str::uuid(),
            'code' => 'DEPT-SEC',
            'nom' => 'Département hors périmètre',
            'id_site' => $site->id_site,
            'actif' => true,
        ]);

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        $this->postJson('/api/v1/personnes/'.$cible->id_personne.'/departements', [
            'idDepartement' => $departement->id_departement,
        ])->assertForbidden();
    }

    public function test_les_reponses_api_envoient_les_en_tetes_de_securite(): void
    {
        $this->getJson('/api/v1/personnes')
            ->assertUnauthorized()
            ->assertHeader('X-Frame-Options', 'DENY')
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('Referrer-Policy', 'same-origin');
    }

    private function codeTotp(string $secret): string
    {
        $totp = app(TotpService::class);
        $methode = new \ReflectionMethod(TotpService::class, 'code');
        $methode->setAccessible(true);

        return $methode->invoke($totp, $secret, (int) floor(time() / 30));
    }
}
