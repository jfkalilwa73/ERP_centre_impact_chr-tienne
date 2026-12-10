<?php

namespace Database\Seeders;

use App\Models\CompositionFamilleDisciple;
use App\Models\FamilleDisciple;
use App\Models\PresenceFamilleDisciple;
use App\Models\RapportFamilleDisciple;
use App\Models\ReunionFamilleDisciple;
use App\Models\TacheReunionFamilleDisciple;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

class FamilleDiscipleSuiviDemoSeeder extends Seeder
{
    public function run(): void
    {
        $famille = FamilleDisciple::query()
            ->where('statut', 'actif')
            ->whereHas('compositions', fn ($query) => $query->where('actif', true))
            ->orderBy('nom')
            ->first();

        if (! $famille) {
            throw new RuntimeException('Le seeder de suivi nécessite une Famille des Disciples active avec une composition active.');
        }

        $composition = CompositionFamilleDisciple::query()
            ->where('id_famille_disciple', $famille->id_famille_disciple)
            ->where('actif', true)
            ->orderBy('id_composition')
            ->firstOrFail();

        $userId = User::query()->orderBy('id')->value('id');
        $debut = now()->startOfWeek()->setTime(18, 0);

        DB::transaction(function () use ($famille, $composition, $userId, $debut): void {
            $reunion = ReunionFamilleDisciple::query()->firstOrNew([
                'id_famille_disciple' => $famille->id_famille_disciple,
                'debut' => $debut,
            ]);
            if (! $reunion->exists) {
                $reunion->id_reunion = (string) Str::uuid();
            }
            $reunion->fill([
                'titre' => 'Rencontre de démonstration',
                'statut' => 'tenue',
                'cree_par' => $userId,
                'notes' => 'Enregistrement de démonstration réexécutable.',
            ])->save();

            $presence = PresenceFamilleDisciple::query()->firstOrNew([
                'id_reunion' => $reunion->id_reunion,
                'id_composition' => $composition->id_composition,
            ]);
            if (! $presence->exists) {
                $presence->id_presence = (string) Str::uuid();
            }
            $presence->fill([
                'id_famille_disciple' => $famille->id_famille_disciple,
                'present' => true,
                'commentaire' => 'Présence de démonstration.',
                'enregistre_par' => $userId,
            ])->save();

            $tache = TacheReunionFamilleDisciple::query()->firstOrNew([
                'id_reunion' => $reunion->id_reunion,
                'ordre' => 1,
            ]);
            if (! $tache->exists) {
                $tache->id_tache = (string) Str::uuid();
            }
            $tache->fill([
                'libelle' => 'Préparer le compte rendu',
                'description' => 'Tâche de démonstration de la checklist de réunion.',
                'terminee' => true,
                'terminee_par' => $userId,
                'terminee_le' => $debut,
                'cree_par' => $userId,
            ])->save();

            $rapport = RapportFamilleDisciple::query()->firstOrNew([
                'id_reunion' => $reunion->id_reunion,
                'type_rapport' => 'demonstration',
                'titre' => 'Rapport de démonstration',
            ]);
            if (! $rapport->exists) {
                $rapport->id_rapport = (string) Str::uuid();
            }
            $rapport->fill([
                'contenu' => [
                    'resume' => 'Données de démonstration pour valider la persistance.',
                    'points' => [],
                ],
                'auteur_id' => $userId,
                'date_rapport' => $debut,
            ])->save();
        });

        $this->command?->info('Suivi de démonstration créé ou actualisé pour '.$famille->nom.'.');
    }
}
