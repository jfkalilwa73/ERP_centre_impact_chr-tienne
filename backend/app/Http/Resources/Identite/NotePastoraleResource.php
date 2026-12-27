<?php

namespace App\Http\Resources\Identite;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class NotePastoraleResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id_note,
            'contenu' => $this->contenu,
            'auteurId' => $this->auteur_id,
            'auteurNom' => $this->auteur?->name,
            'dateCreation' => $this->date_creation?->toIso8601String(),
            'dateModification' => $this->date_modification?->toIso8601String(),
        ];
    }
}
