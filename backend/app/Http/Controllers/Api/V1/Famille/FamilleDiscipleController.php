<?php

namespace App\Http\Controllers\Api\V1\Famille;

use App\Http\Controllers\Controller;
use App\Http\Requests\Famille\StoreCompositionFamilleDiscipleRequest;
use App\Http\Requests\Famille\StoreFamilleDiscipleRequest;
use App\Http\Requests\Famille\UpdateCompositionFamilleDiscipleRequest;
use App\Http\Requests\Famille\UpdateFamilleDiscipleRequest;
use App\Http\Resources\Famille\CompositionFamilleDiscipleResource;
use App\Http\Resources\Famille\FamilleDiscipleResource;
use App\Services\Audit\AuditLogService;
use App\Services\Famille\FamilleDiscipleService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class FamilleDiscipleController extends Controller
{
    public function __construct(
        private FamilleDiscipleService $familles,
        private AuditLogService $audits,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $page = max(1, (int) $request->query('page', 1));
        $limit = min(100, max(1, (int) $request->query('limit', 20)));
        $resultat = $this->familles->lister($page, $limit, $request->user());

        return response()->json([
            'data' => FamilleDiscipleResource::collection($resultat->items())->resolve(),
            'pagination' => [
                'page' => $resultat->currentPage(),
                'limit' => $resultat->perPage(),
                'total' => $resultat->total(),
            ],
            'modeSimulation' => false,
        ]);
    }

    public function store(StoreFamilleDiscipleRequest $request): JsonResponse
    {
        $famille = $this->familles->creer($request->validated());

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'FAMILLE_DISCIPLE_CREATED',
            'entite_type' => 'famille_disciple',
            'id_entite' => (string) $famille->id_famille_disciple,
            'nouvelles_valeurs' => ['nom' => $famille->nom, 'statut' => $famille->statut],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json((new FamilleDiscipleResource($famille))->resolve(), Response::HTTP_CREATED);
    }

    public function show(Request $request, string $familleDiscipleId): JsonResponse
    {
        $this->familles->assertAcces($familleDiscipleId, $request->user());

        return response()->json(
            (new FamilleDiscipleResource($this->familles->trouver($familleDiscipleId)))->resolve()
        );
    }

    public function candidats(Request $request, string $familleDiscipleId): JsonResponse
    {
        $this->familles->assertAcces($familleDiscipleId, $request->user());

        $recherche = $request->query('q');
        $type = $request->query('type');

        return response()->json([
            'data' => $this->familles
                ->candidats(
                    $familleDiscipleId,
                    is_string($recherche) ? $recherche : null,
                    in_array($type, ['membre', 'nouveau_venu'], true) ? $type : 'membre',
                )
                ->map(fn ($personne) => [
                    'idPersonne' => $personne->id_personne,
                    'prenom' => $personne->prenom,
                    'nom' => $personne->nom,
                    'postnom' => $personne->postnom,
                    'telephone' => null,
                    'statut' => $personne->statut,
                    'statutMembre' => $personne->statut_membre ?? null,
                ])
                ->values()
                ->all(),
        ]);
    }

    public function storeMembre(StoreCompositionFamilleDiscipleRequest $request, string $familleDiscipleId): JsonResponse
    {
        $this->familles->assertAcces($familleDiscipleId, $request->user());
        $composition = $this->familles->admettre($familleDiscipleId, $request->validated(), $request->user());

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'COMPOSITION_FAMILLE_DISCIPLE_AJOUTEE',
            'entite_type' => 'famille_disciple',
            'id_entite' => $familleDiscipleId,
            'nouvelles_valeurs' => [
                'idComposition' => $composition->id_composition,
                'idPersonne' => $composition->id_personne ?? $composition->id_membre ?? null,
            ],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(
            (new CompositionFamilleDiscipleResource($composition))->resolve(),
            Response::HTTP_CREATED
        );
    }

    public function updateMembre(
        UpdateCompositionFamilleDiscipleRequest $request,
        string $familleDiscipleId,
        string $compositionId,
    ): JsonResponse {
        $this->familles->assertAcces($familleDiscipleId, $request->user());
        $composition = $this->familles->modifierComposition(
            $familleDiscipleId,
            $compositionId,
            $request->validated(),
        );

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'COMPOSITION_FAMILLE_DISCIPLE_MODIFIEE',
            'entite_type' => 'famille_disciple',
            'id_entite' => $familleDiscipleId,
            'nouvelles_valeurs' => ['idComposition' => $compositionId],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json((new CompositionFamilleDiscipleResource($composition))->resolve());
    }

    public function destroyMembre(Request $request, string $familleDiscipleId, string $compositionId): Response
    {
        $this->familles->assertAcces($familleDiscipleId, $request->user());

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'COMPOSITION_FAMILLE_DISCIPLE_RETISEE',
            'entite_type' => 'famille_disciple',
            'id_entite' => $familleDiscipleId,
            'anciennes_valeurs' => ['idComposition' => $compositionId],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        $this->familles->retirerComposition($familleDiscipleId, $compositionId);

        return response()->noContent();
    }

    public function showPourPersonne(Request $request, string $personneId): JsonResponse
    {
        $famille = $this->familles->pourPersonne($personneId);
        if (is_array($famille) && isset($famille['idFamilleDisciple'])) {
            $this->familles->assertAcces($famille['idFamilleDisciple'], $request->user());
        }

        return response()->json($famille);
    }

    public function showPourResponsable(Request $request, string $personneId): JsonResponse
    {
        if ($request->user()?->personne?->id_personne !== $personneId) {
            $this->familles->assertAccesPourPersonne($personneId, $request->user());
        }

        return response()->json($this->familles->pourResponsable($personneId));
    }

    public function update(UpdateFamilleDiscipleRequest $request, string $familleDiscipleId): JsonResponse
    {
        $this->familles->assertAcces($familleDiscipleId, $request->user());
        $familleAvant = $this->familles->trouver($familleDiscipleId);
        $famille = $this->familles->modifier($familleDiscipleId, $request->validated(), $request->user());

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'FAMILLE_DISCIPLE_UPDATED',
            'entite_type' => 'famille_disciple',
            'id_entite' => $familleDiscipleId,
            'anciennes_valeurs' => ['nom' => $familleAvant->nom, 'statut' => $familleAvant->statut],
            'nouvelles_valeurs' => ['nom' => $famille->nom, 'statut' => $famille->statut],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json((new FamilleDiscipleResource($famille))->resolve());
    }

    public function destroy(Request $request, string $familleDiscipleId): Response
    {
        $famille = $this->familles->trouver($familleDiscipleId);

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'FAMILLE_DISCIPLE_DELETED',
            'entite_type' => 'famille_disciple',
            'id_entite' => $familleDiscipleId,
            'anciennes_valeurs' => ['nom' => $famille->nom, 'statut' => $famille->statut],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        $this->familles->supprimer($familleDiscipleId, $request->user());

        return response()->noContent();
    }
}
