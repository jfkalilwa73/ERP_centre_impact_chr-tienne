<?php

namespace App\Http\Controllers\Api\V1\Acces;

use App\Http\Controllers\Controller;
use App\Http\Requests\Acces\StoreAccesPageRequest;
use App\Http\Resources\Acces\AccesPageResource;
use App\Services\Acces\AccesPageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;

class AccesPageController extends Controller
{
    public function __construct(private AccesPageService $acces) {}

    public function index(string $personneId): JsonResponse
    {
        return response()->json([
            'data' => AccesPageResource::collection($this->acces->lister($personneId))->resolve(),
        ]);
    }

    public function update(StoreAccesPageRequest $request, string $personneId, string $typeUnite, string $uniteId): JsonResponse
    {
        $donnees = $request->validated();
        $regle = $this->acces->enregistrer(
            $personneId,
            $typeUnite,
            $uniteId,
            $donnees['pages'],
            (bool) $donnees['pages_application_configurees'],
        );

        return response()->json((new AccesPageResource($regle))->resolve());
    }

    public function destroy(string $personneId, string $typeUnite, string $uniteId): Response
    {
        $this->acces->supprimer($personneId, $typeUnite, $uniteId);

        return response()->noContent();
    }
}
