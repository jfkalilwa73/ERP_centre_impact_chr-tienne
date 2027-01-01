<?php

namespace App\Http\Controllers\Api\V1\Famille;

use App\Http\Controllers\Controller;
use App\Services\Audit\AuditLogService;
use App\Services\Famille\FamilleDiscipleService;
use App\Services\Famille\SuiviCulteDiscipleService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PresenceFamilleDiscipleController extends Controller
{
    private const TYPES_CULTE = ['dimanche', 'mercredi', 'vendredi'];

    private const STATUTS_PRESENCE = ['a_confirmer', 'present', 'absent', 'excuse'];

    public function __construct(
        private SuiviCulteDiscipleService $suivi,
        private FamilleDiscipleService $familles,
        private AuditLogService $audits,
    ) {}

    public function show(Request $request, string $familleDiscipleId): JsonResponse
    {
        $this->familles->assertAcces($familleDiscipleId, $request->user());
        $validated = $request->validate([
            'typeCulte' => ['required', Rule::in(self::TYPES_CULTE)],
            'dateCulte' => ['required', 'date_format:Y-m-d'],
        ]);

        return response()->json(
            $this->suivi->suivi($familleDiscipleId, $validated['typeCulte'], $validated['dateCulte'])
        );
    }

    public function rapports(Request $request, string $familleDiscipleId): JsonResponse
    {
        $this->familles->assertAcces($familleDiscipleId, $request->user());

        return response()->json($this->suivi->historique($familleDiscipleId));
    }

    public function rapport(Request $request, string $familleDiscipleId, string $reunionId): JsonResponse
    {
        $this->familles->assertAcces($familleDiscipleId, $request->user());

        return response()->json($this->suivi->rapport($familleDiscipleId, $reunionId));
    }

    public function update(Request $request, string $familleDiscipleId): JsonResponse
    {
        $this->familles->assertAcces($familleDiscipleId, $request->user());
        $validated = $request->validate([
            'typeCulte' => ['required', Rule::in(self::TYPES_CULTE)],
            'dateCulte' => ['required', 'date_format:Y-m-d'],
            'membres' => ['required', 'array', 'max:500'],
            'membres.*.idPersonne' => ['required', 'uuid', 'distinct'],
            'membres.*.statutPresence' => ['required', Rule::in(self::STATUTS_PRESENCE)],
            'membres.*.justificationAbsence' => ['nullable', 'string', 'max:2000'],
            'membres.*.presenceDimancheSuivant' => ['nullable', 'boolean'],
            'membres.*.nouveauVenu' => ['sometimes', 'boolean'],
        ]);

        $resultat = $this->suivi->enregistrer($familleDiscipleId, $validated, $request->user()->id);

        $this->audits->enregistrer([
            'user_id' => $request->user()->id,
            'action' => 'PRESENCES_FAMILLE_DISCIPLE_ENREGISTREES',
            'entite_type' => 'famille_disciple',
            'id_entite' => $familleDiscipleId,
            'nouvelles_valeurs' => [
                'typeCulte' => $validated['typeCulte'],
                'dateCulte' => $validated['dateCulte'],
                'nbMembres' => count($validated['membres']),
            ],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json($resultat);
    }
}
