<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
            INSERT INTO role_metier (id_role, code, nom, description, niveau_confidentialite, actif)
            VALUES (
                gen_random_uuid(),
                'RESPONSABLE_DISCIPLES',
                'Responsable Familles des Disciples',
                'Gère les familles des disciples : composition, programmation et préparation du culte.',
                1,
                TRUE
            )
            ON CONFLICT (code) DO NOTHING;
        SQL);

        DB::unprepared(<<<'SQL'
            INSERT INTO attribuer_permission (id_role, id_permission)
            SELECT r.id_role, p.id_permission
            FROM role_metier r
            JOIN permission_metier p ON p.code IN (
                'familles.read',
                'familles.create',
                'familles.update'
            )
            WHERE r.code = 'RESPONSABLE_DISCIPLES'
            ON CONFLICT DO NOTHING;
        SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
            DELETE FROM attribuer_permission
            WHERE id_role IN (SELECT id_role FROM role_metier WHERE code = 'RESPONSABLE_DISCIPLES');
            DELETE FROM role_metier WHERE code = 'RESPONSABLE_DISCIPLES';
        SQL);
    }
};
