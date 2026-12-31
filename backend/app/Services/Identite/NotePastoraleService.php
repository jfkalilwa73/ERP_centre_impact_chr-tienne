<?php

namespace App\Services\Identite;

use App\Models\NotePastorale;
use App\Models\Personne;
use App\Models\User;
use App\Services\Acces\PerimetreAccesService;
use App\Services\Audit\AuditLogService;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

class NotePastoraleService
{
    public function __construct(
        private PerimetreAccesService $perimetre,
        private AuditLogService $audit,
    ) {}

    public function lister(User $user, string $personneId): Collection
    {
        $this->exigerAccesPastoral($user);
        $this->personne($personneId);

        return NotePastorale::query()
            ->with('auteur:id,name')
            ->where('id_personne', $personneId)
            ->orderByDesc('date_creation')
            ->get();
    }

    public function creer(User $user, string $personneId, string $contenu, ?string $ip, ?string $userAgent): NotePastorale
    {
        $this->exigerAccesPastoral($user);
        $this->personne($personneId);

        $note = NotePastorale::query()->create([
            'id_note' => (string) Str::uuid(),
            'id_personne' => $personneId,
            'contenu' => $contenu,
            'auteur_id' => $user->id,
        ]);
        $note->load('auteur:id,name');

        $this->audit->enregistrer([
            'user_id' => $user->id,
            'action' => 'NOTE_PASTORALE_CREATED',
            'entite_type' => 'note_pastorale',
            'id_entite' => $note->id_note,
            'nouvelles_valeurs' => ['idPersonne' => $personneId],
            'adresse_ip' => $ip,
            'user_agent' => $userAgent,
        ]);

        return $note;
    }

    public function supprimer(User $user, string $personneId, string $noteId, ?string $ip, ?string $userAgent): void
    {
        $this->exigerAccesPastoral($user);
        $this->personne($personneId);

        $note = NotePastorale::query()
            ->where('id_note', $noteId)
            ->where('id_personne', $personneId)
            ->first();

        abort_unless($note, 404, 'Cette note est introuvable.');

        if ((int) $note->auteur_id !== (int) $user->id) {
            abort(403, 'Seul l’auteur peut supprimer cette note.');
        }

        $supprimee = $note->delete() ? 1 : 0;

        abort_unless($supprimee > 0, 404, 'Cette note est introuvable.');

        $this->audit->enregistrer([
            'user_id' => $user->id,
            'action' => 'NOTE_PASTORALE_DELETED',
            'entite_type' => 'note_pastorale',
            'id_entite' => $note->id_note,
            'anciennes_valeurs' => ['idPersonne' => $personneId],
            'adresse_ip' => $ip,
            'user_agent' => $userAgent,
        ]);
    }

    private function exigerAccesPastoral(User $user): void
    {
        if (! $this->perimetre->aRolePastoral($user)) {
            abort(403, 'Les notes pastorales sont réservées au pastorat.');
        }
    }

    private function personne(string $personneId): Personne
    {
        return Personne::query()->find($personneId) ?? abort(404, 'Cette personne est introuvable.');
    }
}
