<?php

namespace App\Services\Famille;

use App\Models\AffecterFamilleDisciple;
use App\Models\FamilleDisciple;
use App\Models\Personne;
use Illuminate\Support\Str;

class AffectationFamilleDiscipleService
{
    public function affecter(Personne $personne, array $donnees): AffecterFamilleDisciple
    {
        $famille = FamilleDisciple::query()->find($donnees['id_famille_disciple']);

        if (! $famille) {
            abort(404, 'Famille des disciples introuvable.');
        }

        if ($famille->statut !== 'actif') {
            abort(409, 'Cette famille des disciples est inactive.');
        }

        $dejaActif = AffecterFamilleDisciple::query()
            ->where('id_personne', $personne->id_personne)
            ->where('id_famille_disciple', $famille->id_famille_disciple)
            ->where('actif', true)
            ->exists();

        if ($dejaActif) {
            abort(409, 'Cette personne est déjà affectée à cette famille des disciples.');
        }

        $affectation = AffecterFamilleDisciple::create([
            'id_personne' => $personne->id_personne,
            'id_famille_disciple' => $famille->id_famille_disciple,
            'fonction' => $donnees['fonction'] ?? null,
            'date_debut' => $donnees['date_debut'] ?? now(),
            'date_fin' => $donnees['date_fin'] ?? null,
            'actif' => true,
        ]);

        if ($famille->responsable_id === null && $this->estFonctionLeadership($affectation->fonction)) {
            $famille->responsable_id = $personne->id_personne;
            $famille->save();
        }

        return $affectation;
    }

    public function lister(string $personneId, ?string $actif)
    {
        $personne = Personne::query()->find($personneId);

        if ($personne === null) {
            abort(404, 'Personne introuvable.');
        }

        $requete = AffecterFamilleDisciple::query()
            ->where('id_personne', $personne->id_personne)
            ->orderByDesc('date_debut');

        if ($actif !== null && $actif !== '') {
            $requete->where('actif', filter_var($actif, FILTER_VALIDATE_BOOLEAN));
        }

        return $requete->get();
    }

    public function cloturer(string $personneId, string $familleDiscipleId): void
    {
        $famille = FamilleDisciple::query()->find($familleDiscipleId);

        if (! $famille) {
            abort(404, 'Famille des disciples introuvable.');
        }

        $affectation = AffecterFamilleDisciple::query()
            ->where('id_personne', $personneId)
            ->where('id_famille_disciple', $familleDiscipleId)
            ->where('actif', true)
            ->orderByDesc('date_debut')
            ->first();

        $estResponsableDirect = $famille->responsable_id === $personneId;

        if ($affectation === null && ! $estResponsableDirect) {
            abort(404, 'Affectation active introuvable.');
        }

        if ($affectation !== null) {
            AffecterFamilleDisciple::query()
                ->where('id_personne', $personneId)
                ->where('id_famille_disciple', $familleDiscipleId)
                ->where('date_debut', $affectation->date_debut)
                ->update(['actif' => false, 'date_fin' => now()]);
        }

        if ($estResponsableDirect && ! $this->aAffectationLeadershipActive($personneId, $familleDiscipleId)) {
            $famille->responsable_id = null;
            $famille->save();
        }
    }

    private function estFonctionLeadership(?string $fonction): bool
    {
        $normalized = Str::lower((string) $fonction);

        return str_contains($normalized, 'responsable')
            || str_contains($normalized, 'chef')
            || str_contains($normalized, 'superviseur');
    }

    private function aAffectationLeadershipActive(string $personneId, string $familleDiscipleId): bool
    {
        return AffecterFamilleDisciple::query()
            ->where('id_personne', $personneId)
            ->where('id_famille_disciple', $familleDiscipleId)
            ->where('actif', true)
            ->where(function ($query) {
                $query->whereRaw('LOWER(fonction) LIKE ?', ['%responsable%'])
                    ->orWhereRaw('LOWER(fonction) LIKE ?', ['%chef%'])
                    ->orWhereRaw('LOWER(fonction) LIKE ?', ['%superviseur%']);
            })
            ->exists();
    }
}
