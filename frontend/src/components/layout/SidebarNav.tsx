import { useId, useMemo, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { ChevronDown, Heart, Layers, UsersRound } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { cn } from '@/lib/cn'
import { canSeeAllUnits, canSeePilotageDge, hasEffectivePermission, isMembreDge, isPastoralRole, isSupervisionDisciple } from '@/features/auth/orgRoles'
import { applicationPageFromPath, useApplicationPageAccess } from '@/features/auth/applicationPageAccess'
import { PERMISSIONS } from '@/lib/permissions'
import type { ApplicationPageId } from '@/features/auth/unitPageAccess'
import { useCurrentUser, useSessionProfil } from '@/stores/authStore'
import { useAccessScope } from '@/features/auth/accessScope'
import { useUnreadDemandes } from '@/features/notifications/useUnreadDemandes'
import { useDepartements, useDepartementsByIds } from '@/features/departements/hooks'
import { canAccessDepartementUnit } from '@/features/departements/roles'
import { useFamilles, useFamillesByIds } from '@/features/familles/hooks'
import { canAccessFamilleUnit } from '@/features/familles/roles'
import { usePersonneAffectations, usePersonneFamilles } from '@/features/personnes/hooks'
import { listFamillesDiscipleResponsable, listFamillesDisciples } from '@/features/familles-disciples/api'
import { isNavGroup, navigation, type NavItem } from '@/routes/navigation'

type SidebarNavProps = {
  onNavigate?: () => void
  collapsed?: boolean
}

function linkClassName(isActive: boolean, collapsed?: boolean) {
  return cn(
    'flex items-center rounded-lg text-sm font-medium transition-[color,background-color,transform] duration-200 ease-out',
    collapsed ? 'justify-center px-0 py-2.5' : 'gap-3 px-3 py-2',
    isActive ? 'bg-white/12 text-white' : 'text-white/70 hover:bg-white/8 hover:text-white',
  )
}

function NavItemLink({
  item,
  onNavigate,
  nested,
  collapsed,
}: {
  item: NavItem
  onNavigate?: () => void
  nested?: boolean
  collapsed?: boolean
}) {
  const Icon = item.icon
  const unread = useUnreadDemandes()
  const showBadge = item.to === '/notifications' && unread > 0
  return (
    <NavLink
      to={item.to}
      end={item.end ?? item.to === '/'}
      title={collapsed ? item.label : undefined}
      onClick={onNavigate}
      className={({ isActive }) => cn(linkClassName(isActive, collapsed), nested && !collapsed && 'pl-10')}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      <span className={cn(collapsed ? 'sr-only' : 'flex-1')}>{item.label}</span>
      {showBadge && (
        <span className="rounded-full bg-gerbe-or px-1.5 py-0.5 text-[10px] font-semibold text-brand-950">
          {unread}
        </span>
      )}
      {item.soon && !collapsed && (
        <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-white/55 uppercase">
          Bientôt
        </span>
      )}
    </NavLink>
  )
}

function isChildActive(pathname: string, item: NavItem) {
  if (item.end) return pathname === item.to
  return pathname === item.to || pathname.startsWith(`${item.to}/`)
}

function groupIdFromPath(pathname: string): string | null {
  if (pathname === '/departements' || pathname.startsWith('/departements/')) return 'departements'
  if (pathname === '/familles' || pathname.startsWith('/familles/')) return 'familles'
  if (pathname === '/familles-disciples' || pathname.startsWith('/familles-disciples/')) return 'familles-disciples'
  if (
    pathname.startsWith('/comptes') ||
    pathname.startsWith('/roles') ||
    pathname.startsWith('/permissions') ||
    pathname.startsWith('/audit')
  ) {
    return 'administration'
  }
  return null
}

function CollapsibleNavGroup({
  id,
  label,
  icon: Icon,
  open,
  onToggle,
  children,
  onNavigate,
}: {
  id: string
  label: string
  icon: NavItem['icon']
  open: boolean
  onToggle: (id: string) => void
  children: NavItem[]
  onNavigate?: () => void
}) {
  const location = useLocation()
  const panelId = useId()
  const childActive = children.some((item) => isChildActive(location.pathname, item))

  return (
    <div className="flex flex-col gap-0.5">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => onToggle(id)}
        className={cn(
          'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-200',
          childActive ? 'text-white' : 'text-white/70 hover:bg-white/8 hover:text-white',
        )}
      >
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        <span className="flex-1 text-left">{label}</span>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>
      <div
        id={panelId}
        className="nav-accordion"
        data-open={open}
        aria-hidden={!open}
        inert={!open || undefined}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="flex flex-col gap-0.5">
            {children.map((item) => (
              <NavItemLink key={item.to} item={item} onNavigate={onNavigate} nested />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function DepartementsNav({
  onNavigate,
  collapsed,
  open,
  onToggle,
  canAccessList,
  canAccessSuivi,
  canAccessReports,
}: {
  onNavigate?: () => void
  collapsed?: boolean
  open: boolean
  onToggle: (id: string) => void
  canAccessList: boolean
  canAccessSuivi: boolean
  canAccessReports: boolean
}) {
  const user = useCurrentUser()
  const userPermissions = useCurrentUser()?.permissions ?? []
  const sessionPermissions =
    (useSessionProfil() as { permissions?: string[] } | null)?.permissions ?? []
  const permissions = userPermissions.length > 0 ? userPermissions : sessionPermissions  
  const pastoralRole = isPastoralRole(user)
  const hasPermission = (code: string) => hasEffectivePermission(user, code, permissions)
  const canManageAll =
    hasPermission(PERMISSIONS.DEPARTEMENTS_UPDATE) ||
    hasPermission(PERMISSIONS.DEPARTEMENTS_CREATE)
  const canSeeCatalog =
    !pastoralRole && !isMembreDge(user) && hasPermission(PERMISSIONS.DEPARTEMENTS_READ) && canAccessList
  const affectationsQuery = usePersonneAffectations(user?.personne.idPersonne)
  const ledIds = useMemo(
    () =>
      new Set(
        (affectationsQuery.data ?? [])
          .filter((affectation) => affectation.actif && canAccessDepartementUnit(affectation.fonction))
          .map((affectation) => affectation.idDepartement),
      ),
    [affectationsQuery.data],
  )
  const departementsQuery = useDepartements({ page: 1, limit: 100 }, canSeeCatalog)
  const ledDepartementQueries = useDepartementsByIds(canSeeCatalog ? [] : [...ledIds])
  const catalog = canSeeCatalog
    ? (departementsQuery.data?.data ?? [])
    : ledDepartementQueries.flatMap((query) => (query.data ? [query.data] : []))
  const departmentLinks: NavItem[] = (pastoralRole ? [] : catalog)
    .filter((departement) => departement.actif)
    .filter((departement) => canManageAll || ledIds.has(departement.idDepartement))
    .map((departement) => ({
      to: `/departements/${departement.idDepartement}`,
      label: departement.nom,
      icon: Layers,
    }))
  const loadingDepartments = canSeeCatalog
    ? departementsQuery.isLoading
    : affectationsQuery.isLoading || ledDepartementQueries.some((query) => query.isLoading)
  const canOpenDgePage =
    canSeePilotageDge(user) && (canAccessSuivi || canAccessReports)
  const canOpenPage =
    canAccessList || canOpenDgePage || departmentLinks.length > 0 || loadingDepartments
  if (!canOpenPage) return null
  const showParent = canAccessList || canOpenDgePage

  const parentTarget = canAccessList
    ? '/departements'
    : canSeePilotageDge(user) && canAccessSuivi
      ? '/departements/suivi'
      : canSeePilotageDge(user) && canAccessReports
        ? '/departements/rapports'
        : departmentLinks[0]?.to ?? '/departements'
  const parentItem: NavItem = { to: parentTarget, label: 'Départements', icon: Layers }
  const panelId = 'departements-nav-list'

  if (!showParent) {
    return (
      <>
        {departmentLinks.map((item) => (
          <NavItemLink key={item.to} item={item} onNavigate={onNavigate} collapsed={collapsed} />
        ))}
      </>
    )
  }

  if (collapsed) {
    return (
      <>
        <NavItemLink item={parentItem} onNavigate={onNavigate} collapsed />
        {departmentLinks.map((item) => (
          <NavItemLink key={item.to} item={item} onNavigate={onNavigate} collapsed />
        ))}
      </>
    )
  }

  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center gap-0.5">
        <NavLink
          to={parentItem.to}
          onClick={onNavigate}
          className={({ isActive }) => cn(linkClassName(isActive), 'min-w-0 flex-1')}
        >
          <Layers className="size-4 shrink-0" aria-hidden="true" />
          <span className="flex-1">Départements</span>
        </NavLink>
        {(departmentLinks.length > 0 || loadingDepartments) && (
          <button
            type="button"
            aria-label={open ? 'Masquer les départements créés' : 'Afficher les départements créés'}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => onToggle('departements')}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/8 hover:text-white"
          >
            <ChevronDown
              className={cn(
                'size-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
                open && 'rotate-180',
              )}
              aria-hidden="true"
            />
          </button>
        )}
      </div>
      <div
        id={panelId}
        className="nav-accordion"
        data-open={open}
        aria-hidden={!open}
        inert={!open || undefined}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="flex flex-col gap-0.5">
            {departmentLinks.map((item) => (
              <NavItemLink key={item.to} item={item} onNavigate={onNavigate} nested />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function FamillesNav({
  onNavigate,
  collapsed,
  open,
  onToggle,
  canAccessList,
  canAccessSuivi,
  canAccessReports,
}: {
  onNavigate?: () => void
  collapsed?: boolean
  open: boolean
  onToggle: (id: string) => void
  canAccessList: boolean
  canAccessSuivi: boolean
  canAccessReports: boolean
}) {
  const user = useCurrentUser()
  const userPermissions = useCurrentUser()?.permissions ?? []
  const sessionPermissions =
    (useSessionProfil() as { permissions?: string[] } | null)?.permissions ?? []
  const permissions = userPermissions.length > 0 ? userPermissions : sessionPermissions  
  const pastoralRole = isPastoralRole(user)
  const hasPermission = (code: string) => hasEffectivePermission(user, code, permissions)
  const canManageAll =
    hasPermission(PERMISSIONS.FAMILLES_UPDATE) ||
    hasPermission(PERMISSIONS.FAMILLES_CREATE)
  const canManageCatalog = canSeeAllUnits(user) || hasPermission(PERMISSIONS.FAMILLES_CREATE)
  const canSeeCatalog =
    !pastoralRole && !isMembreDge(user) && hasPermission(PERMISSIONS.FAMILLES_READ) &&
    canManageCatalog
  const affectationsQuery = usePersonneFamilles(user?.personne.idPersonne)
  const ledIds = useMemo(
    () =>
      new Set(
        (affectationsQuery.data ?? [])
          .filter((affectation) => affectation.actif && canAccessFamilleUnit(affectation.fonction))
          .map((affectation) => affectation.idFamille),
      ),
    [affectationsQuery.data],
  )
  const famillesQuery = useFamilles({ page: 1, limit: 100 }, canSeeCatalog)
  const ledFamilleQueries = useFamillesByIds(canSeeCatalog ? [] : [...ledIds])
  const catalog = canSeeCatalog
    ? (famillesQuery.data?.data ?? [])
    : ledFamilleQueries.flatMap((query) => (query.data ? [query.data] : []))
  const familleLinks: NavItem[] = (pastoralRole ? [] : catalog)
    .filter((famille) => famille.actif)
    .filter((famille) => canManageAll || ledIds.has(famille.idFamille))
    .map((famille) => ({
      to: `/familles/${famille.idFamille}`,
      label: famille.nom,
      icon: Heart,
    }))
  const loadingFamilies = canSeeCatalog
    ? famillesQuery.isLoading
    : affectationsQuery.isLoading || ledFamilleQueries.some((query) => query.isLoading)
  const canAccessFamilyList =
    canAccessList && (pastoralRole || canSeeAllUnits(user) || hasPermission(PERMISSIONS.FAMILLES_CREATE))
  const canOpenDgePage =
    canSeePilotageDge(user) && (canAccessSuivi || canAccessReports)
  const canOpenPage =
    canAccessFamilyList || canOpenDgePage || familleLinks.length > 0
  if (!canOpenPage) return null

  // Un responsable de famille (hors gestion du catalogue) ne voit que ses familles.
  if (!canAccessFamilyList && !canOpenDgePage && familleLinks.length > 0) {
    return (
      <>
        {familleLinks.map((item) => (
          <NavItemLink key={item.to} item={item} onNavigate={onNavigate} collapsed={collapsed} />
        ))}
      </>
    )
  }

  const parentTarget = canAccessFamilyList
    ? '/familles'
    : canSeePilotageDge(user) && canAccessSuivi
      ? '/familles/suivi'
      : canSeePilotageDge(user) && canAccessReports
        ? '/familles/rapports'
        : familleLinks[0]?.to ?? '/familles'
  const parentItem: NavItem = {
    to: parentTarget,
    label: "Familles d'impact",
    icon: Heart,
  }
  const panelId = 'familles-nav-list'

  if (collapsed) {
    return (
      <>
        <NavItemLink item={parentItem} onNavigate={onNavigate} collapsed />
        {familleLinks.map((item) => (
          <NavItemLink key={item.to} item={item} onNavigate={onNavigate} collapsed />
        ))}
      </>
    )
  }

  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center gap-0.5">
        <NavLink
          to={parentItem.to}
          onClick={onNavigate}
          className={({ isActive }) => cn(linkClassName(isActive), 'min-w-0 flex-1')}
        >
          <Heart className="size-4 shrink-0" aria-hidden="true" />
          <span className="flex-1">Familles d'impact</span>
        </NavLink>
        {(familleLinks.length > 0 || loadingFamilies) && (
          <button
            type="button"
            aria-label={open ? 'Masquer les familles créées' : 'Afficher les familles créées'}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => onToggle('familles')}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/8 hover:text-white"
          >
            <ChevronDown
              className={cn(
                'size-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
                open && 'rotate-180',
              )}
              aria-hidden="true"
            />
          </button>
        )}
      </div>
      <div
        id={panelId}
        className="nav-accordion"
        data-open={open}
        aria-hidden={!open}
        inert={!open || undefined}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="flex flex-col gap-0.5">
            {familleLinks.map((item) => (
              <NavItemLink key={item.to} item={item} onNavigate={onNavigate} nested />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function FamillesDisciplesNav({
  onNavigate,
  collapsed,
  open,
  onToggle,
  canAccessPage,
}: {
  onNavigate?: () => void
  collapsed?: boolean
  open: boolean
  onToggle: (id: string) => void
  canAccessPage: boolean
}) {
  const user = useCurrentUser()
  const userPermissions = user?.permissions ?? []
  const sessionPermissions =
    (useSessionProfil() as { permissions?: string[] } | null)?.permissions ?? []
  const permissions = userPermissions.length > 0 ? userPermissions : sessionPermissions
  const pastoralRole = isPastoralRole(user)
  const hasPermission = (code: string) => hasEffectivePermission(user, code, permissions)
  const canManageAll =
    hasPermission(PERMISSIONS.DISCIPLES_UPDATE) ||
    hasPermission(PERMISSIONS.DISCIPLES_CREATE)
  const peutLireDisciplines = hasPermission(PERMISSIONS.DISCIPLES_READ) && canAccessPage
  const estSupervisionDisciple = isSupervisionDisciple(user)
  const canSeeCatalog = !pastoralRole && !isMembreDge(user) && peutLireDisciplines && canManageAll

  // Récupérer la famille dont l'utilisateur est responsable
  const responsableFamilleQuery = useQuery({
    queryKey: ['famille-disciple-responsable', user?.personne.idPersonne],
    queryFn: () => listFamillesDiscipleResponsable(user?.personne.idPersonne ?? ''),
    enabled:
      Boolean(user?.personne.idPersonne) &&
      !pastoralRole &&
      peutLireDisciplines &&
      !estSupervisionDisciple,
    staleTime: 30_000,
  })

  // Récupérer toutes les familles si l'utilisateur peut tout voir
  const allFamiliesQuery = useQuery({
    queryKey: ['familles-disciples'],
    queryFn: listFamillesDisciples,
    enabled: canSeeCatalog,
    staleTime: 30_000,
  })

  const responsableFamilles = responsableFamilleQuery.data ?? []
  const userFamilyIds = responsableFamilles.map((famille) => famille.idFamilleDisciple)
  const allFamilies = (allFamiliesQuery.data?.data ?? []).filter((f) => f.statut === 'actif')

  // Pendant la résolution de la famille responsable, ne pas afficher le catalogue générique.
  if (
    !pastoralRole &&
    !estSupervisionDisciple &&
    peutLireDisciplines &&
    responsableFamilleQuery.isLoading
  ) {
    return null
  }

  // Construire les liens vers les familles
  const familleLinks: NavItem[] = []
  if (canSeeCatalog) {
    // L'utilisateur peut voir toutes les familles
    allFamilies.forEach((famille) => {
      familleLinks.push({
        to: `/familles-disciples/${famille.idFamilleDisciple}`,
        label: famille.nom,
        icon: UsersRound,
      })
    })
  } else if (userFamilyIds.length > 0) {
    // L'utilisateur est responsable de familles spécifiques
    responsableFamilles.forEach((famille) => {
      familleLinks.push({
        to: `/familles-disciples/${famille.idFamilleDisciple}`,
        label: famille.nomFamilleDisciple,
        icon: UsersRound,
      })
    })
  }

  const loadingFamilies = canSeeCatalog
    ? allFamiliesQuery.isLoading
    : responsableFamilleQuery.isLoading

  // Sans pilotage ni famille responsable, disciples.read seul (ex. fiche personne) n'ouvre pas le module.
  const canOpenPage =
    canAccessPage && (canSeeCatalog || estSupervisionDisciple || familleLinks.length > 0)
  if (!canOpenPage) return null

  // Un responsable de famille (hors rôles de supervision) ne voit que ses familles.
  const estResponsableUnique = !pastoralRole && !estSupervisionDisciple && responsableFamilles.length > 0
  if (estResponsableUnique) {
    return (
      <>
        {responsableFamilles.map((famille) => (
          <NavItemLink
            key={famille.idFamilleDisciple}
            item={{
              to: `/familles-disciples/${famille.idFamilleDisciple}`,
              label: famille.nomFamilleDisciple,
              icon: UsersRound,
            }}
            onNavigate={onNavigate}
            collapsed={collapsed}
          />
        ))}
      </>
    )
  }

  const parentTarget = '/familles-disciples'
  const parentItem: NavItem = {
    to: parentTarget,
    label: 'Familles des Disciples',
    icon: UsersRound,
  }
  const panelId = 'familles-disciples-nav-list'

  if (collapsed) {
    return (
      <>
        <NavItemLink item={parentItem} onNavigate={onNavigate} collapsed />
        {familleLinks.map((item) => (
          <NavItemLink key={item.to} item={item} onNavigate={onNavigate} collapsed />
        ))}
      </>
    )
  }

  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center gap-0.5">
        <NavLink
          to={parentItem.to}
          onClick={onNavigate}
          className={({ isActive }) => cn(linkClassName(isActive), 'min-w-0 flex-1')}
        >
          <UsersRound className="size-4 shrink-0" aria-hidden="true" />
          <span className="flex-1">Familles des Disciples</span>
        </NavLink>
        {(familleLinks.length > 0 || loadingFamilies) && (
          <button
            type="button"
            aria-label={open ? 'Masquer les familles créées' : 'Afficher les familles créées'}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => onToggle('familles-disciples')}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/8 hover:text-white"
          >
            <ChevronDown
              className={cn(
                'size-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
                open && 'rotate-180',
              )}
              aria-hidden="true"
            />
          </button>
        )}
      </div>
      <div
        id={panelId}
        className="nav-accordion"
        data-open={open}
        aria-hidden={!open}
        inert={!open || undefined}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="flex flex-col gap-0.5">
            {familleLinks.map((item) => (
              <NavItemLink key={item.to} item={item} onNavigate={onNavigate} nested />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export function SidebarNav({ onNavigate, collapsed = false }: SidebarNavProps) {
  const location = useLocation()
  const user = useCurrentUser()
  const userPermissions = user?.permissions ?? []
  const sessionPermissions =
    (useSessionProfil() as { permissions?: string[] } | null)?.permissions ?? []
  const permissions = userPermissions.length > 0 ? userPermissions : sessionPermissions  
  const hasPermission = (code: string) => hasEffectivePermission(user, code, permissions)
  const { isScoped } = useAccessScope()
  const applicationPageAccess = useApplicationPageAccess()
  const routeGroupId = groupIdFromPath(location.pathname)
  const [manualOpen, setManualOpen] = useState<{ path: string; id: string | null } | null>(null)
  const openGroupId =
    manualOpen && manualOpen.path === location.pathname ? manualOpen.id : routeGroupId

  const toggleGroup = (id: string) => {
    setManualOpen({
      path: location.pathname,
      id: openGroupId === id ? null : id,
    })
  }

  const canSee = (item: NavItem) => {
    if (isScoped && (item.to === '/' || item.to === '/personnes')) return false
    const requiredPermissions = item.permission
      ? Array.isArray(item.permission)
        ? item.permission
        : [item.permission]
      : []
    if (requiredPermissions.length > 0 && !requiredPermissions.some(hasPermission)) return false
    const page = applicationPageFromPath(item.to)
    return page === null || applicationPageAccess.canView(page as ApplicationPageId)
  }

  return (
    <nav aria-label="Navigation principale" className="flex flex-col gap-1">
      {navigation.map((entry) => {
        if (isNavGroup(entry) && entry.id === 'departements') {
          const canAccessDepartmentRoutes =
            hasPermission(PERMISSIONS.DEPARTEMENTS_READ) ||
            hasPermission(PERMISSIONS.ROLES_MANAGE)
          return (
            <DepartementsNav
              key={entry.id}
              onNavigate={onNavigate}
              collapsed={collapsed}
              open={openGroupId === entry.id}
              onToggle={toggleGroup}
              canAccessList={canAccessDepartmentRoutes && applicationPageAccess.canView('departements')}
              canAccessSuivi={canAccessDepartmentRoutes && applicationPageAccess.canView('departements-suivi')}
              canAccessReports={canAccessDepartmentRoutes && applicationPageAccess.canView('departements-rapports')}
            />
          )
        }

        if (isNavGroup(entry) && entry.id === 'familles') {
          return (
            <FamillesNav
              key={entry.id}
              onNavigate={onNavigate}
              collapsed={collapsed}
              open={openGroupId === entry.id}
              onToggle={toggleGroup}
              canAccessList={hasPermission(PERMISSIONS.FAMILLES_READ) && applicationPageAccess.canView('familles')}
              canAccessSuivi={hasPermission(PERMISSIONS.FAMILLES_READ) && applicationPageAccess.canView('familles-suivi')}
              canAccessReports={hasPermission(PERMISSIONS.FAMILLES_READ) && applicationPageAccess.canView('familles-rapports')}
            />
          )
        }

        if (isNavGroup(entry) && entry.id === 'familles-disciples') {
          return (
            <FamillesDisciplesNav
              key={entry.id}
              onNavigate={onNavigate}
              collapsed={collapsed}
              open={openGroupId === entry.id}
              onToggle={toggleGroup}
              canAccessPage={applicationPageAccess.canView('familles-disciples')}
            />
          )
        }

        if (isNavGroup(entry)) {
          const children = entry.children.filter(canSee)
          if (children.length === 0) return null
          if (collapsed) {
            return children.map((item) => (
              <NavItemLink key={item.to} item={item} onNavigate={onNavigate} collapsed />
            ))
          }
          return (
            <CollapsibleNavGroup
              key={entry.id}
              id={entry.id}
              label={entry.label}
              icon={entry.icon}
              open={openGroupId === entry.id}
              onToggle={toggleGroup}
              onNavigate={onNavigate}
            >
              {children}
            </CollapsibleNavGroup>
          )
        }

        if (!canSee(entry)) return null
        return <NavItemLink key={entry.to} item={entry} onNavigate={onNavigate} collapsed={collapsed} />
      })}
    </nav>
  )
}
