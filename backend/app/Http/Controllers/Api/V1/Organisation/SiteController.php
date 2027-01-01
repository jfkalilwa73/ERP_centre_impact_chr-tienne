<?php

namespace App\Http\Controllers\Api\V1\Organisation;

use App\Http\Controllers\Controller;
use App\Http\Requests\Organisation\StoreSiteRequest;
use App\Http\Requests\Organisation\UpdateSiteRequest;
use App\Http\Resources\Organisation\SiteResource;
use App\Services\Audit\AuditLogService;
use App\Services\Organisation\SiteService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use OpenApi\Attributes as OA;

class SiteController extends Controller
{
    public function __construct(
        private SiteService $sites,
        private AuditLogService $audits,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $page = max(1, (int) $request->query('page', 1));
        $limit = min(100, max(1, (int) $request->query('limit', 20)));

        $resultat = $this->sites->lister(
            $page,
            $limit,
            $request->query('q'),
        );

        return response()->json([
            'data' => SiteResource::collection($resultat->items())->resolve(),
            'pagination' => [
                'page' => $resultat->currentPage(),
                'limit' => $resultat->perPage(),
                'total' => $resultat->total(),
            ],
        ]);
    }

    #[OA\Post(
        path: '/api/v1/organisation/sites',
        summary: 'Créer un site',
        description: 'Crée un site (campus / lieu). Nécessite une session cookie. Le code doit être unique.',
        tags: ['Organisation'],
        security: [['cookieAuth' => []]],
        requestBody: new OA\RequestBody(
            required: true,
            content: new OA\JsonContent(
                required: ['code', 'nom', 'telephone'],
                properties: [
                    new OA\Property(property: 'code', type: 'string', example: 'SITE-GOMBE-01'),
                    new OA\Property(property: 'nom', type: 'string', example: 'Site Gombe'),
                    new OA\Property(property: 'telephone', type: 'string', example: '+243810000002'),
                    new OA\Property(property: 'adresse', type: 'string', example: 'Boulevard du 30 Juin, Gombe', nullable: true),
                    new OA\Property(property: 'ville', type: 'string', example: 'Kinshasa', nullable: true),
                    new OA\Property(property: 'pays', type: 'string', example: 'RDC', nullable: true),
                    new OA\Property(property: 'actif', type: 'boolean', example: true, nullable: true),
                ]
            )
        ),
        responses: [
            new OA\Response(response: 201, description: 'Site créé'),
            new OA\Response(response: 401, description: 'Non authentifié'),
            new OA\Response(response: 409, description: 'Code de site déjà utilisé'),
            new OA\Response(response: 422, description: 'Données invalides'),
        ]
    )]
    public function store(StoreSiteRequest $request): JsonResponse
    {
        $site = $this->sites->creer($request->validated());

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'SITE_CREATED',
            'entite_type' => 'site',
            'id_entite' => (string) $site->id_site,
            'nouvelles_valeurs' => ['nom' => $site->nom, 'code' => $site->code],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(
            (new SiteResource($site))->resolve(),
            Response::HTTP_CREATED
        );
    }

    public function show(string $siteId): JsonResponse
    {
        return response()->json((new SiteResource($this->sites->trouver($siteId)))->resolve());
    }

    public function update(UpdateSiteRequest $request, string $siteId): JsonResponse
    {
        $site = $this->sites->trouver($siteId);
        $anciennesValeurs = $site->only(['nom', 'code', 'actif']);
        $site = $this->sites->modifier($site, $request->validated());

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'SITE_UPDATED',
            'entite_type' => 'site',
            'id_entite' => (string) $site->id_site,
            'anciennes_valeurs' => $anciennesValeurs,
            'nouvelles_valeurs' => $site->only(['nom', 'code', 'actif']),
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json((new SiteResource($site))->resolve());
    }

    public function destroy(Request $request, string $siteId): Response
    {
        $site = $this->sites->trouver($siteId);

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'SITE_DELETED',
            'entite_type' => 'site',
            'id_entite' => (string) $site->id_site,
            'anciennes_valeurs' => ['nom' => $site->nom, 'code' => $site->code],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        $this->sites->supprimer($site);

        return response()->noContent();
    }
}
