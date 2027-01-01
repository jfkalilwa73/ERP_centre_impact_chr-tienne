<?php

namespace App\Http\Controllers\Api\V1\Famille;

use App\Http\Controllers\Controller;
use App\Services\Audit\AuditLogService;
use App\Services\Famille\FamilleDiscipleService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class ChecklistPreparationCulteController extends Controller
{
    public function __construct(
        private FamilleDiscipleService $familles,
        private AuditLogService $audits,
    ) {}

    public function show(Request $request, string $familleDiscipleId): JsonResponse
    {
        $this->exigerAcces($request, 'disciples.read');
        $validated = $request->validate([
            'dateCulte' => ['required', 'date_format:Y-m-d'],
        ]);

        $this->familles->assertAcces($familleDiscipleId, $request->user());

        return response()->json($this->chargerChecklist($familleDiscipleId, $validated['dateCulte']));
    }

    public function update(Request $request, string $familleDiscipleId): JsonResponse
    {
        $this->exigerAcces($request, 'disciples.update');
        $validated = Validator::make($request->all(), [
            'dateCulte' => ['required', 'date_format:Y-m-d'],
            'departements' => ['required', 'array', 'max:100'],
            'departements.*.idDepartement' => [
                'required',
                'uuid',
                'distinct',
                'exists:departement,id_departement',
            ],
            'departements.*.pret' => ['required', 'boolean'],
            'departements.*.commentaire' => ['nullable', 'string', 'max:2000'],
        ])->validate();

        $this->familles->assertAcces($familleDiscipleId, $request->user());
        $idsDepartements = collect($validated['departements'])
            ->pluck('idDepartement')
            ->unique()
            ->values();
        $departementsActifs = DB::table('departement')
            ->where('actif', true)
            ->whereIn('id_departement', $idsDepartements)
            ->count();
        if ($departementsActifs !== $idsDepartements->count()) {
            return response()->json([
                'message' => 'La checklist contient un département inexistant ou inactif.',
            ], 422);
        }

        $maintenant = now();
        $lignes = collect($validated['departements'])
            ->map(fn (array $departement) => [
                'id_famille_disciple' => $familleDiscipleId,
                'date_culte' => $validated['dateCulte'],
                'id_departement' => $departement['idDepartement'],
                'pret' => (bool) $departement['pret'],
                'commentaire' => $departement['commentaire'] ?? null,
                'modifie_par' => $request->user()->id,
                'date_creation' => $maintenant,
                'date_modification' => $maintenant,
            ])
            ->all();

        if ($lignes !== []) {
            DB::table('checklist_preparation_culte')->upsert(
                $lignes,
                ['id_famille_disciple', 'date_culte', 'id_departement'],
                ['pret', 'commentaire', 'modifie_par', 'date_modification'],
            );
        }

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'CHECKLIST_PREPARATION_CULTE_MAJ',
            'entite_type' => 'famille_disciple',
            'id_entite' => $familleDiscipleId,
            'nouvelles_valeurs' => [
                'dateCulte' => $validated['dateCulte'],
                'nombreDepartements' => count($validated['departements']),
            ],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json($this->chargerChecklist($familleDiscipleId, $validated['dateCulte']));
    }

    private function chargerChecklist(string $familleDiscipleId, string $dateCulte): array
    {
        $departements = DB::table('departement as d')
            ->leftJoin('checklist_preparation_culte as c', function ($join) use ($familleDiscipleId, $dateCulte) {
                $join->on('c.id_departement', '=', 'd.id_departement')
                    ->where('c.id_famille_disciple', '=', $familleDiscipleId)
                    ->where('c.date_culte', '=', $dateCulte);
            })
            ->where('d.actif', true)
            ->orderBy('d.nom')
            ->get([
                'd.id_departement',
                'd.nom',
                'c.pret',
                'c.commentaire',
            ])
            ->map(fn (object $departement) => [
                'idDepartement' => $departement->id_departement,
                'nomDepartement' => $departement->nom,
                'pret' => (bool) ($departement->pret ?? false),
                'commentaire' => $departement->commentaire,
            ])
            ->values()
            ->all();

        return [
            'dateCulte' => $dateCulte,
            'departements' => $departements,
        ];
    }

    private function exigerAcces(Request $request, string $permission): void
    {
        $user = $request->user();
        $aPermission = $user->rolesMetier()
            ->where('role_metier.actif', true)
            ->whereHas('permissions', fn ($query) => $query
                ->where('code', $permission)
                ->where('actif', true))
            ->exists();

        if (! $aPermission) {
            abort(403, 'Vous ne pouvez pas consulter ou modifier cette checklist.');
        }
    }
}
