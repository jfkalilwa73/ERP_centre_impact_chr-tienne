<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared('
            ALTER TABLE composition_famille_disciple
                ADD COLUMN suivi_familial_termini BOOLEAN NOT NULL DEFAULT FALSE;
        ');
    }

    public function down(): void
    {
        DB::unprepared('
            ALTER TABLE composition_famille_disciple
                DROP COLUMN IF EXISTS suivi_familial_termini;
        ');
    }
};
