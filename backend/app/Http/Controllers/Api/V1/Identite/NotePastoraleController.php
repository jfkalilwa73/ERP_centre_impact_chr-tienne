<?php

namespace App\Http\Controllers\Api\V1\Identite;

use App\Http\Controllers\Controller;
use App\Http\Requests\Identite\StoreNotePastoraleRequest;
use App\Http\Resources\Identite\NotePastoraleResource;
use App\Services\Identite\NotePastoraleService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class NotePastoraleController extends Controller
{
    public function __construct(private NotePastoraleService $notes) {}

    public function index(Request $request, string $personneId): JsonResponse
    {
        return response()->json(
            NotePastoraleResource::collection(
                $this->notes->lister($request->user(), $personneId)
            )->resolve()
        );
    }

    public function store(StoreNotePastoraleRequest $request, string $personneId): JsonResponse
    {
        $note = $this->notes->creer(
            $request->user(),
            $personneId,
            $request->validated('contenu'),
            $request->ip(),
            $request->userAgent(),
        );

        return response()->json(
            (new NotePastoraleResource($note))->resolve(),
            Response::HTTP_CREATED
        );
    }

    public function destroy(Request $request, string $personneId, string $noteId): Response
    {
        $this->notes->supprimer(
            $request->user(),
            $personneId,
            $noteId,
            $request->ip(),
            $request->userAgent(),
        );

        return response()->noContent();
    }
}
