# Rapport d'audit : ERP Église — Audit de conformité Phase 0

- **Projet**: ERP Église — Audit de conformité du « socle transverse » (Phase 0) — Backend Laravel 13 + Frontend React 19
- **Chemin**: `D:\JF\projet\ERP_eglise\code`  ←→  référentiel `D:\JF\projet\ERP_eglise\` (hors code)
- **Date d'audit**: 2026-10-18
- **Vue d'ensemble**: Audit de conformité de l'implémentation (dossier `code/`) par rapport au référentiel Phase 0 fourni hors du code : contrat `openapi-phase-0.yaml` (v1.2.0, qui « fait autorité : toute divergence est un bug »), schéma `Database.sql`, scénarios `phase0.pdf` (12 scénarios), `Phase 0 ERP Église.pdf` (données de test attendues). Résultat : 31 des 45 opérations du contrat sont implémentées (69 %), 14 manquantes, 5 routes hors contrat, et 4 divergences structurantes (authentification JWT→cookie, modèle `compte`→`users`, enveloppe d'erreur, autorisation serveur absente).
- **Méthode**: Audit de conformité outillé par le skill GitHub `repo-scan` (rapport 3 volets + HTML), alimenté par la lecture intégrale du contrat OpenAPI de référence, du `Database.sql`, des migrations, des contrôleurs, services, FormRequests, JsonResource, routes et seeders. Chaque écart est adossé à sa référence contractuelle et à sa preuve de code.

---

## 1. Arborescence des actifs

```text
ERP_eglise/
├── openapi-phase-0.yaml              # [RÉFÉRENTIEL] contrat API Phase 0 v1.2.0 — FAIT AUTORITÉ
├── Database.sql                      # [RÉFÉRENTIEL] schéma cible (compte, role, permission, token…)
├── phase0.pdf                        # [RÉFÉRENTIEL] 12 scénarios Phase 0 + tables mobilisées
├── Phase 0 ERP Église.pdf            # [RÉFÉRENTIEL] état BDD, données de test attendues (v1.0, 18/09/2026)
├── MCD.pdf                           # [RÉFÉRENTIEL] modèle conceptuel de données
├── Cahier_des_charges_*.pdf          # [RÉFÉRENTIEL] CDC 30 chapitres + version minimale développeur
├── design_pattern_backend.pdf        # [RÉFÉRENTIEL] patterns d'architecture backend attendus
├── arborescence_backend.pdf          # [RÉFÉRENTIEL] arborescence backend attendue
├── Repartition_Equipe_Sprints_*.pdf  # [RÉFÉRENTIEL] découpage équipe / sprints
│
└── code/                             # Implémentation auditée (2 « sites »)
    ├── docker-compose.yml            # PostgreSQL 16 + Redis 7 + MinIO + Mailpit + backend + frontend
    ├── backend/                      # Site 1 — API Laravel (PHP 8.3)
    │   ├── routes/api.php            # ⚠ 5 routes hors contrat + 1 route déclarée 2×
    │   ├── app/Http/Controllers/Api/V1/   # Auth, Acces, Identite, Organisation, Audit
    │   ├── app/Http/Requests/        # FormRequests — authorize() retourne TOUJOURS true
    │   ├── app/Http/Resources/       # JsonResource (contrat de sortie)
    │   ├── app/Models/               # User, Personne, RoleMetier, PermissionMetier, TokenMetier…
    │   ├── app/services/             # Acces, Audit, Auth, Identite, Organisation
    │   ├── database/migrations/      # ⚠ 9 migrations : compte→users, role→role_metier…
    │   ├── database/seeders/         # Phase0ScenarioSeeder (12 scénarios)
    │   ├── tests/Feature/            # 15 tests dont 13 couvrant les scénarios Phase 0
    │   └── vendor/                   # [3rd-party container] 14 774 fichiers, ~111 Mo
    └── frontend/                     # Site 2 — SPA React 19 / Vite / TypeScript
        ├── openapi/openapi-phase-0.yaml  # ⚠ copie du contrat en v1.3.0 (dérive : +familles-impact)
        ├── src/types/api.ts          # types générés depuis la copie v1.3.0 (pas du référentiel v1.2.0)
        ├── src/features/             # auth, personnes, comptes, roles, permissions, sites, audit…
        ├── src/lib/                  # apiClient, permissions, writeAccess (RBAC client dupliqué)
        └── src/mocks/                # MSW : réimplémente l'API en dev/test
```

---

## 2. Description par module

### 1.1 Référentiel Phase 0 & gouvernance du contrat

- **Emplacement physique**: `D:\JF\projet\ERP_eglise\openapi-phase-0.yaml` (v1.2.0) vs `code/frontend/openapi/openapi-phase-0.yaml` (v1.3.0) ; `Database.sql` ; `phase0.pdf` ; `Phase 0 ERP Église.pdf`
- **Périmètre fonctionnel attendu**: Le contrat de référence (v1.2.0) décrit 24 chemins / 45 opérations et proclame « RÈGLE D'OR : ce document fait autorité ; toute divergence entre le code et ce contrat est un bug ». La copie embarquée côté frontend est en v1.3.0 et ajoute 4 chemins `/familles-impact` absents du référentiel.
- **Modules de code cœur**:
  - `openapi-phase-0.yaml` — contrat de référence v1.2.0 (racine, hors code)
  - `openapi-phase-0.yaml` — copie frontend v1.3.0, source de génération des types TypeScript
- **Dépendances**: La copie v1.3.0 alimente `frontend/src/types/api.ts` ; le référentiel v1.2.0 n'est référencé nulle part dans le code. Les deux versions ne sont pas synchronisées.
- **Bibliothèques tierces**:
  - `openapi-typescript ^7.13` — génération des types depuis la copie frontend
  - `darkaonline/l5-swagger ^11.1` — génération OpenAPI côté backend (documentation divergente du contrat)
- **Taille de code**: 2 versions du même contrat (v1.2.0 : 50 Ko ; v1.3.0 : 60 Ko)
- **Qualité et dette technique**:
  - Architecture : Le contrat est riche, complet et serveur‑agnostique ; c'est une excellente base de vérification.
  - Dette technique : Deux versions coexistent sans règle de synchronisation ; la copie frontend a dérivé (v1.3.0, `/familles-impact`) et la documentation inline (`OA\*`) du backend décrit une 3ᵉ réalité (cookieAuth).
  - Activité : Référentiel daté du 15–18/09/2026 ; copie frontend modifiée depuis (hors Phase 0).
- **Verdict : À consolider (merge)**

### 1.2 Backend — Auth (contrat JWT vs implémentation cookie)

- **Emplacement physique**: `backend/app/Http/Controllers/Api/V1/Auth/SessionController.php`, `app/services/Auth/SessionService.php`, `app/Http/Requests/Auth/LoginRequest.php`, `app/Http/Resources/Auth/SessionResource.php`
- **Périmètre fonctionnel attendu**: Le contrat impose une authentification Bearer JWT : `POST /auth/login` (body `{email, motDePasse}`, `additionalProperties:false`) renvoie `LoginResponse` = `{accessToken, refreshToken, tokenType, accessTokenExpiresIn:3600, refreshTokenExpiresIn, utilisateur}` ; `GET /auth/me` renvoie `CurrentUser = {compte, personne, roles, permissions}` ; schéma de sécurité unique `BearerAuth (http bearer, JWT)`. L'implémentation utilise une session cookie Sanctum : body `{email, password}`, réponse `SessionResource = {id, name, email, statut, permissions}`, aucun jeton.
- **Modules de code cœur**:
  - `SessionController` — login/logout/me, session cookie, doc OpenAPI inline « cookieAuth »
  - `SessionService` — `Auth::attempt` + `session()->regenerate()`
  - `LoginRequest` — valide `email` + `password` (pas de `prepareForValidation`, donc `motDePasse` rejeté)
  - `SessionResource` — sortie plate {id,name,email,statut,permissions}
- **Dépendances**: Dépend de `User` et de Sanctum (`SANCTUM_STATEFUL_DOMAINS`) ; la table `token_metier` (types `refresh`, `access`…) existe mais n'est jamais utilisée par l'authentification.
- **Bibliothèques tierces**:
  - `laravel/sanctum ^4.3` — auth SPA par cookie (au lieu du JWT contractuel)
  - `laravel/framework ^13.17` — socle HTTP
- **Taille de code**: 4 fichiers, ~300 lignes
- **Qualité et dette technique**:
  - Architecture : La session cookie est techniquement correcte et bien séparée (contrôleur/service/resource), throttle 5/min sur le login.
  - Dette technique : Divergence majeure avec le contrat : pas de JWT, pas de refresh token, payload de login non contractuel (`motDePasse` refusé en 422, `additionalProperties:false`), `GET /auth/me` ne renvoie ni `compte` ni `personne` ni `roles`. La table `token_metier` est un vestige du contrat.
  - Activité : Récent (2026-09-17), couvert par `tests/Feature/Auth/SessionCookieTest.php`.
- **Verdict : À refondre (reshape)**

### 1.3 Backend — Personnes

- **Emplacement physique**: `backend/app/Http/Controllers/Api/V1/Identite/PersonneController.php`, `app/services/Identite/PersonneService.php`, `app/Http/Resources/Identite/PersonneResource.php`
- **Périmètre fonctionnel attendu**: Contrat : `GET /personnes` (page), `POST /personnes` (201 → objet `Personne` nu), `GET /personnes/{id}`, `PATCH /personnes/{id}`, `DELETE /personnes/{id}`, `GET|POST /personnes/{id}/departements`, `DELETE /personnes/{id}/departements/{departementId}`. Implémenté : liste paginée ✓, création ✓, consultation ✓, suppression ✓, sous‑ressources départements (GET/POST) ✓ ; **manquants : `PATCH` et `DELETE …/departements/{id}`**.
- **Modules de code cœur**:
  - `PersonneController` — index/store/show/destroy, doc OA sur `/identite/personnes`
  - `PersonneService` — `lister` (paginate), `creer`, `trouver`, `supprimer`
  - `PersonneResource` — sortie camelCase conforme (`idPersonne`, `dateCreation`, `dateModification`)
  - `StorePersonneRequest` — accepte camelCase et snake_case, `authorize() = true`
- **Dépendances**: Consommé par `AffectationDepartement`, `Audit`, `Compte` ; en aval la feature frontend `personnes`.
- **Bibliothèques tierces**:
  - `spatie/laravel-query-builder ^7.3` — filtres/tri de la liste
  - `intervention/image ^4.3` — traitement des photos (non exposé par l'API Phase 0)
- **Taille de code**: 4 fichiers, ~250 lignes
- **Qualité et dette technique**:
  - Architecture : `PersonneResource` conforme au schéma `Personne` (camelCase, `dateCreation`/`dateModification` readOnly) ; `GET /personnes` renvoie bien `{data, pagination}`.
  - Dette technique : `POST /personnes` renvoie `{data:{…}}` (JsonResource non résolu) alors que le contrat attend un objet `Personne` nu et que `show`/`store` Compte renvoient bien l'objet nu → incohérence interne + écart contrat. `PATCH` absent. Route alias hors contrat `POST /identite/personnes`.
  - Activité : Récent, couvert par `tests/Feature/Identite/CreerPersonneTest.php` et `SupprimerPersonneTest.php`.
- **Verdict : À consolider (merge)**

### 1.4 Backend — Comptes

- **Emplacement physique**: `backend/app/Http/Controllers/Api/V1/Identite/CompteController.php`, `app/services/Identite/CompteService.php`, `app/Http/Resources/Identite/CompteResource.php`, `database/migrations/2026_09_15_000000_create_users_table.php`
- **Périmètre fonctionnel attendu**: Contrat : `compte` est une entité UUID (`Compte = {idCompte uuid, idPersonne uuid, email, statut∈{actif,suspendu,desactive}, derniereConnexion, mfaActive, dateCreation, dateDesactivation}`), `CompteCreate = {idPersonne, email, motDePasse}` ; opérations `GET|POST /comptes`, `GET|PATCH|DELETE /comptes/{id}`. Implémenté : liste ✓, création ✓, consultation ✓ ; **manquants : `PATCH` et `DELETE /comptes/{id}`**.
- **Modules de code cœur**:
  - `CompteController` — index/store/show
  - `CompteService` — `lister`, `creer`, `trouver`
  - `CompteResource` — sortie `idCompte = (string) users.id`
  - `StoreCompteRequest` — accepte `idPersonne`/`motDePasse` via `prepareForValidation`
- **Dépendances**: `users` (table Laravel) est la matérialisation du `compte` ; lien inversé via `personne.user_id`.
- **Bibliothèques tierces**:
  - `laravel/framework ^13.17` — `users`, hashing, session
  - `laravel/sanctum ^4.3` — sessions des comptes
- **Taille de code**: 4 fichiers, ~230 lignes
- **Qualité et dette technique**:
  - Architecture : `CompteResource` reprend correctement les champs contractuels (camelCase) et n'expose jamais le mot de passe.
  - Dette technique : `idCompte` est l'`id` BIGINT de `users` sérialisé en chaîne → viole `format: uuid` du contrat. Le modèle `compte` du `Database.sql` (UUID, `id_personne` porté par le compte = 1 personne → N comptes) est remplacé par `users` (BIGINT) avec `personne.user_id` (relation 1↔1). `PATCH`/`DELETE` absents, route alias hors contrat `POST /identite/comptes`.
  - Activité : Récent, couvert par `tests/Feature/Identite/CreerCompteTest.php`.
- **Verdict : À refondre (reshape)**

### 1.5 Backend — RBAC : Rôles

- **Emplacement physique**: `backend/app/Http/Controllers/Api/V1/Acces/RoleController.php`, `app/services/Acces/RoleService.php`, `app/Http/Resources/Acces/RoleResource.php`
- **Périmètre fonctionnel attendu**: Contrat : `GET|POST /roles`, `GET|PATCH|DELETE /roles/{id}`. **Les 5 opérations sont implémentées** ; `GET /roles` renvoie `{data, pagination}`.
- **Modules de code cœur**:
  - `RoleController` — index/store/show/update/destroy
  - `RoleService` — CRUD + pagination
  - `RoleResource` — sortie `{idRole, code, nom, description, niveauConfidentialite, actif}`
  - `StoreRoleRequest` / `UpdateRoleRequest` — mappent `niveauConfidentialite` → `niveau_confidentialite`
- **Dépendances**: `RoleMetier` `hasMany` `AttribuerPermission` ; affecté aux comptes via `AffecterRoleMetier`.
- **Bibliothèques tierces**:
  - `spatie/laravel-query-builder ^7.3` — recherche/pagination
- **Taille de code**: 4 fichiers, ~200 lignes
- **Qualité et dette technique**:
  - Architecture : Module complet, aligné 1:1 avec le contrat, séparation propre, validation dédiée création/mise à jour.
  - Dette technique : Table nommée `role_metier` (contrat BDD `role`) ; aucune autorisation (voir 1.14).
  - Activité : Récent, couvert par `tests/Feature/Acces/CreerRoleTest.php`.
- **Verdict : Socle (core)**

### 1.6 Backend — RBAC : Permissions

- **Emplacement physique**: `backend/app/Http/Controllers/Api/V1/Acces/PermissionController.php`, `app/services/Acces/PermissionService.php`
- **Périmètre fonctionnel attendu**: Contrat : `GET|POST /permissions`, `GET|PATCH|DELETE /permissions/{id}`. Implémenté : liste ✓, création ✓, mise à jour ✓, suppression ✓ ; **manquant : `GET /permissions/{id}`**. Route hors contrat ajoutée : `GET /permissions/{id}/comptes`.
- **Modules de code cœur**:
  - `PermissionController` — index/store/update/destroy/comptes
  - `PermissionService` — CRUD + unicité `code` et `(module, action)`
  - `PermissionResource` — sortie `{idPermission, code, module, action, description, actif}`
- **Dépendances**: `PermissionMetier` reliée aux rôles via `AttribuerPermission` ; consommée par `VerifierDroitService`.
- **Bibliothèques tierces**:
  - `spatie/laravel-query-builder ^7.3` — recherche/pagination
- **Taille de code**: 3 fichiers, ~180 lignes
- **Qualité et dette technique**:
  - Architecture : Unicité métier correctement appliquée ; contrat de sortie conforme.
  - Dette technique : `GET /permissions/{id}` manquant ; route inverse `/permissions/{id}/comptes` ajoutée en dehors du contrat (le contrat lit cette information via `/comptes/{id}/permissions/{code}`).
  - Activité : Récent, couvert par `tests/Feature/Acces/CreerPermissionTest.php`.
- **Verdict : À consolider (merge)**

### 1.7 Backend — RBAC : Affectation rôle ↔ compte

- **Emplacement physique**: `backend/app/Http/Controllers/Api/V1/Acces/AffectationRoleController.php`, `app/services/Acces/AffectationRoleService.php`
- **Périmètre fonctionnel attendu**: Contrat : `GET /comptes/{id}/roles`, `POST /comptes/{id}/roles`, `DELETE /comptes/{id}/roles/{roleId}`. Implémenté : GET ✓, POST ✓ ; **manquant : `DELETE /comptes/{id}/roles/{roleId}`**. Deux routes alias hors contrat ajoutées : `POST /comptes/{user}/roles` et `POST /acces/comptes/{user}/roles` (toutes deux identiques à la route contractuelle).
- **Modules de code cœur**:
  - `AffectationRoleController` — index/store
  - `AffectationRoleService` — lier/délier (partiel), détection de doublon
  - `StoreAffectationRoleRequest` — mappe `idRole` → `id_role`, `authorize() = true`
- **Dépendances**: Relie `User` ↔ `RoleMetier` (table `affecter_role_metier`) ; alimente `VerifierDroitService`.
- **Bibliothèques tierces**:
  - `laravel/framework ^13.17` — relations Eloquent
- **Taille de code**: 2 fichiers, ~120 lignes
- **Qualité et dette technique**:
  - Architecture : Affectation idempotente (détection de doublon) et correctement logée dans un service dédié.
  - Dette technique : Dissociation (DELETE) absente du code alors que présente au contrat ; 3 variantes d'URL pour la même opération (drift de routage).
  - Activité : Récent, couvert par `tests/Feature/Acces/AttribuerRoleTest.php`.
- **Verdict : À consolider (merge)**

### 1.8 Backend — RBAC : Attribution permission ↔ rôle

- **Emplacement physique**: `backend/app/Http/Controllers/Api/V1/Acces/AttribuerPermissionController.php`, `app/services/Acces/AttribuerPermissionService.php`
- **Périmètre fonctionnel attendu**: Contrat : `GET /roles/{id}/permissions`, `POST /roles/{id}/permissions`, `DELETE /roles/{id}/permissions/{permissionId}`. Implémenté : GET ✓, POST ✓ ; **manquant : `DELETE /roles/{id}/permissions/{permissionId}`**.
- **Modules de code cœur**:
  - `AttribuerPermissionController` — index/store
  - `AttribuerPermissionService` — lier (idempotent), pas de dissociation
  - `StoreAttribuerPermissionRequest` — mappe `idPermission` → `id_permission`
- **Dépendances**: Relie `RoleMetier` ↔ `PermissionMetier` (table `attribuer_permission`) ; alimente `VerifierDroitService`.
- **Bibliothèques tierces**:
  - `laravel/framework ^13.17` — relations Eloquent
- **Taille de code**: 2 fichiers, ~110 lignes
- **Qualité et dette technique**:
  - Architecture : Création avec détection de doublon, structure service/contrôleur propre.
  - Dette technique : Suppression d'une permission d'un rôle absente (impossible de « retirer » un droit via l'API Phase 0).
  - Activité : Récent, couvert par `tests/Feature/Acces/AttribuerPermissionTest.php`.
- **Verdict : À consolider (merge)**

### 1.9 Backend — RBAC : Vérification de droit

- **Emplacement physique**: `backend/app/Http/Controllers/Api/V1/Acces/VerifierDroitController.php`, `app/services/Acces/VerifierDroitService.php`
- **Périmètre fonctionnel attendu**: Contrat : `GET /comptes/{compteId}/permissions/{permissionCode}` → `{autorise, rolesSource}`. L'implémentation répond sous `GET /comptes/{user}/permissions/{permissionCode}` avec la forme `{user_id, permission_code, autorise, roles_source}` : **fonctionnellement conforme, nommage de sortie différent** (`user_id`/`permission_code` au lieu de `autorise`/`rolesSource`).
- **Modules de code cœur**:
  - `VerifierDroitController` — show
  - `VerifierDroitService` — parcourt `rolesMetier` actifs ayant une permission active
- **Dépendances**: Lit `AffecterRoleMetier` → `RoleMetier` → `AttribuerPermission` → `PermissionMetier`. **N'est utilisé par aucune route pour autoriser** (voir 1.14).
- **Bibliothèques tierces**:
  - `laravel/framework ^13.17` — Eloquent
- **Taille de code**: 2 fichiers, ~60 lignes
- **Qualité et dette technique**:
  - Architecture : Chaîne de vérification correcte et lisible (rôle actif → permission active).
  - Dette technique : Paramètre de chemin `{user}` au lieu de `{compteId}` ; clés de réponse non contractuelles ; la capacité existe mais n'est pas branchée sur les routes.
  - Activité : Récent, couvert par `tests/Feature/Acces/VerifierDroitTest.php`.
- **Verdict : À consolider (merge)**

### 1.10 Backend — Organisation : Sites

- **Emplacement physique**: `backend/app/Http/Controllers/Api/V1/Organisation/SiteController.php`, `app/services/Organisation/SiteService.php`
- **Périmètre fonctionnel attendu**: Contrat : `GET|POST /sites`, `GET|PATCH|DELETE /sites/{id}`. Implémenté : liste ✓, création ✓ ; **manquants : `GET /sites/{id}`, `PATCH /sites/{id}`, `DELETE /sites/{id}` (3 des 5 opérations)**.
- **Modules de code cœur**:
  - `SiteController` — index/store
  - `SiteService` — `lister`, `creer`
  - `SiteResource` — sortie `{idSite, code, nom, adresse, ville, pays, telephone, actif, dateCreation}`
- **Dépendances**: Un site `hasMany` départements ; consommé par la feature `sites` du frontend.
- **Bibliothèques tierces**:
  - `spatie/laravel-query-builder ^7.3` — filtres de liste
- **Taille de code**: 3 fichiers, ~120 lignes
- **Qualité et dette technique**:
  - Architecture : `GET /sites` renvoie `{data, pagination}` conforme ; création validée (code unique, téléphone requis).
  - Dette technique : Consultation/mise à jour/suppression d'un site absentes de l'API → l'UI s'appuie sur des données locales pour le détail.
  - Activité : Récent, couvert par `tests/Feature/Organisation/CreerSiteTest.php`.
- **Verdict : À refondre (reshape)**

### 1.11 Backend — Organisation : Départements

- **Emplacement physique**: `backend/app/Http/Controllers/Api/V1/Organisation/DepartementController.php`, `app/services/Organisation/DepartementService.php`
- **Périmètre fonctionnel attendu**: Contrat : `GET|POST /departements`, `GET|PATCH|DELETE /departements/{id}`. Implémenté : liste ✓, création ✓ ; **manquants : `GET /departements/{id}`, `PATCH /departements/{id}`, `DELETE /departements/{id}`**.
- **Modules de code cœur**:
  - `DepartementController` — index/store
  - `DepartementService` — `lister` (filtre `siteId`), `creer`
  - `DepartementResource` — sortie `{idDepartement, code, nom, mission, idSite, actif, dateCreation}`
- **Dépendances**: `belongsTo Site` ; reçoit les affectations de personnes ; pivot de la feature `departements` frontend.
- **Bibliothèques tierces**:
  - `spatie/laravel-query-builder ^7.3` — filtres de liste
- **Taille de code**: 3 fichiers, ~120 lignes
- **Qualité et dette technique**:
  - Architecture : Liste filtrée par site et paginée, conforme au contrat ; unicité `(code, id_site)`.
  - Dette technique : Détail/édition/suppression absents. La SPA attend pourtant budget, présence, projets, DGE (hors Phase 0).
  - Activité : Récent, couvert par `tests/Feature/Organisation/CreerDepartementTest.php`.
- **Verdict : À refondre (reshape)**

### 1.12 Backend — Affectation personne ↔ département

- **Emplacement physique**: `backend/app/Http/Controllers/Api/V1/Organisation/AffectationDepartementController.php`, `app/services/Organisation/AffectationDepartementService.php`
- **Périmètre fonctionnel attendu**: Contrat : `GET|POST /personnes/{id}/departements`, `DELETE /personnes/{id}/departements/{departementId}`. Implémenté : GET ✓, POST ✓ ; **manquant : `DELETE`**. La route `POST /personnes/{personne}/departements` est **déclarée deux fois** dans `routes/api.php` (lignes 52 et 54).
- **Modules de code cœur**:
  - `AffectationDepartementController` — index/store
  - `AffectationDepartementService` — affecter avec fonction/date de début
  - `StoreAffectationDepartementRequest` — mappe `idDepartement`/`idPersonne`
- **Dépendances**: Relie `Personne` ↔ `Departement` (table `affecter_departement`) ; alimente la fiche personne.
- **Bibliothèques tierces**:
  - `laravel/framework ^13.17` — relations Eloquent
- **Taille de code**: 2 fichiers, ~110 lignes
- **Qualité et dette technique**:
  - Architecture : Affectation porteuse de métadonnées (fonction, date début, actif), correcte.
  - Dette technique : Route dupliquée (déclaration redondante) et dissociation absente du code.
  - Activité : Récent, couvert par `tests/Feature/Organisation/AffecterDepartementTest.php`.
- **Verdict : À consolider (merge)**

### 1.13 Backend — Audit

- **Emplacement physique**: `backend/app/Http/Controllers/Api/V1/Audit/AuditLogController.php`, `app/services/Audit/AuditLogService.php`, `app/Http/Resources/Audit/AuditLogResource.php`
- **Périmètre fonctionnel attendu**: Contrat : `GET /audit-logs` (page `AuditLogPage`), `GET /audit-logs/{auditId}`. Implémenté : liste ✓ ; **manquant : `GET /audit-logs/{id}`**. Route alias hors contrat ajoutée : `GET /audit/logs`.
- **Modules de code cœur**:
  - `AuditLogController` — index (documenté à tort sous `/api/v1/audit/logs`)
  - `AuditLogService` — `lister`
  - `AuditLogResource` — sortie `{idAudit, idCompte, action, entiteType, idEntite, anciennesValeurs, nouvellesValeurs, adresseIp, userAgent, dateAction}`
- **Dépendances**: Journal alimenté côté serveur lors des écritures ; consulté en lecture seule.
- **Bibliothèques tierces**:
  - `owen-it/laravel-auditing ^14.0` — audit automatique Eloquent
  - `spatie/laravel-query-builder ^7.3` — filtres de liste
- **Taille de code**: 3 fichiers, ~120 lignes
- **Qualité et dette technique**:
  - Architecture : Lecture seule (bonne pratique), pagination conforme au contrat.
  - Dette technique : Détail d'une trace absent ; deux URL synonymes (`/audit-logs` et `/audit/logs`) ; `idCompte` renvoyé comme chaîne d'un BIGINT alors que le contrat le type en `uuid`.
  - Activité : Récent, couvert par `tests/Feature/Audit/ConsulterAuditTest.php`.
- **Verdict : À consolider (merge)**

### 1.14 Backend — Autorisation transverse (sécurité)

- **Emplacement physique**: `backend/app/Http/Requests/**` (tous les `authorize()`), `backend/routes/api.php`, `config/permission.php` (Spatie inutilisé)
- **Périmètre fonctionnel attendu**: Le contrat déclare une réponse `403 ForbiddenError` sur chaque opération (via RBAC). L'implémentation protège uniquement par `auth:sanctum` : **tout compte authentifié peut créer/modifier/supprimer personnes, comptes, rôles et permissions**, indépendamment de ses droits.
- **Modules de code cœur**:
  - `StorePersonneRequest` / `StoreCompteRequest` / `StoreRoleRequest`… — `authorize()` retourne `true` partout
  - `VerifierDroitService` — capacité de contrôle existante mais non branchée
  - `config/permission.php` — config Spatie publiée, jamais utilisée (pas de trait `HasRoles`)
- **Dépendances**: Aucune couche d'autorisation ne s'interpose entre `auth:sanctum` et les contrôleurs. Le frontend compense par des guards client (`lib/permissions.ts`, `lib/writeAccess.ts`).
- **Bibliothèques tierces**:
  - `spatie/laravel-permission ^8.3` — installé et configuré mais **non utilisé** (dépendance morte)
  - `laravel/sanctum ^4.3` — fournit uniquement l'authentification
- **Taille de code**: 12 FormRequests concernés ; RBAC custom `role_metier` (~400 lignes)
- **Qualité et dette technique**:
  - Architecture : L'intention RBAC est présente (rôles/permissions/affectations/vérification) et la chaîne de données est correcte.
  - Dette technique : **Aucune application serveur des droits** ; Spatie embarqué mais redondant avec le RBAC maison ; l'autorisation réellement effective vit côté client → contournable (IDOR / élévation de privilèges). Aucun test « 403 accès refusé ».
  - Activité : Récent mais statique (pas d'évolution de la couche autorisation).
- **Verdict : À refondre (reshape)**

### 1.15 Schéma BDD vs référentiel `Database.sql`

- **Emplacement physique**: `backend/database/migrations/2026_09_15_00000*.php` (9 migrations) vs `D:\JF\projet\ERP_eglise\Database.sql`
- **Périmètre fonctionnel attendu**: Le `Database.sql` définit `personne`, `compte` (UUID, `id_personne`), `role`, `permission`, `affecter_role`, `attribuer`, `site`, `departement`, `affecter_departement`, `audit_log`, `token`, avec triggers `update_date_modification`, `prevent_active_*_delete`, `revoke_tokens_on_*_desactivation`. L'implémentation renomme et remodèle plusieurs entités.
- **Modules de code cœur**:
  - `create_users_table` — remplace `compte` par `users` (BIGINT) + `mfa_active`, `statut`, `derniere_connexion`
  - `create_erp_personne_table` — ajoute `user_id` (FK) et le trigger `trg_prevent_active_personne_delete` ✓
  - `create_erp_roles_permissions` — `role_metier`, `permission_metier`, `affecter_role_metier`, `attribuer_permission`
  - `create_erp_tokens_metier_table` — `token_metier` (vestige contractuel, non utilisé)
  - `create_erp_core_functions` — `update_date_modification()` ✓
- **Dépendances**: Toutes les FK pointent vers `users.id` (BIGINT) là où le référentiel attend un UUID de `compte`.
- **Bibliothèques tierces**:
  - `laravel/framework ^13.17` — Schema builder / DB::unprepared
- **Taille de code**: 9 migrations, ~450 lignes
- **Qualité et dette technique**:
  - Architecture : Schéma cohérent en interne, index et contraintes `CHECK` présents, trigger de protection de la personne active correctement implémenté (scénario 12 OK).
  - Dette technique : Renommages (`compte`→`users`, `role`→`role_metier`, `attribuer`→`attribuer_permission`, `token`→`token_metier`) ; **direction de relation inversée** (référentiel : `compte.id_personne` = 1 personne → N comptes ; implémentation : `personne.user_id` = 1↔1) ; trigger `prevent_active_compte_delete` du référentiel absent ; index `idx_compte_*`, `idx_personne_telephone` absents ; table `token` (refresh) inutilisée.
  - Activité : Gelé depuis le 15/09/2026.
- **Verdict : À refondre (reshape)**

### 1.16 Seeder Phase 0

- **Emplacement physique**: `backend/database/seeders/Phase0ScenarioSeeder.php`, `database/seeders/DatabaseSeeder.php`
- **Périmètre fonctionnel attendu**: Exécute les 12 scénarios Phase 0 (personne, compte, rôle, permission, affectations, site, département, affectation département, trace d'audit, vérification de droit, test du trigger de suppression). Données attendues par `Phase 0 ERP Église.pdf` : compte `jean.nuru@eglise-upn.org` / `Secret123!`, personne « Nuru Jean », rôle `ADMIN_FONCTIONNEL`, permission `membres.read`, site `SITE-UPN-01`, département `DEPT-FIN` — **toutes présentes et conformes**.
- **Modules de code cœur**:
  - `Phase0ScenarioSeeder` — génère explicitement les UUID (contournement d'un bug PostgreSQL) et exécute les 12 scénarios
  - `DatabaseSeeder` — point d'entrée
- **Dépendances**: Dépend de tous les modèles `App\Models\*` ; sert de base aux tests et à la démo frontend.
- **Bibliothèques tierces**:
  - `laravel/framework ^13.17` — `Str::uuid`, `Hash`
- **Taille de code**: 2 fichiers, ~270 lignes
- **Qualité et dette technique**:
  - Architecture : Reproduit fidèlement le scénario officiel, journalise chaque étape, et valide le trigger de protection (scénario 12) par un test réel.
  - Dette technique : Contourne un bug de récupération d'UUID PostgreSQL par des UUID injectés manuellement (fragilité) ; utilise `User`/`role_metier` (noms non contractuels).
  - Activité : Récent (aligné sur le référentiel du 18/09/2026).
- **Verdict : Socle (core)**

### 1.17 Tests Phase 0

- **Emplacement physique**: `backend/tests/Feature/{Auth,Acces,Identite,Organisation,Audit}/`, `backend/tests/Unit/`
- **Périmètre fonctionnel attendu**: 15 tests Feature + 2 Unit couvrant les 12 scénarios Phase 0 : création personne/compte/rôle/permission, affectation rôle, attribution permission, création site/département, affectation département, consultation audit, vérification de droit, suppression de personne active, session cookie. **Aucun test d'autorisation** (403) ni de conformité au contrat (JWT, enveloppe d'erreur).
- **Modules de code cœur**:
  - `SessionCookieTest` — valide l'auth **cookie** (donc l'implémentation, pas le contrat JWT)
  - `SupprimerPersonneTest` — valide le trigger de protection
  - `VerifierDroitTest` — valide la chaîne de droits
- **Dépendances**: Teste les contrôleurs/services ; sert de filet de sécurité fonctionnel mais **verrouille les divergences** (ex. cookie).
- **Bibliothèques tierces**:
  - `phpunit/phpunit ^12.5` — exécution des tests
  - `mockery/mockery ^1.6` — doublures
- **Taille de code**: 17 fichiers de test
- **Qualité et dette technique**:
  - Architecture : Bonne couverture des scénarios métier Phase 0, tests Feature réalistes.
  - Dette technique : Les tests valident le comportement de l'implémentation, pas la conformité au contrat ; l'absence de tests « accès refusé » masque le trou d'autorisation (1.14).
  - Activité : Récent.
- **Verdict : À consolider (merge)**

### 1.18 Frontend — consommation du contrat

- **Emplacement physique**: `frontend/openapi/openapi-phase-0.yaml` (v1.3.0), `src/types/api.ts`, `src/lib/apiClient.ts`, `src/lib/permissions.ts`, `src/lib/writeAccess.ts`, `src/routes/`
- **Périmètre fonctionnel attendu**: Le frontend génère ses types depuis la copie v1.3.0 (et non le référentiel v1.2.0), consomme l'API par cookie, et rejoue le RBAC en TypeScript (`permissions.ts`, `writeAccess.ts`, guards `ProtectedRoute`/`PermissionRoute`).
- **Modules de code cœur**:
  - `apiClient` — axios avec cookie + XSRF
  - `permissions` / `writeAccess` — tables de droits réimplémentées côté client
  - `types/api.ts` — types dérivés du contrat v1.3.0
- **Dépendances**: Dépend de l'API réelle mais la complète par MSW (`src/mocks/`) en dev et en test, ce qui masque les 14 opérations manquantes.
- **Bibliothèques tierces**:
  - `axios ^1.20` — client HTTP
  - `openapi-typescript ^7.13` — génération des types
  - `msw ^2.15` — mock de l'API (dev/test)
- **Taille de code**: ~184 fichiers frontend (25 701 lignes) ; `departements` = 38 fichiers
- **Qualité et dette technique**:
  - Architecture : Couche de transport typée bout‑en‑bout, guards granulaires, design system moderne.
  - Dette technique : Types générés depuis une version dérivée du contrat ; RBAC dupliqué (source de vérité côté client) ; `jwt-decode` embarqué alors qu'aucun JWT n'est utilisé ; MSW compense l'incomplétude de l'API.
  - Activité : Très actif (jusqu'au 17/10/2026), plus récent que le backend.
- **Verdict : À consolider (merge)**

---

## 3. Matrice de conformité Phase 0

| `Domaine Phase 0` | `Attendu (contrat / spec)` | `Écart constaté` | `Impact` | `Sévérité` | `Preuve` | `Conformité` |
|---|---|---|---|---|---|---|
| Gouvernance contrat | 1 contrat de référence (v1.2.0) | 2 versions (v1.2.0 vs v1.3.0) + doc OA backend | Drift types/API silencieux | Moyen | `frontend/openapi/*` | À consolider (merge) |
| Auth | JWT Bearer + `motDePasse` + LoginResponse | Cookie Sanctum, `password`, pas de jetons | Client contractuel → 422 ; refresh absent | **Critique** | `SessionController`, `LoginRequest` | À refondre (reshape) |
| Auth — /auth/me | `CurrentUser{compte,personne,roles,permissions}` | `{id,name,email,statut,permissions}` | Forme non exploitable par le client | Élevé | `SessionResource` | À refondre (reshape) |
| Personnes | 8 opérations | 6 implémentées ; `PATCH`, `DELETE …/departements/{id}` absents | Édition/impossible retrait affectation | Élevé | `routes/api.php` | À consolider (merge) |
| Comptes | 9 opérations + `compte` UUID | 6 implémentées ; `idCompte` = BIGINT string | `format:uuid` violé ; pas d'édition/suppression | **Critique** | `CompteResource`, `users` | À refondre (reshape) |
| Rôles | 8 opérations | 8 implémentées | Aucun | Faible | `RoleController` | Socle (core) |
| Permissions | 5 opérations | 4 implémentées ; `GET /permissions/{id}` absent + route en trop | Détail manquant | Faible | `PermissionController` | À consolider (merge) |
| Affect. rôle↔compte | GET/POST/DELETE | GET/POST ; DELETE absent ; 2 alias | Dissociation impossible ; routage ambigu | Moyen | `AffectationRoleController` | À consolider (merge) |
| Affect. permission↔rôle | GET/POST/DELETE | GET/POST ; DELETE absent | Retrait de droit impossible | Moyen | `AttribuerPermissionController` | À consolider (merge) |
| Vérification droit | `/comptes/{compteId}/permissions/{code}` | `{user}` + clés non contractuelles | Non branchée sur les routes | Moyen | `VerifierDroitService` | À consolider (merge) |
| Sites | 5 opérations | 2 implémentées ; GET/PATCH/DELETE absents | UI détail locale uniquement | Élevé | `SiteController` | À refondre (reshape) |
| Départements | 5 opérations | 2 implémentées ; GET/PATCH/DELETE absents | UI détail locale uniquement | Élevé | `DepartementController` | À refondre (reshape) |
| Affect. pers.↔dépt | GET/POST/DELETE | GET/POST ; DELETE absent ; route déclarée 2× | Retrait affectation impossible | Moyen | `routes/api.php` L52/L54 | À consolider (merge) |
| Audit | GET + GET/{id} | GET seul ; alias `/audit/logs` | Détail de trace indisponible | Faible | `AuditLogController` | À consolider (merge) |
| Autorisation (sécurité) | `403 ForbiddenError` par opération | `authorize()=true`, routes `auth:sanctum` seules | Élévation de privilèges / IDOR | **Critique** | `app/Http/Requests/**` | À refondre (reshape) |
| Schéma BDD | `compte`/`role`/`permission` UUID | `users`/`role_metier`… + FK inversée | Multi‑comptes/personne impossible ; `uuid` violé | Élevé | migrations `erp_*` | À refondre (reshape) |
| Seeder Phase 0 | 12 scénarios + données de test | Conforme (jeu de données identique au référentiel) | Aucun | Faible | `Phase0ScenarioSeeder` | Socle (core) |
| Tests Phase 0 | 12 scénarios couverts | 12/12 couverts mais pas d'assertion 403/contrat | Divergences verrouillées | Moyen | `tests/Feature/**` | À consolider (merge) |
| Frontend contrat | Types depuis contrat de référence | Types depuis v1.3.0 + RBAC client | Source de vérité côté client | Moyen | `src/types/api.ts` | À consolider (merge) |

---

## 4. Dépendances tierces

| `Bibliothèque` | `Version` | `Emplacement` | `Taille` | `Modules concernés` | `Usage` | `Évaluation` |
|---|---|---|---|---|---|---|
| laravel/framework | ^13.17 | backend/vendor | — | Tous modules backend | Socle HTTP/ORM | À jour |
| laravel/sanctum | ^4.3 | backend/vendor | — | Auth, Comptes | Auth SPA par cookie | À jour (≠ contrat JWT) |
| spatie/laravel-permission | ^8.3 | backend/vendor | — | Acces | RBAC | **Non utilisé** (config publiée seule) |
| spatie/laravel-query-builder | ^7.3 | backend/vendor | — | listes (personnes, rôles, sites…) | Filtres/tri | À jour |
| owen-it/laravel-auditing | ^14.0 | backend/vendor | — | Audit | Audit automatique Eloquent | À jour |
| darkaonline/l5-swagger | ^11.1 | backend/vendor | — | API Layer | Génération OpenAPI | À jour |
| intervention/image | ^4.3 | backend/vendor | — | Identite | Photos | À jour |
| league/flysystem-aws-s3-v3 | ^3.35 | backend/vendor | — | Identite | Stockage S3/MinIO | À jour |
| phpunit/phpunit | ^12.5 | backend/vendor (dev) | — | Tests | Exécution tests | À jour |
| react / react-dom | ^19.2 | frontend/node_modules | — | Tout le frontend | UI runtime | À jour |
| @tanstack/react-query | ^5.102 | frontend/node_modules | — | Toutes features | Data fetching | À jour |
| axios | ^1.20 | frontend/node_modules | — | lib/apiClient | Client HTTP | À jour |
| zod | ^4.5 | frontend/node_modules | — | Formulaires | Validation | À jour |
| msw | ^2.15 | frontend/node_modules (dev) | — | mocks, tests | Mock réseau | À jour |
| openapi-typescript | ^7.13 | frontend/node_modules (dev) | — | types/api.ts | Génération types | À jour |
| jwt-decode | ^4.0 | frontend/node_modules | — | auth | Décodage JWT | **Inutile** (aucun JWT, auth cookie) |

---

## 5. Synthèse de l'audit

### Portrait global du projet

1. Audit de conformité Phase 0 : l'implémentation couvre **31 des 45 opérations** du contrat de référence (69 %), avec **14 opérations manquantes** et **5 routes hors contrat** (+1 route déclarée deux fois).
2. Les **12 scénarios Phase 0** sont fonctionnellement réalisés et le **jeu de données de test est conforme** au référentiel (`jean.nuru@eglise-upn.org`, `ADMIN_FONCTIONNEL`, `membres.read`, `SITE-UPN-01`, `DEPT-FIN`) ; le trigger de protection de la personne active fonctionne.
3. Quatre divergences sont **structurantes** : (a) authentification JWT contractuelle → session cookie Sanctum ; (b) modèle `compte` UUID → table `users` BIGINT avec relation inversée ; (c) format d'erreur `{status,code,message,details,requestId}` → erreurs Laravel par défaut ; (d) autorisation serveur absente (`403` jamais renvoyé).
4. Les modules **Rôles**, **Seeder** et le **cœur RBAC** sont conformes et de bonne qualité ; l'API est systématiquement plus pauvre que le contrat (détail/édition/suppression souvent manquants pour sites, départements, comptes).
5. Le frontend est en avance et compense par **MSW** et un **RBAC client dupliqué** ; ses types sont générés depuis une **copie dérivée du contrat (v1.3.0)**.
6. Volume : backend 92 fichiers PHP (~4 078 lignes) + `vendor/` ~111 Mo (14 774 fichiers) ; frontend 184 fichiers (~25 701 lignes).
7. Volumétrie agrégée : C/C++ 0 fichier, Java/Android 0 fichier, iOS 0 fichier, Web/JS/TS 184 fichiers — soit 276 fichiers / ~30k lignes de code pur au total (backend 92 PHP + frontend 184 TS/TSX).

### Risques clés

1. **Autorisation serveur absente (Critique)** — tous les `FormRequest::authorize()` renvoient `true` et les routes ne portent que `auth:sanctum` ; tout compte authentifié peut administrer rôles, permissions et comptes. Contournement trivial des guards frontend (IDOR / élévation de privilèges).
2. **Non‑conformité d'authentification (Critique)** — le contrat impose un JWT Bearer (`accessToken`/`refreshToken`, payload `motDePasse`) ; l'implémentation utilise un cookie Sanctum et refuse `motDePasse` (422). Un client conforme au contrat ne peut pas s'authentifier.
3. **Modèle d'identité non conforme (Élevé)** — `compte` (UUID) remplacé par `users` (BIGINT) et relation **inversée** ; `idCompte`/`idCompte` d'audit violent `format: uuid`. Le cas « une personne, plusieurs comptes » du référentiel devient impossible.
4. **14 opérations manquantes (Élevé)** — `PATCH/DELETE` comptes, `PATCH` personnes, `GET/PATCH/DELETE` sites et départements, `GET` permissions/audit, et les 3 dissociations (`DELETE` rôle↔compte, permission↔rôle, personne↔département).
5. **Format d'erreur non contractuel (Moyen)** — pas de `{status, code, message, details, requestId}` ; un client contractuel ne peut pas exploiter finement les erreurs (ni `requestId` de corrélation).
6. **Routes dupliquées / alias (Moyen)** — `POST /identite/personnes`, `POST /identite/comptes`, `POST /acces/comptes/{user}/roles`, `GET /permissions/{id}/comptes`, `GET /audit/logs`, et `POST /personnes/{personne}/departements` déclarée deux fois.
7. **Enveloppe de réponse incohérente (Moyen)** — `POST /personnes` renvoie `{data:{…}}` alors que le contrat (et `POST /comptes`) renvoie l'objet nu.
8. **Dérive du contrat (Moyen)** — deux versions coexistent (`v1.2.0` référentiel vs `v1.3.0` frontend avec `/familles-impact`) ; `types/api.ts` est généré depuis la mauvaise source.
9. **Dépendances mortes (Faible)** — `spatie/laravel-permission` configuré mais inutilisé (RBAC maison) ; `jwt-decode` embarqué sans JWT.

### Actions prioritaires

1. **P0 — Trancher l'authentification** : soit implémenter le JWT Bearer contractuel (login `motDePasse`, `LoginResponse`, refresh via `token_metier`, `/auth/me` = `CurrentUser`), soit amender officiellement le contrat en v1.3.0 « cookie » et aligner `LoginRequest`. Dans les deux cas, une seule version de contrat doit rester.
2. **P0 — Appliquer l'autorisation côté serveur** : brancher `VerifierDroitService` (ou des Policies/middleware `permission:`) sur chaque opération, faire renvoyer un vrai verdict aux `authorize()`, et couvrir par des tests Feature « 403 accès refusé ».
3. **P0 — Normaliser le format d'erreur** : implémenter `ErrorResponse {status, code, message, details, requestId}` (handler d'exceptions) pour 401/403/404/409/422.
4. **P1 — Compléter les 14 opérations manquantes** du contrat (priorité : dissociations `DELETE`, `PATCH` personnes/comptes, `GET/PATCH/DELETE` sites et départements).
5. **P1 — Réconcilier le schéma** : décider du modèle d'identité (`compte` UUID + 1:N, ou `users` + 1:1) et aligner `PersonneResource`/`CompteResource`/`AuditLogResource` sur les types du contrat (`uuid`).
6. **P1 — Nettoyer le routage** : supprimer les alias hors contrat et la déclaration dupliquée ; figer un nommage unique des routes.
7. **P1 — Unifier le contrat** : faire du `openapi-phase-0.yaml` de référence l'unique source, régénérer `types/api.ts` en CI et échouer si le contrat change sans régénération.
8. **P2 — Retirer les dépendances mortes** : supprimer `jwt-decode` ; soit adopter Spatie Permission, soit retirer `spatie/laravel-permission` (et sa config) au profit du RBAC maison.
9. **P2 — Aligner l'enveloppe de réponse** : harmoniser `store` (objet nu vs `{data}`) et vérifier `201`/en‑têtes `Location` sur les créations.
