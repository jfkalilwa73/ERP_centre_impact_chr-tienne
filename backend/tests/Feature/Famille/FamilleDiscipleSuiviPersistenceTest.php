<?php

namespace Tests\Feature\Famille;

use App\Models\CompositionFamilleDisciple;
use App\Models\Departement;
use App\Models\FamilleDisciple;
use App\Models\Membre;
use App\Models\Personne;
use App\Models\PresenceFamilleDisciple;
use App\Models\RapportFamilleDisciple;
use App\Models\ReunionFamilleDisciple;
use App\Models\Site;
use App\Models\TacheReunionFamilleDisciple;
use App\Models\User;
use Database\Seeders\FamilleDiscipleSuiviDemoSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class FamilleDiscipleSuiviPersistenceTest extends TestCase
{
    use RefreshDatabase;

    public function test_reunion_presence_checklist_et_rapport_sont_persistes_avec_leurs_relations(): void
    {
        [$famille, $composition, $user] = $this->creerContexte();
        $debut = now()->startOfMinute();

        $reunion = ReunionFamilleDisciple::query()->create([
            'id_reunion' => (string) Str::uuid(),
            'id_famille_disciple' => $famille->id_famille_disciple,
            'titre' => 'Rencontre de suivi',
            'debut' => $debut,
            'fin' => $debut->copy()->addHour(),
            'statut' => 'tenue',
            'cree_par' => $user->id,
        ]);
        $presence = PresenceFamilleDisciple::query()->create([
            'id_presence' => (string) Str::uuid(),
            'id_famille_disciple' => $famille->id_famille_disciple,
            'id_reunion' => $reunion->id_reunion,
            'id_composition' => $composition->id_composition,
            'present' => true,
            'enregistre_par' => $user->id,
        ]);
        $tache = TacheReunionFamilleDisciple::query()->create([
            'id_tache' => (string) Str::uuid(),
            'id_reunion' => $reunion->id_reunion,
            'libelle' => 'Préparer la salle',
            'ordre' => 1,
            'terminee' => true,
            'terminee_par' => $user->id,
            'terminee_le' => $debut,
        ]);
        $rapport = RapportFamilleDisciple::query()->create([
            'id_rapport' => (string) Str::uuid(),
            'id_reunion' => $reunion->id_reunion,
            'type_rapport' => 'compte_rendu',
            'titre' => 'Compte rendu',
            'contenu' => ['resume' => 'Réunion validée', 'points' => ['Accueil', 'Suivi']],
            'auteur_id' => $user->id,
            'date_rapport' => $debut,
        ]);
        RapportFamilleDisciple::query()->create([
            'id_rapport' => (string) Str::uuid(),
            'id_reunion' => $reunion->id_reunion,
            'type_rapport' => 'suivi',
            'titre' => 'Deuxième rapport',
            'contenu' => ['resume' => 'Un second rapport est permis'],
            'auteur_id' => $user->id,
            'date_rapport' => $debut->copy()->addMinute(),
        ]);

        $rechargee = ReunionFamilleDisciple::query()
            ->with(['familleDisciple', 'presences.familleDisciple', 'presences.composition.membre.personne', 'taches.termineePar', 'rapports.auteur'])
            ->findOrFail($reunion->id_reunion);

        $this->assertSame($famille->id_famille_disciple, $rechargee->familleDisciple->id_famille_disciple);
        $this->assertTrue($rechargee->presences->sole()->present);
        $this->assertSame($famille->id_famille_disciple, $rechargee->presences->sole()->familleDisciple->id_famille_disciple);
        $this->assertSame($composition->id_composition, $rechargee->presences->sole()->composition->id_composition);
        $this->assertSame('Membre', $rechargee->presences->sole()->composition->membre->personne->prenom);
        $this->assertTrue($rechargee->taches->sole()->terminee);
        $this->assertSame($user->id, $rechargee->taches->sole()->termineePar->id);
        $this->assertCount(2, $rechargee->rapports);
        $rapportRecharge = $rechargee->rapports->firstWhere('id_rapport', $rapport->id_rapport);
        $this->assertSame('Réunion validée', $rapportRecharge->contenu['resume']);
        $this->assertSame(['Accueil', 'Suivi'], $rapportRecharge->contenu['points']);
        $this->assertSame($user->id, $rapportRecharge->auteur->id);
        $this->assertTrue($presence->fresh()->present);
        $this->assertTrue($tache->fresh()->terminee_le->equalTo($debut));
        $this->assertTrue($rapport->fresh()->date_rapport->equalTo($debut));
    }

    public function test_base_empeche_deux_reunions_de_la_meme_famille_au_meme_instant(): void
    {
        [$famille] = $this->creerContexte();
        $debut = now()->startOfMinute();

        $this->creerReunion($famille, $debut);

        $this->expectException(QueryException::class);
        $this->creerReunion($famille, $debut);
    }

    public function test_base_empeche_deux_presences_pour_la_meme_composition_et_reunion(): void
    {
        [$famille, $composition] = $this->creerContexte();
        $reunion = $this->creerReunion($famille, now()->startOfMinute());

        PresenceFamilleDisciple::query()->create([
            'id_presence' => (string) Str::uuid(),
            'id_famille_disciple' => $famille->id_famille_disciple,
            'id_reunion' => $reunion->id_reunion,
            'id_composition' => $composition->id_composition,
            'present' => true,
        ]);

        $this->expectException(QueryException::class);
        PresenceFamilleDisciple::query()->create([
            'id_presence' => (string) Str::uuid(),
            'id_famille_disciple' => $famille->id_famille_disciple,
            'id_reunion' => $reunion->id_reunion,
            'id_composition' => $composition->id_composition,
            'present' => false,
        ]);
    }

    public function test_base_empeche_une_presence_sur_une_composition_d_une_autre_famille(): void
    {
        [$famille, $composition] = $this->creerContexte();
        $autreFamille = FamilleDisciple::query()->create([
            'id_famille_disciple' => (string) Str::uuid(),
            'nom' => 'Autre famille',
            'periode_debut' => now()->toDateString(),
            'statut' => 'actif',
        ]);
        $reunion = $this->creerReunion($famille, now()->startOfMinute());

        $this->expectException(QueryException::class);
        PresenceFamilleDisciple::query()->create([
            'id_presence' => (string) Str::uuid(),
            'id_famille_disciple' => $autreFamille->id_famille_disciple,
            'id_reunion' => $reunion->id_reunion,
            'id_composition' => $composition->id_composition,
            'present' => true,
        ]);
    }

    public function test_base_refuse_une_fin_de_reunion_anterieure_au_debut(): void
    {
        [$famille] = $this->creerContexte();
        $debut = now()->startOfMinute();

        $this->expectException(QueryException::class);
        ReunionFamilleDisciple::query()->create([
            'id_reunion' => (string) Str::uuid(),
            'id_famille_disciple' => $famille->id_famille_disciple,
            'titre' => 'Intervalle invalide',
            'debut' => $debut,
            'fin' => $debut->copy()->subMinute(),
        ]);
    }

    public function test_base_refuse_une_tache_inachevee_avec_des_donnees_de_completion(): void
    {
        [$famille] = $this->creerContexte();
        $reunion = $this->creerReunion($famille, now()->startOfMinute());

        $this->expectException(QueryException::class);
        TacheReunionFamilleDisciple::query()->create([
            'id_tache' => (string) Str::uuid(),
            'id_reunion' => $reunion->id_reunion,
            'libelle' => 'État incohérent',
            'ordre' => 1,
            'terminee' => false,
            'terminee_le' => now(),
        ]);
    }

    public function test_seeder_de_demo_est_idempotent(): void
    {
        $this->creerContexte();
        $seeder = app(FamilleDiscipleSuiviDemoSeeder::class);

        $seeder->run();
        $idsAvant = [
            ReunionFamilleDisciple::query()->value('id_reunion'),
            PresenceFamilleDisciple::query()->value('id_presence'),
            TacheReunionFamilleDisciple::query()->value('id_tache'),
            RapportFamilleDisciple::query()->value('id_rapport'),
        ];

        $seeder->run();

        $this->assertSame(1, ReunionFamilleDisciple::query()->count());
        $this->assertSame(1, PresenceFamilleDisciple::query()->count());
        $this->assertSame(1, TacheReunionFamilleDisciple::query()->count());
        $this->assertSame(1, RapportFamilleDisciple::query()->count());
        $this->assertSame($idsAvant, [
            ReunionFamilleDisciple::query()->value('id_reunion'),
            PresenceFamilleDisciple::query()->value('id_presence'),
            TacheReunionFamilleDisciple::query()->value('id_tache'),
            RapportFamilleDisciple::query()->value('id_rapport'),
        ]);
    }

    private function creerReunion(FamilleDisciple $famille, $debut): ReunionFamilleDisciple
    {
        return ReunionFamilleDisciple::query()->create([
            'id_reunion' => (string) Str::uuid(),
            'id_famille_disciple' => $famille->id_famille_disciple,
            'titre' => 'Rencontre unique',
            'debut' => $debut,
        ]);
    }

    private function creerContexte(): array
    {
        $user = User::factory()->create();
        $personne = Personne::query()->create([
            'id_personne' => (string) Str::uuid(),
            'nom' => 'Test',
            'prenom' => 'Membre',
            'statut' => 'actif',
        ]);
        $site = Site::query()->create([
            'id_site' => (string) Str::uuid(),
            'code' => 'SUIVI',
            'nom' => 'Site suivi',
            'actif' => true,
        ]);
        $departement = Departement::query()->create([
            'id_departement' => (string) Str::uuid(),
            'code' => 'SUIVI',
            'nom' => 'Département suivi',
            'id_site' => $site->id_site,
            'actif' => true,
        ]);
        $membre = Membre::query()->create([
            'id_membre' => (string) Str::uuid(),
            'id_personne' => $personne->id_personne,
            'date_integration' => now()->toDateString(),
            'statut_membre' => 'actif',
        ]);
        $famille = FamilleDisciple::query()->create([
            'id_famille_disciple' => (string) Str::uuid(),
            'nom' => 'Famille suivi',
            'periode_debut' => now()->toDateString(),
            'statut' => 'actif',
        ]);
        $composition = CompositionFamilleDisciple::query()->create([
            'id_composition' => (string) Str::uuid(),
            'id_famille_disciple' => $famille->id_famille_disciple,
            'id_membre' => $membre->id_membre,
            'id_personne' => $personne->id_personne,
            'departement_origine_id' => $departement->id_departement,
            'date_debut' => now(),
            'actif' => true,
        ]);

        return [$famille, $composition, $user];
    }
}
