<?php

namespace App\Http\Controllers\Api\V1\Organisation;

use App\Http\Controllers\Controller;
use App\Http\Requests\Organisation\StoreDepartementRequest;
use App\Http\Requests\Organisation\UpdateDepartementRequest;
use App\Http\Resources\Identite\PersonneResource;
use App\Http\Resources\Organisation\DepartementResource;
use App\Models\Membre;
use App\Services\Acces\AccesPageService;
use App\Services\Acces\PerimetreAccesService;
use App\Services\Audit\AuditLogService;
use App\Services\Identite\PersonneService;
use App\Services\Organisation\DepartementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use OpenApi\Attributes as OA;

class DepartementController extends Controller
{
    public function __construct(
        private DepartementService $departements,
        private PersonneService $personnes,
        private PerimetreAccesService $perimetre,
        private AccesPageService $accesPages,
        private AuditLogService $audits,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $page = max(1, (int) $request->query('page', 1));
        $limit = min(100, max(1, (int) $request->query('limit', 20)));
        $user = $request->user();

        $idsAutorises = null;
        if ($user && ! $this->perimetre->estAccesLarge($user)) {
            $idsAutorises = $this->perimetre->idsDepartementsAutorises($user);
        }

        $resultat = $this->departements->lister(
            $page,
            $limit,
            $request->query('q'),
            $request->query('siteId'),
            $idsAutorises,
        );

        return response()->json([
            'data' => DepartementResource::collection($resultat->items())->resolve(),
            'pagination' => [
                'page' => $resultat->currentPage(),
                'limit' => $resultat->perPage(),
                'total' => $resultat->total(),
            ],
        ]);
    }

    public function personnes(Request $request, string $departementId): JsonResponse
    {
        $this->departements->trouver($departementId);
        $user = $request->user();

        if ($user && ! $this->perimetre->peutVoirDepartement($user, $departementId) && ! $this->perimetre->estAccesLarge($user)) {
            abort(403, 'Ce département est hors de votre périmètre.');
        }

        $this->accesPages->exigerPageUnite($user, 'departement', $departementId, 'membres');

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

    public function personnesACompleter(Request $request, string $departementId): JsonResponse
    {
        $this->departements->trouver($departementId);
        $user = $request->user();

        if ($user && ! $this->perimetre->peutVoirDepartement($user, $departementId) && ! $this->perimetre->estAccesLarge($user)) {
            abort(403, 'Ce département est hors de votre périmètre.');
        }

        $this->accesPages->exigerPageUnite($user, 'departement', $departementId, 'membres');

        $fiches = Membre::query()
            ->with('personne')
            ->where('statut_membre', 'en_attente')
            ->orderByDesc('date_integration')
            ->limit(100)
            ->get()
            ->map(fn (Membre $membre) => [
                'idPersonne' => $membre->personne?->id_personne,
                'prenom' => $membre->personne?->prenom,
                'nom' => $membre->personne?->nom,
                'telephone' => $membre->personne?->telephone,
                'numeroMembre' => $membre->numero_membre,
                'dateIntegration' => $membre->date_integration?->toDateString(),
            ])
            ->filter(fn (array $fiche) => $fiche['idPersonne'] !== null)
            ->values();

        return response()->json(['data' => $fiches]);
    }

    #[OA\Post(
        path: '/api/v1/organisation/departements',
        summary: 'Créer un département',
        description: 'Crée un département rattaché à un site existant. Nécessite une session cookie. Le code doit être unique.',
        tags: ['Organisation'],
        security: [['cookieAuth' => []]],
        requestBody: new OA\RequestBody(
            required: true,
            content: new OA\JsonContent(
                required: ['code', 'nom', 'id_site'],
                properties: [
                    new OA\Property(property: 'code', type: 'string', example: 'DEPT-ACCUEIL'),
                    new OA\Property(property: 'nom', type: 'string', example: 'Département Accueil'),
                    new OA\Property(property: 'id_site', type: 'string', format: 'uuid', example: '11111111-1111-1111-1111-111111111111'),
                    new OA\Property(property: 'mission', type: 'string', example: 'Accueil des membres et visiteurs', nullable: true),
                    new OA\Property(property: 'actif', type: 'boolean', example: true, nullable: true),
                ]
            )
        ),
        responses: [
            new OA\Response(response: 201, description: 'Département créé'),
            new OA\Response(response: 401, description: 'Non authentifié'),
            new OA\Response(response: 404, description: 'Site introuvable'),
            new OA\Response(response: 409, description: 'Code de département déjà utilisé'),
            new OA\Response(response: 422, description: 'Données invalides'),
        ]
    )]
    public function store(StoreDepartementRequest $request): JsonResponse
    {
        $departement = $this->departements->creer($request->validated());

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'DEPARTEMENT_CREATED',
            'entite_type' => 'departement',
            'id_entite' => (string) $departement->id_departement,
            'nouvelles_valeurs' => ['nom' => $departement->nom, 'code' => $departement->code, 'idSite' => $departement->id_site],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(
            (new DepartementResource($departement))->resolve(),
            Response::HTTP_CREATED
        );
    }

    public function show(Request $request, string $departementId): JsonResponse
    {
        $departement = $this->departements->trouver($departementId);
        $user = $request->user();

        if ($user && ! $this->perimetre->peutVoirDepartement($user, $departementId)) {
            abort(403, 'Vous n’avez pas accès à ce département.');
        }

        $this->accesPages->exigerFicheUnite($user, 'departement', $departementId, $request->query('onglet'));

        return response()->json((new DepartementResource($departement))->resolve());
    }

    public function update(UpdateDepartementRequest $request, string $departementId): JsonResponse
    {
        if (! $this->perimetre->peutVoirDepartement($request->user(), $departementId) && ! $this->perimetre->estAccesLarge($request->user())) {
            abort(403, 'Vous n’avez pas accès à ce département.');
        }
        $departement = $this->departements->trouver($departementId);
        $anciennesValeurs = $departement->only(['nom', 'code', 'actif']);
        $departement = $this->departements->modifier($departement, $request->validated());

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'DEPARTEMENT_UPDATED',
            'entite_type' => 'departement',
            'id_entite' => (string) $departement->id_departement,
            'anciennes_valeurs' => $anciennesValeurs,
            'nouvelles_valeurs' => $departement->only(['nom', 'code', 'actif']),
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json((new DepartementResource($departement))->resolve());
    }

    public function destroy(Request $request, string $departementId): Response
    {
        if (! $this->perimetre->estAccesLarge($request->user())) {
            abort(403, 'Vous n’avez pas accès à ce département.');
        }
        $departement = $this->departements->trouver($departementId);

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'DEPARTEMENT_DELETED',
            'entite_type' => 'departement',
            'id_entite' => (string) $departement->id_departement,
            'anciennes_valeurs' => ['nom' => $departement->nom, 'code' => $departement->code],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        $this->departements->supprimer($departement);

        return response()->noContent();
    }
}
