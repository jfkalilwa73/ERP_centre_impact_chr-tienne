<?php

namespace App\Http\Requests\Famille;

use Illuminate\Foundation\Http\FormRequest;

class StoreCompositionFamilleDiscipleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $valeurs = [];
        foreach ([
            'idPersonne' => 'id_personne',
            'dateAccueil' => 'date_accueil',
            'departementOrigineId' => 'departement_origine_id',
            'dateNaissance' => 'date_naissance',
            'commentaireIntegration' => 'commentaire_integration',
            'accueilId' => 'accueil_id',
        ] as $alias => $champ) {
            if ($this->exists($alias)) {
                $valeurs[$champ] = $this->input($alias);
            }
        }
        $this->merge($valeurs);
    }

    public function rules(): array
    {
        return [
            'id_personne' => ['nullable', 'uuid'],
            'date_accueil' => ['nullable', 'date'],
            'departement_origine_id' => ['nullable', 'uuid'],
            'nouveauVenu' => ['sometimes', 'boolean'],
            'prenom' => ['nullable', 'string', 'max:100'],
            'nom' => ['nullable', 'string', 'max:100'],
            'postnom' => ['nullable', 'string', 'max:100'],
            'date_naissance' => ['nullable', 'date'],
            'sexe' => ['nullable', 'string', 'max:10'],
            'telephone' => ['nullable', 'string', 'max:30'],
            'adresse' => ['nullable', 'string', 'max:255'],
            'commentaire_integration' => ['nullable', 'string', 'max:2000'],
            'accueil_id' => ['nullable', 'string', 'max:100'],
        ];
    }
}
