<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\ConfirmerMfaRequest;
use App\Services\Audit\AuditLogService;
use App\Services\Auth\MfaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MfaController extends Controller
{
    public function __construct(
        private MfaService $mfa,
        private AuditLogService $audits,
    ) {}

    public function preparer(Request $request): JsonResponse
    {
        $resultat = $this->mfa->preparer($request->user());

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'MFA_PREPARE',
            'entite_type' => 'compte',
            'id_entite' => (string) $request->user()?->id,
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(['data' => $resultat]);
    }

    public function confirmer(ConfirmerMfaRequest $request): JsonResponse
    {
        $this->mfa->confirmer($request->user(), $request->validated('codeTotp'));

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'MFA_ACTIVE',
            'entite_type' => 'compte',
            'id_entite' => (string) $request->user()?->id,
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(['data' => ['mfaActive' => true]]);
    }
}
