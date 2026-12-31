<?php

namespace Tests\Feature\Famille;

use App\Models\AffecterDepartement;
use App\Models\CompositionFamilleDisciple;
use App\Models\Departement;
use App\Models\FamilleDisciple;
use App\Models\Membre;
use App\Models\Personne;
use App\Models\PresenceFamilleDisciple;
use App\Models\ReunionFamilleDisciple;
use App\Models\Site;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class SuiviCulteDiscipleTest extends TestCase
{
    use RefreshDatabase;

    public function test_le_suivi_d_un_culte_est_enregistre_puis_relit(): void
    {
        [$user, $famille, $personneMembre] = $this->contexte();
        $this->connecter($user);

        $this->getJson("/api/v1/familles-disciples/{$famille->id_famille_disciple}/presences?typeCulte=dimanche&dateCulte=2026-09-14")
            ->assertOk()
            ->assertJsonPath('typeCulte', 'dimanche')
            ->assertJsonPath('dateCulte', '2026-09-14')
            ->assertJsonPath('membres.0.idPersonne', $personneMembre->id_personne)
            ->assertJsonPath('membres.0.statutPresence', 'a_confirmer')
            ->assertJsonPath('membres.0.nouveauVenu', true);

        $this->putJson("/api/v1/familles-disciples/{$famille->id_famille_disciple}/presences", [
            'typeCulte' => 'dimanche',
            'dateCulte' => '2026-09-14',
            'membres' => [[
                'idPersonne' => $personneMembre->id_personne,
                'statutPresence' => 'absent',
                'justificationAbsence' => 'Voyage familial',
                'presenceDimancheSuivant' => false,
                'nouveauVenu' => true,
            ]],
        ])->assertOk()
            ->assertJsonPath('membres.0.statutPresence', 'absent')
            ->assertJsonPath('membres.0.justificationAbsence', 'Voyage familial')
            ->assertJsonPath('membres.0.presenceDimancheSuivant', false);

        $this->assertSame(1, ReunionFamilleDisciple::query()->where('type_culte', 'dimanche')->count());
        $this->assertSame(1, PresenceFamilleDisciple::query()->where('statut', 'absent')->count());
        $this->assertFalse(PresenceFamilleDisciple::query()->sole()->present);

        $this->putJson("/api/v1/familles-disciples/{$famille->id_famille_disciple}/presences", [
            'typeCulte' => 'mercredi',
            'dateCulte' => '2026-09-16',
            'membres' => [[
                'idPersonne' => $personneMembre->id_personne,
                'statutPresence' => 'present',
            ]],
        ])->assertOk()
            ->assertJsonPath('membres.0.statutPresence', 'present');

        $this->assertSame(2, ReunionFamilleDisciple::query()->count());
        $this->assertSame(2, PresenceFamilleDisciple::query()->count());
    }

    public function test_les_rapports_des_suivis_sont_listes_et_detailles(): void
    {
        [$user, $famille, $personneMembre] = $this->contexte();
        $this->connecter($user);

        $this->getJson("/api/v1/familles-disciples/{$famille->id_famille_disciple}/rapports")
            ->assertOk()
            ->assertJsonPath('data', []);

        $this->putJson("/api/v1/familles-disciples/{$famille->id_famille_disciple}/presences", [
            'typeCulte' => 'dimanche',
            'dateCulte' => '2026-09-14',
            'membres' => [[
                'idPersonne' => $personneMembre->id_personne,
                'statutPresence' => 'absent',
                'justificationAbsence' => 'Voyage familial',
            ]],
        ])->assertOk();

        $this->putJson("/api/v1/familles-disciples/{$famille->id_famille_disciple}/presences", [
            'typeCulte' => 'mercredi',
            'dateCulte' => '2026-09-16',
            'membres' => [[
                'idPersonne' => $personneMembre->id_personne,
                'statutPresence' => 'present',
            ]],
        ])->assertOk();

        $reponse = $this->getJson("/api/v1/familles-disciples/{$famille->id_famille_disciple}/rapports")
            ->assertOk();

        $this->assertCount(2, $reponse->json('data'));
        $this->assertSame('mercredi', $reponse->json('data.0.typeCulte'));
        $this->assertSame('2026-09-16', $reponse->json('data.0.dateCulte'));
        $this->assertSame(1, $reponse->json('data.0.comptes.present'));
        $this->assertSame('dimanche', $reponse->json('data.1.typeCulte'));
        $this->assertSame('2026-09-14', $reponse->json('data.1.dateCulte'));
        $this->assertSame(1, $reponse->json('data.1.comptes.absent'));
        $this->assertSame(1, $reponse->json('data.1.total'));

        $idReunion = ReunionFamilleDisciple::query()->where('type_culte', 'dimanche')->sole()->id_reunion;

        $this->getJson("/api/v1/familles-disciples/{$famille->id_famille_disciple}/rapports/{$idReunion}")
            ->assertOk()
            ->assertJsonPath('typeCulte', 'dimanche')
            ->assertJsonPath('dateCulte', '2026-09-14')
            ->assertJsonPath('membres.0.idPersonne', $personneMembre->id_personne)
            ->assertJsonPath('membres.0.statutPresence', 'absent')
            ->assertJsonPath('membres.0.justificationAbsence', 'Voyage familial');

        $this->getJson("/api/v1/familles-disciples/{$famille->id_famille_disciple}/rapports/".Str::uuid())
            ->assertNotFound();
    }

    public function test_les_rapports_sont_limites_a_la_famille_du_responsable(): void
    {
        [$user, $famille] = $this->contexte();
        $this->connecter($user);

        [, $autreFamille] = $this->contexte();

        $this->getJson("/api/v1/familles-disciples/{$autreFamille->id_famille_disciple}/rapports")
            ->assertForbidden();
        $this->getJson("/api/v1/familles-disciples/{$autreFamille->id_famille_disciple}/rapports/".Str::uuid())
            ->assertForbidden();
    }

    public function test_un_membre_hors_famille_est_refuse(): void
    {
        [$user, $famille] = $this->contexte();
        $this->connecter($user);
        $etranger = $this->personneAvecMembre();

        $this->putJson("/api/v1/familles-disciples/{$famille->id_famille_disciple}/presences", [
            'typeCulte' => 'vendredi',
            'dateCulte' => '2026-09-18',
            'membres' => [[
                'idPersonne' => $etranger->id_personne,
                'statutPresence' => 'present',
            ]],
        ])->assertUnprocessable();
    }

    public function test_les_presences_sont_limitees_a_la_famille_du_responsable(): void
    {
        [$user, $famille] = $this->contexte();
        $this->connecter($user);

        [, $autreFamille] = $this->contexte();

        $this->getJson("/api/v1/familles-disciples/{$autreFamille->id_famille_disciple}/presences?typeCulte=dimanche&dateCulte=2026-09-14")
            ->assertForbidden();
        $this->getJson("/api/v1/familles-disciples/{$autreFamille->id_famille_disciple}")
            ->assertForbidden();

        $this->getJson("/api/v1/familles-disciples/{$famille->id_famille_disciple}/presences?typeCulte=dimanche&dateCulte=2026-09-14")
            ->assertOk();
    }

    public function test_sans_lien_avec_la_famille_les_presences_sont_refusees(): void
    {
        [, $famille] = $this->contexte();
        $autre = User::factory()->create();
        $this->accorderDroits($autre, 'disciples.read', 'disciples.update');
        $this->connecter($autre);

        $this->getJson("/api/v1/familles-disciples/{$famille->id_famille_disciple}/presences?typeCulte=dimanche&dateCulte=2026-09-14")
            ->assertForbidden();
    }

    public function test_les_candidats_excluent_les_membres_deja_dans_la_famille(): void
    {
        [$user, $famille, $personneMembre] = $this->contexte();
        $this->connecter($user);

        $disponible = $this->personneAvecMembre('Disponible');
        $this->personneAvecMembre('SansComposition');
        $sansMembre = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'SansMembre',
            'prenom' => 'Pas',
            'statut' => 'actif',
        ]);

        $reponse = $this->getJson("/api/v1/familles-disciples/{$famille->id_famille_disciple}/candidats")
            ->assertOk();

        $ids = collect($reponse->json('data'))->pluck('idPersonne');
        $this->assertContains($disponible->id_personne, $ids);
        $this->assertContains($sansMembre->id_personne, $ids);
        $this->assertNotContains($personneMembre->id_personne, $ids);
        $this->assertCount(4, $ids);
    }

    /** @return array{0: User, 1: FamilleDisciple, 2: Personne} */
    private function contexte(): array
    {
        $user = User::factory()->create();
        $this->accorderDroits($user, 'disciples.read', 'disciples.update');

        $responsable = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'user_id' => $user->id,
            'nom' => 'Responsable',
            'prenom' => 'Test',
            'statut' => 'actif',
        ]);

        $suffixe = strtoupper(Str::random(6));
        $site = Site::query()->create([
            'id_site' => (string) Str::uuid(),
            'code' => 'CULTE'.$suffixe,
            'nom' => 'Site culte',
            'actif' => true,
        ]);
        $departement = Departement::query()->create([
            'id_departement' => (string) Str::uuid(),
            'code' => 'CULTE'.$suffixe,
            'nom' => 'Département culte',
            'id_site' => $site->id_site,
            'actif' => true,
        ]);

        $famille = FamilleDisciple::query()->create([
            'id_famille_disciple' => (string) Str::uuid(),
            'nom' => 'Famille suivi',
            'periode_debut' => now()->toDateString(),
            'responsable_id' => $responsable->id_personne,
            'statut' => 'actif',
        ]);

        $personneMembre = $this->personneAvecMembre('Membre');
        AffecterDepartement::query()->create([
            'id_personne' => $personneMembre->id_personne,
            'id_departement' => $departement->id_departement,
            'fonction' => 'membre',
            'date_debut' => now(),
            'actif' => true,
        ]);
        CompositionFamilleDisciple::query()->create([
            'id_composition' => (string) Str::uuid(),
            'id_famille_disciple' => $famille->id_famille_disciple,
            'id_membre' => Membre::query()->where('id_personne', $personneMembre->id_personne)->sole()->id_membre,
            'id_personne' => $personneMembre->id_personne,
            'departement_origine_id' => $departement->id_departement,
            'date_debut' => now(),
            'actif' => true,
            'nouveau_venu' => true,
        ]);

        return [$user, $famille, $personneMembre];
    }

    private function personneAvecMembre(string $nom = 'Personne'): Personne
    {
        $personne = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => $nom,
            'prenom' => 'Test',
            'statut' => 'actif',
        ]);
        Membre::query()->create([
            'id_membre' => (string) Str::uuid(),
            'id_personne' => $personne->id_personne,
            'date_integration' => now()->toDateString(),
            'statut_membre' => 'actif',
        ]);

        return $personne;
    }

    private function connecter(User $user): void
    {
        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk();
    }
}
