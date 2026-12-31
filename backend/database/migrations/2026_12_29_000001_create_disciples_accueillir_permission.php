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
                (gen_random_uuid(), 'disciples.accueillir', 'disciples', 'accueillir', 'Accueillir un nouveau venu dans une famille des disciples', TRUE)
            ON CONFLICT (code) DO NOTHING;
        SQL);

        DB::unprepared(<<<'SQL'
            INSERT INTO attribuer_permission (id_role, id_permission)
            SELECT r.id_role, p.id_permission
            FROM role_metier r
            JOIN permission_metier p ON p.code = 'disciples.accueillir'
            WHERE r.code IN ('RESPONSABLE_ACCUEIL')
            ON CONFLICT DO NOTHING;
        SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
            DELETE FROM attribuer_permission ap
            USING permission_metier p
            WHERE ap.id_permission = p.id_permission
              AND p.code = 'disciples.accueillir';
            DELETE FROM permission_metier
            WHERE code = 'disciples.accueillir';
        SQL);
    }
};
