<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
            CREATE TABLE programmation_famille_disciple (
                semaine_debut DATE PRIMARY KEY,
                id_famille_disciple UUID NOT NULL REFERENCES famille_disciple(id_famille_disciple) ON DELETE CASCADE,
                user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
                date_creation TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                date_modification TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                CONSTRAINT chk_programmation_famille_lundi
                    CHECK (EXTRACT(ISODOW FROM semaine_debut) = 1)
            );

            CREATE INDEX idx_programmation_famille_disciple_famille
                ON programmation_famille_disciple(id_famille_disciple);
            CREATE INDEX idx_membre_date_integration ON membre(date_integration);
            CREATE INDEX idx_affecter_departement_actif_date_debut
                ON affecter_departement(id_departement, date_debut) WHERE actif = TRUE;
            CREATE INDEX idx_appartenir_famille_actif_date_debut
                ON appartenir_famille(id_famille, date_debut) WHERE actif = TRUE;
        SQL);
    }

    public function down(): void
    {
        DB::unprepared('DROP TABLE IF EXISTS programmation_famille_disciple;');
        DB::unprepared('DROP INDEX IF EXISTS idx_membre_date_integration;');
        DB::unprepared('DROP INDEX IF EXISTS idx_affecter_departement_actif_date_debut;');
        DB::unprepared('DROP INDEX IF EXISTS idx_appartenir_famille_actif_date_debut;');
    }
};
