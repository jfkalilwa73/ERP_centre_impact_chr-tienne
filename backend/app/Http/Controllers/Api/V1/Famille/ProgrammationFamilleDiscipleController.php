<?php

namespace App\Http\Controllers\Api\V1\Famille;

use App\Http\Controllers\Controller;
use App\Models\FamilleDisciple;
use App\Models\ProgrammationFamilleDisciple;
use App\Services\Audit\AuditLogService;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class ProgrammationFamilleDiscipleController extends Controller
{
    public function __construct(private AuditLogService $audits) {}

    public function index(Request $request): JsonResponse
    {
        $this->exigerAcces($request, 'disciples.read');
        $validated = $request->validate([
            'dateDebut' => ['required', 'date_format:Y-m-d'],
            'dateFin' => ['required', 'date_format:Y-m-d', 'after_or_equal:dateDebut'],
        ]);

        $debut = CarbonImmutable::parse($validated['dateDebut'])->startOfDay();
        $fin = CarbonImmutable::parse($validated['dateFin'])->startOfDay();
        if ($debut->diffInDays($fin) > 370) {
            return response()->json(['message' => 'La période demandée ne peut pas dépasser 371 jours.'], 422);
        }

        $items = ProgrammationFamilleDisciple::query()
            ->with('familleDisciple:id_famille_disciple,nom')
            ->whereBetween('semaine_debut', [$debut->toDateString(), $fin->toDateString()])
            ->orderBy('semaine_debut')
            ->get()
            ->map(fn (ProgrammationFamilleDisciple $item) => [
                'semaineDebut' => $item->semaine_debut->toDateString(),
                'familleId' => $item->id_famille_disciple,
                'familleNom' => $item->familleDisciple?->nom,
            ])
            ->values();

        return response()->json(['data' => $items]);
    }

    public function update(Request $request, string $semaineDebut): JsonResponse
    {
        $this->exigerAcces($request, 'disciples.update', true);
        try {
            $date = CarbonImmutable::createFromFormat('!Y-m-d', $semaineDebut);
        } catch (\Throwable) {
            return response()->json(['message' => 'La date de début doit respecter le format AAAA-MM-JJ.'], 422);
        }

        if (! $date || $date->format('Y-m-d') !== $semaineDebut || $date->dayOfWeekIso !== 1) {
            return response()->json(['message' => 'La date de programmation doit être un lundi.'], 422);
        }
        if ($date->addDays(6)->lt(CarbonImmutable::today('Africa/Kinshasa'))) {
            return response()->json(['message' => 'Une semaine passée ne peut plus être modifiée.'], 422);
        }

        $validated = Validator::make($request->all(), [
            'familleId' => ['present', 'nullable', 'uuid', 'exists:famille_disciple,id_famille_disciple,statut,actif'],
        ])->validate();

        if (! $validated['familleId']) {
            $this->audits->enregistrer([
                'user_id' => $request->user()?->id,
                'action' => 'PROGRAMMATION_FAMILLE_DISCIPLE_RETIREE',
                'entite_type' => 'programmation_famille_disciple',
                'id_entite' => $semaineDebut,
                'adresse_ip' => $request->ip(),
                'user_agent' => $request->userAgent(),
            ]);

            ProgrammationFamilleDisciple::query()->whereKey($semaineDebut)->delete();

            return response()->json(['data' => null]);
        }

        $famille = FamilleDisciple::query()
            ->whereKey($validated['familleId'])
            ->where('statut', 'actif')
            ->first();
        if (! $famille) {
            return response()->json(['message' => 'Choisissez une Famille des Disciples active.'], 422);
        }

        $programmation = ProgrammationFamilleDisciple::query()->updateOrCreate(
            ['semaine_debut' => $semaineDebut],
            ['id_famille_disciple' => $famille->id_famille_disciple, 'user_id' => $request->user()->id],
        );

        $this->audits->enregistrer([
            'user_id' => $request->user()?->id,
            'action' => 'PROGRAMMATION_FAMILLE_DISCIPLE_DEFINIE',
            'entite_type' => 'programmation_famille_disciple',
            'id_entite' => $semaineDebut,
            'nouvelles_valeurs' => [
                'idFamilleDisciple' => $famille->id_famille_disciple,
                'familleNom' => $famille->nom,
            ],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(['data' => [
            'semaineDebut' => $programmation->semaine_debut->toDateString(),
            'familleId' => $famille->id_famille_disciple,
            'familleNom' => $famille->nom,
        ]]);
    }

    private function exigerAcces(Request $request, string $permission, bool $gestionGlobaleRequise = false): void
    {
        $user = $request->user();
        $aPermission = $user->rolesMetier()
            ->where('role_metier.actif', true)
            ->whereHas('permissions', fn ($query) => $query
                ->where('code', $permission)
                ->where('actif', true))
            ->exists();
        $gestionGlobale = $user->rolesMetier()
            ->where('role_metier.actif', true)
            ->whereHas('permissions', fn ($query) => $query
                ->where('code', 'disciples.create')
                ->where('actif', true))
            ->exists();

        if (! $aPermission || ($gestionGlobaleRequise && ! $gestionGlobale)) {
            abort(403, 'Vous ne pouvez pas consulter ou modifier cette programmation.');
        }
    }
}
