<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE audit_log ALTER COLUMN id_entite TYPE VARCHAR(64) USING id_entite::text');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE audit_log ALTER COLUMN id_entite TYPE UUID USING id_entite::uuid');
    }
};
