<?php

namespace App\Http\Controllers\Api\V1\Famille;

use App\Http\Controllers\Controller;
use App\Http\Requests\Famille\StoreFamilleImpactRequest;
use App\Http\Requests\Famille\UpdateFamilleImpactRequest;
use App\Http\Resources\Famille\FamilleImpactResource;
use App\Http\Resources\Identite\PersonneResource;
use App\Services\Acces\AccesPageService;
use App\Services\Acces\PerimetreAccesService;
use App\Services\Famille\FamilleImpactService;
use App\Services\Identite\PersonneService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class FamilleImpactController extends Controller
{
    public function __construct(
        private FamilleImpactService $familles,
        private AccesPageService $accesPages,
        private PerimetreAccesService $perimetre,
        private PersonneService $personnes,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $page = max(1, (int) $request->query('page', 1));
        $limit = min(100, max(1, (int) $request->query('limit', 20)));
        $result = $this->familles->lister(
            $page,
            $limit,
            $request->query('q'),
            $this->perimetre->idsFamillesAutorisees($request->user()),
        );

        return response()->json([
            'data' => FamilleImpactResource::collection($result->items())->resolve(),
            'pagination' => ['page' => $result->currentPage(), 'limit' => $result->perPage(), 'total' => $result->total()],
        ]);
    }

    public function store(StoreFamilleImpactRequest $request): JsonResponse
    {
        $famille = $this->familles->creer($request->validated());

        return response()->json((new FamilleImpactResource($famille))->resolve(), Response::HTTP_CREATED);
    }

    public function show(Request $request, string $familleId): JsonResponse
    {
        $this->exigerFamille($request, $familleId);

        return response()->json((new FamilleImpactResource($this->familles->trouver($familleId)))->resolve());
    }

    public function personnes(Request $request, string $familleId): JsonResponse
    {
        $this->familles->trouver($familleId);
        $user = $request->user();

        if ($user && ! $this->perimetre->peutVoirFamille($user, $familleId) && ! $this->perimetre->estAccesLarge($user)) {
            abort(403, 'Cette famille est hors de votre périmètre.');
        }

        $this->accesPages->exigerPageUnite($user, 'famille', $familleId, 'membres');

        $page = max(1, (int) $request->query('page', 1));
        $limit = min(100, max(1, (int) $request->query('limit', 20)));

        $resultat = $this->personnes->lister(
            $page,
            $limit,
            $request->query('q'),
            $request->query('statut'),
        );

        return response()->json([
            'data' => PersonneResource::collection($resultat->items())->resolve(),
            'pagination' => [
                'page' => $resultat->currentPage(),
                'limit' => $resultat->perPage(),
                'total' => $resultat->total(),
            ],
        ]);
    }

    public function update(UpdateFamilleImpactRequest $request, string $familleId): JsonResponse
    {
        $this->exigerPerimetre($request, $familleId);
        $famille = $this->familles->modifier($this->familles->trouver($familleId), $request->validated());

        return response()->json((new FamilleImpactResource($famille))->resolve());
    }

    public function destroy(Request $request, string $familleId): Response
    {
        $this->exigerPerimetre($request, $familleId);
        $this->familles->supprimer($this->familles->trouver($familleId));

        return response()->noContent();
    }

    private function exigerFamille(Request $request, string $familleId): void
    {
        $this->exigerPerimetre($request, $familleId);

        $this->accesPages->exigerFicheUnite($request->user(), 'famille', $familleId, $request->query('onglet'));
    }

    private function exigerPerimetre(Request $request, string $familleId): void
    {
        if (! $this->perimetre->peutVoirFamille($request->user(), $familleId)) {
            abort(403, 'Cette famille est hors de votre périmètre.');
        }
    }
}
