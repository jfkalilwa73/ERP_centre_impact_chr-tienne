<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
            CREATE TABLE note_pastorale (
                id_note UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                id_personne UUID NOT NULL REFERENCES personne(id_personne) ON DELETE CASCADE,
                contenu TEXT NOT NULL,
                auteur_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
                date_creation TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                date_modification TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE INDEX idx_note_pastorale_personne
                ON note_pastorale (id_personne, date_creation DESC);
        SQL);
    }

    public function down(): void
    {
        DB::unprepared('DROP TABLE IF EXISTS note_pastorale;');
    }
};
