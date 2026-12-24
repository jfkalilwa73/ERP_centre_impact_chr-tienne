<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
            CREATE TABLE checklist_preparation_culte (
                id_famille_disciple UUID NOT NULL
                    REFERENCES famille_disciple(id_famille_disciple) ON DELETE CASCADE,
                date_culte DATE NOT NULL,
                id_departement UUID NOT NULL
                    REFERENCES departement(id_departement) ON DELETE RESTRICT,
                pret BOOLEAN NOT NULL DEFAULT FALSE,
                commentaire TEXT,
                modifie_par BIGINT REFERENCES users(id) ON DELETE SET NULL,
                date_creation TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                date_modification TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                PRIMARY KEY (id_famille_disciple, date_culte, id_departement)
            );

            CREATE INDEX idx_checklist_preparation_culte_date
                ON checklist_preparation_culte (date_culte, id_famille_disciple);
        SQL);
    }

    public function down(): void
    {
        DB::unprepared('DROP TABLE IF EXISTS checklist_preparation_culte;');
    }
};
