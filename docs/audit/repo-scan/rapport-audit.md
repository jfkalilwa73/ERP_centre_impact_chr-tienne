# 审计报告：ERP Église — Monorepo « code »

- **项目**: ERP Église — Centre Impact Chrétien (Monorepo Backend Laravel 11 + Frontend React 19)
- **路径**: `D:\JF\projet\ERP_eglise\code`
- **审计日期**: 2026-10-18
- **项目概貌**: Deux sous-projets (« sites ») : backend Laravel 11 exposant une API REST `/api/v1` (Sanctum cookie, RBAC Spatie) et frontend React 19/TypeScript/Vite (SPA « design system » complet). Volume : 184 文件 / 约 1 MB 纯代码 côté frontend (25 701 lignes), 92 fichiers PHP côté backend (4 078 lignes). Le frontend est nettement plus avancé que l'API qu'il consomme.
- **Méthode**: Audit cross-stack outillé par le skill GitHub `repo-scan` (pre-scan Python + rapport 3 volets + HTML), complété par lecture ciblée du code (routing, services, modèles, guards).

---

## 一、资产总览树 (Architecture physique)

```text
code/                                   # Monorepo ERP Église (2 « sites »)
├── docker-compose.yml                   # PostgreSQL 16 + Redis 7 + MinIO + Mailpit + backend + frontend
├── README.md                            # Rôles équipe (Elie frontend, JF backend/sécu, Bienvenu DB)
├── backend/                             # Site 1 — API Laravel 11 (PHP 8.3)
│   ├── app/
│   │   ├── Http/
│   │   │   ├── Controllers/Api/V1/       # Auth, Acces, Identite, Organisation, Audit (41 fichiers)
│   │   │   ├── Requests/                 # FormRequests — authorize() retourne *toujours* true
│   │   │   └── Resources/                # JsonResource (contrat de sortie API)
│   │   ├── Models/                       # User, Personne, Site, Departement, RoleMetier, PermissionMetier...
│   │   ├── Providers/AppServiceProvider.php
│   │   └── services/                     # Couche métier : Acces, Audit, Auth, Identite, Organisation
│   ├── routes/api.php                    # ⚠ routes dupliquées + aucun middleware de permission
│   ├── database/migrations/              # 9 migrations (erp_*), PostgreSQL
│   ├── database/seeders/Phase0ScenarioSeeder.php  # Jeu de données Phase 0
│   ├── tests/Feature/                    # 15 tests Feature + 2 Unit (RBAC, Identite, Organisation)
│   ├── config/ + bootstrap/ + public/
│   ├── resources/views/vendor/           # [3rd-party container] l5-swagger
│   ├── storage/                          # 1.54 MB (logs, cache, api-docs générés)
│   └── vendor/                           # [3rd-party container] 14774 fichiers, 111 MB
│
└── frontend/                            # Site 2 — SPA React 19 / Vite / TypeScript
    ├── package.json + vite.config.ts + tsconfig
    ├── public/mockServiceWorker.js       # [build artifact] MSW worker
    └── src/
        ├── App.tsx / main.tsx / index.css
        ├── components/
        │   ├── brand/GerbeMotif.tsx      # Identité visuelle « Gerbe »
        │   ├── layout/                   # AppLayout, SidebarNav, PageTransition
        │   └── ui/                       # Design system : Button, Input, Select, Dialog, Alert, FormField
        ├── features/                      # 10 features métier (voir modules 2.x)
        │   ├── auth/ comptes/ personnes/ personnes ~
        │   ├── departements/             # ⚠ 38 fichiers — plus grosse feature (budget, présence, projets, DGE)
        │   ├── familles/ roles/ permissions/ sites/
        │   ├── notifications/            # ⚠ 100% front, store en mémoire (reset au reload)
        │   └── audit/
        ├── lib/                          # apiClient, apiError, permissions, writeAccess, roleCodes, queryClient
        ├── mocks/                        # MSW handlers (dev/test) — réimplémentent l'API
        ├── pages/                        # DashboardPage, ForbiddenPage, NotFoundPage, ComingSoonPage
        ├── routes/                       # AppRoutes + guards (ProtectedRoute, PermissionRoute, *AccessRoute)
        ├── stores/authStore.ts
        ├── types/                        # api.ts (généré depuis OpenAPI) + index.ts
        └── test/                         # renderApp, setup (Vitest + Testing Library)
```

---

## 二、模块级描述 (Descriptions par module)

### 1.1 Backend — Auth (Sessions Sanctum) — Authentification cookie

- **物理落点**: `backend/app/Http/Controllers/Api/V1/Auth/SessionController.php`, `app/services/Auth/SessionService.php`, `app/Http/Requests/Auth/LoginRequest.php`, `app/Http/Resources/Auth/SessionResource.php`
- **功能全貌矩阵**: Connexion (`POST /auth/login`, throttle 5/min), déconnexion (204), profil courant (`GET /auth/me`). Session par cookie Sanctum (état partagé), aucun bearer token renvoyé.
- **内部核心代码模块**:
  - `SessionController` — login/logout/me, documentation OpenAPI inline
  - `SessionService` — vérification d'identifiants + création de session
  - `LoginRequest` — validation e-mail/mot de passe
- **模块间依赖关系**: Dépend de `User` (Authenticatable) et de la configuration Sanctum (`SANCTUM_STATEFUL_DOMAINS`). Consommé par toute la SPA via `apiClient` (cookie + XSRF).
- **三方库引用**:
  - `laravel/sanctum ^4.3` — authentification SPA par cookie
  - `laravel/framework ^13.17` — socle HTTP
- **代码体量**: 4 fichiers, ~300 lignes
- **质量与技术债评估**:
  - 架构合理性：Service mince et correctement séparé du contrôleur ; throttle présent sur le login.
  - 历史包袱：Le tableau `$fillable` de `User` contient encore `name` alors que le domaine utilise `Personne` (double source du nom).
  - 代码活跃度：Récent (2026-09-17), couvert par `tests/Feature/Auth/SessionCookieTest.php`.
  - **定论判决：核心基石**

### 1.2 Backend — Acces (RBAC)

- **物理落点**: `backend/app/Http/Controllers/Api/V1/Acces/` (Role, Permission, AffectationRole, AttribuerPermission, VerifierDroit), `app/services/Acces/`, `app/Models/{RoleMetier,PermissionMetier,AffecterRoleMetier,AttribuerPermission}.php`
- **功能全貌矩阵**: Gestion des rôles métier et permissions (module+action), attribution de permissions aux rôles, affectation de rôles aux comptes, vérification d'un droit `(compte, code permission)`.
- **内部核心代码模块**:
  - `RoleController` / `RoleService` — CRUD rôles (+ suppression/modification)
  - `PermissionController` / `PermissionService` — CRUD permissions, unicité code et (module,action), listes des titulaires
  - `AffectationRoleController` / `AffectationRoleService` — affecter un rôle à un compte
  - `AttribuerPermissionController` / `AttribuerPermissionService` — lier permissions ↔ rôles
  - `VerifierDroitController` / `VerifierDroitService` — test de droit unitaire
- **模块间依赖关系**: Cœur du domaine, dépend de `User`/`Personne`. Le frontend (`lib/permissions`, `lib/writeAccess`, `features/roles|permissions`) en dérive toute la logique d'accès à l'écran.
- **三方库引用**:
  - `spatie/laravel-permission ^8.3` — rôles/permissions (tables `role_metier`, `permission_metier`)
  - `spatie/laravel-query-builder ^7.3` — filtrage/tri des listes
- **代码体量**: 16 fichiers, ~1 200 lignes
- **质量与技术债评估**:
  - 架构合理性：Séparation contrôleur/service correcte, unicité métier vérifiée côté service avec `abort(409)`.
  - 历史包袱：Autorisation **non appliquée par requête** — tous les `FormRequest::authorize()` renvoient `true` et les routes ne portent que `auth:sanctum` ; le contrôle de droit reste manuel/partiel (voir `VerifierDroitService`).
  - 代码活跃度：Très récent (déjà 4 commits « suppression/modification rôle »).
  - **定论判决：核心基石**

### 1.3 Backend — Identite (Personnes & Comptes)

- **物理落点**: `app/Http/Controllers/Api/V1/Identite/{PersonneController,CompteController}.php`, `app/services/Identite/`, `app/Models/{Personne,User}.php`
- **功能全貌矩阵**: CRUD personnes (identité), création de comptes de connexion, liaison compte↔personne, suppression de personne (bloquée si référencée).
- **内部核心代码模块**:
  - `PersonneController` / `PersonneService`
  - `CompteController` / `CompteService`
  - `Personne` (modèle, id `id_personne`) et `User` (relation `hasOne Personne`)
- **模块间依赖关系**: Socle référentiel d'identité, dépendance amont pour Acces (affectations), Organisation (équipes), Audit.
- **三方库引用**:
  - `intervention/image ^4.3` — traitement des photos de profil
  - `league/flysystem-aws-s3-v3 ^3.35` — stockage S3/MinIO des photos et documents
- **代码体量**: 6 fichiers, ~450 lignes
- **质量与技术债评估**:
  - 架构合理性：Gestion de l'interdiction de suppression (intégrité référentielle) implémentée côté service.
  - 历史包袱：Champs `User.name` et `Personne.nom` redondants ; trois routes différentes créent une personne (`POST /personnes`, `POST /identite/personnes`) — doublons de routage.
  - 代码活跃度：Récent, couvert par 3 tests Feature.
  - **定论判决：核心基石**

### 1.4 Backend — Organisation (Sites & Départements)

- **物理落点**: `app/Http/Controllers/Api/V1/Organisation/{SiteController,DepartementController,AffectationDepartementController}.php`, `app/services/Organisation/`, `app/Models/{Site,Departement,AffecterDepartement}.php`
- **功能全貌矩阵**: CRUD sites (campus/églises locales), CRUD départements, affectation d'une personne à un département.
- **内部核心代码模块**:
  - `SiteController` / `SiteService`
  - `DepartementController` / `DepartementService`
  - `AffectationDepartementController` / `AffectationDepartementService`
- **模块间依赖关系**: Dépend d'Identite (personnes affectées) ; **le frontend `features/departements` attend beaucoup plus (budget, présence, projets, rapports, DGE) que ce que l'API expose**.
- **三方库引用**:
  - `spatie/laravel-query-builder ^7.3` — listes filtrées
  - `laravel/framework ^13.17`
- **代码体量**: 9 fichiers, ~700 lignes
- **质量与技术债评估**:
  - 架构合理性：Structure homogène (contrôleur → service → modèle/resource).
  - 历史包袱：Réponse API strictement `index/store` (pas de `show/update/destroy` pour Site ni Departement) alors que la SPA offre édition et fiche détaillée.
  - 代码活跃度：Récent (tests `CreerSiteTest`, `CreerDepartementTest`, `AffecterDepartementTest`).
  - **定论判决：核心基石**

### 1.5 Backend — Audit (Journal)

- **物理落点**: `app/Http/Controllers/Api/V1/Audit/AuditLogController.php`, `app/services/Audit/AuditLogService.php`, `app/Models/AuditLog.php`, migration `create_erp_audit_logs`
- **功能全貌矩阵**: Journalisation des changements (owen-it) et consultation des logs d'audit (deux routes synonymes).
- **内部核心代码模块**:
  - `AuditLogController` / `AuditLogService`
  - `AuditLog` (modèle, lecture)
- **模块间依赖关系**: Traverse tous les modèles audités ; consommé par `features/audit` (frontend).
- **三方库引用**:
  - `owen-it/laravel-auditing ^14.0` — audit automatique Eloquent
- **代码体量**: 3 fichiers, ~150 lignes
- **质量与技术债评估**:
  - 架构合理性：Lecture seule côté API, écriture déléguée au package (bon point).
  - 历史包袱：Deux routes identiques (`GET /audit-logs` et `GET /audit/logs`) pointent la même action.
  - 代码活跃度：Récent (`ConsulterAuditTest`).
  - **定论判决：核心基石**

### 1.6 Backend — API Layer & Routing

- **物理落点**: `backend/routes/api.php`, `app/Http/Controllers/Controller.php`, annotations OpenAPI inline
- **功能全貌矩阵**: Déclaration de toutes les routes `/api/v1`, sécurité globale par `auth:sanctum`.
- **内部核心代码模块**:
  - `routes/api.php` — 40+ routes
  - `darkaonline/l5-swagger` — génération OpenAPI (annotations `#[OA\...]` dans les contrôleurs)
- **模块间依赖关系**: Point d'entrée unique de tous les modules backend ; contrat consommé par `frontend/src/types/api.ts`.
- **三方库引用**:
  - `darkaonline/l5-swagger ^11.1` — documentation OpenAPI
- **代码体量**: 1 fichier route (58 lignes) + annotations dispersées
- **质量与技术债评估**:
  - 架构合理性：Préfixe de version `v1` et factorisation `auth:sanctum` corrects.
  - 历史包袱：**Routes dupliquées** (`/personnes` POST vs `/identite/personnes` ; `/comptes` vs `/identite/comptes` ; `/comptes/{user}/roles` vs `/acces/comptes/{user}/roles` vs `/comptes/{compteId}/roles` ; `/audit-logs` vs `/audit/logs` ; `POST /personnes/{personne}/departements` déclarée 2×) ; **aucun middleware de permission par route** ; documentation OpenAPI inline alourdissant les contrôleurs.
  - 代码活跃度：Actif.
  - **定论判决：提纯合并**

### 1.7 Backend — Tests

- **物理落点**: `backend/tests/Feature/` (15 fichiers), `backend/tests/Unit/` (2)
- **功能全貌矩阵**: Couverture des parcours Acces (rôles, permissions, attributions, vérif. droit), Auth (cookie), Identite (création/suppression), Organisation (site, département, affectation).
- **内部核心代码模块**:
  - `TestCase`, `ExampleTest`
  - Suites `Acces/*`, `Auth/*`, `Identite/*`, `Organisation/*`, `Audit/*`
- **模块间依赖关系**: Teste l'API de bout en bout (Feature).
- **三方库引用**:
  - `phpunit/phpunit ^12.5` — exécution
  - `mockery/mockery ^1.6` — doubles
- **代码体量**: 17 fichiers, ~1 100 lignes
- **质量与技术债评估**:
  - 架构合理性：Bonne couverture des flux RBAC ; jeux de données via `Phase0ScenarioSeeder`.
  - 历史包袱：Aucun test des rôles/permissions d'accès au niveau *route* (puisque aucune autorisation par route n'existe) ; pas de tests de charge/pagination.
  - 代码活跃度：Actif.
  - **定论判决：核心基石**

### 2.1 Frontend — features/auth

- **物理落点**: `frontend/src/features/auth/` (LoginPage, api, hooks, accessScope, orgRoles, loginSchema) + `stores/authStore.ts`
- **功能全貌矩阵**: Écran de connexion, gestion de session (Zustand), portée d'accès (`accessScope`), rôles organisationnels (`orgRoles`).
- **内部核心代码模块**:
  - `authStore` — utilisateur courant, `closeSession()`
  - `accessScope` / `orgRoles` — résolution des droits et rôles
  - `LoginPage` + `loginSchema` (Zod)
- **模块间依赖关系**: Dépend de `lib/apiClient` et `lib/permissions` ; pilote tous les guards de routes.
- **三方库引用**:
  - `zustand ^5.0` — state global
  - `react-hook-form ^7.87` + `@hookform/resolvers` + `zod ^4.5` — formulaires/validation
  - `jwt-decode ^4.0` — (présent malgré une auth par cookie, sans JWT)
- **代码体量**: 7 fichiers, ~150 lignes de code
- **质量与技术债评估**:
  - 架构合理性：Séparation store/hooks/schema claire.
  - 历史包袱：`jwt-decode` embarqué mais l'API n'émet pas de JWT (dépendance inutile).
  - 代码活跃度：2026-10-03.
  - **定论判决：核心基石**

### 2.2 Frontend — features/personnes

- **物理落点**: `frontend/src/features/personnes/` (18 fichiers)
- **功能全貌矩阵**: Liste + fiche personne, création/édition, gestion photos, détection de doublons, rattachement familles, impression de fiche.
- **内部核心代码模块**:
  - `PersonnesPage` / `PersonneDetailPage` / `PersonneFormDialog`
  - `duplicates`, `fiche`, `printFiche`, `photos`, `familles`, `labels`, `schema`
- **模块间依赖关系**: Consomme `features/familles`, `lib/apiClient` ; alimente `departements` (équipes).
- **三方库引用**:
  - `@tanstack/react-query ^5.102` — cache/fetch
  - `@tanstack/react-table ^9.2` — tableaux
  - `react-dropzone ^20.1` — upload photos
  - `react-hook-form` + `zod`
- **代码体量**: 18 fichiers, ~135 KB
- **质量与技术债评估**:
  - 架构合理性：Découpage clair, tests unitaires (api, duplicates, fiche, printFiche).
  - 历史包袱：Fonctions `printFiche`/duplication côté client ; dépend de l'API personnes qui, elle, ne gère pas encore photos/familles en base.
  - 代码活跃度：2026-10-17.
  - **定论判决：核心基石**

### 2.3 Frontend — features/comptes

- **物理落点**: `frontend/src/features/comptes/` (10 fichiers)
- **功能全貌矩阵**: Liste/fiche des comptes, création, gestion statut, affectation de rôles.
- **内部核心代码模块**:
  - `ComptesPage` / `CompteDetailPage` / `CompteFormDialog`
  - `statut`, `labels`, `schema`, `api`, `hooks`
- **模块间依赖关系**: Dépend de `features/roles` et `features/permissions` (dialogues de rôle) ; `lib/apiClient`.
- **三方库引用**:
  - `@tanstack/react-query`, `@radix-ui/react-dialog`, `react-hook-form`, `zod`
- **代码体量**: 10 fichiers, ~68 KB
- **质量与技术债评估**:
  - 架构合理性：Cohérent avec le reste (feature-sliced).
  - 历史包袱：La création de compte dépend d'une route backend existante mais l'affectation de rôle se fait via 3 routes dupliquées.
  - 代码活跃度：2026-10-17.
  - **定论判决：核心基石**

### 2.4 Frontend — features/departements

- **物理落点**: `frontend/src/features/departements/` (38 fichiers — la plus grosse feature)
- **功能全貌矩阵**: Fiche département + **panneaux** : activités, budget, équipe, objectifs, présences, projets, rapports, décisions, pilotage consolidé DGE, notifications d'activité.
- **内部核心代码模块**:
  - `DepartementsPage` / `DepartementDetailPage` / `DepartementFormDialog`
  - `ActivitesPanel`, `BudgetPanel`+`BudgetCards`, `EquipePanel`, `ObjectifsPanel`, `ProjetsPanel`, `RapportsPanel`, `DgeSuiviPanel`, `PilotageConsolide`
  - Logique pure : `budget`, `presence`, `projets`, `activites`, `evolution`, `performances`, `decisions`, `roles`, `rapports`
- **模块间依赖关系**: Dépend de `personnes`, `lib/permissions`, `lib/writeAccess`, `recharts` ; **dépend fortement de capacité backend inexistante**.
- **三方库引用**:
  - `recharts ^3.10` — graphiques budget/évolution
  - `@tanstack/react-query`, `@radix-ui/react-tabs`, `zod`
- **代码体量**: 38 fichiers, ~228 KB
- **质量与技术债评估**:
  - 架构合理性：Feature très riche mais bien sous-découpée (logique métier en modules purs testés).
  - 历史包袱：**Désalignement majeur front/back** — l'API n'expose que `GET/POST /departements` et l'affectation ; budget, présences, projets, rapports, décisions, objectifs n'ont **aucun** endpoint ni modèle (`aucune trace de Budget/Projet/Presence dans backend/app`). Ces écrans sont alimentés par données locales/mocks.
  - 代码活跃度：2026-10-17.
  - **定论判决：重塑提取**

### 2.5 Frontend — features/familles

- **物理落点**: `frontend/src/features/familles/` (11 fichiers)
- **功能全貌矩阵**: Liste/fiche familles, création, rôles familiaux, activités et évolution.
- **内部核心代码模块**:
  - `FamillesPage` / `FamilleDetailPage` / `FamilleFormDialog`
  - `roles`, `activites`, `evolution`, `schema`, `api`, `hooks`
- **模块间依赖关系**: Dépend de `personnes` ; **aucun modèle `Famille` côté backend**.
- **三方库引用**:
  - `@tanstack/react-query`, `react-hook-form`, `zod`, `@radix-ui/react-dialog`
- **代码体量**: 11 fichiers, ~74 KB
- **质量与技术债评估**:
  - 架构合理性：Structure identique aux autres features.
  - 历史包袱：Domaine entièrement côté client — `Famille`/`FamilleRole` inexistants en base et en API (mocks MSW uniquement).
  - 代码活跃度：2026-10-03.
  - **定论判决：重塑提取**

### 2.6 Frontend — features/roles

- **物理落点**: `frontend/src/features/roles/` (8 fichiers)
- **功能全貌矩阵**: Liste/fiche rôles, création/édition/suppression, association de permissions.
- **内部核心代码模块**:
  - `RolesPage` / `RoleDetailPage` / `RoleFormDialog`
  - `api`, `hooks`, `schema`
- **模块间依赖关系**: Consomme directement `Acces` backend (routes rôles) ; utilisé par `comptes`.
- **三方库引用**:
  - `@tanstack/react-query`, `react-hook-form`, `zod`
- **代码体量**: 8 fichiers, ~39 KB
- **质量与技术债评估**:
  - 架构合理性：Aligné avec les 5 endpoints rôles du backend.
  - 历史包袱：Faible ; attention à la duplication de routes backend lors du refactor.
  - 代码活跃度：2026-10-03.
  - **定论判决：核心基石**

### 2.7 Frontend — features/permissions

- **物理落点**: `frontend/src/features/permissions/` (10 fichiers)
- **功能全貌矩阵**: Liste permissions, création/édition/suppression, dialogue d'accès (titulaires), libellés.
- **内部核心代码模块**:
  - `PermissionsPage`, `PermissionFormDialog`, `PermissionAccesDialog`
  - `labels`, `schema`, `api`, `hooks`
- **模块间依赖关系**: Aligné sur `Acces` backend (`GET/POST/PATCH/DELETE /permissions`, `/permissions/{id}/comptes`).
- **三方库引用**:
  - `@tanstack/react-query`, `react-hook-form`, `zod`, `@radix-ui/react-dialog`
- **代码体量**: 10 fichiers, ~53 KB
- **质量与技术债评估**:
  - 架构合理性：Bonne correspondance 1:1 avec l'API.
  - 历史包袱：`labels.ts` duplique la sémantique module/action également codée côté backend.
  - 代码活跃度：2026-10-03.
  - **定论判决：核心基石**

### 2.8 Frontend — features/sites

- **物理落点**: `frontend/src/features/sites/` (7 fichiers)
- **功能全貌矩阵**: Liste des sites (églises/campus), création, formulaire.
- **内部核心代码模块**:
  - `SitesPage` / `SiteFormDialog` / `schema` / `api` / `hooks`
- **模块间依赖关系**: Aligné sur `Organisation/SiteController` (index/store seulement).
- **三方库引用**:
  - `@tanstack/react-query`, `react-hook-form`, `zod`
- **代码体量**: 7 fichiers, ~25 KB
- **质量与技术债评估**:
  - 架构合理性：Simple et cohérent.
  - 历史包袱：Backend ne fournit ni `show/update/destroy` pour un site.
  - 代码活跃度：2026-10-17.
  - **定论判决：核心基石**

### 2.9 Frontend — features/notifications

- **物理落点**: `frontend/src/features/notifications/` (13 fichiers)
- **功能全貌矩阵**: Boîte de réception, filtres, circulation, e-mails, alertes, demandes superviseur/chef.
- **内部核心代码模块**:
  - `NotificationsPage`, `store` (demandes en mémoire), `inbox`, `inboxFilter`, `circulation`, `alertes`, `email`, `useUnreadDemandes`
- **模块间依赖关系**: Dépend de `lib/writeAccess`, `features/auth/orgRoles`, `lib/permissions` ; **aucun endpoint backend**.
- **三方库引用**:
  - `zustand` (via store global), `@tanstack/react-query`
- **代码体量**: 13 fichiers, ~66 KB
- **质量与技术债评估**:
  - 架构合理性：Logique de droits correcte, mais entièrement côté client.
  - 历史包袱：**État volatile** — `store.ts` garde les demandes dans un tableau mémoire (`reset` au rechargement) ; aucune persistance, aucun modèle backend.
  - 代码活跃度：2026-10-03.
  - **定论判决：重塑提取**

### 2.10 Frontend — features/audit

- **物理落点**: `frontend/src/features/audit/` (7 fichiers)
- **功能全貌矩阵**: Liste des logs d'audit, fiche détail, libellés d'événements.
- **内部核心代码模块**:
  - `AuditPage` / `AuditDetailPage` / `labels` / `api` / `hooks`
- **模块间依赖关系**: Aligné sur `Audit/AuditLogController`.
- **三方库引用**:
  - `@tanstack/react-query`
- **代码体量**: 7 fichiers, ~17 KB
- **质量与技术债评估**:
  - 架构合理性：Lecture seule, cohérent.
  - 历史包袱：Faible.
  - 代码活跃度：2026-10-03.
  - **定论判决：核心基石**

### 3.1 Frontend — components (Design System)

- **物理落点**: `frontend/src/components/ui/` + `components/layout/` + `components/brand/`
- **功能全貌矩阵**: Primitives UI réutilisables (Button, Input, Select, Dialog, Alert, FormField), coquille applicative (AppLayout, SidebarNav, PageTransition), motif de marque (GerbeMotif).
- **内部核心代码模块**:
  - `Button`, `Input`, `Select`, `Dialog`, `Alert`, `FormField`
  - `AppLayout`, `SidebarNav`, `PageTransition`
- **模块间依赖关系**: Consommé par toutes les features ; dépend de Radix + `tailwind-merge`/`clsx`.
- **三方库引用**:
  - `@radix-ui/*` (dialog, dropdown-menu, select, tabs, toast)
  - `tailwindcss ^4.3` (via `@tailwindcss/vite`)
  - `clsx` + `tailwind-merge`, `lucide-react`
- **代码体量**: 10 fichiers, ~30 KB
- **质量与技术债评估**:
  - 架构合理性：Design system maison propre, primitives headless Radix.
  - 历史包袱：Aucun (composants récents) ; Tailwind v4 + Radix v1 = stack moderne.
  - 代码活跃度：2026-10-03.
  - **定论判决：核心基石**

### 3.2 Frontend — lib (noyau transverse)

- **物理落点**: `frontend/src/lib/` (9 fichiers)
- **功能全貌矩阵**: Client HTTP (axios + XSRF + gestion 401), normalisation d'erreurs API, catalogue de permissions, logique de droit d'écriture, codes de rôles, client React Query.
- **内部核心代码模块**:
  - `apiClient` — axios `withCredentials`, intercepteur 401 → `closeSession`
  - `apiError` — conversion uniforme des erreurs
  - `permissions` + `writeAccess` + `roleCodes` — règles d'accès front
  - `queryClient`
- **模块间依赖关系**: Dépend de `stores/authStore` ; consommé par toutes les features.
- **三方库引用**:
  - `axios ^1.20`, `@tanstack/react-query ^5.102`
- **代码体量**: 9 fichiers, ~14 KB
- **质量与技术债评估**:
  - 架构合理性：Bonne séparation transport / erreurs / autorisation.
  - 历史包袱：La logique de droits est **réimplémentée en TypeScript** (`permissions.ts`, `writeAccess.ts`) en plus du backend — risque de divergence avec le RBAC serveur.
  - 代码活跃度：2026-10-03.
  - **定论判决：核心基石**

### 3.3 Frontend — routes (guards & navigation)

- **物理落点**: `frontend/src/routes/` (8 fichiers)
- **功能全貌矩阵**: Table de routage, navigation latérale, guards `ProtectedRoute`, `PermissionRoute`, `DepartementAccessRoute`, `FamilleAccessRoute`, `PilotageDgeRoute`.
- **内部核心代码模块**:
  - `AppRoutes`, `navigation`
  - `ProtectedRoute`, `PermissionRoute`, `DepartementAccessRoute`, `FamilleAccessRoute`, `PilotageDgeRoute`
- **模块间依赖关系**: Dépend de `features/auth` et `lib/permissions` ; enveloppe toutes les pages.
- **三方库引用**:
  - `react-router-dom ^7.18`
- **代码体量**: 8 fichiers, ~15 KB
- **质量与技术债评估**:
  - 架构合理性：Guards composables et granulaires (par permission, par département, par famille, DGE).
  - 历史包袱：Autorisation **exclusivement côté client** pour l'UI (le backend ne revérifie pas le droit).
  - 代码活跃度：2026-10-17.
  - **定论判决：核心基石**

### 3.4 Frontend — mocks (MSW)

- **物理落点**: `frontend/src/mocks/` (15 fichiers) + `public/mockServiceWorker.js`
- **功能全貌矩阵**: Handlers MSW simulant toute l'API (access, audit, compte, departement, famille, permission, personne, role, site) + base fixtures + RBAC simulé.
- **内部核心代码模块**:
  - `handlers`, `browser`, `db`, `fixtures`, `rbac`, `access`, `http`
  - Handlers par domaine (`*Handlers.ts`)
- **模块间依赖关系**: Utilisé en dev (`VITE_USE_MOCKS`) et tests ; **duplique le contrat de l'API réelle**.
- **三方库引用**:
  - `msw ^2.15` — mocking réseau (dev + Vitest)
- **代码体量**: 15 fichiers, ~131 KB
- **质量与技术债评估**:
  - 架构合理性：Excellent outil de développement front sans backend.
  - 历史包袱：**Risque de dérive de contrat** — les mocks réimplémentent des domaines (familles, notifications, budget) qui n'existent pas côté serveur, ce qui masque le désalignement front/back.
  - 代码活跃度：2026-10-03.
  - **定论判决：提纯合并**

### 3.5 Frontend — types (contrat API)

- **物理落点**: `frontend/src/types/api.ts` (généré) + `types/index.ts`
- **功能全貌矩阵**: Types TypeScript générés depuis `openapi/openapi-phase-0.yaml` (`npm run api:types`).
- **内部核心代码模块**:
  - `types/api.ts` — types OpenAPI générés
  - `types/index.ts` — types applicatifs
- **模块间依赖关系**: Produit par `openapi-typescript` à partir du contrat OpenAPI du backend (l5-swagger).
- **三方库引用**:
  - `openapi-typescript ^7.13` — génération
- **代码体量**: 2 fichiers
- **质量与技术债评估**:
  - 架构合理性：Contrat typé de bout en bout (très bon point pour la fiabilité).
  - 历史包袱：Le fichier OpenAPI source (« phase 0 ») doit être régénéré après chaque évolution backend, sinon drift silencieux.
  - 代码活跃度：Non daté (généré).
  - **定论判决：核心基石**

### 3.6 Frontend — pages

- **物理落点**: `frontend/src/pages/` (4 fichiers)
- **功能全貌矩阵**: Tableau de bord, page interdite (403), page introuvable (404), page « bientôt disponible ».
- **内部核心代码模块**:
  - `DashboardPage`, `ForbiddenPage`, `NotFoundPage`, `ComingSoonPage`
- **模块间依赖关系**: Dépend de `components/layout` et `recharts` (dashboard) ; monté par `routes`.
- **三方库引用**:
  - `recharts ^3.10` — KPI/graphiques du dashboard
- **代码体量**: 4 fichiers, ~5 KB
- **质量与技术债评估**:
  - 架构合理性：Clair et minimal.
  - 历史包袱：Faible.
  - 代码活跃度：2026-10-03.
  - **定论判决：核心基石**

---

## 三、资产定级表

| `模块/目录` | `核心功能` | `三方依赖（版本）` | `上下游依赖` | `代码活跃度` | `质量点评` | `判决` |
|---|---|---|---|---|---|---|
| backend/Auth | Sessions Sanctum, login/logout/me | Sanctum 4.3, Laravel 13 | amont: User ; aval: toute la SPA | Récent | Propre, throttle OK ; `User.name` redondant | 核心基石 |
| backend/Acces | RBAC rôles/permissions/affectations | Spatie Permission 8.3, QueryBuilder 7.3 | aval: frontend permissions/roles | Très récent | Service clean MAIS autorisation par route absente | 核心基石 |
| backend/Identite | Personnes & comptes | Intervention Image 4.3, Flysystem S3 3.35 | aval: Acces, Organisation, Audit | Récent | Intégrité OK ; routes personnes dupliquées | 核心基石 |
| backend/Organisation | Sites & départements | QueryBuilder 7.3 | amont: Identite ; aval: départements front | Récent | API plus pauvre que la SPA (pas de show/update) | 核心基石 |
| backend/Audit | Journal d'audit | Owen-It Auditing 14 | transverse | Récent | Lecture seule (bon) ; 2 routes synonymes | 核心基石 |
| backend API Layer | routes/api.php + OpenAPI | l5-swagger 11.1 | contrat de tous les modules | Actif | Routes dupliquées, pas de middleware permission | 提纯合并 |
| backend/Tests | Tests Feature/Unit | PHPUnit 12.5, Mockery 1.6 | vérifie l'API | Actif | Bonne couverture RBAC ; pas de tests d'autorisation | 核心基石 |
| frontend/features/auth | Login, session, scope d'accès | Zustand 5, RHF 7.8, Zod 4.5 | pilote tous les guards | 2026-10-03 | `jwt-decode` inutile (auth cookie) | 核心基石 |
| frontend/features/personnes | Liste/fiche, doublons, photos, print | React Query 5, Table 9, Dropzone 20 | dépend familles & API personnes | 2026-10-17 | Riche, testé ; photos non persistées en base | 核心基石 |
| frontend/features/comptes | Comptes + affectation rôles | React Query, Radix Dialog, RHF, Zod | dépend roles/permissions | 2026-10-17 | Cohérent ; 3 routes rôles dupliquées côté API | 核心基石 |
| frontend/features/departements | Fiche + budget/présence/projets/DGE | Recharts 3.10, React Query, Radix Tabs | dépend personnes ; API incomplète | 2026-10-17 | Désalignement majeur : 7 sous-domaines sans backend | 重塑提取 |
| frontend/features/familles | Familles, rôles familiaux, activités | React Query, RHF, Zod, Radix | dépend personnes ; pas de modèle backend | 2026-10-03 | Domaine 100% client (mocks) | 重塑提取 |
| frontend/features/roles | CRUD rôles + permissions | React Query, RHF, Zod | aligné API Acces | 2026-10-03 | 1:1 avec l'API, simple | 核心基石 |
| frontend/features/permissions | CRUD permissions + titulaires | React Query, RHF, Zod, Radix | aligné API Acces | 2026-10-03 | 1:1 avec l'API ; labels dupliquent le backend | 核心基石 |
| frontend/features/sites | Liste/création sites | React Query, RHF, Zod | aligné API Organisation | 2026-10-17 | Simple ; backend sans update/delete | 核心基石 |
| frontend/features/notifications | Inbox, demandes superviseur | Zustand, React Query | dépend auth/permissions ; **pas d'API** | 2026-10-03 | État 100% mémoire, perdu au reload | 重塑提取 |
| frontend/features/audit | Liste/détail logs | React Query | aligné API Audit | 2026-10-03 | Lecture seule, propre | 核心基石 |
| frontend/components | Design system + layout + marque | Radix, Tailwind 4, clsx/tailwind-merge, lucide | consommé par toutes les features | 2026-10-03 | Design system moderne et cohérent | 核心基石 |
| frontend/lib | apiClient, erreurs, permissions, droits | axios 1.20, React Query 5 | cœur transverse | 2026-10-03 | Bon transport ; droits dupliqués du serveur | 核心基石 |
| frontend/routes | Routing + guards d'accès | react-router-dom 7.18 | dépend auth/permissions | 2026-10-17 | Guards granulaires mais client-only | 核心基石 |
| frontend/mocks | MSW : simulation complète API | MSW 2.15 | dev + tests | 2026-10-03 | Masque le désalignement front/back | 提纯合并 |
| frontend/types | Types générés OpenAPI | openapi-typescript 7.13 | contrat backend | Généré | Contrat typé bout-en-bout | 核心基石 |
| frontend/pages | Dashboard, 403, 404, ComingSoon | Recharts 3.10 | dépend layout | 2026-10-03 | Minimal et clair | 核心基石 |

---

## 附录：三方依赖清单

| `库名` | `版本` | `位置` | `体积` | `被引用模块` | `用途` | `版本评估` |
|---|---|---|---|---|---|---|
| laravel/framework | ^13.17 | backend/vendor | — | Tous modules backend | Socle HTTP/ORM/queue | À jour |
| laravel/sanctum | ^4.3 | backend/vendor | — | Auth | Auth SPA par cookie | À jour |
| spatie/laravel-permission | ^8.3 | backend/vendor | — | Acces | Rôles/permissions | À jour |
| spatie/laravel-query-builder | ^7.3 | backend/vendor | — | Acces, Organisation | Filtres/tri des listes | À jour |
| owen-it/laravel-auditing | ^14.0 | backend/vendor | — | Audit | Audit automatique Eloquent | À jour |
| darkaonline/l5-swagger | ^11.1 | backend/vendor + resources/views/vendor | 6.14 KB (vues) | API Layer | OpenAPI/Swagger | À jour |
| intervention/image | ^4.3 | backend/vendor | — | Identite | Traitement photos | À jour |
| league/flysystem-aws-s3-v3 | ^3.35 | backend/vendor | — | Identite | Stockage S3/MinIO | À jour |
| predis/predis | ^3.6 | backend/vendor | — | Cache/queue/session | Client Redis | À jour |
| phpunit/phpunit | ^12.5 | backend/vendor (dev) | — | Tests | Exécution tests | À jour |
| laravel/pint | ^1.27 | backend/vendor (dev) | — | Qualité | Formatter PHP | À jour |
| react / react-dom | ^19.2 | frontend/node_modules | — | Tout le frontend | UI runtime | À jour |
| react-router-dom | ^7.18 | frontend/node_modules | — | routes | Routing SPA | À jour |
| @tanstack/react-query | ^5.102 | frontend/node_modules | — | Toutes features | Data fetching/cache | À jour |
| @tanstack/react-table | ^9.2 | frontend/node_modules | — | personnes | Tableaux | À jour |
| axios | ^1.20 | frontend/node_modules | — | lib/apiClient | Client HTTP | À jour |
| zod | ^4.5 | frontend/node_modules | — | Formulaires | Validation | À jour |
| react-hook-form | ^7.87 | frontend/node_modules | — | Formulaires | Gestion formulaires | À jour |
| zustand | ^5.0 | frontend/node_modules | — | auth, notifications | State global | À jour |
| @radix-ui/* | ^1.x | frontend/node_modules | — | components, dialogs | Primitives a11y | À jour |
| tailwindcss | ^4.3 | frontend/node_modules | — | components | Styles utilitaires | À jour |
| recharts | ^3.10 | frontend/node_modules | — | departements, pages | Graphiques | À jour |
| msw | ^2.15 | frontend/node_modules (dev) | — | mocks, tests | Mock réseau | À jour |
| vitest | ^5.0 | frontend/node_modules (dev) | — | 33 tests front | Tests unitaires | À jour |
| dompurify | ^3.4 | frontend/node_modules | — | (sécurité rendu) | Assainissement HTML | À jour |
| jwt-decode | ^4.0 | frontend/node_modules | — | auth | Décodage JWT | **Inutile** (auth par cookie, pas de JWT) |

---

## 审计总结

### 项目整体画像

1. Monorepo à deux « sites » : backend Laravel 11 (API REST versionnée `/api/v1`) et frontend React 19/TypeScript/Vite, orchestrés par Docker Compose (PostgreSQL 16, Redis 7, MinIO, Mailpit).
2. Répartition techno : C/C++ 0 文件, Java/Android 0 文件, iOS 0 文件, Web/JS/TS 184 文件 côté frontend ; backend 92 fichiers PHP.
3. Trois bibliothèques transverses structurent le domaine : Spatie Permission (RBAC), owen-it Auditing (journal), l5-swagger (contrat OpenAPI), avec un typage bout-en-bout généré (`types/api.ts`).
4. Frontend nettement en avance sur le backend : la SPA expose 10 features alors que l'API n'en couvre réellement que 5 (auth, acces, identite, organisation, audit).
5. Qualité globale élevée sur les modules alignés : séparation contrôleur/service/resource, validation Zod/RHF côté client, FormRequests côté serveur, tests des deux côtés.
6. Trois « bibliothèques tierces » embarquées côté backend représentent 三方库约 111 MB (dossier `vendor/`, 14 774 fichiers) — normal pour Laravel, mais 95 % du dépôt.

### 关键风险

1. **Autorisation non appliquée côté serveur** — tous les `FormRequest::authorize()` renvoient `true` et les routes ne portent que `auth:sanctum` ; l'accès dépend de guards *client*. Toute personne authentifiée peut appeler les endpoints de gestion des rôles/permissions/comptes. Risque IDOR/élévation de privilèges.
2. **Désalignement front/back majeur** — `departements` (budget, présence, projets, rapports, décisions, objectifs), `familles` et `notifications` consomment des domaines sans modèle ni endpoint backend ; ces écrans s'appuient sur des mocks/données locales.
3. **État volatile des notifications** — `features/notifications/store.ts` conserve les demandes dans un tableau mémoire, remis à zéro à chaque rechargement : aucune persistance.
4. **Routes API dupliquées** — `/personnes` vs `/identite/personnes`, `/comptes` vs `/identite/comptes`, 3 variantes de `/comptes/{user}/roles`, `/audit-logs` vs `/audit/logs`, `POST /personnes/{personne}/departements` déclarée 2×.
5. **Logique d'autorisation dupliquée** — `lib/permissions.ts` et `lib/writeAccess.ts` réimplémentent le RBAC en TypeScript, en parallèle du backend : risque de divergence silencieuse.
6. **Secrets/infra en clair** — `docker-compose.yml` et `.env.example` contiennent des identifiants par défaut triviaux (`erp_password`, `redis_password`, `minio_secret`, `admin/admin`), et `APP_DEBUG=true` ; **acceptables en local, interdits en production**.
7. **Dette de contrat** — `types/api.ts` généré depuis un OpenAPI « phase 0 » doit être régénéré à chaque évolution backend, sinon drift de types invisible.
8. **Dépendance inutile** — `jwt-decode` embarqué alors que l'authentification est par cookie Sanctum sans JWT.

### 优先行动建议

1. **P0 — Sécuriser l'autorisation** : ajouter des middlewares/policies Laravel par route (permission Spatie requise par endpoint) et faire retourner un vrai verdict aux `authorize()` ; couvrir par des tests Feature « accès refusé ».
2. **P0 — Ne pas exposer les écrans sans backend** : soit masquer/flaguer les features sans API (budget, présence, projets, familles, notifications) derrière une feature-flag, soit prioriser leurs endpoints.
3. **P1 — Consolider le routage** : supprimer les routes dupliquées et figer un nommage unique (`/identite/*` ou `/personnes|comptes`, pas les deux) ; documenter dans `routes/api.php`.
4. **P1 — Persister les notifications** : créer modèle + endpoints (ou retirer la feature) pour sortir de l'état mémoire.
5. **P1 — Unifier le modèle d'identité** : supprimer `User.name` au profit de `Personne.nom`, et faire dériver les droits front du serveur (endpoint d'en-tête de capacités) plutôt que de réimplémenter le RBAC.
6. **P2 — Durcir l'infra** : sortir les secrets du compose (variables d'environnement / `.env` non versionné), `APP_DEBUG=false` en prod, et ajouter un `composer audit` / `npm audit` au pipeline.
7. **P2 — Industrialiser le contrat** : régénérer `types/api.ts` en CI et faire échouer le build si le contrat OpenAPI change sans régénération ; retirer `jwt-decode`.
8. **P2 — Nettoyage** : purger `storage/` des artefacts (`api-docs`, logs, cache) et vérifier `.gitignore`.
