<?php

namespace App\Http\Controllers\Api\V1\Acces;

use App\Http\Controllers\Controller;
use App\Http\Requests\Acces\StorePermissionRequest;
use App\Http\Resources\Acces\PermissionResource;
use App\Http\Resources\Acces\RoleResource;
use App\Services\Acces\PermissionService;
use App\Services\Audit\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use App\Http\Requests\Acces\UpdatePermissionRequest;
use App\Models\PermissionMetier;
use OpenApi\Attributes as OA;

class PermissionController extends Controller
{
    public function __construct(
        private PermissionService $permissions,
        private AuditLogService $audits,
    ) {}

    #[OA\Post(
        path: '/api/v1/acces/permissions',
        summary: 'Créer une permission',
        description: 'Crée une permission métier (permission_metier). Nécessite une session cookie. Le code et le couple module+action doivent être uniques.',
        tags: ['Accès'],
        security: [['cookieAuth' => []]],
        requestBody: new OA\RequestBody(
            required: true,
            content: new OA\JsonContent(
                required: ['code', 'module', 'action'],
                properties: [
                    new OA\Property(property: 'code', type: 'string', example: 'finances.read'),
                    new OA\Property(property: 'module', type: 'string', example: 'finances'),
                    new OA\Property(property: 'action', type: 'string', example: 'read'),
                    new OA\Property(property: 'description', type: 'string', example: 'Consulter les données financières', nullable: true),
                    new OA\Property(property: 'actif', type: 'boolean', example: true, nullable: true),
                ]
            )
        ),
        responses: [
            new OA\Response(response: 201, description: 'Permission créée'),
            new OA\Response(response: 401, description: 'Non authentifié'),
            new OA\Response(response: 409, description: 'Code ou couple module+action déjà utilisé'),
            new OA\Response(response: 422, description: 'Données invalides'),
        ]
    )]
    public function index(Request $request): JsonResponse
    {
        $page = max(1, (int) $request->query('page', 1));
        $limit = min(100, max(1, (int) $request->query('limit', 20)));

        $resultat = $this->permissions->lister(
            $page,
            $limit,
            $request->query('q'),
            $request->query('module'),
        );

        return response()->json([
            'data' => PermissionResource::collection($resultat->items())->resolve(),
            'pagination' => [
                'page' => $resultat->currentPage(),
                'limit' => $resultat->perPage(),
                'total' => $resultat->total(),
            ],
        ]);
    }
    public function store(StorePermissionRequest $request): JsonResponse
    {
        $permission = $this->permissions->creer($request->validated());
        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'PERMISSION_CREATED',
            'entite_type' => 'permission',
            'id_entite' => $permission->id_permission,
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(
            (new PermissionResource($permission))->resolve(),
            Response::HTTP_CREATED
        );
    }

    public function comptes(string $permissionId): JsonResponse
    {
        return response()->json(
            $this->permissions->listerTitulaires($permissionId)
        );
    }

    public function show(string $permissionId): JsonResponse
    {
        return response()->json((new PermissionResource($this->permissions->trouver($permissionId)))->resolve());
    }

    public function roles(string $permissionId): JsonResponse
    {
        return response()->json(RoleResource::collection($this->permissions->listerRoles($permissionId))->resolve());
    }
    public function update(UpdatePermissionRequest $request, string $permissionId): JsonResponse
    {
        $permission = PermissionMetier::query()->find($permissionId);

        if ($permission === null) {
            abort(404, 'Permission introuvable.');
        }

        $permission = $this->permissions->modifier($permission, $request->validated());
        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'PERMISSION_UPDATED',
            'entite_type' => 'permission',
            'id_entite' => $permission->id_permission,
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json((new PermissionResource($permission))->resolve());
    }

    public function destroy(Request $request, string $permissionId): Response
    {
        $permission = PermissionMetier::query()->find($permissionId);

        if ($permission === null) {
            abort(404, 'Permission introuvable.');
        }

        $this->permissions->supprimer($permission);
        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'PERMISSION_DELETED',
            'entite_type' => 'permission',
            'id_entite' => $permissionId,
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->noContent();
    }
}
