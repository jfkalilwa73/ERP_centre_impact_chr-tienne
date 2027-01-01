<?php

namespace App\Http\Controllers\Api\V1\Pilotage;

use App\Http\Controllers\Controller;
use App\Http\Requests\Pilotage\UpdateNotificationEtatRequest;
use App\Models\NotificationEtat;
use App\Services\Audit\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationEtatController extends Controller
{
    public function __construct(private AuditLogService $audits) {}

    public function show(Request $request): JsonResponse
    {
        $etat = NotificationEtat::query()
            ->where('user_id', $request->user()->id)
            ->first();

        return response()->json(['data' => $this->normaliser($etat?->etat)]);
    }

    public function update(UpdateNotificationEtatRequest $request): JsonResponse
    {
        $data = $request->validated();
        $etat = [
            'lus' => array_values($data['lus'] ?? []),
            'masques' => array_values($data['masques'] ?? []),
        ];

        NotificationEtat::query()->updateOrCreate(
            ['user_id' => $request->user()->id],
            ['etat' => $etat],
        );

        $this->audits->enregistrer([
            'user_id' => $request->user()->id,
            'action' => 'ETAT_NOTIFICATIONS_MAJ',
            'entite_type' => 'notification_etat',
            'id_entite' => (string) $request->user()->id,
            'nouvelles_valeurs' => [
                'nb_lus' => count($etat['lus']),
                'nb_masques' => count($etat['masques']),
            ],
            'adresse_ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(['data' => $etat]);
    }

    private function normaliser(mixed $etat): array
    {
        if (! is_array($etat)) {
            return ['lus' => [], 'masques' => []];
        }

        return [
            'lus' => array_values(array_filter($etat['lus'] ?? [], 'is_string')),
            'masques' => array_values(array_filter($etat['masques'] ?? [], 'is_string')),
        ];
    }
}
