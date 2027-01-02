<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('audit:clear', function () {
    $total = DB::table('audit_log')->count();

    if ($total === 0) {
        $this->info('La table audit_log est déjà vide.');

        return;
    }

    $this->warn("La table audit_log contient {$total} entrée(s).");

    if (! $this->confirm('Voulez-vous vraiment supprimer toutes les entrées d\'audit ?', false)) {
        $this->info('Opération annulée.');

        return;
    }

    DB::table('audit_log')->truncate();

    $this->info('Table audit_log vidée avec succès.');
})->purpose('Vider la table audit_log (toutes les entrées d\'audit)');
