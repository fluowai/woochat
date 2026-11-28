"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { useTotalUnread } from "@/hooks/use-total-unread";
import { useUnreadNotifications } from "@/hooks/use-unread-notifications";
import { WootechLogo } from "@/components/brand/wootech-logo";
import {
  Activity,
  ArrowLeft,
  Bot,
  Building2,
  ChevronLeft,
  ChevronRight,
  Crown,
  Globe,
  KeyRound,
  Layers,
  LayoutDashboard,
  LogOut,
  Palette,
  Settings,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  User,
  UserCog,
  Users,
  UsersRound,
  X,
} from "lucide-react";
import type { AccountRole } from "@/lib/auth/roles";
import {
  buildCompanyNavItems,
  type CompanyNavGroup,
} from "@/lib/navigation/company-nav";

// Per-role chip metadata used in the sidebar's account strip + the
// Members tab roster. Keeping this near both consumers in a single
// place avoids drift between the two surfaces — when a designer
// wants to recolour "agent" rows, this is the one diff.
const ROLE_CHIP: Record<
  AccountRole,
  { icon: typeof Crown; labelKey: string; className: string }
> = {
  owner: {
    icon: Crown,
    labelKey: "roleOwner",
    // Amber: scarce, immutable, "the boss" — gets visual emphasis.
    className:
      "border-amber-500/40 bg-amber-500/10 text-amber-300",
  },
  admin: {
    icon: Shield,
    labelKey: "roleAdmin",
    // Primary-tinted: significant but not as scarce as owner.
    className:
      "border-primary/40 bg-primary/10 text-primary",
  },
  agent: {
    icon: UserCog,
    labelKey: "roleAgent",
    // Neutral slate: the operational default.
    className:
      "border-border bg-muted text-foreground",
  },
  viewer: {
    icon: User,
    labelKey: "roleViewer",
    // Muted slate: read-only role; visually quieter than agent.
    className:
      "border-border bg-card text-muted-foreground",
  },
  coordinator: {
    icon: UsersRound,
    labelKey: "roleCoordinator",
    className: "border-blue-500/40 bg-blue-500/10 text-blue-300",
  },
  supervisor: {
    icon: ShieldCheck,
    labelKey: "roleSupervisor",
    className: "border-indigo-500/40 bg-indigo-500/10 text-indigo-300",
  },
  bko: {
    icon: Activity,
    labelKey: "roleBko",
    className: "border-cyan-500/40 bg-cyan-500/10 text-cyan-300",
  },
  quality: {
    icon: ShieldCheck,
    labelKey: "roleQuality",
    className: "border-violet-500/40 bg-violet-500/10 text-violet-300",
  },
};
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface NavItem {
  href: string;
  labelKey: string;
  icon: typeof LayoutDashboard;
  /**
   * When true, the nav row renders a small "Beta" chip after the label.
   * Purely informational — doesn't affect routing or access.
   */
  beta?: boolean;
}

interface SidebarProps {
  /** Controlled on mobile by the Header's hamburger button. Ignored on lg+. */
  open?: boolean;
  onClose?: () => void;
  /**
   * When true, the desktop sidebar collapses accordion-style to a compact
   * 68px rail, maximizing screen real estate for wide views like the flow builder.
   */
  collapsed?: boolean;
  /** Callback triggered when user clicks the accordion fold/expand button. */
  onToggleCollapse?: () => void;
}

import { useTranslations } from "next-intl";

export function Sidebar({
  open = false,
  onClose,
  collapsed = false,
  onToggleCollapse,
}: SidebarProps) {
  const t = useTranslations("Sidebar");
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const {
    profile,
    profileLoading,
    account,
    accountRole,
    isMegaAdmin,
    isSuperAdmin,
    activeContext,
    switchContext,
    landingRoute,
    canManageMembers,
    canEditSettings,
    hasActiveModule,
    signOut,
    impersonation,
    resellerImpersonation,
    exitTenant,
    exitReseller,
  } = useAuth();
  const totalUnread = useTotalUnread();
  const unreadNotifications = useUnreadNotifications();

  const effectiveContext = useMemo(() => {
    if (impersonation.isImpersonating) return "company";
    if (resellerImpersonation.isImpersonating) return "reseller";
    if (pathname.startsWith("/platform") && isMegaAdmin) return "platform";
    if (pathname.startsWith("/reseller") && isSuperAdmin) return "reseller";
    if (isMegaAdmin) return "platform";
    if (isSuperAdmin) return "reseller";
    return activeContext;
  }, [impersonation.isImpersonating, resellerImpersonation.isImpersonating, pathname, isMegaAdmin, isSuperAdmin, activeContext]);

  const visibleNavItems = useMemo(() => {
    // 1. Mega Admin in platform context (Governança Global e Infraestrutura SaaS)
    if (isMegaAdmin && effectiveContext === "platform" && !impersonation.isImpersonating) {
      return [
        { href: "/platform", labelKey: "platformOverview", icon: LayoutDashboard },
        { href: "/platform/resellers", labelKey: "platformResellers", icon: Building2 },
        { href: "/platform/licenses", labelKey: "platformLicenses", icon: KeyRound },
        { href: "/platform/plans", labelKey: "platformPlans", icon: Layers },
        { href: "/platform/tenants", labelKey: "platformTenants", icon: Users },
        { href: "/platform/freellm", labelKey: "platformFreeLlm", icon: Bot },
        { href: "/platform/modules", label: "Módulos & Clínica IA", icon: SlidersHorizontal },
        { href: "/platform/audit", labelKey: "platformAudit", icon: Activity },
      ] as Array<{
        href: string;
        labelKey?: string;
        label?: string;
        icon: typeof LayoutDashboard;
        beta?: boolean;
        group?: CompanyNavGroup;
      }>;
    }

    // 2. Super Admin in reseller context
    if (isSuperAdmin && effectiveContext === "reseller" && !impersonation.isImpersonating) {
      return [
        { href: "/reseller?section=overview", labelKey: "resellerOverview", icon: LayoutDashboard },
        { href: "/reseller?section=clients", labelKey: "resellerClients", icon: Users },
        { href: "/reseller?section=plans", label: "Planos e funções", icon: Layers },
        { href: "/reseller?section=modules", label: "Módulos", icon: SlidersHorizontal },
        { href: "/reseller?section=settings", label: "Configurações", icon: Settings },
      ];
    }

    // 3. Company context (filtered dynamically by niche + plan modules)
    return buildCompanyNavItems({
      canManageMembers,
      canEditSettings,
      hasActiveModule,
    });
  }, [
    isMegaAdmin,
    isSuperAdmin,
    effectiveContext,
    impersonation.isImpersonating,
    canManageMembers,
    canEditSettings,
    hasActiveModule,
  ]);

  const visibleBottomItems = useMemo(() => {
    if (effectiveContext === "platform" || effectiveContext === "reseller") {
      return [{ href: "/settings", labelKey: "settings", icon: Settings }];
    }
    if (canManageMembers || canEditSettings) {
      return [
        { href: "/settings?tab=segment", labelKey: "customizeModules", icon: SlidersHorizontal },
        { href: "/settings", labelKey: "settings", icon: Settings },
      ];
    }
    return [];
  }, [effectiveContext, canManageMembers, canEditSettings]);
  // Only surface the account-name strip when it actually carries
  // information. A solo user's personal account is named after them
  // (the 017 signup trigger seeds it from `full_name`), so showing it
  // here would just duplicate the user name in the footer below. Once
  // the account is renamed or the user joins a shared account, the
  // name diverges and the strip becomes meaningful — that's the signal
  // we gate on. Wait for the profile fetch to settle first, otherwise
  // the strip flashes in once the row resolves (a layout jump).
  const showAccountStrip =
    !profileLoading &&
    !!account?.name &&
    account.name !== profile?.full_name;

  // Close the drawer when route changes — users opened it to navigate,
  // so once they pick a destination the drawer should get out of the way.
  useEffect(() => {
    onClose?.();
    // Only pathname drives this — onClose identity doesn't need to re-run it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Lock body scroll and allow Escape to close while the drawer is open on
  // mobile. No-ops on desktop because the sidebar isn't positioned there.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  return (
    <>
      {/* Backdrop — only exists on mobile and only when open. Clicking
          it closes the drawer. Hidden from lg+ since the sidebar is
          part of the main flex row there. */}
      <button
        type="button"
        aria-label={t("closeMenu")}
        onClick={onClose}
        className={cn(
          "fixed inset-0 z-30 bg-background/70 backdrop-blur-sm transition-opacity lg:hidden",
          open
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0",
        )}
      />

      <aside
        className={cn(
          // Mobile: fixed drawer that slides in from the left.
          "fixed inset-y-0 left-0 z-40 flex h-full w-64 flex-col border-r border-border bg-card",
          "transition-transform duration-200 ease-out will-change-transform",
          open ? "translate-x-0" : "-translate-x-full",
          // Desktop: smooth accordion collapse/expand transition ("estilo sanfona")
          "lg:static lg:z-30 lg:translate-x-0 lg:transition-[width] lg:duration-300 lg:ease-in-out relative group/sidebar",
          collapsed ? "lg:w-[68px]" : "lg:w-60",
        )}
        aria-label={t("primaryNav")}
      >
        {/* Accordion floating toggle button on desktop right border */}
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expandir menu lateral" : "Recolher menu lateral"}
            title={collapsed ? "Expandir menu lateral (estilo sanfona)" : "Recolher menu lateral (estilo sanfona)"}
            className="hidden lg:flex absolute -right-3 top-16 z-50 h-6 w-6 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-md transition-all duration-200 hover:bg-primary hover:text-primary-foreground hover:scale-110 active:scale-95 focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            {collapsed ? (
              <ChevronRight className="h-3.5 w-3.5" />
            ) : (
              <ChevronLeft className="h-3.5 w-3.5" />
            )}
          </button>
        )}

        {/* Logo row. On mobile we put a close button here; on desktop the
            close button is hidden since the sidebar is always-visible. */}
        <div
          className={cn(
            "flex h-14 shrink-0 items-center border-b border-border transition-all duration-300",
            collapsed ? "justify-center px-2" : "justify-between gap-2 px-4"
          )}
        >
          <Link
            href={landingRoute}
            className="flex items-center gap-2 hover:opacity-90 transition-opacity"
            title={collapsed ? "WooChat" : undefined}
          >
            {collapsed ? (
              <div className="size-8 flex items-center justify-center">
                <WootechLogo variant="mark" size="sm" showTagline={false} />
              </div>
            ) : (
              <WootechLogo variant="horizontal" size="sm" showTagline={false} />
            )}
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("closeMenu")}
            className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Management scope indicator OR Impersonation return button */}
        {impersonation.isImpersonating ? (
          <div className={cn("transition-all duration-300", collapsed ? "p-1.5" : "px-3 pt-3 pb-1")}>
            {collapsed ? (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={exitTenant}
                  title="Sair da conta e voltar para a Gestão"
                  className="flex size-9 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500 hover:text-white transition-all shadow-xs"
                >
                  <ArrowLeft className="size-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={exitTenant}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500 hover:text-white transition-all shadow-xs"
              >
                <ArrowLeft className="size-3.5" />
                <span>Voltar para Gestão</span>
              </button>
            )}
          </div>
        ) : resellerImpersonation.isImpersonating ? (
          <div className={cn("transition-all duration-300", collapsed ? "p-1.5" : "px-3 pt-3 pb-1")}>
            {collapsed ? (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={exitReseller}
                  title="Sair da revenda e voltar para a Plataforma"
                  className="flex size-9 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500 hover:text-white transition-all shadow-xs"
                >
                  <ArrowLeft className="size-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={exitReseller}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500 hover:text-white transition-all shadow-xs"
              >
                <ArrowLeft className="size-3.5" />
                <span>Voltar para Plataforma</span>
              </button>
            )}
          </div>
        ) : isMegaAdmin ? (
          <div className={cn("transition-all duration-300", collapsed ? "p-1.5" : "px-3 pt-2.5 pb-1")}>
            {collapsed ? (
              <div className="flex justify-center" title="Plataforma Global (Gestão)">
                <div className="flex size-9 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
                  <Globe className="size-4" />
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-1.5 rounded-lg border border-primary/20 bg-primary/10 py-1.5 px-3 text-xs font-semibold text-primary">
                <Globe className="size-3.5" />
                <span>Plataforma Global</span>
              </div>
            )}
          </div>
        ) : isSuperAdmin ? (
          <div className={cn("transition-all duration-300", collapsed ? "p-1.5" : "px-3 pt-2.5 pb-1")}>
            {collapsed ? (
              <div className="flex justify-center" title="Painel da Revenda (Gestão)">
                <div className="flex size-9 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
                  <Building2 className="size-4" />
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-1.5 rounded-lg border border-primary/20 bg-primary/10 py-1.5 px-3 text-xs font-semibold text-primary">
                <Building2 className="size-3.5" />
                <span>Painel da Revenda</span>
              </div>
            )}
          </div>
        ) : null}

        {/* Main navigation */}
        <nav
          className={cn(
            "flex-1 overflow-y-auto py-4 overflow-x-hidden transition-all duration-300",
            collapsed ? "px-2" : "px-3"
          )}
        >
          <ul className="flex flex-col gap-1">
            {visibleNavItems.map((item, idx) => {
              const isRootPlatform = item.href === "/platform";
              const isRootDashboard = item.href === "/dashboard";
              const isRootAdmin = item.href === "/admin";
              const isRootReseller = item.href === "/reseller";

              const [itemPath, itemQuery] = item.href.split("?");
              const itemSection = new URLSearchParams(itemQuery).get("section");
              const currentSection = searchParams.get("section") || "overview";
              const isActive =
                (itemPath === "/reseller" && pathname === "/reseller" && (!itemSection || itemSection === currentSection)) ||
                (!itemSection && (pathname === itemPath || (!isRootDashboard && !isRootAdmin && !isRootPlatform && !isRootReseller && pathname.startsWith(itemPath))));

              const showUnreadDot =
                item.href === "/inbox" && totalUnread > 0 && !isActive;

              // Unlike the inbox dot, the notifications count stays visible
              // even while the page is active — it reflects unread state
              // (cleared by marking notifications read), not "currently
              // viewing this section".
              const showNotificationBadge =
                item.href === "/notifications" && unreadNotifications > 0;

              const label = item.label ?? t(item.labelKey as string);
              const prevGroup = idx > 0 ? visibleNavItems[idx - 1]?.group : undefined;
              const showGroupDivider =
                effectiveContext === "company" &&
                item.group &&
                idx > 0 &&
                item.group !== prevGroup;
              const groupLabelKey =
                item.group === "sales"
                  ? "groupSales"
                  : item.group === "automation"
                    ? "groupAutomation"
                    : null;

              return (
                <li key={item.href}>
                  {showGroupDivider && (
                    <div className="my-2 border-t border-border/60 pt-2">
                      {!collapsed && groupLabelKey ? (
                        <p className="px-3 pb-1 text-[10px] font-semibold tracking-wider text-muted-foreground/80 uppercase">
                          {t(groupLabelKey)}
                        </p>
                      ) : null}
                    </div>
                  )}
                  <Link
                    href={item.href}
                    title={collapsed ? label : undefined}
                    className={cn(
                      // Taller on mobile so fingers can hit the row reliably (≥44px).
                      "group relative flex items-center rounded-lg text-sm font-medium transition-all duration-200 lg:py-2",
                      collapsed
                        ? "justify-center p-2.5"
                        : "gap-3 px-3 py-2.5",
                      isActive
                        ? "bg-primary/10 text-primary font-semibold shadow-2xs"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <item.icon className="h-4 w-4 shrink-0 transition-transform group-hover:scale-110" />
                    {!collapsed && <span className="flex-1 truncate">{label}</span>}
                    {!collapsed && item.beta && (
                      <span
                        aria-label={t("beta")}
                        className="rounded-full border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-amber-300"
                      >
                        {t("beta")}
                      </span>
                    )}
                    {showUnreadDot && (
                      <span
                        aria-label={t("unreadConversations", { count: totalUnread })}
                        className={cn(
                          "flex h-2 w-2",
                          collapsed ? "absolute top-1.5 right-1.5" : "relative"
                        )}
                      >
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
                      </span>
                    )}
                    {showNotificationBadge && (
                      <span
                        aria-label={t("unreadNotifications", { count: unreadNotifications })}
                        className={cn(
                          "flex items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground",
                          collapsed
                            ? "absolute -top-1 -right-1 h-4 min-w-4 px-1 text-[9px] shadow-sm"
                            : "h-5 min-w-5 px-1 text-[10px]"
                        )}
                      >
                        {unreadNotifications > 9 ? "9+" : unreadNotifications}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>

          {visibleBottomItems.length > 0 && (
            <>
              <div className="my-3 border-t border-border" />
              <ul className="flex flex-col gap-1">
                {visibleBottomItems.map((item) => {
                  const [itemPath, itemQuery] = item.href.split("?");
                  const itemTab = new URLSearchParams(itemQuery).get("tab");
                  const currentTab = searchParams.get("tab");
                  const isActive = itemTab
                    ? pathname === itemPath && currentTab === itemTab
                    : pathname.startsWith(itemPath) && currentTab !== "segment";
                  const label = t(item.labelKey as string);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        title={collapsed ? label : undefined}
                        className={cn(
                          "group relative flex items-center rounded-lg text-sm font-medium transition-all duration-200 lg:py-2",
                          collapsed
                            ? "justify-center p-2.5"
                            : "gap-3 px-3 py-2.5",
                          isActive
                            ? "bg-primary/10 text-primary font-semibold shadow-2xs"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        <item.icon className="h-4 w-4 shrink-0 transition-transform group-hover:scale-110" />
                        {!collapsed && (
                          <span className="flex-1 truncate">{label}</span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </nav>

        {/* User section */}
        <div className={cn("shrink-0 border-t border-border transition-all duration-300", collapsed ? "p-2" : "p-3")}>
          {/* Account name display — surfaced only when the account
              name differs from the user's own name (see
              `showAccountStrip`). For a default solo account the two
              match, so we hide it to avoid duplicating the user name
              below; for renamed or shared accounts it tells the user
              which account they're acting in. */}
          {!collapsed && showAccountStrip && account?.name ? (
            <div className="mb-2 flex items-center gap-2 px-3 text-xs text-muted-foreground">
              <UsersRound className="size-3.5 shrink-0" />
              {/* `title=` exposes the full name on hover when it
                  gets truncated (long account names + narrow
                  sidebars). Cheap a11y win. */}
              <span className="truncate" title={account.name}>
                {account.name}
              </span>
              {accountRole ? (
                // Always render the chip — owners used to be
                // invisible here, which made them indistinguishable
                // from admins at a glance. Now everyone sees their
                // role (with a colour cue) regardless of tier.
                (() => {
                  const meta = ROLE_CHIP[accountRole];
                  const Icon = meta.icon;
                  return (
                    <span
                      className={`ml-auto inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider ${meta.className}`}
                    >
                      <Icon className="size-3" />
                      {t(meta.labelKey as string)}
                    </span>
                  );
                })()
              ) : null}
            </div>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger
              className={cn(
                "flex w-full items-center rounded-lg transition-colors hover:bg-muted/60 focus:bg-muted/60 focus:outline-none data-popup-open:bg-muted/60",
                collapsed ? "justify-center p-1.5" : "gap-3 px-3 py-2 text-left"
              )}
              title={collapsed ? (profile?.full_name ?? t("defaultUser")) : undefined}
            >
              <Avatar className="size-8 shrink-0">
                {profile?.avatar_url ? (
                  <AvatarImage
                    src={profile.avatar_url}
                    alt={profile.full_name ?? t("defaultAvatar")}
                  />
                ) : null}
                <AvatarFallback className="bg-primary/10 text-sm font-medium text-primary">
                  {profile?.full_name?.charAt(0)?.toUpperCase() ??
                    profile?.email?.charAt(0)?.toUpperCase() ??
                    "U"}
                </AvatarFallback>
              </Avatar>
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {profile?.full_name ?? t("defaultUser")}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {profile?.email ?? ""}
                  </p>
                </div>
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              side={collapsed ? "right" : "top"}
              sideOffset={8}
              className="min-w-56 bg-popover text-popover-foreground ring-border"
            >
              <DropdownMenuItem
                render={
                  <Link
                    href="/settings?tab=profile"
                    onClick={onClose}
                    className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
                  />
                }
              >
                <User className="size-4" />
                {t("menuProfile")}
              </DropdownMenuItem>
              <DropdownMenuItem
                render={
                  <Link
                    href="/settings?tab=whatsapp"
                    onClick={onClose}
                    className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
                  />
                }
              >
                <Settings className="size-4" />
                {t("menuSettings")}
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-border" />
              <DropdownMenuItem
                onClick={signOut}
                className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
              >
                <LogOut className="size-4" />
                {t("menuSignOut")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>
    </>
  );
}
