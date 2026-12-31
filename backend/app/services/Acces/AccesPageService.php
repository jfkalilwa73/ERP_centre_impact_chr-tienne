<?php

namespace App\Services\Acces;

use App\Models\AccesPageUnite;
use App\Models\AffecterDepartement;
use App\Models\AppartenirFamille;
use App\Models\Departement;
use App\Models\FamilleImpact;
use App\Models\Personne;
use App\Models\User;
use Illuminate\Support\Str;

class AccesPageService
{
    public function __construct(private PerimetreAccesService $perimetre) {}

    public const PAGES_UNITE = [
        'tableau',
        'membres',
        'activites',
        'budget',
        'rapports',
    ];

    public const PAGES_APPLICATION = [
        'accueil',
        'notifications',
        'personnes',
        'departements',
        'departements-suivi',
        'departements-rapports',
        'familles',
        'familles-suivi',
        'familles-rapports',
        'familles-disciples',
        'comptes',
        'sites',
        'roles',
        'permissions',
        'audit',
    ];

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
        'familles-disciples',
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
        if (! $this->peutVoirPageUnite($user, $typeUnite, $uniteId, $page)) {
            abort(403, 'Cette page ne vous est pas ouverte.');
        }
    }

    public function exigerUneDesPagesUnite(?User $user, string $typeUnite, string $uniteId, array $pages): void
    {
        foreach ($pages as $page) {
            if ($this->peutVoirPageUnite($user, $typeUnite, $uniteId, $page)) {
                return;
            }
        }

        abort(403, 'Cette page ne vous est pas ouverte.');
    }

    public function exigerFicheUnite(?User $user, string $typeUnite, string $uniteId, mixed $onglet = null): void
    {
        if (is_string($onglet) && $onglet !== '') {
            if (! in_array($onglet, self::PAGES_UNITE, true)) {
                abort(422, 'Onglet invalide.');
            }
            $this->exigerPageUnite($user, $typeUnite, $uniteId, $onglet);

            return;
        }

        $this->exigerUneDesPagesUnite($user, $typeUnite, $uniteId, self::PAGES_UNITE);
    }

    public function peutVoirPageUnite(?User $user, string $typeUnite, string $uniteId, string $page): bool
    {
        if (! $user) {
            return false;
        }

        if ($this->aRolePastoral($user)) {
            return true;
        }

        if ($this->aRoleMembreDge($user)) {
            return false;
        }

        $personneId = $user->personne?->id_personne;
        if (! $personneId) {
            return $this->perimetre->estAccesLarge($user);
        }

        $regle = $this->regleUnite($personneId, $typeUnite, $uniteId);
        if (! $regle) {
            return true;
        }

        $pages = is_array($regle->pages) ? $regle->pages : [];

        return in_array($page, $pages, true);
    }

    /**
     * @param  list<string>  $pages
     */
    public function exigerPagesApplication(?User $user, array $pages, bool $supportUnite = false): void
    {
        foreach ($pages as $page) {
            if ($this->peutVoirPageApplication($user, $page)) {
                return;
            }
        }

        if ($supportUnite && in_array('personnes', $pages, true) && $this->peutChargerPersonnesPourUnite($user)) {
            return;
        }

        abort(403, 'Cette page ne vous est pas ouverte.');
    }

    public function peutVoirPageApplication(?User $user, string $page): bool
    {
        if (! $user) {
            return false;
        }

        if ($page === 'accueil') {
            return $this->aRolePastoral($user);
        }

        if ($this->aRolePastoral($user)) {
            return true;
        }

        $regles = $this->reglesApplicationActives($user);
        if ($regles === []) {
            return true;
        }

        foreach ($regles as $regle) {
            $pages = is_array($regle->pages) ? $regle->pages : [];
            if (in_array($page, $pages, true)) {
                return true;
            }
        }

        return false;
    }

    /** null = aucune restriction d’onglet pour cette unité. */
    public function pagesUniteOuvertes(?User $user, string $uniteId): ?array
    {
        if (! $user || $this->aRolePastoral($user)) {
            return null;
        }

        $personneId = $user->personne?->id_personne;
        if (! $personneId) {
            return $this->perimetre->estAccesLarge($user) ? null : [];
        }

        $typeUnite = $this->typeUnite($uniteId);
        if (! $typeUnite) {
            return null;
        }

        $regle = $this->regleUnite($personneId, $typeUnite, $uniteId);
        if (! $regle) {
            return null;
        }

        $pages = is_array($regle->pages) ? $regle->pages : [];

        return array_values(array_intersect($pages, self::PAGES_UNITE));
    }

    public function uniteAutorisePourPilotage(?User $user, string $uniteId, array $pagesRequises): bool
    {
        $ouvertes = $this->pagesUniteOuvertes($user, $uniteId);
        if ($ouvertes === null) {
            return true;
        }

        return array_intersect($pagesRequises, $ouvertes) !== [];
    }

    private function peutChargerPersonnesPourUnite(?User $user): bool
    {
        if (! $user) {
            return false;
        }

        if ($this->aRolePastoral($user)) {
            return true;
        }

        $personneId = $user->personne?->id_personne;
        if (! $personneId) {
            return false;
        }

        foreach ($this->idsDepartementsActifs($personneId) as $departementId) {
            if ($this->peutVoirPageUnite($user, 'departement', $departementId, 'tableau')
                || $this->peutVoirPageUnite($user, 'departement', $departementId, 'membres')) {
                return true;
            }
        }

        foreach ($this->idsFamillesActives($personneId) as $familleId) {
            if ($this->peutVoirPageUnite($user, 'famille', $familleId, 'tableau')
                || $this->peutVoirPageUnite($user, 'famille', $familleId, 'membres')) {
                return true;
            }
        }

        return false;
    }

    /** @return list<AccesPageUnite> */
    private function reglesApplicationActives(User $user): array
    {
        $personneId = $user->personne?->id_personne;
        if (! $personneId) {
            return [];
        }

        $departements = $this->idsDepartementsActifs($personneId);
        $familles = $this->idsFamillesActives($personneId);

        return AccesPageUnite::query()
            ->where('id_personne', $personneId)
            ->where('pages_application_configurees', true)
            ->get()
            ->filter(function (AccesPageUnite $regle) use ($departements, $familles) {
                if ($regle->type_unite === 'departement') {
                    return in_array($regle->id_unite, $departements, true);
                }

                return in_array($regle->id_unite, $familles, true);
            })
            ->values()
            ->all();
    }

    private function regleUnite(string $personneId, string $typeUnite, string $uniteId): ?AccesPageUnite
    {
        return AccesPageUnite::query()
            ->where('type_unite', $typeUnite)
            ->where('id_unite', $uniteId)
            ->where('id_personne', $personneId)
            ->first();
    }

    private function typeUnite(string $uniteId): ?string
    {
        if (Departement::query()->where('id_departement', $uniteId)->exists()) {
            return 'departement';
        }

        if (FamilleImpact::query()->where('id_famille', $uniteId)->exists()) {
            return 'famille';
        }

        return null;
    }

    /** @return list<string> */
    private function idsDepartementsActifs(string $personneId): array
    {
        return AffecterDepartement::query()
            ->where('id_personne', $personneId)
            ->where('actif', true)
            ->pluck('id_departement')
            ->unique()
            ->values()
            ->all();
    }

    /** @return list<string> */
    private function idsFamillesActives(string $personneId): array
    {
        return AppartenirFamille::query()
            ->where('id_personne', $personneId)
            ->where('actif', true)
            ->pluck('id_famille')
            ->unique()
            ->values()
            ->all();
    }

    private function aRolePastoral(User $user): bool
    {
        return $user->rolesMetier()
            ->where('role_metier.actif', true)
            ->whereIn('role_metier.code', ['PASTEUR', 'CONSEIL_PASTORAL'])
            ->exists();
    }

    private function aRoleMembreDge(User $user): bool
    {
        return $user->rolesMetier()
            ->where('role_metier.actif', true)
            ->where('role_metier.code', 'MEMBRE_DGE')
            ->exists();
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
