<?php

namespace App\Services\Famille;

use App\Models\CompositionFamilleDisciple;
use App\Models\PresenceFamilleDisciple;
use App\Models\ReunionFamilleDisciple;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

class SuiviCulteDiscipleService
{
    private const TYPES_CULTE = ['dimanche', 'mercredi', 'vendredi'];

    public function __construct(private FamilleDiscipleService $familles) {}

    /** @return array{typeCulte: string, dateCulte: string, dateDimancheSuivant: string, membres: array<int, array<string, mixed>>, modeSimulation: bool} */
    public function suivi(string $familleId, string $typeCulte, string $dateCulte): array
    {
        $this->validerTypeCulte($typeCulte);

        $compositions = CompositionFamilleDisciple::query()
            ->with(['membre.personne', 'personne'])
            ->where('id_famille_disciple', $familleId)
            ->where('actif', true)
            ->get();

        $reunion = $this->reunion($typeCulte, $dateCulte, $familleId);
        $presences = $reunion
            ? PresenceFamilleDisciple::query()
                ->where('id_reunion', $reunion->id_reunion)
                ->get()
                ->keyBy('id_composition')
            : collect();

        $membres = $compositions
            ->map(function (CompositionFamilleDisciple $composition) use ($presences) {
                $personne = $composition->personne ?? $composition->membre?->personne;
                if (! $personne) {
                    return null;
                }
                $presence = $presences->get($composition->id_composition);

                return [
                    'idPersonne' => $personne->id_personne,
                    'prenom' => $personne->prenom,
                    'nom' => $personne->nom,
                    'telephone' => $personne->telephone,
                    'nouveauVenu' => (bool) $composition->nouveau_venu,
                    'dateAccueil' => $composition->date_debut?->toDateString(),
                    'statutPresence' => $this->statutPresence($presence),
                    'justificationAbsence' => $presence?->commentaire,
                    'presenceDimancheSuivant' => $presence?->presence_dimanche_suivant,
                ];
            })
            ->filter()
            ->sortBy(fn (array $membre) => strtolower(trim(($membre['nom'] ?? '').' '.($membre['prenom'] ?? ''))))
            ->values()
            ->all();

        return [
            'typeCulte' => $typeCulte,
            'dateCulte' => $dateCulte,
            'dateDimancheSuivant' => Carbon::parse($dateCulte)->next(Carbon::SUNDAY)->toDateString(),
            'membres' => $membres,
            'modeSimulation' => false,
        ];
    }

    /** @return array{data: array<int, array<string, mixed>>} */
    public function historique(string $familleId): array
    {
        $rapports = ReunionFamilleDisciple::query()
            ->where('id_famille_disciple', $familleId)
            ->whereIn('type_culte', self::TYPES_CULTE)
            ->whereHas('presences')
            ->with(['presences', 'creePar:id,name'])
            ->orderByDesc('debut')
            ->get()
            ->map(fn (ReunionFamilleDisciple $reunion) => $this->resumeRapport($reunion))
            ->values()
            ->all();

        return ['data' => $rapports];
    }

    /** @return array<string, mixed> */
    public function rapport(string $familleId, string $reunionId): array
    {
        $reunion = ReunionFamilleDisciple::query()
            ->where('id_famille_disciple', $familleId)
            ->whereIn('type_culte', self::TYPES_CULTE)
            ->with(['presences.composition.membre.personne', 'presences.composition.personne', 'creePar:id,name'])
            ->find($reunionId);

        abort_if(! $reunion, 404, 'Rapport de suivi introuvable.');

        $membres = $reunion->presences
            ->map(function (PresenceFamilleDisciple $presence) {
                $personne = $presence->composition?->personne ?? $presence->composition?->membre?->personne;
                if (! $personne) {
                    return null;
                }

                return [
                    'idPersonne' => $personne->id_personne,
                    'prenom' => $personne->prenom,
                    'nom' => $personne->nom,
                    'telephone' => $personne->telephone,
                    'nouveauVenu' => (bool) $presence->composition?->nouveau_venu,
                    'statutPresence' => $this->statutPresence($presence),
                    'justificationAbsence' => $presence->commentaire,
                    'presenceDimancheSuivant' => $presence->presence_dimanche_suivant,
                ];
            })
            ->filter()
            ->sortBy(fn (array $membre) => strtolower(trim(($membre['nom'] ?? '').' '.($membre['prenom'] ?? ''))))
            ->values()
            ->all();

        return [
            'idReunion' => $reunion->id_reunion,
            'typeCulte' => $reunion->type_culte,
            'dateCulte' => $reunion->debut?->toDateString(),
            'titre' => $reunion->titre,
            'enregistrePar' => $reunion->creePar?->name,
            'enregistreLe' => $reunion->date_modification?->toIso8601String(),
            'membres' => $membres,
            'modeSimulation' => false,
        ];
    }

    /** @return array<string, mixed> */
    private function resumeRapport(ReunionFamilleDisciple $reunion): array
    {
        $comptes = ['present' => 0, 'absent' => 0, 'excuse' => 0, 'a_confirmer' => 0];
        foreach ($reunion->presences as $presence) {
            $comptes[$this->statutPresence($presence)]++;
        }

        return [
            'idReunion' => $reunion->id_reunion,
            'typeCulte' => $reunion->type_culte,
            'dateCulte' => $reunion->debut?->toDateString(),
            'titre' => $reunion->titre,
            'total' => $reunion->presences->count(),
            'comptes' => $comptes,
            'enregistrePar' => $reunion->creePar?->name,
            'enregistreLe' => $reunion->date_modification?->toIso8601String(),
        ];
    }

    /** @param array{typeCulte: string, dateCulte: string, membres: array<int, array<string, mixed>>} $payload */
    public function enregistrer(string $familleId, array $payload, int $userId): array
    {
        $this->validerTypeCulte($payload['typeCulte']);
        $reunion = $this->reunion($payload['typeCulte'], $payload['dateCulte'], $familleId, true, $userId);

        $compositions = CompositionFamilleDisciple::query()
            ->where('id_famille_disciple', $familleId)
            ->where('actif', true)
            ->get()
            ->keyBy('id_personne');

        foreach ($payload['membres'] as $ligne) {
            $composition = $compositions->get($ligne['idPersonne']);
            if (! $composition) {
                abort(422, 'Un membre du suivi n’appartient pas à cette Famille des Disciples.');
            }

            $statut = $ligne['statutPresence'];
            $presence = PresenceFamilleDisciple::query()
                ->where('id_reunion', $reunion->id_reunion)
                ->where('id_composition', $composition->id_composition)
                ->first();

            $valeurs = [
                'id_famille_disciple' => $familleId,
                'statut' => $statut,
                'present' => $statut === 'present',
                'commentaire' => $ligne['justificationAbsence'] ?? null,
                'presence_dimanche_suivant' => $ligne['presenceDimancheSuivant'] ?? null,
                'enregistre_par' => $userId,
            ];

            if ($presence) {
                $presence->fill($valeurs);
                $presence->save();
            } else {
                PresenceFamilleDisciple::query()->create([
                    'id_presence' => (string) Str::uuid(),
                    'id_reunion' => $reunion->id_reunion,
                    'id_composition' => $composition->id_composition,
                    ...$valeurs,
                ]);
            }

            if (array_key_exists('nouveauVenu', $ligne)) {
                $composition->nouveau_venu = (bool) $ligne['nouveauVenu'];

                if (! $composition->nouveau_venu) {
                    $this->familles->promouvoirEnMembre($composition);
                }

                $composition->save();
            }
        }

        return $this->suivi($familleId, $payload['typeCulte'], $payload['dateCulte']);
    }

    private function reunion(string $typeCulte, string $dateCulte, string $familleId, bool $creer = false, ?int $userId = null): ?ReunionFamilleDisciple
    {
        $debut = Carbon::parse($dateCulte)->startOfDay();
        $reunion = ReunionFamilleDisciple::query()
            ->where('id_famille_disciple', $familleId)
            ->where('type_culte', $typeCulte)
            ->where('debut', '>=', $debut)
            ->where('debut', '<', $debut->copy()->addDay())
            ->first();

        if ($reunion || ! $creer) {
            return $reunion;
        }

        return ReunionFamilleDisciple::query()->create([
            'id_reunion' => (string) Str::uuid(),
            'id_famille_disciple' => $familleId,
            'titre' => 'Culte de '.$typeCulte,
            'debut' => $debut,
            'statut' => 'tenue',
            'type_culte' => $typeCulte,
            'cree_par' => $userId,
        ]);
    }

    private function statutPresence(?PresenceFamilleDisciple $presence): string
    {
        if (! $presence) {
            return 'a_confirmer';
        }

        return $presence->statut ?? ($presence->present ? 'present' : 'a_confirmer');
    }

    private function validerTypeCulte(string $typeCulte): void
    {
        abort_unless(in_array($typeCulte, self::TYPES_CULTE, true), 422, 'Type de culte invalide.');
    }
}
