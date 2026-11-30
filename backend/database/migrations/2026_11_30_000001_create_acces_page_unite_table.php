<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
            CREATE TABLE IF NOT EXISTS acces_page_unite (
                id_regle UUID PRIMARY KEY,
                type_unite VARCHAR(20) NOT NULL CHECK (type_unite IN ('departement', 'famille')),
                id_unite UUID NOT NULL,
                id_personne UUID NOT NULL REFERENCES personne(id_personne) ON DELETE CASCADE,
                pages JSONB NOT NULL DEFAULT '[]'::jsonb,
                pages_application_configurees BOOLEAN NOT NULL DEFAULT FALSE,
                date_creation TIMESTAMP NOT NULL DEFAULT NOW(),
                date_modification TIMESTAMP NOT NULL DEFAULT NOW(),
                UNIQUE (type_unite, id_unite, id_personne)
            );
        SQL);
    }

    public function down(): void
    {
        DB::unprepared('DROP TABLE IF EXISTS acces_page_unite;');
    }
};
