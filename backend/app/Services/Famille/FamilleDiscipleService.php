<?php

namespace App\Services\Famille;

use App\Models\AffecterDepartement;
use App\Models\AffecterFamilleDisciple;
use App\Models\CompositionFamilleDisciple;
use App\Models\Departement;
use App\Models\FamilleDisciple;
use App\Models\Membre;
use App\Models\Personne;
use App\Models\PilotageDocument;
use App\Models\User;
use App\Services\Identite\MembreService;
use App\Services\Identite\PersonneService;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

class FamilleDiscipleService
{
    private const ROLES_SUPERVISION = ['PASTEUR', 'CONSEIL_PASTORAL', 'ADMIN_FONCTIONNEL', 'MEMBRE_DGE'];

    public function __construct(
        private MembreService $membres,
        private PersonneService $personnes,
    ) {}

    public function lister(int $page, int $limit, ?User $user = null)
    {
        $query = FamilleDisciple::query()
            ->where('statut', '!=', 'archive')
            ->with(['responsable', 'compositions' => fn ($q) => $q->where('actif', true)->with(['membre.personne', 'personne', 'departementOrigine'])]);

        if ($user) {
            $roleCodes = $user->rolesMetier()
                ->where('role_metier.actif', true)
                ->pluck('role_metier.code');

            if ($roleCodes->intersect(self::ROLES_SUPERVISION)->isEmpty() && ! $this->aDroitCreation($user) && ! $this->aDroitAccueillir($user) && ! $this->aDroitRattacher($user)) {
                $idPersonne = $user->personne?->id_personne;

                if ($idPersonne) {
                    $query->whereIn('id_famille_disciple', $this->idsFamillesDiscipleResponsable($idPersonne));
                } else {
                    $query->whereRaw('1 = 0');
                }
            }
        }

        $resultat = $query->orderBy('nom')->paginate($limit, ['*'], 'page', $page);

        $totalDep = Departement::query()->where('actif', true)->count();

        $resultat->getCollection()->transform(function (FamilleDisciple $famille) use ($totalDep) {
            return $this->enrichir($famille, $totalDep);
        });

        return $resultat;
    }

    public function trouver(string $id): FamilleDisciple
    {
        $famille = FamilleDisciple::query()
            ->with(['responsable', 'compositions' => fn ($q) => $q->where('actif', true)->with(['membre.personne', 'personne', 'departementOrigine'])])
            ->find($id);

        if (! $famille || $famille->statut === 'archive') {
            abort(404, 'Famille des Disciples introuvable.');
        }

        return $this->enrichir($famille);
    }

    public function assertAcces(string $familleId, ?User $user): void
    {
        if (! FamilleDisciple::query()->whereKey($familleId)->where('statut', '!=', 'archive')->exists()) {
            abort(404, 'Famille des Disciples introuvable.');
        }

        if (! $user) {
            abort(403);
        }

        $roleCodes = $user->rolesMetier()
            ->where('role_metier.actif', true)
            ->pluck('role_metier.code');

        if ($roleCodes->contains('MEMBRE_DGE')) {
            abort(403, 'Cette Famille des Disciples est hors de votre périmètre.');
        }

        if ($roleCodes->intersect(self::ROLES_SUPERVISION)->isNotEmpty() || $this->aDroitCreation($user) || $this->aDroitAccueillir($user) || $this->aDroitRattacher($user)) {
            return;
        }

        $idPersonne = $user->personne?->id_personne;
        if (! $idPersonne || ! in_array($familleId, $this->idsFamillesDiscipleResponsable($idPersonne), true)) {
            abort(403, 'Cette Famille des Disciples est hors de votre périmètre.');
        }
    }

    public function assertAccesPourPersonne(string $personneId, ?User $user): void
    {
        $familles = $this->pourResponsable($personneId);

        foreach ($familles as $famille) {
            $this->assertAcces($famille['idFamilleDisciple'], $user);
        }
    }

    /** @return Collection<int, Personne> */
    public function candidats(string $familleId, ?string $recherche = null, string $type = 'membre')
    {
        $this->trouver($familleId);

        if ($type === 'nouveau_venu') {
            $requete = Personne::query()
                ->where('statut', 'actif')
                ->whereNotIn('id_personne', Membre::query()->select('id_personne'));
        } else {
            $idsPersonnesDansFamille = CompositionFamilleDisciple::query()
                ->where('id_famille_disciple', $familleId)
                ->where('actif', true)
                ->pluck('id_personne');

            $requete = Personne::query()
                ->leftJoin('membre', 'membre.id_personne', '=', 'personne.id_personne')
                ->distinct()
                ->when($idsPersonnesDansFamille->isNotEmpty(), fn ($sous) => $sous->whereNotIn('personne.id_personne', $idsPersonnesDansFamille));
        }

        $requete
            ->when($recherche, function ($query, string $terme) {
                $like = '%'.$terme.'%';
                $query->where(function ($sousRequete) use ($like) {
                    $sousRequete->where('personne.nom', 'ilike', $like)
                        ->orWhere('personne.prenom', 'ilike', $like)
                        ->orWhere('personne.postnom', 'ilike', $like);
                });
            })
            ->orderBy('personne.nom')
            ->orderBy('personne.prenom')
            ->limit(200);

        $colonnes = ['personne.id_personne', 'personne.nom', 'personne.prenom', 'personne.postnom', 'personne.statut'];
        if ($type !== 'nouveau_venu') {
            $colonnes[] = 'membre.statut_membre';
        }

        return $requete->get($colonnes);
    }

    public function creer(array $donnees): FamilleDisciple
    {
        if (! empty($donnees['responsable_id']) && ! Personne::query()->whereKey($donnees['responsable_id'])->exists()) {
            abort(404, 'Responsable introuvable.');
        }

        $famille = FamilleDisciple::query()->create([
            'id_famille_disciple' => (string) Str::uuid(),
            'nom' => $donnees['nom'],
            'periode_debut' => $donnees['periode_debut'],
            'periode_fin' => $donnees['periode_fin'] ?? null,
            'responsable_id' => $donnees['responsable_id'] ?? null,
            'statut' => $donnees['statut'] ?? 'actif',
        ]);

        return $this->trouver($famille->id_famille_disciple);
    }

    public function admettre(string $familleId, array $donnees, ?User $user = null): CompositionFamilleDisciple
    {
        $famille = $this->trouver($familleId);

        $idPersonne = $donnees['id_personne'] ?? null;
        $personne = $idPersonne
            ? Personne::query()->find($idPersonne)
            : $this->personneParCoordonnees($donnees);

        if ($idPersonne && ! $personne) {
            abort(404, 'Personne introuvable.');
        }

        if (! $personne && ! $idPersonne && trim((string) ($donnees['nom'] ?? '')) === '') {
            abort(422, 'Fournissez la personne à accueillir.');
        }

        $membre = $personne
            ? Membre::query()->where('id_personne', $personne->id_personne)->first()
            : null;
        $membreExistait = (bool) $membre;
        $nouveauVenu = (bool) ($donnees['nouveauVenu'] ?? false);

        if ($user && ! $this->aGestionMembres($user) && ! $this->aDroitRattacher($user) && (! $nouveauVenu || $membreExistait)) {
            abort(403, 'Votre rôle ne permet que d’accueillir un nouveau venu sans dossier membre.');
        }

        if (! $personne) {
            $personne = $this->personnes->creer([
                'nom' => trim((string) $donnees['nom']),
                'prenom' => trim((string) ($donnees['prenom'] ?? '')),
                'postnom' => $this->texteOuNull($donnees['postnom'] ?? null),
                'date_naissance' => $donnees['date_naissance'] ?? null,
                'sexe' => $this->texteOuNull($donnees['sexe'] ?? null),
                'telephone' => $this->texteOuNull($donnees['telephone'] ?? null),
                'adresse' => $this->texteOuNull($donnees['adresse'] ?? null),
            ]);
        } else {
            $this->completerFichePersonne($personne, $donnees);
        }

        // Un nouveau venu reste sans dossier membre : il n'est créé que lorsque
        // la famille confirme la situation « Déjà membre de l'église ».
        if (! $nouveauVenu && ! $membre) {
            $membre = $this->membres->creer($personne->id_personne, [
                'date_integration' => $donnees['date_accueil'] ?? now()->toDateString(),
                'statut_membre' => 'actif',
            ]);
        }

        $deja = CompositionFamilleDisciple::query()
            ->where('id_famille_disciple', $famille->id_famille_disciple)
            ->where('id_personne', $personne->id_personne)
            ->where('actif', true)
            ->exists();
        if ($deja) {
            abort(409, 'Cette personne est déjà dans cette Famille des Disciples.');
        }

        // Le département d'origine n'est renseigné que pour un membre de
        // l'église : un nouveau venu reste sans département jusqu'à sa
        // promotion, quand son affectation de département pourra être reprise.
        $departementId = $nouveauVenu
            ? null
            : ($donnees['departement_origine_id']
                ?? AffecterDepartement::query()
                    ->where('id_personne', $personne->id_personne)
                    ->where('actif', true)
                    ->value('id_departement'));

        if ($departementId && ! Departement::query()->whereKey($departementId)->exists()) {
            abort(404, 'Département d’origine introuvable.');
        }

        $inactive = CompositionFamilleDisciple::query()
            ->where('id_famille_disciple', $famille->id_famille_disciple)
            ->where('id_personne', $personne->id_personne)
            ->where('actif', false)
            ->first();

        if ($inactive) {
            $inactive->actif = true;
            $inactive->date_fin = null;
            $inactive->date_debut = $donnees['date_accueil'] ?? now();
            $inactive->id_membre = $membre?->id_membre;
            $inactive->departement_origine_id = $departementId ?? $inactive->departement_origine_id;
            $inactive->nouveau_venu = $nouveauVenu;
            $inactive->suivi_familial_termini = false;
            $inactive->commentaire_integration = $donnees['commentaire_integration'] ?? $inactive->commentaire_integration;
            $inactive->save();
            $composition = $inactive;
        } else {
            $composition = CompositionFamilleDisciple::query()->create([
                'id_composition' => (string) Str::uuid(),
                'id_famille_disciple' => $famille->id_famille_disciple,
                'id_membre' => $membre?->id_membre,
                'id_personne' => $personne->id_personne,
                'departement_origine_id' => $departementId,
                'date_debut' => $donnees['date_accueil'] ?? now(),
                'actif' => true,
                'nouveau_venu' => $nouveauVenu,
                'commentaire_integration' => $donnees['commentaire_integration'] ?? null,
            ]);
        }

        if (! empty($donnees['accueil_id'])) {
            $this->marquerAccueilliAdmis((string) $donnees['accueil_id']);
        }

        return $composition->load(['membre.personne', 'personne', 'departementOrigine']);
    }

    private function marquerAccueilliAdmis(string $accueilId): void
    {
        $doc = PilotageDocument::query()->find('integration');
        $contenu = is_array($doc?->contenu) ? $doc->contenu : [];
        $accueils = $contenu['accueils'] ?? null;

        if (! is_array($accueils)) {
            return;
        }

        $modifie = false;
        foreach ($accueils as $index => $item) {
            if (is_array($item) && ($item['id'] ?? null) === $accueilId) {
                $accueils[$index]['admis'] = true;
                $modifie = true;
            }
        }

        if ($modifie) {
            $contenu['accueils'] = $accueils;
            PilotageDocument::query()->updateOrCreate(['cle' => 'integration'], ['contenu' => $contenu]);
        }
    }

    public function modifierComposition(string $familleId, string $compositionId, array $donnees): CompositionFamilleDisciple
    {
        $composition = $this->composition($familleId, $compositionId);

        if (array_key_exists('actif', $donnees)) {
            $composition->actif = (bool) $donnees['actif'];
            $composition->date_fin = $composition->actif ? null : now();
        }

        if (array_key_exists('nouveauVenu', $donnees)) {
            $composition->nouveau_venu = (bool) $donnees['nouveauVenu'];

            if (! $composition->nouveau_venu) {
                $this->promouvoirEnMembre($composition);
            }
        }

        if (array_key_exists('suiviFamilialTermine', $donnees)) {
            $composition->suivi_familial_termini = (bool) $donnees['suiviFamilialTermine'];

            if ($composition->suivi_familial_termini) {
                // Clôturer le suivi familial admet la personne comme membre de
                // l'église : la composition reste active, elle n'est pas retirée.
                $composition->nouveau_venu = false;
                $this->promouvoirEnMembre($composition);
            }
        }

        $composition->save();

        return $composition->load(['membre.personne', 'personne', 'departementOrigine']);
    }

    /**
     * Crée le dossier membre d'un nouveau venu quand la famille confirme
     * qu'il est « Déjà membre de l'église ». Sans effet si le dossier existe.
     */
    public function promouvoirEnMembre(CompositionFamilleDisciple $composition): ?Membre
    {
        if ($composition->id_membre) {
            return $composition->membre;
        }

        $membre = Membre::query()->where('id_personne', $composition->id_personne)->first();

        if (! $membre) {
            $membre = $this->membres->creer($composition->id_personne, [
                'date_integration' => $composition->date_debut?->toDateString() ?? now()->toDateString(),
                'statut_membre' => 'actif',
            ]);
        }

        $composition->id_membre = $membre->id_membre;

        if (! $composition->departement_origine_id) {
            $composition->departement_origine_id = AffecterDepartement::query()
                ->where('id_personne', $composition->id_personne)
                ->where('actif', true)
                ->value('id_departement');
        }

        return $membre;
    }

    public function retirerComposition(string $familleId, string $compositionId): void
    {
        $composition = $this->composition($familleId, $compositionId);
        $composition->actif = false;
        $composition->date_fin = now();
        $composition->save();
    }

    public function pourPersonne(string $personneId): ?array
    {
        if (! Personne::query()->whereKey($personneId)->exists()) {
            abort(404, 'Personne introuvable.');
        }

        $composition = CompositionFamilleDisciple::query()
            ->with('familleDisciple')
            ->where('id_personne', $personneId)
            ->where('actif', true)
            ->orderByDesc('date_debut')
            ->first();

        if (! $composition || ! $composition->familleDisciple || $composition->familleDisciple->statut === 'archive') {
            return null;
        }

        return [
            'idFamilleDisciple' => $composition->id_famille_disciple,
            'nomFamilleDisciple' => $composition->familleDisciple->nom,
            'dateAccueil' => $composition->date_debut?->toDateString(),
            'nouveauVenu' => (bool) $composition->nouveau_venu,
            'statut' => $composition->familleDisciple->statut,
            'modeSimulation' => false,
        ];
    }

    /**
     * @return array<int, array{idFamilleDisciple: string, nomFamilleDisciple: string, statut: string, modeSimulation: bool}>
     */
    public function pourResponsable(string $personneId): array
    {
        if (! Personne::query()->whereKey($personneId)->exists()) {
            abort(404, 'Personne introuvable.');
        }

        return FamilleDisciple::query()
            ->whereIn('id_famille_disciple', $this->idsFamillesDiscipleResponsable($personneId))
            ->where('statut', 'actif')
            ->orderBy('nom')
            ->get()
            ->map(fn (FamilleDisciple $famille) => [
                'idFamilleDisciple' => $famille->id_famille_disciple,
                'nomFamilleDisciple' => $famille->nom,
                'statut' => $famille->statut,
                'modeSimulation' => false,
            ])
            ->all();
    }

    public function supprimer(string $id, ?User $user): void
    {
        $this->assertAcces($id, $user);
        $this->exigerDroitArchivage($user);

        FamilleDisciple::query()->whereKey($id)->update(['statut' => 'archive']);
    }

    public function modifier(string $id, array $donnees, ?User $user = null): FamilleDisciple
    {
        $famille = $this->trouver($id);

        if (($donnees['statut'] ?? null) === 'archive') {
            $this->assertAcces($id, $user);
            $this->exigerDroitArchivage($user);
        }

        if (! empty($donnees['responsable_id']) && ! Personne::query()->whereKey($donnees['responsable_id'])->exists()) {
            abort(404, 'Responsable introuvable.');
        }

        $famille->update([
            'nom' => $donnees['nom'] ?? $famille->nom,
            'periode_debut' => $donnees['periode_debut'] ?? $famille->periode_debut,
            'periode_fin' => $donnees['periode_fin'] ?? $famille->periode_fin,
            'responsable_id' => $donnees['responsable_id'] ?? $famille->responsable_id,
            'statut' => $donnees['statut'] ?? $famille->statut,
        ]);

        return $this->trouver($famille->id_famille_disciple);
    }

    private function exigerDroitArchivage(?User $user): void
    {
        if (! $user) {
            abort(403, 'Seule la supervision peut archiver une Famille des Disciples.');
        }

        $roleCodes = $user->rolesMetier()
            ->where('role_metier.actif', true)
            ->pluck('role_metier.code') ?? collect();

        if ($roleCodes->intersect(self::ROLES_SUPERVISION)->isEmpty() && ! $this->aDroitCreation($user)) {
            abort(403, 'Seule la supervision peut archiver une Famille des Disciples.');
        }
    }

    /** @return array<int, string> */
    private function idsFamillesDiscipleResponsable(string $personneId): array
    {
        $idsDirects = FamilleDisciple::query()
            ->where('responsable_id', $personneId)
            ->pluck('id_famille_disciple');

        $idsAffectations = AffecterFamilleDisciple::query()
            ->where('id_personne', $personneId)
            ->where('actif', true)
            ->where(function ($query) {
                $query->whereRaw('LOWER(fonction) LIKE ?', ['%responsable%'])
                    ->orWhereRaw('LOWER(fonction) LIKE ?', ['%chef%'])
                    ->orWhereRaw('LOWER(fonction) LIKE ?', ['%superviseur%']);
            })
            ->pluck('id_famille_disciple');

        return $idsDirects->merge($idsAffectations)->unique()->values()->all();
    }

    private function composition(string $familleId, string $compositionId): CompositionFamilleDisciple
    {
        $this->trouver($familleId);

        $composition = CompositionFamilleDisciple::query()
            ->where('id_famille_disciple', $familleId)
            ->where('id_composition', $compositionId)
            ->first();

        if (! $composition) {
            abort(404, 'Composition introuvable dans cette famille.');
        }

        return $composition;
    }

    private function texteOuNull(mixed $valeur): ?string
    {
        $texte = trim((string) ($valeur ?? ''));

        return $texte === '' ? null : $texte;
    }

    private function completerFichePersonne(Personne $personne, array $donnees): void
    {
        $champs = [
            'postnom' => $donnees['postnom'] ?? null,
            'date_naissance' => $donnees['date_naissance'] ?? null,
            'sexe' => $donnees['sexe'] ?? null,
            'telephone' => $donnees['telephone'] ?? null,
            'adresse' => $donnees['adresse'] ?? null,
        ];

        foreach ($champs as $champ => $valeur) {
            $texte = $this->texteOuNull($valeur);
            if ($texte !== null && ($personne->{$champ} === null || trim((string) $personne->{$champ}) === '')) {
                $personne->{$champ} = $texte;
            }
        }

        if ($personne->isDirty()) {
            $personne->save();
        }
    }

    private function personneParCoordonnees(array $donnees): ?Personne
    {
        $nom = trim((string) ($donnees['nom'] ?? ''));
        $prenom = trim((string) ($donnees['prenom'] ?? ''));
        $telephone = trim((string) ($donnees['telephone'] ?? ''));

        if ($telephone !== '') {
            return Personne::query()->where('statut', 'actif')->where('telephone', $telephone)->first();
        }

        if ($nom === '' && $prenom === '') {
            return null;
        }

        return Personne::query()
            ->where('statut', 'actif')
            ->where('nom', $nom)
            ->where('prenom', $prenom)
            ->first();
    }

    private function enrichir(FamilleDisciple $famille, ?int $totalDep = null): FamilleDisciple
    {
        $totalDep ??= Departement::query()->where('actif', true)->count();
        $nb = $famille->compositions
            ? $famille->compositions->where('actif', true)->pluck('departement_origine_id')->filter()->unique()->count()
            : CompositionFamilleDisciple::query()
                ->where('id_famille_disciple', $famille->id_famille_disciple)
                ->where('actif', true)
                ->distinct('departement_origine_id')
                ->count('departement_origine_id');

        $famille->nb_departements_representes = $nb;
        $famille->nb_departements_actifs_total = $totalDep;
        $famille->statut_completude = ($totalDep > 0 && $nb >= $totalDep) ? 'COMPLET' : 'INCOMPLET';

        return $famille;
    }

    private function aDroitCreation(User $user): bool
    {
        return $this->aPermission($user, 'disciples.create');
    }

    private function aDroitAccueillir(User $user): bool
    {
        return $this->aPermission($user, 'disciples.accueillir');
    }

    private function aDroitRattacher(User $user): bool
    {
        return $this->aPermission($user, 'disciples.rattacher');
    }

    /** Accès complet à la composition : supervision ou disciples.create/update. */
    private function aGestionMembres(User $user): bool
    {
        $roleCodes = $user->rolesMetier()
            ->where('role_metier.actif', true)
            ->pluck('role_metier.code');

        if ($roleCodes->intersect(self::ROLES_SUPERVISION)->isNotEmpty()) {
            return true;
        }

        return $this->aPermission($user, 'disciples.create') || $this->aPermission($user, 'disciples.update');
    }

    private function aPermission(User $user, string $code): bool
    {
        return $user->rolesMetier()
            ->where('role_metier.actif', true)
            ->whereHas('permissions', fn ($query) => $query->where('code', $code)->where('actif', true))
            ->exists();
    }
}
