<?php

namespace App\Http\Controllers\Api\V1\Pilotage;

use App\Http\Controllers\Controller;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AccueilIndicateursController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        $codes = $user->rolesMetier()
            ->where('role_metier.actif', true)
            ->pluck('role_metier.code');

        $rolesSupervision = ['PASTEUR', 'CONSEIL_PASTORAL', 'ADMIN_FONCTIONNEL', 'MEMBRE_DGE'];

        if ($codes->intersect($rolesSupervision)->isEmpty()) {
            abort(403, 'Les indicateurs globaux sont réservés aux rôles de supervision.');
        }

        $now = CarbonImmutable::now('Africa/Kinshasa');
        $mois = $now->startOfMonth();
        $suivant = $mois->addMonth();

        // L’accueil doit présenter les mêmes personnes que le catalogue Personnes.
        // La table membre représente uniquement les adhésions formelles, pas toutes
        // les fiches actives de l’église.
        $totaux = DB::selectOne(<<<'SQL'
            SELECT
                COUNT(*) AS personnes_total,
                COUNT(*) FILTER (WHERE statut = 'actif') AS personnes_actives,
                COUNT(*) FILTER (WHERE date_creation >= ? AND date_creation < ?) AS nouvelles_personnes_mois
            FROM personne
        SQL, [$mois->toIso8601String(), $suivant->toIso8601String()]);

        $repartition = DB::selectOne(<<<'SQL'
            SELECT
                COUNT(*) FILTER (WHERE sexe = 'M' AND (date_naissance IS NULL OR date_naissance <= ?::date - INTERVAL '18 years')) AS hommes,
                COUNT(*) FILTER (WHERE sexe = 'F' AND (date_naissance IS NULL OR date_naissance <= ?::date - INTERVAL '18 years')) AS femmes,
                COUNT(*) FILTER (WHERE date_naissance > ?::date - INTERVAL '18 years') AS enfants,
                COUNT(*) FILTER (
                    WHERE (date_naissance IS NULL OR date_naissance <= ?::date - INTERVAL '18 years')
                      AND sexe IS NULL
                ) AS non_renseignes
            FROM personne
            WHERE statut = 'actif'
        SQL, [$now->toDateString(), $now->toDateString(), $now->toDateString(), $now->toDateString()]);

        $croissance = DB::select(<<<'SQL'
            WITH mois AS (
                SELECT generate_series(
                    date_trunc('month', ?::date::timestamp) - INTERVAL '11 months',
                    date_trunc('month', ?::date::timestamp),
                    INTERVAL '1 month'
                ) AS debut
            )
            SELECT to_char(mois.debut, 'YYYY-MM') AS mois,
                   COUNT(personne.id_personne) AS effectif
            FROM mois
            LEFT JOIN personne
              ON personne.date_creation < mois.debut + INTERVAL '1 month'
            GROUP BY mois.debut
            ORDER BY mois.debut
        SQL, [$mois->toDateString(), $mois->toDateString()]);

        $affectationsResponsables = DB::selectOne(<<<'SQL'
            WITH affectations AS (
                SELECT id_personne, fonction, date_debut
                FROM affecter_departement WHERE actif = TRUE
                UNION ALL
                SELECT id_personne, fonction, date_debut
                FROM appartenir_famille WHERE actif = TRUE
            )
            SELECT COUNT(DISTINCT affectations.id_personne) FILTER (
                       WHERE fonction ILIKE '%superviseur%' OR fonction ILIKE '%adjoint%'
                          OR fonction ILIKE '%chef%' OR fonction ILIKE '%responsable%'
                   ) AS responsables,
                   COUNT(DISTINCT affectations.id_personne) FILTER (
                       WHERE (fonction ILIKE '%superviseur%' OR fonction ILIKE '%adjoint%'
                           OR fonction ILIKE '%chef%' OR fonction ILIKE '%responsable%')
                         AND date_debut >= ? AND date_debut < ?
                   ) AS nouveaux_responsables_mois
            FROM affectations
            JOIN personne ON personne.id_personne = affectations.id_personne
            WHERE personne.statut = 'actif'
        SQL, [$mois->toIso8601String(), $suivant->toIso8601String()]);

        $departements = DB::select(<<<'SQL'
            SELECT unite.id_departement AS id,
                   COUNT(DISTINCT personne.id_personne) FILTER (WHERE affectation.actif = TRUE) AS effectif,
                   COUNT(DISTINCT personne.id_personne) FILTER (
                       WHERE affectation.actif = TRUE AND affectation.date_debut >= ? AND affectation.date_debut < ?
                   ) AS entrees_mois
            FROM departement AS unite
            LEFT JOIN affecter_departement AS affectation ON affectation.id_departement = unite.id_departement
            LEFT JOIN personne ON personne.id_personne = affectation.id_personne AND personne.statut = 'actif'
            GROUP BY unite.id_departement
        SQL, [$mois->toIso8601String(), $suivant->toIso8601String()]);

        $familles = DB::select(<<<'SQL'
            SELECT unite.id_famille AS id,
                   COUNT(DISTINCT personne.id_personne) FILTER (WHERE affectation.actif = TRUE) AS effectif,
                   COUNT(DISTINCT personne.id_personne) FILTER (
                       WHERE affectation.actif = TRUE AND affectation.date_debut >= ? AND affectation.date_debut < ?
                   ) AS entrees_mois
            FROM famille_impact AS unite
            LEFT JOIN appartenir_famille AS affectation ON affectation.id_famille = unite.id_famille
            LEFT JOIN personne ON personne.id_personne = affectation.id_personne AND personne.statut = 'actif'
            GROUP BY unite.id_famille
        SQL, [$mois->toIso8601String(), $suivant->toIso8601String()]);

        return response()->json(['data' => [
            'totaux' => [
                'personnesTotal' => (int) $totaux->personnes_total,
                'personnesActives' => (int) $totaux->personnes_actives,
                'nouvellesPersonnesMois' => (int) $totaux->nouvelles_personnes_mois,
                'responsables' => (int) $affectationsResponsables->responsables,
                'nouveauxResponsablesMois' => (int) $affectationsResponsables->nouveaux_responsables_mois,
            ],
            'repartition' => [
                'hommes' => (int) $repartition->hommes,
                'femmes' => (int) $repartition->femmes,
                'enfants' => (int) $repartition->enfants,
                'nonRenseignes' => (int) $repartition->non_renseignes,
            ],
            'croissance' => array_map(fn ($item) => [
                'mois' => $item->mois,
                'effectif' => (int) $item->effectif,
            ], $croissance),
            'departements' => array_map(fn ($item) => [
                'id' => $item->id,
                'effectif' => (int) $item->effectif,
                'entreesMois' => (int) $item->entrees_mois,
            ], $departements),
            'familles' => array_map(fn ($item) => [
                'id' => $item->id,
                'effectif' => (int) $item->effectif,
                'entreesMois' => (int) $item->entrees_mois,
            ], $familles),
        ]]);
    }
}
