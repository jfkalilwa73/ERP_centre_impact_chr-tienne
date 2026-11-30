<?php

namespace App\Services\Acces;

use App\Models\AccesPageUnite;
use App\Models\Personne;
use App\Models\User;
use Illuminate\Support\Str;

class AccesPageService
{
    public const PAGES = [
        'tableau',
        'membres',
        'activites',
        'budget',
        'rapports',
        'accueil',
        'notifications',
        'personnes',
        'departements',
        'departements-suivi',
        'departements-rapports',
        'familles',
        'familles-suivi',
        'familles-rapports',
        'comptes',
        'sites',
        'roles',
        'permissions',
        'audit',
    ];

    public function lister(string $personneId)
    {
        $this->personne($personneId);

        return AccesPageUnite::query()
            ->where('id_personne', $personneId)
            ->orderBy('type_unite')
            ->orderBy('id_unite')
            ->get();
    }

    public function enregistrer(string $personneId, string $typeUnite, string $uniteId, array $pages, bool $pagesApplicationConfigurees): AccesPageUnite
    {
        $this->personne($personneId);
        $this->verifierType($typeUnite);

        $regle = AccesPageUnite::query()->firstOrNew([
            'type_unite' => $typeUnite,
            'id_unite' => $uniteId,
            'id_personne' => $personneId,
        ]);

        if (! $regle->exists) {
            $regle->id_regle = (string) Str::uuid();
        }

        $regle->pages = array_values(array_unique($pages));
        $regle->pages_application_configurees = $pagesApplicationConfigurees;
        $regle->save();

        return $regle;
    }

    public function supprimer(string $personneId, string $typeUnite, string $uniteId): void
    {
        $this->personne($personneId);
        $this->verifierType($typeUnite);

        $regle = AccesPageUnite::query()
            ->where('type_unite', $typeUnite)
            ->where('id_unite', $uniteId)
            ->where('id_personne', $personneId)
            ->first();

        if (! $regle) {
            abort(404, 'Règle d’accès introuvable.');
        }

        $regle->delete();
    }

    /** Sans règle enregistrée, l’accès actuel est conservé. */
    public function exigerPageUnite(?User $user, string $typeUnite, string $uniteId, string $page): void
    {
        $personneId = $user?->personne?->id_personne;
        if (! $personneId) {
            return;
        }

        $regle = AccesPageUnite::query()
            ->where('type_unite', $typeUnite)
            ->where('id_unite', $uniteId)
            ->where('id_personne', $personneId)
            ->first();

        if (! $regle) {
            return;
        }

        $pages = is_array($regle->pages) ? $regle->pages : [];
        if (! in_array($page, $pages, true)) {
            abort(403, 'Cette page ne vous est pas ouverte.');
        }
    }

    private function personne(string $personneId): Personne
    {
        return Personne::query()->find($personneId) ?? abort(404, 'Personne introuvable.');
    }

    private function verifierType(string $typeUnite): void
    {
        if (! in_array($typeUnite, ['departement', 'famille'], true)) {
            abort(422, 'Type d’unité invalide.');
        }
    }
}
