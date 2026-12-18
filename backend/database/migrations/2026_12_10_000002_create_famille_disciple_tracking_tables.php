<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
            CREATE TABLE reunion_famille_disciple (
                id_reunion UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                id_famille_disciple UUID NOT NULL REFERENCES famille_disciple(id_famille_disciple) ON DELETE CASCADE,
                titre VARCHAR(150) NOT NULL,
                debut TIMESTAMPTZ NOT NULL,
                fin TIMESTAMPTZ,
                lieu TEXT,
                statut VARCHAR(20) NOT NULL DEFAULT 'planifie'
                    CHECK (statut IN ('planifie', 'tenue', 'annulee')),
                notes TEXT,
                cree_par BIGINT REFERENCES users(id) ON DELETE SET NULL,
                date_creation TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                date_modification TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                CONSTRAINT chk_reunion_famille_disciple_dates CHECK (fin IS NULL OR fin >= debut),
                CONSTRAINT uq_reunion_famille_disciple_debut UNIQUE (id_famille_disciple, debut),
                CONSTRAINT uq_reunion_famille_disciple_id_famille UNIQUE (id_reunion, id_famille_disciple)
            );

            ALTER TABLE composition_famille_disciple
                ADD CONSTRAINT uq_composition_famille_disciple_id_famille
                UNIQUE (id_composition, id_famille_disciple);

            CREATE INDEX idx_reunion_famille_disciple_statut_debut
                ON reunion_famille_disciple (id_famille_disciple, statut, debut DESC);

            CREATE TABLE presence_famille_disciple (
                id_presence UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                id_famille_disciple UUID NOT NULL REFERENCES famille_disciple(id_famille_disciple) ON DELETE CASCADE,
                id_reunion UUID NOT NULL,
                id_composition UUID NOT NULL,
                present BOOLEAN NOT NULL DEFAULT FALSE,
                commentaire TEXT,
                enregistre_par BIGINT REFERENCES users(id) ON DELETE SET NULL,
                date_creation TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                CONSTRAINT uq_presence_famille_disciple_composition UNIQUE (id_reunion, id_composition),
                CONSTRAINT fk_presence_famille_disciple_reunion
                    FOREIGN KEY (id_reunion, id_famille_disciple)
                    REFERENCES reunion_famille_disciple (id_reunion, id_famille_disciple)
                    ON DELETE CASCADE,
                CONSTRAINT fk_presence_famille_disciple_composition
                    FOREIGN KEY (id_composition, id_famille_disciple)
                    REFERENCES composition_famille_disciple (id_composition, id_famille_disciple)
                    ON DELETE RESTRICT
            );

            CREATE INDEX idx_presence_famille_disciple_composition
                ON presence_famille_disciple (id_composition);

            CREATE TABLE tache_reunion_famille_disciple (
                id_tache UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                id_reunion UUID NOT NULL REFERENCES reunion_famille_disciple(id_reunion) ON DELETE CASCADE,
                libelle VARCHAR(180) NOT NULL,
                description TEXT,
                ordre INTEGER NOT NULL,
                terminee BOOLEAN NOT NULL DEFAULT FALSE,
                terminee_par BIGINT REFERENCES users(id) ON DELETE SET NULL,
                terminee_le TIMESTAMPTZ,
                cree_par BIGINT REFERENCES users(id) ON DELETE SET NULL,
                date_creation TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                date_modification TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                CONSTRAINT uq_tache_reunion_famille_disciple_ordre UNIQUE (id_reunion, ordre),
                CONSTRAINT chk_tache_reunion_famille_disciple_completion CHECK (
                    (terminee = TRUE AND terminee_le IS NOT NULL)
                    OR (terminee = FALSE AND terminee_par IS NULL AND terminee_le IS NULL)
                )
            );

            CREATE TABLE rapport_famille_disciple (
                id_rapport UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                id_reunion UUID NOT NULL REFERENCES reunion_famille_disciple(id_reunion) ON DELETE CASCADE,
                type_rapport VARCHAR(40) NOT NULL,
                titre VARCHAR(180) NOT NULL,
                contenu JSONB NOT NULL DEFAULT '{}'::jsonb,
                auteur_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
                date_rapport TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                date_creation TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                date_modification TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE INDEX idx_rapport_famille_disciple_reunion_date
                ON rapport_famille_disciple (id_reunion, date_rapport DESC);
            CREATE INDEX idx_rapport_famille_disciple_contenu
                ON rapport_famille_disciple USING GIN (contenu);
        SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
            DROP TABLE IF EXISTS rapport_famille_disciple;
            DROP TABLE IF EXISTS tache_reunion_famille_disciple;
            DROP TABLE IF EXISTS presence_famille_disciple;
            DROP TABLE IF EXISTS reunion_famille_disciple;
            ALTER TABLE composition_famille_disciple
                DROP CONSTRAINT IF EXISTS uq_composition_famille_disciple_id_famille;
        SQL);
    }
};
