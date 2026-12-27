<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\ConfirmerMfaRequest;
use App\Services\Auth\MfaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MfaController extends Controller
{
    public function __construct(private MfaService $mfa) {}

    public function preparer(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->mfa->preparer($request->user())]);
    }

    public function confirmer(ConfirmerMfaRequest $request): JsonResponse
    {
        $this->mfa->confirmer($request->user(), $request->validated('codeTotp'));

        return response()->json(['data' => ['mfaActive' => true]]);
    }
}
