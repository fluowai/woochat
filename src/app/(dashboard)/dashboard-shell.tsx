"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { Sidebar } from "@/components/layout/sidebar";
import { Header } from "@/components/layout/header";
import { AccountAccessAlert } from "@/components/layout/account-access-alert";
import { PresenceHeartbeat } from "@/components/presence/presence-heartbeat";
import { BrowserNotificationsListener } from "@/components/notifications/browser-notifications-listener";
import { SoftphoneDrawer } from "@/components/calls/softphone-drawer";
import { BottomNav } from "@/components/layout/bottom-nav";
import { createContext, useContext } from "react";
import { cn } from "@/lib/utils";

interface MobileNavContextValue {
  hideBottomNav: boolean;
  setHideBottomNav: (hidden: boolean) => void;
}

export const MobileNavContext = createContext<MobileNavContextValue>({
  hideBottomNav: false,
  setHideBottomNav: () => {},
});

export function useMobileNav() {
  return useContext(MobileNavContext);
}

// Auth-gated dashboard shell. Extracted from the layout so the layout
// itself can stay a server component and export metadata (noindex) —
// client components can't export Next's metadata object.

function DashboardShellInner({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const t = useTranslations("DashboardShell");

  // Mobile bottom navigation visibility control
  const [hideBottomNav, setHideBottomNav] = useState(false);

  // Detect whether we are editing a specific funnel/flow
  const isFlowEditor = pathname.startsWith("/flows/") && pathname !== "/flows";
  const shouldHideBottomNav = hideBottomNav || isFlowEditor;

  // Sidebar drawer state — only used on mobile.
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const closeSidebar = useCallback(() => setSidebarOpen(false), []);

  // Desktop accordion collapse state ("estilo sanfona").
  // Automatically collapsed on the flow builder so the canvas is wide and spacious,
  // allowing easy dragging and dropping of funnels and nodes!
  const [sidebarCollapsed, setSidebarCollapsed] = useState(isFlowEditor);

  useEffect(() => {
    if (isFlowEditor) {
      setSidebarCollapsed(true);
    } else {
      setSidebarCollapsed(false);
    }
  }, [isFlowEditor]);

  const toggleSidebarCollapse = useCallback(() => {
    setSidebarCollapsed((prev) => !prev);
  }, []);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [user, loading, router]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">{t("loading")}</p>
        </div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <MobileNavContext.Provider value={{ hideBottomNav, setHideBottomNav }}>
      <div className="flex h-screen overflow-hidden bg-background">
        {/* Reports this tab's online/away presence once we know a user is
            signed in. Headless — renders nothing. */}
        <PresenceHeartbeat />
        {/* Desktop alerts for new customer messages (opt-in via Settings →
            Your profile). Headless — renders nothing. */}
        <BrowserNotificationsListener />
        {/* Wootech Voice WebRTC softphone drawer */}
        <SoftphoneDrawer />
        <Sidebar
          open={sidebarOpen}
          onClose={closeSidebar}
          collapsed={sidebarCollapsed}
          onToggleCollapse={toggleSidebarCollapse}
        />
        <div className="flex flex-1 flex-col overflow-hidden">
          <Header
            onOpenSidebar={() => setSidebarOpen(true)}
            isSidebarCollapsed={sidebarCollapsed}
            onToggleSidebarCollapse={toggleSidebarCollapse}
          />
          {/* Thinner horizontal padding on mobile; full width/height when inside the flow editor */}
          <main
            className={cn(
              "flex-1",
              isFlowEditor
                ? "p-0 overflow-hidden flex flex-col"
                : cn(
                    "overflow-y-auto p-4 sm:p-6",
                    !shouldHideBottomNav && "pb-20 lg:pb-6"
                  )
            )}
          >
            {/* Above every page: writes are being rejected and here's why.
                Renders nothing unless the account/role failed to resolve. */}
            <AccountAccessAlert />
            {children}
          </main>
        </div>

        {/* Mobile bottom navigation bar */}
        <BottomNav
          onOpenMenu={() => setSidebarOpen(true)}
          hidden={shouldHideBottomNav}
        />
      </div>
    </MobileNavContext.Provider>
  );
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <DashboardShellInner>{children}</DashboardShellInner>
    </AuthProvider>
  );
}
