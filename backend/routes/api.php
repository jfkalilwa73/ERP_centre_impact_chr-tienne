<?php

use App\Http\Controllers\Api\V1\Acces\AccesPageController;
use App\Http\Controllers\Api\V1\Acces\AffectationRoleController;
use App\Http\Controllers\Api\V1\Acces\AttribuerPermissionController;
use App\Http\Controllers\Api\V1\Acces\PermissionController;
use App\Http\Controllers\Api\V1\Acces\RoleController;
use App\Http\Controllers\Api\V1\Acces\VerifierDroitController;
use App\Http\Controllers\Api\V1\Audit\AuditLogController;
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
        ->middleware('throttle:10,1');

    Route::get('/personnes/{personneId}/photo', [PersonnePhotoController::class, 'show'])
        ->middleware('signed')
        ->name('personnes.photo');

    Route::middleware(['auth:sanctum', 'compte.actif'])->group(function () {
        Route::post('/auth/logout', [SessionController::class, 'logout']);
        Route::get('/auth/me', [SessionController::class, 'me']);

        Route::get('/personnes', [PersonneController::class, 'index'])->middleware('permission:membres.read');
        Route::get('/personnes/{personneId}', [PersonneController::class, 'show'])->middleware('permission:membres.read');
        Route::patch('/personnes/{personneId}', [PersonneController::class, 'update'])->middleware('permission:membres.update');
        Route::get('/personnes/{personneId}/departements', [AffectationDepartementController::class, 'index'])->middleware('permission:departements.read,membres.read,familles.read,comptes.read,roles.read,roles.manage,audit.read,systeme.manage');
        Route::get('/personnes/{personneId}/acces-pages', [AccesPageController::class, 'index']);
        Route::put('/personnes/{personneId}/acces-pages/{typeUnite}/{uniteId}', [AccesPageController::class, 'update'])->middleware('permission:roles.manage');
        Route::delete('/personnes/{personneId}/acces-pages/{typeUnite}/{uniteId}', [AccesPageController::class, 'destroy'])->middleware('permission:roles.manage');
        Route::post('/personnes', [PersonneController::class, 'store'])->middleware('permission:membres.create');
        Route::post('/identite/personnes', [PersonneController::class, 'store'])->middleware('permission:membres.create');
        Route::post('/personnes/{personneId}/photo', [PersonnePhotoController::class, 'store'])->middleware('permission:membres.update');
        Route::get('/personnes/{personneId}/notes-pastorales', [NotePastoraleController::class, 'index'])->middleware('permission:pastorale.notes');
        Route::post('/personnes/{personneId}/notes-pastorales', [NotePastoraleController::class, 'store'])->middleware('permission:pastorale.notes');
        Route::delete('/personnes/{personneId}/notes-pastorales/{noteId}', [NotePastoraleController::class, 'destroy'])->middleware('permission:pastorale.notes');
        Route::delete('/personnes/{personne}', [PersonneController::class, 'destroy'])->middleware('permission:membres.delete');
        Route::post('/personnes/{personne}/departements', [AffectationDepartementController::class, 'store'])->middleware('permission:departements.update');
        Route::delete('/personnes/{personneId}/departements/{departementId}', [AffectationDepartementController::class, 'destroy'])->middleware('permission:departements.update');

        Route::get('/comptes', [CompteController::class, 'index'])->middleware('permission:comptes.read');
        Route::get('/comptes/{compteId}', [CompteController::class, 'show'])->middleware('permission:comptes.read');
        Route::patch('/comptes/{compteId}', [CompteController::class, 'update'])->middleware('permission:comptes.update');
        Route::delete('/comptes/{compteId}', [CompteController::class, 'destroy'])->middleware('permission:comptes.delete');
        Route::post('/comptes', [CompteController::class, 'store'])->middleware('permission:comptes.create');
        Route::post('/identite/comptes', [CompteController::class, 'store'])->middleware('permission:comptes.create');
        Route::get('/comptes/{compteId}/roles', [AffectationRoleController::class, 'index'])->middleware('permission:comptes.read');
        Route::post('/comptes/{user}/roles', [AffectationRoleController::class, 'store'])->middleware('permission:roles.manage');
        Route::post('/acces/comptes/{user}/roles', [AffectationRoleController::class, 'store'])->middleware('permission:roles.manage');
        Route::delete('/comptes/{compteId}/roles/{roleId}', [AffectationRoleController::class, 'destroy'])->middleware('permission:roles.manage');
        Route::get('/comptes/{user}/permissions/{permissionCode}', [VerifierDroitController::class, 'show'])->middleware('permission:comptes.read');
        Route::get('/acces/comptes/{user}/permissions/{permissionCode}', [VerifierDroitController::class, 'show'])->middleware('permission:comptes.read');

        Route::get('/roles', [RoleController::class, 'index'])->middleware('permission:roles.read');
        Route::get('/roles/{roleId}', [RoleController::class, 'show'])->middleware('permission:roles.read');
        Route::patch('/roles/{roleId}', [RoleController::class, 'update'])->middleware('permission:roles.manage');
        Route::delete('/roles/{roleId}', [RoleController::class, 'destroy'])->middleware('permission:roles.manage');
        Route::post('/roles', [RoleController::class, 'store'])->middleware('permission:roles.manage');
        Route::get('/roles/{roleId}/permissions', [AttribuerPermissionController::class, 'index'])->middleware('permission:roles.read');
        Route::post('/roles/{role}/permissions', [AttribuerPermissionController::class, 'store'])->middleware('permission:roles.manage');
        Route::delete('/roles/{roleId}/permissions/{permissionId}', [AttribuerPermissionController::class, 'destroy'])->middleware('permission:roles.manage');

        Route::get('/permissions', [PermissionController::class, 'index'])->middleware('permission:roles.read');
        Route::get('/permissions/{permissionId}', [PermissionController::class, 'show'])->middleware('permission:roles.read');
        Route::get('/permissions/{permissionId}/roles', [PermissionController::class, 'roles'])->middleware('permission:roles.read');
        Route::get('/permissions/{permissionId}/comptes', [PermissionController::class, 'comptes'])->middleware('permission:roles.read');
        Route::post('/permissions', [PermissionController::class, 'store'])->middleware('permission:roles.manage');
        Route::patch('/permissions/{permissionId}', [PermissionController::class, 'update'])->middleware('permission:roles.manage');
        Route::delete('/permissions/{permissionId}', [PermissionController::class, 'destroy'])->middleware('permission:roles.manage');

        Route::get('/sites', [SiteController::class, 'index'])->middleware('permission:sites.read');
        Route::get('/sites/{siteId}', [SiteController::class, 'show'])->middleware('permission:sites.read');
        Route::patch('/sites/{siteId}', [SiteController::class, 'update'])->middleware('permission:sites.update');
        Route::delete('/sites/{siteId}', [SiteController::class, 'destroy'])->middleware('permission:sites.delete');
        Route::post('/sites', [SiteController::class, 'store'])->middleware('permission:sites.create');

        Route::get('/departements', [DepartementController::class, 'index']);
        Route::get('/departements/{departementId}', [DepartementController::class, 'show']);
        Route::patch('/departements/{departementId}', [DepartementController::class, 'update'])->middleware('permission:departements.update');
        Route::delete('/departements/{departementId}', [DepartementController::class, 'destroy'])->middleware('permission:departements.delete');
        Route::post('/departements', [DepartementController::class, 'store'])->middleware('permission:departements.create');

        Route::get('/audit-logs', [AuditLogController::class, 'index'])->middleware('permission:audit.read');
        Route::get('/audit-logs/{auditId}', [AuditLogController::class, 'show'])->middleware('permission:audit.read');
        Route::get('/audit/logs', [AuditLogController::class, 'index'])->middleware('permission:audit.read');

        Route::get('/familles-impact', [FamilleImpactController::class, 'index'])->middleware('permission:familles.read');
        Route::post('/familles-impact', [FamilleImpactController::class, 'store'])->middleware('permission:familles.create');
        Route::get('/familles-impact/{familleId}', [FamilleImpactController::class, 'show'])->middleware('permission:familles.read');
        Route::patch('/familles-impact/{familleId}', [FamilleImpactController::class, 'update'])->middleware('permission:familles.update');
        Route::delete('/familles-impact/{familleId}', [FamilleImpactController::class, 'destroy'])->middleware('permission:familles.delete');
        Route::get('/personnes/{personneId}/familles-impact', [AffectationFamilleController::class, 'index'])->middleware('permission:familles.read');
        Route::post('/personnes/{personneId}/familles-impact', [AffectationFamilleController::class, 'store'])->middleware('permission:familles.update');
        Route::delete('/personnes/{personneId}/familles-impact/{familleId}', [AffectationFamilleController::class, 'destroy'])->middleware('permission:familles.update');
        Route::get('/personnes/{personneId}/familles-disciples', [AffectationFamilleDiscipleController::class, 'index'])->middleware('permission:disciples.read');
        Route::post('/personnes/{personneId}/familles-disciples', [AffectationFamilleDiscipleController::class, 'store'])->middleware('permission:disciples.update');
        Route::delete('/personnes/{personneId}/familles-disciples/{familleDiscipleId}', [AffectationFamilleDiscipleController::class, 'destroy'])->middleware('permission:disciples.update');

        Route::get('/pilotage', [PilotageController::class, 'show']);
        Route::put('/pilotage', [PilotageController::class, 'update']);
        Route::get('/notifications/etat', [NotificationEtatController::class, 'show']);
        Route::put('/notifications/etat', [NotificationEtatController::class, 'update']);
        Route::get('/accueil/indicateurs', [AccueilIndicateursController::class, 'show']);

        Route::get('/membres', [MembreController::class, 'index'])->middleware('permission:membres.read');
        Route::get('/membres/{membreId}', [MembreController::class, 'show'])->middleware('permission:membres.read');
        Route::put('/membres/{membreId}', [MembreController::class, 'update'])->middleware('permission:membres.update');
        Route::delete('/membres/{membreId}', [MembreController::class, 'destroy'])->middleware('permission:membres.delete');
        Route::post('/membres/{membreId}/merge', [MembreController::class, 'merge'])->middleware('permission:membres.update');
        Route::get('/personnes/{personneId}/membre', [MembreController::class, 'showPourPersonne'])->middleware('permission:membres.read');
        Route::post('/personnes/{personneId}/membre', [MembreController::class, 'store'])->middleware('permission:membres.create');
        Route::patch('/membres/{membreId}', [MembreController::class, 'updateStatut'])->middleware('permission:membres.update');
        Route::get('/membres/{membreId}/historique', [MembreController::class, 'historique'])->middleware('permission:membres.read');

        Route::get('/personnes/{personneId}/regroupement', [RegroupementController::class, 'showPourPersonne'])->middleware('permission:membres.read');
        Route::get('/regroupements', [RegroupementController::class, 'index'])->middleware('permission:membres.read');
        Route::get('/regroupements/{regroupementId}', [RegroupementController::class, 'show'])->middleware('permission:membres.read');
        Route::post('/regroupements', [RegroupementController::class, 'store'])->middleware('permission:membres.update');
        Route::post('/regroupements/{regroupementId}/relations', [RegroupementController::class, 'storeRelation'])->middleware('permission:membres.update');
        Route::delete('/regroupements/{regroupementId}/relations/{relationId}', [RegroupementController::class, 'destroyRelation'])->middleware('permission:membres.update');

        Route::post('/familles-impact/{familleId}/suivi', [PresenceFamilleController::class, 'synchroniser'])->middleware('permission:familles.update');
        Route::get('/familles-impact/{familleId}/presences', [PresenceFamilleController::class, 'index'])->middleware('permission:familles.read');
        Route::put('/familles-impact/{familleId}/presences', [PresenceFamilleController::class, 'store'])->middleware('permission:familles.update');

        Route::get('/familles-disciples', [FamilleDiscipleController::class, 'index'])->middleware('permission:disciples.read');
        Route::post('/familles-disciples', [FamilleDiscipleController::class, 'store'])->middleware('permission:disciples.create');
        Route::get('/familles-disciples/programmations', [ProgrammationFamilleDiscipleController::class, 'index']);
        Route::put('/familles-disciples/programmations/{semaineDebut}', [ProgrammationFamilleDiscipleController::class, 'update']);
        Route::get('/familles-disciples/{familleDiscipleId}/checklist-culte', [ChecklistPreparationCulteController::class, 'show']);
        Route::put('/familles-disciples/{familleDiscipleId}/checklist-culte', [ChecklistPreparationCulteController::class, 'update']);
        Route::get('/familles-disciples/{familleDiscipleId}/presences', [PresenceFamilleDiscipleController::class, 'show'])->middleware('permission:disciples.read');
        Route::put('/familles-disciples/{familleDiscipleId}/presences', [PresenceFamilleDiscipleController::class, 'update'])->middleware('permission:disciples.update');
        Route::get('/familles-disciples/{familleDiscipleId}/rapports', [PresenceFamilleDiscipleController::class, 'rapports'])->middleware('permission:disciples.read');
        Route::get('/familles-disciples/{familleDiscipleId}/rapports/{reunionId}', [PresenceFamilleDiscipleController::class, 'rapport'])->middleware('permission:disciples.read');
        Route::get('/familles-disciples/{familleDiscipleId}/candidats', [FamilleDiscipleController::class, 'candidats'])->middleware('permission:disciples.update');
        Route::get('/familles-disciples/{familleDiscipleId}', [FamilleDiscipleController::class, 'show'])->middleware('permission:disciples.read');
        Route::patch('/familles-disciples/{familleDiscipleId}', [FamilleDiscipleController::class, 'update'])->middleware('permission:disciples.update');
        Route::post('/familles-disciples/{familleDiscipleId}/membres', [FamilleDiscipleController::class, 'storeMembre'])->middleware('permission:disciples.update');
        Route::patch('/familles-disciples/{familleDiscipleId}/membres/{compositionId}', [FamilleDiscipleController::class, 'updateMembre'])->middleware('permission:disciples.update');
        Route::delete('/familles-disciples/{familleDiscipleId}/membres/{compositionId}', [FamilleDiscipleController::class, 'destroyMembre'])->middleware('permission:disciples.update');
        Route::get('/personnes/{personneId}/famille-disciple', [FamilleDiscipleController::class, 'showPourPersonne'])->middleware('permission:disciples.read');
        Route::get('/personnes/{personneId}/famille-disciple-responsable', [FamilleDiscipleController::class, 'showPourResponsable'])->middleware('permission:disciples.read');
    });
});
