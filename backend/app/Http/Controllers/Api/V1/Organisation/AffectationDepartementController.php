<?php

namespace App\Http\Controllers\Api\V1\Organisation;

use App\Http\Controllers\Controller;
use App\Http\Requests\Organisation\StoreAffectationDepartementRequest;
use App\Http\Resources\Organisation\AffectationDepartementResource;
use App\Models\AffecterDepartement;
use App\Models\Personne;
use App\Services\Acces\AccesPageService;
use App\Services\Acces\PerimetreAccesService;
use App\Services\Audit\AuditLogService;
use App\Services\Organisation\AffectationDepartementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use OpenApi\Attributes as OA;

class AffectationDepartementController extends Controller
{
    public function __construct(
        private AffectationDepartementService $affectations,
        private AuditLogService $audits,
        private PerimetreAccesService $perimetre,
        private AccesPageService $accesPages,
    ) {}

    public function index(Request $request, string $personneId): JsonResponse
    {
        $affectations = $this->affectations->lister(
            $personneId,
            $request->query('actif'),
        )->filter(fn ($affectation) => $this->perimetre->peutVoirDepartement($request->user(), $affectation->id_departement)
            || $this->perimetre->estAccesLarge($request->user()));

        return response()->json(
            AffectationDepartementResource::collection($affectations)->resolve()
        );
    }

    #[OA\Post(
        path: '/api/v1/organisation/personnes/{personne}/departements',
        summary: 'Affecter une personne à un département',
        description: 'Crée une affectation active dans affecter_departement. Nécessite une session cookie. {personne} est l\'UUID id_personne.',
        tags: ['Organisation'],
        security: [['cookieAuth' => []]],
        parameters: [
            new OA\Parameter(
                name: 'personne',
                in: 'path',
                required: true,
                schema: new OA\Schema(type: 'string', format: 'uuid', example: '849ba161-9f40-440c-ada3-2ebbb1279944')
            ),
        ],
        requestBody: new OA\RequestBody(
            required: true,
            content: new OA\JsonContent(
                required: ['id_departement'],
                properties: [
                    new OA\Property(property: 'id_departement', type: 'string', format: 'uuid'),
                    new OA\Property(property: 'fonction', type: 'string', example: 'Responsable accueil', nullable: true),
                    new OA\Property(property: 'date_debut', type: 'string', format: 'date-time', nullable: true),
                    new OA\Property(property: 'date_fin', type: 'string', format: 'date-time', nullable: true),
                ]
            )
        ),
        responses: [
            new OA\Response(response: 201, description: 'Affectation créée'),
            new OA\Response(response: 401, description: 'Non authentifié'),
            new OA\Response(response: 404, description: 'Personne ou département introuvable'),
            new OA\Response(response: 409, description: 'Personne déjà affectée à ce département'),
            new OA\Response(response: 422, description: 'Données invalides'),
        ]
    )]
    public function store(StoreAffectationDepartementRequest $request, Personne $personne): JsonResponse
    {
        $donnees = $request->validated();
        $this->exigerDepartement($request, $donnees['id_departement'] ?? $donnees['idDepartement'] ?? null);
        $this->exigerDesignationSuperviseur($request, $donnees['fonction'] ?? null);
        $affectation = $this->affectations->affecter($personne, $donnees);

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'AFFECTATION_DEPARTEMENT',
            'entite_type' => 'personne',
            'id_entite' => $personne->id_personne,
            'nouvelles_valeurs' => [
                'idDepartement' => $affectation->id_departement,
                'fonction' => $affectation->fonction,
            ],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(
            (new AffectationDepartementResource($affectation))->resolve(),
            Response::HTTP_CREATED
        );
    }

    public function destroy(Request $request, string $personneId, string $departementId): Response
    {
        $this->exigerDepartement($request, $departementId);
        $affectation = AffecterDepartement::query()
            ->where('id_personne', $personneId)
            ->where('id_departement', $departementId)
            ->where('actif', true)
            ->first();
        $this->exigerDesignationSuperviseur($request, $affectation?->fonction);
        $this->affectations->cloturer($personneId, $departementId);

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'AFFECTATION_DEPARTEMENT_CLOTUREE',
            'entite_type' => 'personne',
            'id_entite' => $personneId,
            'anciennes_valeurs' => [
                'idDepartement' => $departementId,
                'fonction' => $affectation?->fonction,
            ],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->noContent();
    }

    private function exigerDepartement(Request $request, mixed $departementId): void
    {
        if (! is_string($departementId) || (
            ! $this->perimetre->peutVoirDepartement($request->user(), $departementId)
            && ! $this->perimetre->estAccesLarge($request->user())
        )) {
            abort(403, 'Ce département est hors de votre périmètre.');
        }

        $this->accesPages->exigerPageUnite($request->user(), 'departement', $departementId, 'membres');
    }

    private function exigerDesignationSuperviseur(Request $request, mixed $fonction): void
    {
        if (! is_string($fonction) || ! str_contains(mb_strtolower($fonction), 'superviseur')) {
            return;
        }

        $user = $request->user();
        if (! $user || (! $this->perimetre->estAccesLarge($user) && ! $this->perimetre->aRoleSupervision($user))) {
            abort(403, 'Seule la DGE désigne les superviseurs de département.');
        }
    }
}
