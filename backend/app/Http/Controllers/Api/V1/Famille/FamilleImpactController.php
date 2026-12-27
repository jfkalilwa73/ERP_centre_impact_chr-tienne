<?php

namespace App\Http\Controllers\Api\V1\Famille;

use App\Http\Controllers\Controller;
use App\Http\Requests\Famille\StoreFamilleImpactRequest;
use App\Http\Requests\Famille\UpdateFamilleImpactRequest;
use App\Http\Resources\Famille\FamilleImpactResource;
use App\Services\Acces\AccesPageService;
use App\Services\Acces\PerimetreAccesService;
use App\Services\Famille\FamilleImpactService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class FamilleImpactController extends Controller
{
    public function __construct(
        private FamilleImpactService $familles,
        private AccesPageService $accesPages,
        private PerimetreAccesService $perimetre,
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

    public function update(UpdateFamilleImpactRequest $request, string $familleId): JsonResponse
    {
        $this->exigerFamille($request, $familleId);
        $this->accesPages->exigerUneDesPagesUnite($request->user(), 'famille', $familleId, AccesPageService::PAGES_UNITE);
        $famille = $this->familles->modifier($this->familles->trouver($familleId), $request->validated());
        return response()->json((new FamilleImpactResource($famille))->resolve());
    }

    public function destroy(Request $request, string $familleId): Response
    {
        $this->exigerFamille($request, $familleId);
        $this->familles->supprimer($this->familles->trouver($familleId));
        return response()->noContent();
    }

    private function exigerFamille(Request $request, string $familleId): void
    {
        if (! $this->perimetre->peutVoirFamille($request->user(), $familleId)) {
            abort(403, 'Cette famille est hors de votre périmètre.');
        }

        $this->accesPages->exigerFicheUnite($request->user(), 'famille', $familleId, $request->query('onglet'));
    }
}
