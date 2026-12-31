<?php

use App\Http\Controllers\Api\V1\Acces\AccesPageController;
use App\Http\Controllers\Api\V1\Acces\AffectationRoleController;
use App\Http\Controllers\Api\V1\Acces\AttribuerPermissionController;
use App\Http\Controllers\Api\V1\Acces\PermissionController;
use App\Http\Controllers\Api\V1\Acces\RoleController;
use App\Http\Controllers\Api\V1\Acces\VerifierDroitController;
use App\Http\Controllers\Api\V1\Audit\AuditLogController;
use App\Http\Controllers\Api\V1\Auth\MfaController;
use App\Http\Controllers\Api\V1\Auth\SessionController;
use App\Http\Controllers\Api\V1\Famille\AffectationFamilleController;
use App\Http\Controllers\Api\V1\Famille\AffectationFamilleDiscipleController;
use App\Http\Controllers\Api\V1\Famille\ChecklistPreparationCulteController;
use App\Http\Controllers\Api\V1\Famille\FamilleDiscipleController;
use App\Http\Controllers\Api\V1\Famille\FamilleImpactController;
use App\Http\Controllers\Api\V1\Famille\PresenceFamilleController;
use App\Http\Controllers\Api\V1\Famille\PresenceFamilleDiscipleController;
use App\Http\Controllers\Api\V1\Famille\ProgrammationFamilleDiscipleController;
use App\Http\Controllers\Api\V1\Famille\RegroupementController;
use App\Http\Controllers\Api\V1\Identite\CompteController;
use App\Http\Controllers\Api\V1\Identite\MembreController;
use App\Http\Controllers\Api\V1\Identite\NotePastoraleController;
use App\Http\Controllers\Api\V1\Identite\PersonneController;
use App\Http\Controllers\Api\V1\Identite\PersonnePhotoController;
use App\Http\Controllers\Api\V1\Organisation\AffectationDepartementController;
use App\Http\Controllers\Api\V1\Organisation\DepartementController;
use App\Http\Controllers\Api\V1\Organisation\SiteController;
use App\Http\Controllers\Api\V1\Pilotage\AccueilIndicateursController;
use App\Http\Controllers\Api\V1\Pilotage\NotificationEtatController;
use App\Http\Controllers\Api\V1\Pilotage\PilotageController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::post('/auth/login', [SessionController::class, 'login'])
        ->middleware('throttle:connexion');

    Route::get('/personnes/{personneId}/photo', [PersonnePhotoController::class, 'show'])
        ->middleware('signed')
        ->name('personnes.photo');

    Route::middleware(['auth:sanctum', 'compte.actif'])->group(function () {
        Route::post('/auth/logout', [SessionController::class, 'logout']);
        Route::get('/auth/me', [SessionController::class, 'me']);
        Route::post('/auth/mfa/preparer', [MfaController::class, 'preparer'])
            ->middleware('throttle:mfa');
        Route::post('/auth/mfa/confirmer', [MfaController::class, 'confirmer'])
            ->middleware('throttle:mfa');

        Route::get('/personnes', [PersonneController::class, 'index'])->middleware(['permission:membres.read', 'page:personnes,unite']);
        Route::get('/personnes/{personneId}', [PersonneController::class, 'show'])->middleware(['permission:membres.read', 'page:personnes,unite']);
        Route::patch('/personnes/{personneId}', [PersonneController::class, 'update'])->middleware(['permission:membres.update', 'page:personnes']);
        Route::get('/personnes/{personneId}/departements', [AffectationDepartementController::class, 'index'])->middleware('permission:departements.read,membres.read,familles.read,comptes.read,roles.read,roles.manage,audit.read,systeme.manage');
        Route::get('/personnes/{personneId}/acces-pages', [AccesPageController::class, 'index']);
        Route::put('/personnes/{personneId}/acces-pages/{typeUnite}/{uniteId}', [AccesPageController::class, 'update'])->middleware('permission:roles.manage');
        Route::delete('/personnes/{personneId}/acces-pages/{typeUnite}/{uniteId}', [AccesPageController::class, 'destroy'])->middleware('permission:roles.manage');
        Route::post('/personnes', [PersonneController::class, 'store'])->middleware(['permission:membres.create', 'page:personnes']);
        Route::post('/identite/personnes', [PersonneController::class, 'store'])->middleware(['permission:membres.create', 'page:personnes']);
        Route::post('/personnes/{personneId}/photo', [PersonnePhotoController::class, 'store'])->middleware(['permission:membres.update', 'page:personnes']);
        Route::get('/personnes/{personneId}/notes-pastorales', [NotePastoraleController::class, 'index'])->middleware('permission:pastorale.notes');
        Route::post('/personnes/{personneId}/notes-pastorales', [NotePastoraleController::class, 'store'])->middleware('permission:pastorale.notes');
        Route::delete('/personnes/{personneId}/notes-pastorales/{noteId}', [NotePastoraleController::class, 'destroy'])->middleware('permission:pastorale.notes');
        Route::delete('/personnes/{personne}', [PersonneController::class, 'destroy'])->middleware(['permission:membres.delete', 'page:personnes']);
        Route::post('/personnes/{personne}/departements', [AffectationDepartementController::class, 'store'])->middleware('permission:departements.update');
        Route::delete('/personnes/{personneId}/departements/{departementId}', [AffectationDepartementController::class, 'destroy'])->middleware('permission:departements.update');

        Route::get('/comptes', [CompteController::class, 'index'])->middleware(['permission:comptes.read', 'page:comptes']);
        Route::get('/comptes/{compteId}', [CompteController::class, 'show'])->middleware(['permission:comptes.read', 'page:comptes']);
        Route::patch('/comptes/{compteId}', [CompteController::class, 'update'])->middleware(['permission:comptes.update', 'page:comptes']);
        Route::delete('/comptes/{compteId}', [CompteController::class, 'destroy'])->middleware(['permission:comptes.delete', 'page:comptes']);
        Route::post('/comptes', [CompteController::class, 'store'])->middleware(['permission:comptes.create', 'page:comptes']);
        Route::post('/identite/comptes', [CompteController::class, 'store'])->middleware(['permission:comptes.create', 'page:comptes']);
        Route::get('/comptes/{compteId}/roles', [AffectationRoleController::class, 'index'])->middleware(['permission:comptes.read', 'page:comptes']);
        Route::post('/comptes/{user}/roles', [AffectationRoleController::class, 'store'])->middleware(['permission:roles.manage', 'page:comptes,roles']);
        Route::post('/acces/comptes/{user}/roles', [AffectationRoleController::class, 'store'])->middleware(['permission:roles.manage', 'page:comptes,roles']);
        Route::delete('/comptes/{compteId}/roles/{roleId}', [AffectationRoleController::class, 'destroy'])->middleware(['permission:roles.manage', 'page:comptes,roles']);
        Route::get('/comptes/{user}/permissions/{permissionCode}', [VerifierDroitController::class, 'show'])->middleware(['permission:comptes.read', 'page:comptes']);
        Route::get('/acces/comptes/{user}/permissions/{permissionCode}', [VerifierDroitController::class, 'show'])->middleware(['permission:comptes.read', 'page:comptes']);

        Route::get('/roles', [RoleController::class, 'index'])->middleware(['permission:roles.read', 'page:roles']);
        Route::get('/roles/{roleId}', [RoleController::class, 'show'])->middleware(['permission:roles.read', 'page:roles']);
        Route::patch('/roles/{roleId}', [RoleController::class, 'update'])->middleware(['permission:roles.manage', 'page:roles']);
        Route::delete('/roles/{roleId}', [RoleController::class, 'destroy'])->middleware(['permission:roles.manage', 'page:roles']);
        Route::post('/roles', [RoleController::class, 'store'])->middleware(['permission:roles.manage', 'page:roles']);
        Route::get('/roles/{roleId}/permissions', [AttribuerPermissionController::class, 'index'])->middleware(['permission:roles.read', 'page:roles']);
        Route::post('/roles/{role}/permissions', [AttribuerPermissionController::class, 'store'])->middleware(['permission:roles.manage', 'page:roles']);
        Route::delete('/roles/{roleId}/permissions/{permissionId}', [AttribuerPermissionController::class, 'destroy'])->middleware(['permission:roles.manage', 'page:roles']);

        Route::get('/permissions', [PermissionController::class, 'index'])->middleware(['permission:roles.read', 'page:permissions']);
        Route::get('/permissions/{permissionId}', [PermissionController::class, 'show'])->middleware(['permission:roles.read', 'page:permissions']);
        Route::get('/permissions/{permissionId}/roles', [PermissionController::class, 'roles'])->middleware(['permission:roles.read', 'page:permissions']);
        Route::get('/permissions/{permissionId}/comptes', [PermissionController::class, 'comptes'])->middleware(['permission:roles.read', 'page:permissions']);
        Route::post('/permissions', [PermissionController::class, 'store'])->middleware(['permission:roles.manage', 'page:permissions']);
        Route::patch('/permissions/{permissionId}', [PermissionController::class, 'update'])->middleware(['permission:roles.manage', 'page:permissions']);
        Route::delete('/permissions/{permissionId}', [PermissionController::class, 'destroy'])->middleware(['permission:roles.manage', 'page:permissions']);

        Route::get('/sites', [SiteController::class, 'index'])->middleware(['permission:sites.read', 'page:sites,departements']);
        Route::get('/sites/{siteId}', [SiteController::class, 'show'])->middleware(['permission:sites.read', 'page:sites,departements']);
        Route::patch('/sites/{siteId}', [SiteController::class, 'update'])->middleware(['permission:sites.update', 'page:sites']);
        Route::delete('/sites/{siteId}', [SiteController::class, 'destroy'])->middleware(['permission:sites.delete', 'page:sites']);
        Route::post('/sites', [SiteController::class, 'store'])->middleware(['permission:sites.create', 'page:sites']);

        Route::get('/departements', [DepartementController::class, 'index'])->middleware(['permission:departements.read,membres.read,familles.read,disciples.read,comptes.read,roles.read,roles.manage,audit.read,systeme.manage', 'page:departements,departements-suivi,departements-rapports']);
        Route::get('/departements/{departementId}', [DepartementController::class, 'show']);
        Route::get('/departements/{departementId}/personnes', [DepartementController::class, 'personnes'])->middleware('permission:departements.read,membres.read,equipes.read,equipes.manage,departements.update,familles.read,comptes.read,roles.read,roles.manage,audit.read,systeme.manage');
        Route::get('/departements/{departementId}/personnes-a-completer', [DepartementController::class, 'personnesACompleter'])->middleware('permission:departements.read,membres.read,equipes.read,equipes.manage,departements.update,familles.read,comptes.read,roles.read,roles.manage,audit.read,systeme.manage');
        Route::patch('/departements/{departementId}', [DepartementController::class, 'update'])->middleware(['permission:departements.update', 'page:departements']);
        Route::delete('/departements/{departementId}', [DepartementController::class, 'destroy'])->middleware('permission:departements.delete');
        Route::post('/departements', [DepartementController::class, 'store'])->middleware(['permission:departements.create', 'page:departements']);

        Route::get('/audit-logs', [AuditLogController::class, 'index'])->middleware(['permission:audit.read', 'page:audit']);
        Route::get('/audit-logs/{auditId}', [AuditLogController::class, 'show'])->middleware(['permission:audit.read', 'page:audit']);
        Route::get('/audit/logs', [AuditLogController::class, 'index'])->middleware(['permission:audit.read', 'page:audit']);

        Route::get('/familles-impact', [FamilleImpactController::class, 'index'])->middleware(['permission:familles.read', 'page:familles,familles-suivi,familles-rapports']);
        Route::post('/familles-impact', [FamilleImpactController::class, 'store'])->middleware(['permission:familles.create', 'page:familles']);
        Route::get('/familles-impact/{familleId}', [FamilleImpactController::class, 'show'])->middleware('permission:familles.read');
        Route::get('/familles-impact/{familleId}/personnes', [FamilleImpactController::class, 'personnes'])->middleware('permission:equipes.read,equipes.manage,familles.read,familles.create,familles.update,familles.delete,membres.read,comptes.read,roles.read,roles.manage,audit.read,systeme.manage');
        Route::patch('/familles-impact/{familleId}', [FamilleImpactController::class, 'update'])->middleware(['permission:familles.update', 'page:familles']);
        Route::delete('/familles-impact/{familleId}', [FamilleImpactController::class, 'destroy'])->middleware(['permission:familles.delete', 'page:familles']);
        Route::get('/personnes/{personneId}/familles-impact', [AffectationFamilleController::class, 'index'])->middleware('permission:departements.read,membres.read,familles.read,comptes.read,roles.read,roles.manage,audit.read,systeme.manage');
        Route::post('/personnes/{personneId}/familles-impact', [AffectationFamilleController::class, 'store'])->middleware('permission:familles.update');
        Route::delete('/personnes/{personneId}/familles-impact/{familleId}', [AffectationFamilleController::class, 'destroy'])->middleware('permission:familles.update');
        Route::get('/personnes/{personneId}/familles-disciples', [AffectationFamilleDiscipleController::class, 'index'])->middleware('permission:disciples.read');
        Route::post('/personnes/{personneId}/familles-disciples', [AffectationFamilleDiscipleController::class, 'store'])->middleware('permission:disciples.update');
        Route::delete('/personnes/{personneId}/familles-disciples/{familleDiscipleId}', [AffectationFamilleDiscipleController::class, 'destroy'])->middleware('permission:disciples.update');

        Route::get('/pilotage', [PilotageController::class, 'show']);
        Route::put('/pilotage', [PilotageController::class, 'update']);
        Route::get('/notifications/etat', [NotificationEtatController::class, 'show'])->middleware('page:notifications');
        Route::put('/notifications/etat', [NotificationEtatController::class, 'update'])->middleware('page:notifications');
        Route::get('/accueil/indicateurs', [AccueilIndicateursController::class, 'show']);

        Route::get('/membres', [MembreController::class, 'index'])->middleware(['permission:membres.read', 'page:personnes']);
        Route::get('/membres/{membreId}', [MembreController::class, 'show'])->middleware(['permission:membres.read', 'page:personnes']);
        Route::put('/membres/{membreId}', [MembreController::class, 'update'])->middleware(['permission:membres.update', 'page:personnes']);
        Route::delete('/membres/{membreId}', [MembreController::class, 'destroy'])->middleware(['permission:membres.delete', 'page:personnes']);
        Route::post('/membres/{membreId}/merge', [MembreController::class, 'merge'])->middleware(['permission:membres.update', 'page:personnes']);
        Route::get('/personnes/{personneId}/membre', [MembreController::class, 'showPourPersonne'])->middleware(['permission:membres.read', 'page:personnes']);
        Route::post('/personnes/{personneId}/membre', [MembreController::class, 'store'])->middleware(['permission:membres.create', 'page:personnes']);
        Route::patch('/membres/{membreId}', [MembreController::class, 'updateStatut'])->middleware(['permission:membres.update', 'page:personnes']);
        Route::get('/membres/{membreId}/historique', [MembreController::class, 'historique'])->middleware(['permission:membres.read', 'page:personnes']);

        Route::get('/personnes/{personneId}/regroupement', [RegroupementController::class, 'showPourPersonne'])->middleware(['permission:membres.read', 'page:personnes']);
        Route::get('/regroupements', [RegroupementController::class, 'index'])->middleware(['permission:membres.read', 'page:personnes']);
        Route::get('/regroupements/{regroupementId}', [RegroupementController::class, 'show'])->middleware(['permission:membres.read', 'page:personnes']);
        Route::post('/regroupements', [RegroupementController::class, 'store'])->middleware(['permission:membres.update', 'page:personnes']);
        Route::post('/regroupements/{regroupementId}/relations', [RegroupementController::class, 'storeRelation'])->middleware(['permission:membres.update', 'page:personnes']);
        Route::delete('/regroupements/{regroupementId}/relations/{relationId}', [RegroupementController::class, 'destroyRelation'])->middleware(['permission:membres.update', 'page:personnes']);

        Route::post('/familles-impact/{familleId}/suivi', [PresenceFamilleController::class, 'synchroniser'])->middleware('permission:familles.update');
        Route::get('/familles-impact/{familleId}/presences', [PresenceFamilleController::class, 'index'])->middleware('permission:familles.read');
        Route::put('/familles-impact/{familleId}/presences', [PresenceFamilleController::class, 'store'])->middleware('permission:familles.update');

        Route::middleware('page:familles-disciples')->group(function () {
            Route::get('/familles-disciples', [FamilleDiscipleController::class, 'index'])->middleware('permission:disciples.read,disciples.accueillir');
            Route::post('/familles-disciples', [FamilleDiscipleController::class, 'store'])->middleware('permission:disciples.create');
            Route::get('/familles-disciples/programmations', [ProgrammationFamilleDiscipleController::class, 'index'])->middleware('permission:disciples.read');
            Route::put('/familles-disciples/programmations/{semaineDebut}', [ProgrammationFamilleDiscipleController::class, 'update'])->middleware('permission:disciples.update');
            Route::get('/familles-disciples/{familleDiscipleId}/checklist-culte', [ChecklistPreparationCulteController::class, 'show'])->middleware('permission:disciples.read');
            Route::put('/familles-disciples/{familleDiscipleId}/checklist-culte', [ChecklistPreparationCulteController::class, 'update'])->middleware('permission:disciples.update');
            Route::get('/familles-disciples/{familleDiscipleId}/presences', [PresenceFamilleDiscipleController::class, 'show'])->middleware('permission:disciples.read');
            Route::put('/familles-disciples/{familleDiscipleId}/presences', [PresenceFamilleDiscipleController::class, 'update'])->middleware('permission:disciples.update');
            Route::get('/familles-disciples/{familleDiscipleId}/rapports', [PresenceFamilleDiscipleController::class, 'rapports'])->middleware('permission:disciples.read');
            Route::get('/familles-disciples/{familleDiscipleId}/rapports/{reunionId}', [PresenceFamilleDiscipleController::class, 'rapport'])->middleware('permission:disciples.read');
            Route::get('/familles-disciples/{familleDiscipleId}/candidats', [FamilleDiscipleController::class, 'candidats'])->middleware('permission:disciples.update,disciples.accueillir,disciples.rattacher');
            Route::get('/familles-disciples/{familleDiscipleId}', [FamilleDiscipleController::class, 'show'])->middleware('permission:disciples.read');
            Route::patch('/familles-disciples/{familleDiscipleId}', [FamilleDiscipleController::class, 'update'])->middleware('permission:disciples.update');
            Route::delete('/familles-disciples/{familleDiscipleId}', [FamilleDiscipleController::class, 'destroy'])->middleware('permission:disciples.update');
            Route::post('/familles-disciples/{familleDiscipleId}/membres', [FamilleDiscipleController::class, 'storeMembre'])->middleware('permission:disciples.update,disciples.accueillir,disciples.rattacher');
            Route::patch('/familles-disciples/{familleDiscipleId}/membres/{compositionId}', [FamilleDiscipleController::class, 'updateMembre'])->middleware('permission:disciples.update');
            Route::delete('/familles-disciples/{familleDiscipleId}/membres/{compositionId}', [FamilleDiscipleController::class, 'destroyMembre'])->middleware('permission:disciples.update');
        });
        Route::get('/personnes/{personneId}/famille-disciple', [FamilleDiscipleController::class, 'showPourPersonne'])->middleware('permission:disciples.read');
        Route::get('/personnes/{personneId}/famille-disciple-responsable', [FamilleDiscipleController::class, 'showPourResponsable'])->middleware('permission:disciples.read');
    });
});
