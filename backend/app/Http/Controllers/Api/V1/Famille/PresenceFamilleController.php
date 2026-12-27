<?php

namespace App\Http\Controllers\Api\V1\Famille;

use App\Http\Controllers\Controller;
use App\Http\Requests\Famille\StorePresencesRequest;
use App\Http\Resources\Famille\AffectationMembreResource;
use App\Http\Resources\Famille\PresenceResource;
use App\Services\Acces\AccesPageService;
use App\Services\Acces\PerimetreAccesService;
use App\Services\Famille\SuiviMembreService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PresenceFamilleController extends Controller
{
    public function __construct(
        private SuiviMembreService $suivi,
        private PerimetreAccesService $perimetre,
        private AccesPageService $accesPages,
    ) {}

    public function synchroniser(Request $request, string $familleId): JsonResponse
    {
        $this->exigerFamille($request, $familleId);

        return response()->json([
            'affectations' => AffectationMembreResource::collection(
                $this->suivi->synchroniserFamille($familleId)
            )->resolve(),
        ]);
    }

    public function index(Request $request, string $familleId): JsonResponse
    {
        $this->exigerFamille($request, $familleId);
        $resultat = $this->suivi->presences($familleId);

        return response()->json([
            'affectations' => AffectationMembreResource::collection($resultat['affectations'])->resolve(),
            'presences' => PresenceResource::collection($resultat['presences'])->resolve(),
            'tauxParticipation' => $resultat['tauxParticipation'],
            'tauxParMembre' => $resultat['tauxParMembre'],
        ]);
    }

    public function store(StorePresencesRequest $request, string $familleId): JsonResponse
    {
        $this->exigerFamille($request, $familleId);
        $donnees = $request->validated();
        $resultat = $this->suivi->enregistrerPresences(
            $familleId,
            $donnees['date_reunion'],
            $donnees['lignes'],
            $request->user()?->id,
        );

        return response()->json([
            'affectations' => AffectationMembreResource::collection($resultat['affectations'])->resolve(),
            'presences' => PresenceResource::collection($resultat['presences'])->resolve(),
            'tauxParticipation' => $resultat['tauxParticipation'],
            'tauxParMembre' => $resultat['tauxParMembre'],
        ]);
    }

    private function exigerFamille(Request $request, string $familleId): void
    {
        if (! $this->perimetre->peutVoirFamille($request->user(), $familleId)) {
            abort(403, 'Cette famille est hors de votre périmètre.');
        }

        $this->accesPages->exigerUneDesPagesUnite($request->user(), 'famille', $familleId, ['tableau', 'membres']);
    }
}