<?php

namespace App\Http\Controllers\Api\V1\Acces;

use App\Http\Controllers\Controller;
use App\Http\Requests\Acces\StoreAccesPageRequest;
use App\Http\Resources\Acces\AccesPageResource;
use App\Models\User;
use App\Services\Acces\AccesPageService;
use App\Services\Acces\VerifierDroitService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class AccesPageController extends Controller
{
    public function __construct(
        private AccesPageService $acces,
        private VerifierDroitService $droits,
    ) {}

    public function index(Request $request, string $personneId): JsonResponse
    {
        $this->autoriserLecture($request->user(), $personneId);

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

    private function autoriserLecture(?User $user, string $personneId): void
    {
        if ($user?->personne?->id_personne === $personneId) {
            return;
        }

        foreach (['roles.read', 'roles.manage'] as $code) {
            if ($user && $this->droits->verifier($user, $code)['autorise']) {
                return;
            }
        }

        abort(403, 'Permission requise : roles.read ou roles.manage.');
    }
}
