<?php

namespace App\Http\Controllers\Api\V1\Famille;

use App\Http\Controllers\Controller;
use App\Http\Requests\Famille\StoreRegroupementRequest;
use App\Http\Requests\Famille\StoreRelationRequest;
use App\Http\Resources\Famille\RegroupementResource;
use App\Http\Resources\Famille\RelationResource;
use App\Services\Audit\AuditLogService;
use App\Services\Famille\RegroupementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class RegroupementController extends Controller
{
    public function __construct(
        private RegroupementService $regroupements,
        private AuditLogService $audits,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $page = max(1, (int) $request->query('page', 1));
        $limit = min(100, max(1, (int) $request->query('limit', 20)));

        $resultat = $this->regroupements->lister(
            $page,
            $limit,
            $request->query('q'),
        );

        return response()->json([
            'data' => RegroupementResource::collection($resultat->items())->resolve(),
            'pagination' => [
                'page' => $resultat->currentPage(),
                'limit' => $resultat->perPage(),
                'total' => $resultat->total(),
            ],
        ]);
    }

    public function show(string $regroupementId): JsonResponse
    {
        return response()->json(
            (new RegroupementResource($this->regroupements->trouver($regroupementId)))->resolve()
        );
    }

    public function showPourPersonne(string $personneId): JsonResponse
    {
        return response()->json(
            (new RegroupementResource($this->regroupements->pourPersonne($personneId)))->resolve()
        );
    }

    public function store(StoreRegroupementRequest $request): JsonResponse
    {
        $famille = $this->regroupements->creer($request->validated());

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'REGROUPEMENT_FAMILIAL_CREATED',
            'entite_type' => 'famille',
            'id_entite' => (string) $famille->id_famille,
            'nouvelles_valeurs' => [
                'nomFamille' => $famille->nom_famille,
                'responsableLegalId' => $famille->responsable_legal_id,
            ],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json((new RegroupementResource($famille))->resolve(), Response::HTTP_CREATED);
    }

    public function storeRelation(StoreRelationRequest $request, string $regroupementId): JsonResponse
    {
        $famille = $this->regroupements->trouver($regroupementId);
        $relation = $this->regroupements->ajouterRelation($famille, $request->validated());

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'RELATION_FAMILIALE_AJOUTEE',
            'entite_type' => 'relation_familiale',
            'id_entite' => (string) $relation->id_relation,
            'nouvelles_valeurs' => [
                'idFamille' => $famille->id_famille,
                'idPersonne1' => $relation->id_personne_1,
                'idPersonne2' => $relation->id_personne_2,
                'typeRelation' => $relation->type_relation,
            ],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json((new RelationResource($relation))->resolve(), Response::HTTP_CREATED);
    }

    public function destroyRelation(Request $request, string $regroupementId, string $relationId): Response
    {
        $famille = $this->regroupements->trouver($regroupementId);

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'RELATION_FAMILIALE_RETINEE',
            'entite_type' => 'relation_familiale',
            'id_entite' => $relationId,
            'anciennes_valeurs' => ['idFamille' => $famille->id_famille],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        $this->regroupements->retirerRelation($famille, $relationId);

        return response()->noContent();
    }
}
