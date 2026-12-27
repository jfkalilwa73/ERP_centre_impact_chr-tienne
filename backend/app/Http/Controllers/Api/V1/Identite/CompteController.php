<?php

namespace App\Http\Controllers\Api\V1\Identite;

use App\Http\Controllers\Controller;
use App\Http\Requests\Identite\StoreCompteRequest;
use App\Http\Requests\Identite\UpdateCompteRequest;
use App\Http\Resources\Identite\CompteResource;
use App\Services\Audit\AuditLogService;
use App\Services\Identite\CompteService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use OpenApi\Attributes as OA;

class CompteController extends Controller
{
    public function __construct(
        private CompteService $comptes,
        private AuditLogService $audits,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $page = max(1, (int) $request->query('page', 1));
        $limit = min(100, max(1, (int) $request->query('limit', 20)));

        $resultat = $this->comptes->lister(
            $page,
            $limit,
            $request->query('q'),
            $request->query('statut'),
        );

        return response()->json([
            'data' => CompteResource::collection($resultat->items())->resolve(),
            'pagination' => [
                'page' => $resultat->currentPage(),
                'limit' => $resultat->perPage(),
                'total' => $resultat->total(),
            ],
        ]);
    }
    public function show(string $compteId): JsonResponse
    {
        $compte = $this->comptes->trouver($compteId);

        return response()->json((new CompteResource($compte))->resolve());
    }

    public function update(UpdateCompteRequest $request, string $compteId): JsonResponse
    {
        $donnees = $request->validated();
        $compte = $this->comptes->modifier($this->comptes->trouver($compteId), $donnees);
        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'COMPTE_UPDATED',
            'entite_type' => 'compte',
            'id_entite' => (string) $compte->id,
            'nouvelles_valeurs' => [
                'statut' => $compte->statut,
                'email' => $compte->email,
                'motDePasseModifie' => array_key_exists('motDePasse', $donnees),
                'mfaActive' => (bool) $compte->mfa_active,
            ],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);
        return response()->json((new CompteResource($compte))->resolve());
    }

    public function destroy(\Illuminate\Http\Request $request, string $compteId): Response
    {
        $compte = $this->comptes->trouver($compteId);
        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'COMPTE_DELETED',
            'entite_type' => 'compte',
            'id_entite' => (string) $compte->id,
            'anciennes_valeurs' => ['statut' => $compte->statut],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);
        $this->comptes->supprimer($compte);
        return response()->noContent();
    }

    #[OA\Post(
        path: '/api/v1/identite/comptes',
        summary: 'Créer un compte de connexion',
        description: 'Crée un User Laravel et le lie à une personne existante. Nécessite une session cookie. Le mot de passe n\'est jamais renvoyé.',
        tags: ['Identité'],
        security: [['cookieAuth' => []]],
        requestBody: new OA\RequestBody(
            required: true,
            content: new OA\JsonContent(
                required: ['id_personne', 'email', 'password'],
                properties: [
                    new OA\Property(property: 'id_personne', type: 'string', format: 'uuid', example: '849ba161-9f40-440c-ada3-2ebbb1279944'),
                    new OA\Property(property: 'email', type: 'string', format: 'email', example: 'bienvenu.karagi@eglise-upn.org'),
                    new OA\Property(property: 'password', type: 'string', format: 'password', example: 'Motdepasse1'),
                    new OA\Property(property: 'statut', type: 'string', enum: ['actif', 'suspendu', 'desactive'], example: 'actif', nullable: true),
                ]
            )
        ),
        responses: [
            new OA\Response(response: 201, description: 'Compte créé'),
            new OA\Response(response: 401, description: 'Non authentifié'),
            new OA\Response(response: 404, description: 'Personne introuvable'),
            new OA\Response(response: 409, description: 'Personne déjà liée ou email déjà utilisé'),
            new OA\Response(response: 422, description: 'Données invalides'),
        ]
    )]
    public function store(StoreCompteRequest $request): JsonResponse
    {
        $user = $this->comptes->creer($request->validated());
        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'COMPTE_CREATED',
            'entite_type' => 'compte',
            'id_entite' => (string) $user->id,
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(
            (new CompteResource($user))->resolve(),
            Response::HTTP_CREATED
        );
    }
}
