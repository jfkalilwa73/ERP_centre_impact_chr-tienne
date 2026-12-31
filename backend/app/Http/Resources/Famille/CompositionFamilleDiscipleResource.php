<?php

namespace App\Http\Resources\Famille;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CompositionFamilleDiscipleResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $personne = $this->personne ?? $this->membre?->personne;

        return [
            'idComposition' => $this->id_composition,
            'idMembre' => $this->id_membre,
            'idPersonne' => $personne?->id_personne,
            'numeroMembre' => $this->membre?->numero_membre,
            'prenom' => $personne?->prenom,
            'nom' => $personne?->nom,
            'telephone' => $personne?->telephone,
            'commentaireIntegration' => $this->commentaire_integration,
            'adhesionConfirmee' => true,
            'nouveauVenu' => (bool) $this->nouveau_venu,
            'suiviFamilialTermine' => (bool) $this->suivi_familial_termini,
            'dateAccueil' => $this->date_debut?->toDateString(),
            'departementOrigineId' => $this->departement_origine_id,
            'departementOrigineNom' => $this->departementOrigine?->nom ?? '',
            'actif' => (bool) $this->actif,
        ];
    }
}
