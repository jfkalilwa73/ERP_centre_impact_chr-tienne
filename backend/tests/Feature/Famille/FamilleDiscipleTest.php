<?php

namespace Tests\Feature\Famille;

use App\Models\AffecterDepartement;
use App\Models\Departement;
use App\Models\FamilleDisciple;
use App\Models\Membre;
use App\Models\Personne;
use App\Models\PilotageDocument;
use App\Models\Site;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class FamilleDiscipleTest extends TestCase
{
    use RefreshDatabase;

    public function test_sans_session_est_refuse(): void
    {
        $this->getJson('/api/v1/familles-disciples')->assertUnauthorized();
    }

    public function test_creer_lister_admettre_et_retirer(): void
    {
        $user = $this->seConnecter();
        $siteId = $this->site();
        $depId = $this->departement($siteId);
        $idPersonne = $this->personne($user->id);

        AffecterDepartement::query()->create([
            'id_personne' => $idPersonne,
            'id_departement' => $depId,
            'fonction' => 'membre',
            'date_debut' => now(),
            'actif' => true,
        ]);

        $this->postJson("/api/v1/personnes/{$idPersonne}/membre", [
            'dateIntegration' => '2026-01-15',
            'statutMembre' => 'actif',
        ])->assertCreated();

        $famille = $this->postJson('/api/v1/familles-disciples', [
            'nom' => 'Famille Royal',
            'periodeDebut' => '2026-09-01',
            'responsableId' => $idPersonne,
        ])->assertCreated()
            ->assertJsonPath('nom', 'Famille Royal')
            ->assertJsonPath('modeSimulation', false);

        $idFamille = $famille->json('idFamilleDisciple');

        $liste = $this->getJson('/api/v1/familles-disciples')->assertOk();
        $this->assertSame(1, $liste->json('pagination.total'));
        $this->assertFalse($liste->json('modeSimulation'));

        $composition = $this->postJson("/api/v1/familles-disciples/{$idFamille}/membres", [
            'idPersonne' => $idPersonne,
            'dateAccueil' => '2026-10-01',
        ])->assertCreated();

        $this->getJson("/api/v1/familles-disciples/{$idFamille}")
            ->assertOk()
            ->assertJsonPath('compositions.0.idPersonne', $idPersonne);

        $this->getJson("/api/v1/personnes/{$idPersonne}/famille-disciple")
            ->assertOk()
            ->assertJsonPath('idFamilleDisciple', $idFamille)
            ->assertJsonPath('nomFamilleDisciple', 'Famille Royal');

        $this->deleteJson(
            "/api/v1/familles-disciples/{$idFamille}/membres/".$composition->json('idComposition')
        )->assertNoContent();
    }

    public function test_la_fiche_responsable_d_une_personne_sans_famille_est_vide(): void
    {
        $this->seConnecter();
        $idPersonne = $this->personne();

        $this->getJson("/api/v1/personnes/{$idPersonne}/famille-disciple-responsable")
            ->assertOk()
            ->assertExactJson([]);
    }

    public function test_archiver_une_famille_la_rend_introuvable(): void
    {
        $this->seConnecter();

        $famille = $this->postJson('/api/v1/familles-disciples', [
            'nom' => 'Famille éphémère',
            'periodeDebut' => '2026-09-01',
        ])->assertCreated();
        $idFamille = $famille->json('idFamilleDisciple');

        $this->deleteJson("/api/v1/familles-disciples/{$idFamille}")->assertNoContent();

        $this->assertDatabaseHas('famille_disciple', [
            'id_famille_disciple' => $idFamille,
            'statut' => 'archive',
        ]);

        $this->getJson("/api/v1/familles-disciples/{$idFamille}")->assertNotFound();
        $this->getJson('/api/v1/familles-disciples')
            ->assertOk()
            ->assertJsonPath('pagination.total', 0);
    }

    public function test_un_responsable_ne_peut_pas_archiver_sa_famille(): void
    {
        $user = User::factory()->create();
        $this->accorderDroits($user, 'disciples.read', 'disciples.update');
        $idPersonne = $this->personne($user->id);
        $idFamille = FamilleDisciple::query()->create([
            'id_famille_disciple' => (string) Str::uuid(),
            'nom' => 'Famille du responsable',
            'responsable_id' => $idPersonne,
            'periode_debut' => now()->toDateString(),
            'statut' => 'actif',
        ])->id_famille_disciple;

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        $this->deleteJson("/api/v1/familles-disciples/{$idFamille}")->assertForbidden();

        $this->assertDatabaseHas('famille_disciple', [
            'id_famille_disciple' => $idFamille,
            'statut' => 'actif',
        ]);
    }

    public function test_les_candidats_membres_listent_le_repertoire_et_excluent_les_deja_rattaches(): void
    {
        $this->seConnecter();
        $depId = $this->departement($this->site());

        $idFamille = $this->postJson('/api/v1/familles-disciples', [
            'nom' => 'Famille Test',
            'periodeDebut' => '2026-09-01',
        ])->assertCreated()->json('idFamilleDisciple');

        $idMembre = $this->personne();
        $this->postJson("/api/v1/personnes/{$idMembre}/membre", [
            'dateIntegration' => '2026-01-15',
            'statutMembre' => 'actif',
        ])->assertCreated();
        AffecterDepartement::query()->create([
            'id_personne' => $idMembre,
            'id_departement' => $depId,
            'fonction' => 'membre',
            'date_debut' => now(),
            'actif' => true,
        ]);

        $idNouveauVenue = $this->personne();

        $membres = $this->getJson("/api/v1/familles-disciples/{$idFamille}/candidats?type=membre")
            ->assertOk()->json('data');
        $this->assertEqualsCanonicalizing(
            [$idMembre, $idNouveauVenue],
            array_column($membres, 'idPersonne')
        );

        $nouveaux = $this->getJson("/api/v1/familles-disciples/{$idFamille}/candidats?type=nouveau_venu")
            ->assertOk()->json('data');
        $this->assertSame([$idNouveauVenue], array_column($nouveaux, 'idPersonne'));

        $this->postJson("/api/v1/familles-disciples/{$idFamille}/membres", [
            'idPersonne' => $idMembre,
            'dateAccueil' => '2026-12-01',
        ])->assertCreated();

        $membres = $this->getJson("/api/v1/familles-disciples/{$idFamille}/candidats?type=membre")
            ->assertOk()->json('data');
        $this->assertSame([$idNouveauVenue], array_column($membres, 'idPersonne'));

        $nouveaux = $this->getJson("/api/v1/familles-disciples/{$idFamille}/candidats?type=nouveau_venu")
            ->assertOk()->json('data');
        $this->assertSame([$idNouveauVenue], array_column($nouveaux, 'idPersonne'));
    }

    public function test_admettre_marque_l_accueilli_comme_admis_dans_le_pilotage(): void
    {
        $this->seConnecter();

        $idFamille = $this->postJson('/api/v1/familles-disciples', [
            'nom' => 'Famille Registre',
            'periodeDebut' => '2026-09-01',
        ])->assertCreated()->json('idFamilleDisciple');

        PilotageDocument::query()->create([
            'cle' => 'integration',
            'contenu' => [
                'accueils' => [
                    ['id' => 'acc-1', 'prenom' => 'Awa', 'nom' => 'Du Registre', 'idFamilleDisciple' => $idFamille, 'admis' => false],
                    ['id' => 'acc-2', 'prenom' => 'Bo', 'nom' => 'Autre', 'idFamilleDisciple' => $idFamille, 'admis' => false],
                ],
            ],
        ]);

        $this->postJson("/api/v1/familles-disciples/{$idFamille}/membres", [
            'dateAccueil' => '2026-12-01',
            'nouveauVenu' => true,
            'prenom' => 'Awa',
            'nom' => 'Du Registre',
            'accueilId' => 'acc-1',
        ])->assertCreated();

        $accueils = collect(PilotageDocument::query()->find('integration')->contenu['accueils'])->keyBy('id');
        $this->assertTrue($accueils['acc-1']['admis']);
        $this->assertFalse($accueils['acc-2']['admis']);
    }

    public function test_les_candidats_membres_incluent_les_personnes_et_membres_inactifs(): void
    {
        $this->seConnecter();

        $idFamille = $this->postJson('/api/v1/familles-disciples', [
            'nom' => 'Famille Inactifs',
            'periodeDebut' => '2026-09-01',
        ])->assertCreated()->json('idFamilleDisciple');

        $idInactif = $this->personne();
        $this->postJson("/api/v1/personnes/{$idInactif}/membre", [
            'dateIntegration' => '2026-01-15',
            'statutMembre' => 'inactif',
        ])->assertCreated();
        Personne::query()->whereKey($idInactif)->update(['statut' => 'inactif']);

        $idSansDossier = $this->personne();

        $data = $this->getJson("/api/v1/familles-disciples/{$idFamille}/candidats?type=membre")
            ->assertOk()->json('data');

        $candidat = collect($data)->firstWhere('idPersonne', $idInactif);
        $this->assertNotNull($candidat);
        $this->assertSame('inactif', $candidat['statut']);
        $this->assertSame('inactif', $candidat['statutMembre']);

        $sansDossier = collect($data)->firstWhere('idPersonne', $idSansDossier);
        $this->assertNotNull($sansDossier);
        $this->assertNull($sansDossier['statutMembre']);
    }

    public function test_accueillir_un_nouveau_venu_cree_la_personne_depuis_ses_coordonnees(): void
    {
        $this->seConnecter();
        $depId = $this->departement($this->site());

        $idFamille = $this->postJson('/api/v1/familles-disciples', [
            'nom' => 'Famille Accueil',
            'periodeDebut' => '2026-09-01',
        ])->assertCreated()->json('idFamilleDisciple');

        $reponse = $this->postJson("/api/v1/familles-disciples/{$idFamille}/membres", [
            'dateAccueil' => '2026-12-01',
            'nouveauVenu' => true,
            'prenom' => 'Grâce',
            'nom' => 'Du Registre',
            'telephone' => '+243 900 000 001',
            'departementOrigineId' => $depId,
        ])->assertCreated();

        $personne = Personne::query()->where('nom', 'Du Registre')->where('prenom', 'Grâce')->firstOrFail();
        $this->assertSame($personne->id_personne, $reponse->json('idPersonne'));
        $this->assertDatabaseMissing('membre', [
            'id_personne' => $personne->id_personne,
        ]);
        $this->assertDatabaseHas('composition_famille_disciple', [
            'id_famille_disciple' => $idFamille,
            'id_personne' => $personne->id_personne,
            'id_membre' => null,
            'nouveau_venu' => true,
        ]);

        $this->postJson("/api/v1/familles-disciples/{$idFamille}/membres", [
            'dateAccueil' => '2026-12-02',
            'nouveauVenu' => true,
            'prenom' => 'Grâce',
            'nom' => 'Du Registre',
            'telephone' => '+243 900 000 001',
            'departementOrigineId' => $depId,
        ])->assertConflict();
    }

    public function test_un_nouveau_venu_n_a_pas_de_dossier_membre_avant_confirmation(): void
    {
        $this->seConnecter();
        $depId = $this->departement($this->site());

        $idFamille = $this->postJson('/api/v1/familles-disciples', [
            'nom' => 'Famille Accueil',
            'periodeDebut' => '2026-09-01',
        ])->assertCreated()->json('idFamilleDisciple');

        $idPersonne = $this->personne();

        $reponse = $this->postJson("/api/v1/familles-disciples/{$idFamille}/membres", [
            'idPersonne' => $idPersonne,
            'dateAccueil' => '2026-12-01',
            'nouveauVenu' => true,
            'departementOrigineId' => $depId,
        ])->assertCreated();

        $this->assertDatabaseMissing('membre', ['id_personne' => $idPersonne]);
        $this->assertDatabaseHas('composition_famille_disciple', [
            'id_famille_disciple' => $idFamille,
            'id_personne' => $idPersonne,
            'id_membre' => null,
            'nouveau_venu' => true,
            'departement_origine_id' => null,
        ]);
    }

    public function test_le_dossier_membre_du_nouveau_venu_est_cree_quand_la_famille_confirme(): void
    {
        $this->seConnecter();
        $depId = $this->departement($this->site());

        $idFamille = $this->postJson('/api/v1/familles-disciples', [
            'nom' => 'Famille Accueil',
            'periodeDebut' => '2026-09-01',
        ])->assertCreated()->json('idFamilleDisciple');

        $idPersonne = $this->personne();

        $reponse = $this->postJson("/api/v1/familles-disciples/{$idFamille}/membres", [
            'idPersonne' => $idPersonne,
            'dateAccueil' => '2026-12-01',
            'nouveauVenu' => true,
            'departementOrigineId' => $depId,
        ])->assertCreated();

        $this->assertDatabaseHas('composition_famille_disciple', [
            'id_personne' => $idPersonne,
            'departement_origine_id' => null,
        ]);

        AffecterDepartement::query()->create([
            'id_personne' => $idPersonne,
            'id_departement' => $depId,
            'fonction' => 'membre',
            'date_debut' => now(),
            'actif' => true,
        ]);

        $this->patchJson(
            "/api/v1/familles-disciples/{$idFamille}/membres/".$reponse->json('idComposition'),
            ['nouveauVenu' => false],
        )->assertOk()->assertJsonPath('nouveauVenu', false);

        $idMembre = Membre::query()->where('id_personne', $idPersonne)->value('id_membre');
        $this->assertNotNull($idMembre);
        $this->assertDatabaseHas('membre', [
            'id_membre' => $idMembre,
            'id_personne' => $idPersonne,
            'statut_membre' => 'actif',
        ]);
        $this->assertDatabaseHas('composition_famille_disciple', [
            'id_famille_disciple' => $idFamille,
            'id_personne' => $idPersonne,
            'id_membre' => $idMembre,
            'nouveau_venu' => false,
            'departement_origine_id' => $depId,
        ]);
    }

    public function test_clore_le_suivi_familial_garde_la_personne_et_cree_le_membre(): void
    {
        $this->seConnecter();

        $idFamille = $this->postJson('/api/v1/familles-disciples', [
            'nom' => 'Famille Suivi',
            'periodeDebut' => '2026-09-01',
        ])->assertCreated()->json('idFamilleDisciple');

        $idPersonne = $this->personne();

        $reponse = $this->postJson("/api/v1/familles-disciples/{$idFamille}/membres", [
            'idPersonne' => $idPersonne,
            'dateAccueil' => '2026-12-01',
            'nouveauVenu' => true,
        ])->assertCreated();

        $this->assertDatabaseMissing('membre', ['id_personne' => $idPersonne]);

        $this->patchJson(
            "/api/v1/familles-disciples/{$idFamille}/membres/".$reponse->json('idComposition'),
            ['suiviFamilialTermine' => true],
        )->assertOk()
            ->assertJsonPath('suiviFamilialTermine', true)
            ->assertJsonPath('nouveauVenu', false)
            ->assertJsonPath('actif', true);

        $this->assertDatabaseHas('membre', [
            'id_personne' => $idPersonne,
            'statut_membre' => 'actif',
        ]);
        $this->assertDatabaseHas('composition_famille_disciple', [
            'id_famille_disciple' => $idFamille,
            'id_personne' => $idPersonne,
            'actif' => true,
            'nouveau_venu' => false,
            'suivi_familial_termini' => true,
        ]);

        $this->getJson("/api/v1/familles-disciples/{$idFamille}")
            ->assertOk()
            ->assertJsonPath('compositions.0.idPersonne', $idPersonne);
    }

    public function test_rattacher_un_membre_de_l_eglise_cree_son_dossier_actif(): void
    {
        $this->seConnecter();

        $idFamille = $this->postJson('/api/v1/familles-disciples', [
            'nom' => 'Famille Membre',
            'periodeDebut' => '2026-09-01',
        ])->assertCreated()->json('idFamilleDisciple');

        $idPersonne = $this->personne();

        $this->postJson("/api/v1/familles-disciples/{$idFamille}/membres", [
            'idPersonne' => $idPersonne,
            'dateAccueil' => '2026-12-01',
        ])->assertCreated();

        $this->assertDatabaseHas('membre', [
            'id_personne' => $idPersonne,
            'statut_membre' => 'actif',
        ]);
    }

    public function test_admettre_sans_departement_d_origine(): void
    {
        $this->seConnecter();

        $idFamille = $this->postJson('/api/v1/familles-disciples', [
            'nom' => 'Famille sans département',
            'periodeDebut' => '2026-09-01',
        ])->assertCreated()->json('idFamilleDisciple');

        $idPersonne = $this->personne();

        $this->postJson("/api/v1/familles-disciples/{$idFamille}/membres", [
            'idPersonne' => $idPersonne,
            'dateAccueil' => '2026-12-01',
        ])->assertCreated();

        $this->assertDatabaseHas('composition_famille_disciple', [
            'id_famille_disciple' => $idFamille,
            'actif' => true,
            'departement_origine_id' => null,
        ]);
    }

    public function test_un_compte_accueil_ne_peut_accueillir_qu_un_nouveau_venu(): void
    {
        $user = User::factory()->create();
        $this->accorderDroits($user, 'disciples.read', 'disciples.accueillir');
        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        $this->departement($this->site());

        $idFamille = FamilleDisciple::query()->create([
            'id_famille_disciple' => (string) Str::uuid(),
            'nom' => 'Famille ouverte à l’accueil',
            'periode_debut' => now()->toDateString(),
            'statut' => 'actif',
        ])->id_famille_disciple;

        $this->getJson("/api/v1/familles-disciples/{$idFamille}")->assertOk();
        $this->getJson("/api/v1/familles-disciples/{$idFamille}/candidats?type=nouveau_venu")->assertOk();

        $idNouveauVenue = $this->personne();
        $this->postJson("/api/v1/familles-disciples/{$idFamille}/membres", [
            'idPersonne' => $idNouveauVenue,
            'dateAccueil' => '2026-12-01',
            'nouveauVenu' => true,
        ])->assertCreated();

        $idMembre = $this->personne();
        Membre::query()->create([
            'id_membre' => (string) Str::uuid(),
            'id_personne' => $idMembre,
            'date_integration' => now()->toDateString(),
            'statut_membre' => 'actif',
        ]);

        $this->postJson("/api/v1/familles-disciples/{$idFamille}/membres", [
            'idPersonne' => $idMembre,
            'dateAccueil' => '2026-12-01',
        ])->assertForbidden();

        $this->postJson("/api/v1/familles-disciples/{$idFamille}/membres", [
            'idPersonne' => $idMembre,
            'dateAccueil' => '2026-12-01',
            'nouveauVenu' => true,
        ])->assertForbidden();
    }

    public function test_un_compte_accueil_sans_read_peut_lister_les_familles(): void
    {
        $user = User::factory()->create();
        $this->accorderDroits($user, 'disciples.accueillir');
        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        FamilleDisciple::query()->create([
            'id_famille_disciple' => (string) Str::uuid(),
            'nom' => 'Famille visible à l’accueil',
            'periode_debut' => now()->toDateString(),
            'statut' => 'actif',
        ]);

        $this->getJson('/api/v1/familles-disciples')->assertOk()
            ->assertJsonPath('pagination.total', 1);
    }

    private function seConnecter(): User
    {
        $user = User::factory()->create();
        $this->accorderDroits($user, 'membres.create', 'disciples.read', 'disciples.create', 'disciples.update');
        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();

        return $user;
    }

    private function personne(?int $userId = null): string
    {
        return Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'user_id' => $userId,
            'nom' => 'Nkulu',
            'prenom' => 'Sarah',
            'statut' => 'actif',
        ])->id_personne;
    }

    private function site(): string
    {
        return Site::query()->create([
            'id_site' => (string) Str::uuid(),
            'nom' => 'Site Test',
            'code' => 'ST',
            'actif' => true,
        ])->id_site;
    }

    private function departement(string $siteId): string
    {
        return Departement::query()->create([
            'id_departement' => (string) Str::uuid(),
            'code' => 'ACC',
            'nom' => 'Accueil',
            'id_site' => $siteId,
            'actif' => true,
        ])->id_departement;
    }
}
