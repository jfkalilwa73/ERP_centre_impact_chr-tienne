<?php

namespace App\Http\Resources\Audit;

use App\Models\Departement;
use App\Models\Famille;
use App\Models\FamilleDisciple;
use App\Models\FamilleImpact;
use App\Models\Membre;
use App\Models\NotePastorale;
use App\Models\PermissionMetier;
use App\Models\Personne;
use App\Models\RelationFamiliale;
use App\Models\RoleMetier;
use App\Models\Site;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Str;

class AuditLogResource extends JsonResource
{
    /** @var array<string, string|null> */
    private static array $cacheNoms = [];

    public function toArray(Request $request): array
    {
        return [
            'idAudit' => $this->id_audit,
            'idCompte' => $this->user_id !== null ? (string) $this->user_id : null,
            'libelleCompte' => $this->libelleCompte(),
            'action' => $this->action,
            'entiteType' => $this->entite_type,
            'idEntite' => $this->id_entite,
            'libelleEntite' => $this->libelleEntite(),
            'anciennesValeurs' => $this->valeursLisibles($this->anciennes_valeurs),
            'nouvellesValeurs' => $this->valeursLisibles($this->nouvelles_valeurs),
            'adresseIp' => $this->adresse_ip,
            'userAgent' => $this->user_agent,
            'dateAction' => $this->date_action?->toIso8601String(),
        ];
    }

    private function libelleCompte(): ?string
    {
        if ($this->user_id === null) {
            return null;
        }

        $compte = User::query()->find($this->user_id);

        return $compte?->name ?? $compte?->email;
    }

    private function libelleEntite(): ?string
    {
        $id = $this->id_entite;

        if (! is_string($id) || $id === '') {
            return null;
        }

        // Les comptes sont identifiés par un entier, pas par un UUID.
        if ($this->entite_type === 'compte') {
            if (ctype_digit($id)) {
                $compte = User::query()->find((int) $id);

                return $compte?->name ?? $compte?->email;
            }

            // Connexion échouée : l'identifiant stocké est l'email saisi.
            $compte = User::query()->where('email', $id)->first();

            return $compte?->name ?? $id;
        }

        if (! Str::isUuid($id)) {
            return null;
        }

        return match ($this->entite_type) {
            'personne' => $this->nomPersonne($id),
            'membre' => $this->nomMembre($id),
            'site' => Site::query()->find($id)?->nom,
            'departement' => Departement::query()->find($id)?->nom,
            'role' => RoleMetier::query()->find($id)?->nom,
            'permission' => PermissionMetier::query()->find($id)?->code,
            'famille_impact' => FamilleImpact::query()->find($id)?->nom,
            'famille' => Famille::query()->find($id)?->nom_famille,
            'famille_disciple' => FamilleDisciple::query()->find($id)?->nom,
            'note_pastorale' => $this->nomNotePastorale($id),
            'relation_familiale' => $this->nomRelationFamiliale($id),
            default => null,
        };
    }

    /**
     * Remplace les identifiants UUID contenus dans les valeurs par leur nom
     * lisible (« Marie KABEYA — 86467dd3 ») pour rendre la trace explicite.
     */
    private function valeursLisibles(mixed $valeurs): mixed
    {
        if (! is_array($valeurs)) {
            return $valeurs;
        }

        return collect($valeurs)->map(function (mixed $valeur, string|int $cle) {
            if (is_string($valeur) && Str::isUuid($valeur)) {
                $libelle = $this->resoudreNom($valeur);

                return $libelle !== null
                    ? "{$libelle} — ".substr($valeur, 0, 8)
                    : $valeur;
            }

            if (is_array($valeur)) {
                return $this->valeursLisibles($valeur);
            }

            return $valeur;
        })->all();
    }

    private function resoudreNom(string $id): ?string
    {
        if (array_key_exists($id, self::$cacheNoms)) {
            return self::$cacheNoms[$id];
        }

        return self::$cacheNoms[$id] = $this->chercherNom($id);
    }

    private function chercherNom(string $id): ?string
    {
        $personne = Personne::query()->find($id);
        if ($personne) {
            $nom = trim("{$personne->prenom} {$personne->nom}");

            return $nom !== '' ? $nom : null;
        }

        $membre = Membre::query()->with('personne')->find($id);
        if ($membre) {
            $nom = $membre->personne
                ? trim("{$membre->personne->prenom} {$membre->personne->nom}")
                : '';

            return 'Membre'.($membre->numero_membre ? ' '.$membre->numero_membre : '').($nom !== '' ? " — {$nom}" : '');
        }

        $site = Site::query()->find($id);
        if ($site) {
            return "Site {$site->nom}";
        }

        $departement = Departement::query()->find($id);
        if ($departement) {
            return "Département {$departement->nom}";
        }

        $role = RoleMetier::query()->find($id);
        if ($role) {
            return "Rôle {$role->nom}";
        }

        $permission = PermissionMetier::query()->find($id);
        if ($permission) {
            return "Permission {$permission->code}";
        }

        $familleImpact = FamilleImpact::query()->find($id);
        if ($familleImpact) {
            return "Famille d'impact {$familleImpact->nom}";
        }

        $familleDisciple = FamilleDisciple::query()->find($id);
        if ($familleDisciple) {
            return "Famille disciple {$familleDisciple->nom}";
        }

        $famille = Famille::query()->find($id);
        if ($famille) {
            return "Famille {$famille->nom_famille}";
        }

        return null;
    }

    private function nomPersonne(string $id): ?string
    {
        $personne = Personne::query()->find($id);

        if (! $personne) {
            return null;
        }

        $nom = trim("{$personne->prenom} {$personne->nom}");

        return $nom !== '' ? $nom : null;
    }

    private function nomMembre(string $id): ?string
    {
        $membre = Membre::query()->with('personne')->find($id);

        if (! $membre) {
            return null;
        }

        $libelle = 'Membre'.($membre->numero_membre ? ' '.$membre->numero_membre : '');
        $nom = $membre->personne
            ? trim("{$membre->personne->prenom} {$membre->personne->nom}")
            : '';

        return $nom !== '' ? "{$libelle} — {$nom}" : $libelle;
    }

    private function nomNotePastorale(string $id): ?string
    {
        $note = NotePastorale::query()->with('personne')->find($id);
        $nom = $note?->personne
            ? trim("{$note->personne->prenom} {$note->personne->nom}")
            : '';

        return $nom !== '' ? "Note — {$nom}" : 'Note pastorale';
    }

    private function nomRelationFamiliale(string $id): ?string
    {
        $relation = RelationFamiliale::query()->with('famille')->find($id);
        $famille = $relation?->famille?->nom_famille;

        return $famille ? "Relation — {$famille}" : 'Relation familiale';
    }
}
