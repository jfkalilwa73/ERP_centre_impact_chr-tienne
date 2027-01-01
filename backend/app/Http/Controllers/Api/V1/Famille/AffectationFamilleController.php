<?php

namespace App\Http\Controllers\Api\V1\Famille;

use App\Http\Controllers\Controller;
use App\Http\Requests\Identite\StoreAffectationFamilleRequest;
use App\Http\Resources\Famille\AffectationFamilleResource;
use App\Services\Acces\AccesPageService;
use App\Services\Acces\PerimetreAccesService;
use App\Services\Audit\AuditLogService;
use App\Services\Famille\AffectationFamilleService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class AffectationFamilleController extends Controller
{
    public function __construct(
        private AffectationFamilleService $affectations,
        private PerimetreAccesService $perimetre,
        private AccesPageService $accesPages,
        private AuditLogService $audits,
    ) {}

    public function index(Request $request, string $personneId): JsonResponse
    {
        $affectations = $this->affectations->lister($personneId, $request->query('actif'))
            ->filter(fn ($affectation) => $this->perimetre->peutVoirFamille($request->user(), $affectation->id_famille));

        return response()->json(AffectationFamilleResource::collection($affectations)->resolve());
    }

    public function store(StoreAffectationFamilleRequest $request, string $personneId): JsonResponse
    {
        $donnees = $request->validated();
        $familleId = $donnees['id_famille'] ?? $donnees['idFamille'] ?? null;
        if (! is_string($familleId) || ! $this->perimetre->peutVoirFamille($request->user(), $familleId)) {
            abort(403, 'Cette famille est hors de votre périmètre.');
        }
        $this->accesPages->exigerPageUnite($request->user(), 'famille', $familleId, 'membres');
        $affectation = $this->affectations->affecter($personneId, $donnees);

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'AFFECTATION_FAMILLE',
            'entite_type' => 'personne',
            'id_entite' => $personneId,
            'nouvelles_valeurs' => [
                'idFamille' => $affectation->id_famille ?? $affectation->id_famille_impact ?? null,
                'fonction' => $affectation->fonction ?? null,
            ],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json((new AffectationFamilleResource($affectation))->resolve(), Response::HTTP_CREATED);
    }

    public function destroy(Request $request, string $personneId, string $familleId): Response
    {
        if (! $this->perimetre->peutVoirFamille($request->user(), $familleId)) {
            abort(403, 'Cette famille est hors de votre périmètre.');
        }
        $this->accesPages->exigerPageUnite($request->user(), 'famille', $familleId, 'membres');

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'AFFECTATION_FAMILLE_CLOTUREE',
            'entite_type' => 'personne',
            'id_entite' => $personneId,
            'anciennes_valeurs' => ['idFamille' => $familleId],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        $this->affectations->cloturer($personneId, $familleId);

        return response()->noContent();
    }
}
