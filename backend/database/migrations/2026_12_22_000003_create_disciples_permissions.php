<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
            INSERT INTO permission_metier (id_permission, code, module, action, description, actif)
            VALUES
                (gen_random_uuid(), 'disciples.read', 'disciples', 'read', 'Consulter les familles des disciples', TRUE),
                (gen_random_uuid(), 'disciples.create', 'disciples', 'create', 'Créer une famille des disciples', TRUE),
                (gen_random_uuid(), 'disciples.update', 'disciples', 'update', 'Modifier les familles des disciples, leurs membres, programmations et checklists', TRUE)
            ON CONFLICT (code) DO NOTHING;
        SQL);

        DB::unprepared(<<<'SQL'
            INSERT INTO attribuer_permission (id_role, id_permission)
            SELECT r.id_role, p.id_permission
            FROM role_metier r
            JOIN permission_metier p ON p.code = 'disciples.read'
            WHERE r.code IN (
                'ADMIN_FONCTIONNEL',
                'MEMBRE_DGE',
                'PASTEUR',
                'CONSEIL_PASTORAL',
                'RESPONSABLE_ACCUEIL',
                'RESPONSABLE_DISCIPLES'
            )
            ON CONFLICT DO NOTHING;
        SQL);

        DB::unprepared(<<<'SQL'
            INSERT INTO attribuer_permission (id_role, id_permission)
            SELECT r.id_role, p.id_permission
            FROM role_metier r
            JOIN permission_metier p ON p.code IN ('disciples.create', 'disciples.update')
            WHERE r.code IN ('ADMIN_FONCTIONNEL', 'MEMBRE_DGE', 'RESPONSABLE_DISCIPLES')
            ON CONFLICT DO NOTHING;
        SQL);

        DB::unprepared(<<<'SQL'
            DELETE FROM attribuer_permission ap
            USING role_metier r, permission_metier p
            WHERE ap.id_role = r.id_role
              AND ap.id_permission = p.id_permission
              AND r.code = 'RESPONSABLE_DISCIPLES'
              AND p.code IN ('familles.create', 'familles.update');
        SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
            INSERT INTO attribuer_permission (id_role, id_permission)
            SELECT r.id_role, p.id_permission
            FROM role_metier r
            JOIN permission_metier p ON p.code IN ('familles.create', 'familles.update')
            WHERE r.code = 'RESPONSABLE_DISCIPLES'
            ON CONFLICT DO NOTHING;
        SQL);

        DB::unprepared(<<<'SQL'
            DELETE FROM attribuer_permission ap
            USING permission_metier p
            WHERE ap.id_permission = p.id_permission
              AND p.code IN ('disciples.read', 'disciples.create', 'disciples.update');
            DELETE FROM permission_metier
            WHERE code IN ('disciples.read', 'disciples.create', 'disciples.update');
        SQL);
    }
};
