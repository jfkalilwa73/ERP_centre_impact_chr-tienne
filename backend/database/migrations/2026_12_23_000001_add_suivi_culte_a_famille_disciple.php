<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
            ALTER TABLE composition_famille_disciple
                ADD COLUMN nouveau_venu BOOLEAN NOT NULL DEFAULT FALSE,
                ADD COLUMN commentaire_integration TEXT;

            ALTER TABLE reunion_famille_disciple
                ADD COLUMN type_culte VARCHAR(20) NOT NULL DEFAULT '';

            ALTER TABLE reunion_famille_disciple
                DROP CONSTRAINT uq_reunion_famille_disciple_debut;

            ALTER TABLE reunion_famille_disciple
                ADD CONSTRAINT uq_reunion_famille_disciple_culte
                UNIQUE (id_famille_disciple, type_culte, debut);

            ALTER TABLE presence_famille_disciple
                ADD COLUMN statut VARCHAR(20)
                    CHECK (statut IN ('a_confirmer', 'present', 'absent', 'excuse')),
                ADD COLUMN presence_dimanche_suivant BOOLEAN;
        SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
            ALTER TABLE presence_famille_disciple
                DROP COLUMN IF EXISTS statut,
                DROP COLUMN IF EXISTS presence_dimanche_suivant;

            ALTER TABLE reunion_famille_disciple
                DROP CONSTRAINT IF EXISTS uq_reunion_famille_disciple_culte;

            ALTER TABLE reunion_famille_disciple
                DROP COLUMN IF EXISTS type_culte;

            ALTER TABLE reunion_famille_disciple
                ADD CONSTRAINT uq_reunion_famille_disciple_debut
                UNIQUE (id_famille_disciple, debut);

            ALTER TABLE composition_famille_disciple
                DROP COLUMN IF EXISTS nouveau_venu,
                DROP COLUMN IF EXISTS commentaire_integration;
        SQL);
    }
};
