<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Le Membre DGE ne consulte que les pages principales :
     * Personnes, Familles des Disciples, Départements et Familles d'impact.
     * On retire les permissions qui ouvrent les autres pages
     * (comptes, sites, notifications/demandes).
     */
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
            DELETE FROM attribuer_permission ap
            USING role_metier r, permission_metier p
            WHERE ap.id_role = r.id_role
              AND ap.id_permission = p.id_permission
              AND r.code = 'MEMBRE_DGE'
              AND p.code IN ('comptes.read', 'sites.read', 'demandes.read', 'demandes.create');
        SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
            INSERT INTO attribuer_permission (id_role, id_permission)
            SELECT r.id_role, p.id_permission
            FROM role_metier r
            JOIN permission_metier p ON p.code IN ('comptes.read', 'sites.read', 'demandes.read', 'demandes.create')
            WHERE r.code = 'MEMBRE_DGE'
            ON CONFLICT DO NOTHING;
        SQL);
    }
};
