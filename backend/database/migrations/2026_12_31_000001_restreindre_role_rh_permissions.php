<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Le rôle RH conserve les droits RH et ceux nécessaires à la fiche
     * personne (lecture + affectations). Les notes pastorales et les
     * modules sans rapport avec les personnes ne lui sont pas ouverts.
     */
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
            DELETE FROM attribuer_permission ap
            USING role_metier r
            WHERE ap.id_role = r.id_role
              AND r.code = 'RH';
        SQL);

        DB::unprepared(<<<'SQL'
            INSERT INTO attribuer_permission (id_role, id_permission)
            SELECT r.id_role, p.id_permission
            FROM role_metier r
            JOIN permission_metier p ON p.code IN (
                'rh.read',
                'rh.manage',
                'rh.salaires',
                'membres.read',
                'membres.update',
                'membres.delete',
                'departements.read',
                'departements.update',
                'familles.read',
                'familles.update',
                'disciples.read',
                'comptes.read'
            )
            WHERE r.code = 'RH'
            ON CONFLICT DO NOTHING;
        SQL);
    }

    public function down(): void
    {
        // Les droits retirés dépendaient de la configuration antérieure du rôle.
    }
};
