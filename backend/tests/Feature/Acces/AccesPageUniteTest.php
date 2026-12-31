<?php

namespace Tests\Feature\Acces;

use App\Models\AccesPageUnite;
use App\Models\AffecterDepartement;
use App\Models\AppartenirFamille;
use App\Models\Departement;
use App\Models\FamilleImpact;
use App\Models\PermissionMetier;
use App\Models\Personne;
use App\Models\RoleMetier;
use App\Models\Site;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class AccesPageUniteTest extends TestCase
{
    use RefreshDatabase;

    public function test_une_regle_est_enregistree_et_limite_la_fiche(): void
    {
        $user = $this->compteAvec(['roles.manage', 'membres.read']);
        $personne = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Nuru',
            'prenom' => 'Jean',
            'statut' => 'actif',
            'user_id' => $user->id,
        ]);
        $departement = $this->departement();

        $this->seConnecter($user);

        $this->putJson("/api/v1/personnes/{$personne->id_personne}/acces-pages/departement/{$departement->id_departement}", [
            'pages' => ['membres'],
            'pagesApplicationConfigurees' => true,
        ])->assertOk()
            ->assertJsonPath('pages.0', 'membres');

        $this->getJson("/api/v1/departements/{$departement->id_departement}")->assertOk();
        $this->getJson("/api/v1/departements/{$departement->id_departement}?onglet=membres")->assertOk();
        $this->getJson("/api/v1/departements/{$departement->id_departement}?onglet=tableau")->assertForbidden();

        $this->putJson("/api/v1/personnes/{$personne->id_personne}/acces-pages/departement/{$departement->id_departement}", [
            'pages' => ['tableau', 'membres'],
            'pagesApplicationConfigurees' => true,
        ])->assertOk();

        $this->getJson("/api/v1/departements/{$departement->id_departement}")->assertOk();
        $this->getJson("/api/v1/departements/{$departement->id_departement}?onglet=tableau")->assertOk();
        $this->getJson("/api/v1/personnes/{$personne->id_personne}/acces-pages")
            ->assertOk()
            ->assertJsonPath('data.0.typeUnite', 'departement')
            ->assertJsonPath('data.0.pagesApplicationConfigurees', true);
    }

    public function test_sans_permission_de_gestion_l_ecriture_est_refusee(): void
    {
        $user = $this->compteAvec(['membres.read']);
        $personne = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Kabila',
            'prenom' => 'Jean',
            'statut' => 'actif',
            'user_id' => $user->id,
        ]);

        $this->seConnecter($user);

        $this->putJson("/api/v1/personnes/{$personne->id_personne}/acces-pages/departement/".Str::uuid(), [
            'pages' => ['tableau'],
            'pagesApplicationConfigurees' => false,
        ])->assertForbidden();
    }

    public function test_chacun_lit_ses_regles_mais_pas_celles_d_un_autre(): void
    {
        $lecteur = $this->compteAvec(['departements.read']);
        $sien = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Chef',
            'prenom' => 'Local',
            'statut' => 'actif',
            'user_id' => $lecteur->id,
        ]);
        $autre = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Autre',
            'prenom' => 'Personne',
            'statut' => 'actif',
        ]);

        $this->seConnecter($lecteur);

        $this->getJson("/api/v1/personnes/{$sien->id_personne}/acces-pages")->assertOk();
        $this->getJson("/api/v1/personnes/{$autre->id_personne}/acces-pages")->assertForbidden();
    }

    public function test_une_regle_ferme_la_page_personnes_et_conserve_le_catalogue_d_unite(): void
    {
        $user = $this->compteAvec(['membres.read', 'comptes.read', 'departements.read']);
        $personne = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Ilunga',
            'prenom' => 'Amina',
            'statut' => 'actif',
            'user_id' => $user->id,
        ]);
        $departement = $this->departement();
        AffecterDepartement::query()->create([
            'id_personne' => $personne->id_personne,
            'id_departement' => $departement->id_departement,
            'fonction' => 'Chef',
            'actif' => true,
        ]);
        $this->enregistrerRegle($personne->id_personne, $departement->id_departement, ['budget'], true);

        $this->seConnecter($user);

        $this->getJson('/api/v1/personnes')->assertForbidden();
        $this->getJson('/api/v1/comptes')->assertForbidden();
        $this->getJson('/api/v1/departements')->assertForbidden();

        $this->enregistrerRegle($personne->id_personne, $departement->id_departement, ['membres', 'personnes', 'departements'], true);

        $this->getJson('/api/v1/personnes')->assertOk();
        $this->getJson('/api/v1/departements')->assertOk();
        $this->getJson('/api/v1/comptes')->assertForbidden();
    }

    public function test_le_catalogue_personnes_reste_ouvert_pour_l_onglet_membres(): void
    {
        $user = $this->compteAvec(['membres.read']);
        $personne = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Kalala',
            'prenom' => 'Ruth',
            'statut' => 'actif',
            'user_id' => $user->id,
        ]);
        $departement = $this->departement();
        AffecterDepartement::query()->create([
            'id_personne' => $personne->id_personne,
            'id_departement' => $departement->id_departement,
            'fonction' => 'Chef',
            'actif' => true,
        ]);
        $this->enregistrerRegle($personne->id_personne, $departement->id_departement, ['membres'], true);

        $this->seConnecter($user);

        $this->getJson('/api/v1/personnes')->assertOk();
        $this->getJson('/api/v1/membres')->assertForbidden();
    }

    public function test_la_page_departements_permet_de_modifier_le_departement(): void
    {
        $user = $this->compteAvec(['departements.read', 'departements.update']);
        $personne = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Luzolo',
            'prenom' => 'Grâce',
            'statut' => 'actif',
            'user_id' => $user->id,
        ]);
        $departement = $this->departement();
        AffecterDepartement::query()->create([
            'id_personne' => $personne->id_personne,
            'id_departement' => $departement->id_departement,
            'fonction' => 'Chef',
            'actif' => true,
        ]);
        $this->enregistrerRegle($personne->id_personne, $departement->id_departement, ['departements'], true);

        $this->seConnecter($user);

        $this->getJson('/api/v1/departements')->assertOk();
        $this->patchJson("/api/v1/departements/{$departement->id_departement}", [
            'nom' => 'Accueil renommé',
        ])->assertOk()
            ->assertJsonPath('nom', 'Accueil renommé');
    }

    public function test_la_page_familles_permet_de_modifier_la_famille(): void
    {
        $user = $this->compteAvec(['familles.read', 'familles.update']);
        $personne = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Mbala',
            'prenom' => 'Esther',
            'statut' => 'actif',
            'user_id' => $user->id,
        ]);
        $famille = FamilleImpact::query()->create([
            'id_famille' => (string) Str::uuid(),
            'code' => 'FAM-PAGE',
            'nom' => 'Famille pages',
            'actif' => true,
        ]);
        AppartenirFamille::query()->create([
            'id_personne' => $personne->id_personne,
            'id_famille' => $famille->id_famille,
            'fonction' => 'Responsable',
            'actif' => true,
        ]);
        $this->enregistrerRegle($personne->id_personne, $famille->id_famille, ['familles'], true, 'famille');

        $this->seConnecter($user);

        $this->getJson('/api/v1/familles-impact')->assertOk();
        $this->patchJson("/api/v1/familles-impact/{$famille->id_famille}", [
            'nom' => 'Famille renommée',
        ])->assertOk()
            ->assertJsonPath('nom', 'Famille renommée');
    }

    public function test_le_pilotage_masque_les_onglets_fermes(): void
    {
        $large = $this->compteAvec(['roles.manage']);
        $departement = $this->departement();
        $this->seConnecter($large);
        $this->putJson('/api/v1/pilotage', [
            'activites' => [
                $departement->id_departement => [['id' => 'a1', 'titre' => 'Accueil']],
            ],
            'budget' => [
                'enveloppes' => [
                    $departement->id_departement => [['id' => 'e1', 'montant' => 100]],
                ],
                'depenses' => [],
                'rentrees' => [],
            ],
        ])->assertOk();
        $this->postJson('/api/v1/auth/logout')->assertNoContent();
        $this->app['auth']->forgetGuards();

        $user = $this->compteAvec(['activites.read', 'activites.create', 'budget.read', 'budget.request']);
        $personne = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Mwamba',
            'prenom' => 'Pierre',
            'statut' => 'actif',
            'user_id' => $user->id,
        ]);
        AffecterDepartement::query()->create([
            'id_personne' => $personne->id_personne,
            'id_departement' => $departement->id_departement,
            'fonction' => 'Chef',
            'actif' => true,
        ]);
        $this->enregistrerRegle($personne->id_personne, $departement->id_departement, ['membres'], false);

        $this->seConnecter($user);

        $lecture = $this->getJson('/api/v1/pilotage')->assertOk();
        $this->assertArrayNotHasKey($departement->id_departement, $lecture->json('data.activites') ?? []);
        $this->assertArrayNotHasKey($departement->id_departement, $lecture->json('data.budget.enveloppes') ?? []);

        $this->putJson('/api/v1/pilotage', [
            'activites' => [
                $departement->id_departement => [['id' => 'a1', 'titre' => 'Piraté']],
            ],
        ])->assertOk();

        $this->postJson('/api/v1/auth/logout')->assertNoContent();
        $this->app['auth']->forgetGuards();
        $this->seConnecter($large);

        $final = $this->getJson('/api/v1/pilotage')->assertOk();
        $this->assertSame('Accueil', $final->json('data.activites.'.$departement->id_departement.'.0.titre'));
    }

    public function test_roles_read_peut_consulter_les_regles_d_une_autre_personne(): void
    {
        $lecteur = $this->compteAvec(['roles.read']);
        $autre = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Autre',
            'prenom' => 'Personne',
            'statut' => 'actif',
        ]);

        $this->seConnecter($lecteur);

        $this->getJson("/api/v1/personnes/{$autre->id_personne}/acces-pages")
            ->assertOk()
            ->assertJsonPath('data', []);
    }

    private function enregistrerRegle(string $personneId, string $uniteId, array $pages, bool $pagesApplication, string $typeUnite = 'departement'): void
    {
        $regle = AccesPageUnite::query()->firstOrNew([
            'type_unite' => $typeUnite,
            'id_unite' => $uniteId,
            'id_personne' => $personneId,
        ]);
        if (! $regle->exists) {
            $regle->id_regle = (string) Str::uuid();
        }
        $regle->pages = $pages;
        $regle->pages_application_configurees = $pagesApplication;
        $regle->save();
    }

    private function departement(): Departement
    {
        $site = Site::query()->create([
            'id_site' => (string) Str::uuid(),
            'code' => 'SITE-PAGE',
            'nom' => 'Site pages',
            'telephone' => '+243810000009',
            'actif' => true,
        ]);

        return Departement::query()->create([
            'id_departement' => (string) Str::uuid(),
            'code' => 'DEPT-PAGE',
            'nom' => 'Accueil',
            'id_site' => $site->id_site,
            'actif' => true,
        ]);
    }

    private function compteAvec(array $codes): User
    {
        $user = User::factory()->create();
        $role = RoleMetier::query()->create([
            'id_role' => (string) Str::uuid(),
            'code' => 'ROLE_'.strtoupper(Str::random(6)),
            'nom' => 'Rôle pages',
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
