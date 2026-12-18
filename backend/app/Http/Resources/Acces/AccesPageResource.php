<?php

namespace App\Http\Resources\Acces;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AccesPageResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'idRegle' => $this->id_regle,
            'typeUnite' => $this->type_unite,
            'idUnite' => $this->id_unite,
            'idPersonne' => $this->id_personne,
            'pages' => $this->pages ?? [],
            'pagesApplicationConfigurees' => (bool) $this->pages_application_configurees,
        ];
    }
}
