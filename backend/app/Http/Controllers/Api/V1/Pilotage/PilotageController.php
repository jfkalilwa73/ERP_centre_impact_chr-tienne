<?php

namespace App\Http\Controllers\Api\V1\Pilotage;

use App\Http\Controllers\Controller;
use App\Http\Requests\Pilotage\UpdatePilotageRequest;
use App\Services\Audit\AuditLogService;
use App\Services\Pilotage\PilotageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class PilotageController extends Controller
{
    public function __construct(
        private PilotageService $pilotage,
        private AuditLogService $audits,
    ) {}

    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $this->pilotage->peutLire($user)) {
            abort(403, 'Vous ne pouvez pas consulter le pilotage.');
        }

        return response()->json(['data' => $this->pilotage->tout($user)]);
    }

    public function update(UpdatePilotageRequest $request): JsonResponse
    {
        $user = $request->user();
        if (! $this->pilotage->peutEcrire($user)) {
            abort(403, 'Vous ne pouvez pas enregistrer le pilotage.');
        }

        Log::info('pilotage.put.integration', [
            'user' => $user->id,
            'clés' => array_keys($request->input('integration', [])),
            'accueils' => count($request->input('integration.accueils', [])),
            'accueillis' => count($request->input('integration.accueillis', [])),
        ]);

        $donnees = $this->pilotage->enregistrer($user, $request->validated());

        $this->audits->enregistrer([
            'user_id' => $user->id,
            'action' => 'PILOTAGE_MAJ',
            'entite_type' => 'pilotage',
            'id_entite' => (string) $user->id,
            'nouvelles_valeurs' => [
                'cles' => array_keys($request->input('integration', [])),
                'accueils' => count($request->input('integration.accueils', [])),
                'accueillis' => count($request->input('integration.accueillis', [])),
            ],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(['data' => $donnees]);
    }
}
