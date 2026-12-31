<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared('
            ALTER TABLE composition_famille_disciple
                ALTER COLUMN id_membre DROP NOT NULL,
                ADD COLUMN id_personne UUID REFERENCES personne(id_personne) ON DELETE CASCADE;

            UPDATE composition_famille_disciple c
            SET id_personne = m.id_personne
            FROM membre m
            WHERE c.id_membre = m.id_membre;

            ALTER TABLE composition_famille_disciple
                ALTER COLUMN id_personne SET NOT NULL;

            CREATE UNIQUE INDEX uq_composition_famille_disciple_personne
                ON composition_famille_disciple (id_famille_disciple, id_personne);
        ');
    }

    public function down(): void
    {
        DB::unprepared('
            DELETE FROM composition_famille_disciple WHERE id_membre IS NULL;

            DROP INDEX IF EXISTS uq_composition_famille_disciple_personne;

            ALTER TABLE composition_famille_disciple
                DROP COLUMN IF EXISTS id_personne,
                ALTER COLUMN id_membre SET NOT NULL;
        ');
    }
};
