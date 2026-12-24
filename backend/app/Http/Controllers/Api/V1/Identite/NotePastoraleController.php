<?php

namespace App\Http\Controllers\Api\V1\Identite;

use App\Http\Controllers\Controller;
use App\Http\Requests\Identite\StoreNotePastoraleRequest;
use App\Http\Resources\Identite\NotePastoraleResource;
use App\Models\NotePastorale;
use App\Models\Personne;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Illuminate\Support\Str;

class NotePastoraleController extends Controller
{
    public function index(string $personneId): JsonResponse
    {
        $this->verifierPersonne($personneId);

        $notes = NotePastorale::query()
            ->with('auteur:id,name')
            ->where('id_personne', $personneId)
            ->orderByDesc('date_creation')
            ->get();

        return response()->json(
            NotePastoraleResource::collection($notes)->resolve()
        );
    }

    public function store(StoreNotePastoraleRequest $request, string $personneId): JsonResponse
    {
        $this->verifierPersonne($personneId);

        $note = NotePastorale::query()->create([
            'id_note' => (string) Str::uuid(),
            'id_personne' => $personneId,
            'contenu' => $request->validated('contenu'),
            'auteur_id' => $request->user()->id,
        ]);
        $note->load('auteur:id,name');

        return response()->json(
            (new NotePastoraleResource($note))->resolve(),
            Response::HTTP_CREATED
        );
    }

    public function destroy(string $personneId, string $noteId): Response
    {
        $this->verifierPersonne($personneId);

        $supprimee = NotePastorale::query()
            ->where('id_note', $noteId)
            ->where('id_personne', $personneId)
            ->delete();

        abort_unless($supprimee > 0, 404, 'Cette note est introuvable.');

        return response()->noContent();
    }

    private function verifierPersonne(string $personneId): void
    {
        abort_unless(
            Personne::query()->whereKey($personneId)->exists(),
            404,
            'Cette personne est introuvable.',
        );
    }
}
