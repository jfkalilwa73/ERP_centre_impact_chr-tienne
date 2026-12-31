<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Le RH crée les fiches personnes et rattache une personne à une
     * famille des disciples sans obtenir disciples.create/update,
     * qui ouvriraient le catalogue complet du module.
     */
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
            INSERT INTO attribuer_permission (id_role, id_permission)
            SELECT r.id_role, p.id_permission
            FROM role_metier r
            JOIN permission_metier p ON p.code IN (
                'membres.create',
                'disciples.accueillir'
            )
            WHERE r.code = 'RH'
            ON CONFLICT DO NOTHING;
        SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
            DELETE FROM attribuer_permission ap
            USING role_metier r, permission_metier p
            WHERE ap.id_role = r.id_role
              AND ap.id_permission = p.id_permission
              AND r.code = 'RH'
              AND p.code IN ('membres.create', 'disciples.accueillir');
        SQL);
    }
};
