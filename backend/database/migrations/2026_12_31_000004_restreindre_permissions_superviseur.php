<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Le superviseur de département consulte et pilote son département
     * sans les pouvoirs d'administration du catalogue : ni création
     * ni suppression de département.
     */
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
            DELETE FROM attribuer_permission ap
            USING role_metier r, permission_metier p
            WHERE ap.id_role = r.id_role
              AND ap.id_permission = p.id_permission
              AND r.code = 'ADMIN_SUPERVISEUR'
              AND p.code IN ('departements.create', 'departements.delete');
        SQL);
    }

    public function down(): void
    {
        // Les droits retirés dépendaient de la configuration antérieure du rôle.
    }
};
