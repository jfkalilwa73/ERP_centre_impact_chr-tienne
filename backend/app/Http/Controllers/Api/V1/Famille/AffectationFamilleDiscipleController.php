<?php

namespace App\Http\Controllers\Api\V1\Famille;

use App\Http\Controllers\Controller;
use App\Http\Requests\Famille\StoreAffectationFamilleDiscipleRequest;
use App\Http\Resources\Famille\AffectationFamilleDiscipleResource;
use App\Models\Personne;
use App\Services\Audit\AuditLogService;
use App\Services\Famille\AffectationFamilleDiscipleService;
use App\Services\Famille\FamilleDiscipleService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class AffectationFamilleDiscipleController extends Controller
{
    public function __construct(
        private AffectationFamilleDiscipleService $affectations,
        private FamilleDiscipleService $familles,
        private AuditLogService $audits,
    ) {}

    public function index(Request $request, string $personneId): JsonResponse
    {
        $affectations = $this->affectations->lister($personneId, $request->query('actif'));
        foreach ($affectations as $affectation) {
            $this->familles->assertAcces($affectation->id_famille_disciple, $request->user());
        }

        return response()->json(AffectationFamilleDiscipleResource::collection($affectations)->resolve());
    }

    public function store(StoreAffectationFamilleDiscipleRequest $request, string $personneId): JsonResponse
    {
        $donnees = $request->validated();
        $this->familles->assertAcces($donnees['id_famille_disciple'] ?? $donnees['idFamilleDisciple'], $request->user());
        $personne = Personne::query()->findOrFail($personneId);
        $affectation = $this->affectations->affecter($personne, $donnees);

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'AFFECTATION_FAMILLE_DISCIPLE',
            'entite_type' => 'personne',
            'id_entite' => (string) $personne->id_personne,
            'nouvelles_valeurs' => [
                'idFamilleDisciple' => $affectation->id_famille_disciple ?? null,
                'fonction' => $affectation->fonction ?? null,
            ],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(
            (new AffectationFamilleDiscipleResource($affectation))->resolve(),
            Response::HTTP_CREATED
        );
    }

    public function destroy(Request $request, string $personneId, string $familleDiscipleId): Response
    {
        $this->familles->assertAcces($familleDiscipleId, $request->user());

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'AFFECTATION_FAMILLE_DISCIPLE_CLOTUREE',
            'entite_type' => 'personne',
            'id_entite' => $personneId,
            'anciennes_valeurs' => ['idFamilleDisciple' => $familleDiscipleId],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        $this->affectations->cloturer($personneId, $familleDiscipleId);

        return response()->noContent();
    }
}
