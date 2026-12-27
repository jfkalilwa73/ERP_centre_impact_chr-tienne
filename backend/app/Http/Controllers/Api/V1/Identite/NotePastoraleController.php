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
        app(\App\Services\Audit\AuditLogService::class)->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'NOTE_PASTORALE_CREATED',
            'entite_type' => 'note_pastorale',
            'id_entite' => $note->id_note,
            'nouvelles_valeurs' => ['idPersonne' => $personneId],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(
            (new NotePastoraleResource($note))->resolve(),
            Response::HTTP_CREATED
        );
    }

    public function destroy(\Illuminate\Http\Request $request, string $personneId, string $noteId): Response
    {
        $this->verifierPersonne($personneId);

        $note = NotePastorale::query()
            ->where('id_note', $noteId)
            ->where('id_personne', $personneId)
            ->first();

        abort_unless($note, 404, 'Cette note est introuvable.');

        if ((int) $note->auteur_id !== (int) $request->user()->id) {
            abort(403, 'Seul l’auteur peut supprimer cette note.');
        }

        $supprimee = $note->delete() ? 1 : 0;

        abort_unless($supprimee > 0, 404, 'Cette note est introuvable.');

        app(\App\Services\Audit\AuditLogService::class)->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'NOTE_PASTORALE_DELETED',
            'entite_type' => 'note_pastorale',
            'id_entite' => $note->id_note,
            'anciennes_valeurs' => ['idPersonne' => $personneId],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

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
