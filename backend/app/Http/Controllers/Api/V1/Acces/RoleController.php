<?php

namespace App\Http\Controllers\Api\V1\Acces;

use App\Http\Controllers\Controller;
use App\Http\Requests\Acces\StoreRoleRequest;
use App\Http\Resources\Acces\RoleResource;
use App\Services\Acces\RoleService;
use App\Services\Audit\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use App\Http\Requests\Acces\UpdateRoleRequest;
use Illuminate\Http\Response;
use OpenApi\Attributes as OA;

class RoleController extends Controller
{
    public function __construct(
        private RoleService $roles,
        private AuditLogService $audits,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $page = max(1, (int) $request->query('page', 1));
        $limit = min(100, max(1, (int) $request->query('limit', 20)));

        $resultat = $this->roles->lister(
            $page,
            $limit,
            $request->query('q'),
        );

        return response()->json([
            'data' => RoleResource::collection($resultat->items())->resolve(),
            'pagination' => [
                'page' => $resultat->currentPage(),
                'limit' => $resultat->perPage(),
                'total' => $resultat->total(),
            ],
        ]);
    }
    public function show(string $roleId): JsonResponse
    {
        $role = $this->roles->trouver($roleId);

        return response()->json((new RoleResource($role))->resolve());
    }

    public function update(UpdateRoleRequest $request, string $roleId): JsonResponse
    {
        $role = $this->roles->trouver($roleId);
        $role = $this->roles->modifier($role, $request->validated());
        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'ROLE_UPDATED',
            'entite_type' => 'role',
            'id_entite' => $role->id_role,
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json((new RoleResource($role))->resolve());
    }

    public function destroy(Request $request, string $roleId): Response
    {
        $role = $this->roles->trouver($roleId);
        $this->roles->supprimer($role);
        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'ROLE_DELETED',
            'entite_type' => 'role',
            'id_entite' => $roleId,
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->noContent();
    }

    #[OA\Post(
        path: '/api/v1/roles',
        summary: 'Créer un rôle métier',
        description: 'Crée un rôle (role_metier). Nécessite une session cookie. Le code doit être unique.',
        tags: ['Accès'],
        security: [['cookieAuth' => []]],
        requestBody: new OA\RequestBody(
            required: true,
            content: new OA\JsonContent(
                required: ['code', 'nom'],
                properties: [
                    new OA\Property(property: 'code', type: 'string', example: 'PASTEUR'),
                    new OA\Property(property: 'nom', type: 'string', example: 'Pasteur'),
                    new OA\Property(property: 'description', type: 'string', example: 'Accompagnement pastoral', nullable: true),
                    new OA\Property(property: 'niveauConfidentialite', type: 'integer', example: 3, nullable: true),
                    new OA\Property(property: 'actif', type: 'boolean', example: true, nullable: true),
                ]
            )
        ),
        responses: [
            new OA\Response(response: 201, description: 'Rôle créé'),
            new OA\Response(response: 401, description: 'Non authentifié'),
            new OA\Response(response: 409, description: 'Code de rôle déjà utilisé'),
            new OA\Response(response: 422, description: 'Données invalides'),
        ]
    )]
    public function store(StoreRoleRequest $request): JsonResponse
    {
        $role = $this->roles->creer($request->validated());
        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'ROLE_CREATED',
            'entite_type' => 'role',
            'id_entite' => $role->id_role,
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(
            (new RoleResource($role))->resolve(),
            Response::HTTP_CREATED
        );
    }
}