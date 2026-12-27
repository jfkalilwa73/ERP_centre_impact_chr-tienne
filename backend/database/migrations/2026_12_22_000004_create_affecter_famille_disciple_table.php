<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared('
            CREATE TABLE affecter_famille_disciple (
                id_personne UUID NOT NULL REFERENCES personne(id_personne) ON DELETE RESTRICT,
                id_famille_disciple UUID NOT NULL REFERENCES famille_disciple(id_famille_disciple) ON DELETE RESTRICT,
                fonction VARCHAR(100),
                date_debut TIMESTAMPTZ DEFAULT NOW(),
                date_fin TIMESTAMPTZ,
                actif BOOLEAN DEFAULT TRUE,
                PRIMARY KEY (id_personne, id_famille_disciple, date_debut)
            );

            CREATE INDEX idx_affecter_fd_personne ON affecter_famille_disciple(id_personne);
            CREATE INDEX idx_affecter_fd_famille ON affecter_famille_disciple(id_famille_disciple);
        ');
    }

    public function down(): void
    {
        DB::unprepared('DROP TABLE IF EXISTS affecter_famille_disciple;');
    }
};
