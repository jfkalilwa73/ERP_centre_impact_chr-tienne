<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared('
            ALTER TABLE composition_famille_disciple
                ALTER COLUMN departement_origine_id DROP NOT NULL;
        ');
    }

    public function down(): void
    {
        DB::unprepared('
            UPDATE composition_famille_disciple SET departement_origine_id = (
                SELECT id_departement FROM departement WHERE actif = TRUE LIMIT 1
            ) WHERE departement_origine_id IS NULL;

            ALTER TABLE composition_famille_disciple
                ALTER COLUMN departement_origine_id SET NOT NULL;
        ');
    }
};
