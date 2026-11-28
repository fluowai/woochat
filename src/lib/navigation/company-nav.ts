import {
  Bell,
  Bot,
  Boxes,
  Building2,
  Car,
  ClipboardList,
  Compass,
  FastForward,
  Gavel,
  GitBranch,
  HeartPulse,
  LayoutDashboard,
  CalendarDays,
  MessageSquare,
  PhoneCall,
  PhoneOutgoing,
  Radio,
  Scissors,
  ShieldCheck,
  Smartphone,
  Store,
  Users,
  Workflow,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { ModuleCode } from '@/lib/saas/modules';
import {
  VERTICAL_MODULES,
  type VerticalModuleCode,
} from '@/lib/verticals/catalog';

export type CompanyNavGroup = 'main' | 'sales' | 'automation';

export interface CompanyNavItem {
  href: string;
  /** Translation key under `Sidebar`, OR literal `label` for dynamic vertical entries. */
  labelKey?: string;
  label?: string;
  icon: LucideIcon;
  moduleCode?: ModuleCode;
  group: CompanyNavGroup;
  adminOnly?: boolean;
  beta?: boolean;
}

const VERTICAL_ICONS: Record<VerticalModuleCode, LucideIcon> = {
  real_estate: Building2,
  medical_clinic: HeartPulse,
  medical_clinic_commercial: HeartPulse,
  legal_services: Gavel,
  automotive: Car,
  barbershop: Scissors,
  construction_store: Store,
};

export interface BuildCompanyNavParams {
  canManageMembers: boolean;
  canEditSettings: boolean;
  hasActiveModule: (code: ModuleCode) => boolean;
}

export function buildCompanyNavItems({
  canManageMembers,
  canEditSettings,
  hasActiveModule,
}: BuildCompanyNavParams): CompanyNavItem[] {
  const isAdminPlus = canManageMembers || canEditSettings;
  const items: CompanyNavItem[] = [];

  if (canManageMembers) {
    items.push({
      href: '/admin',
      labelKey: 'admin',
      icon: ShieldCheck,
      group: 'main',
      adminOnly: true,
    });
    items.push({
      href: '/dashboard',
      labelKey: 'dashboard',
      icon: LayoutDashboard,
      group: 'main',
      adminOnly: true,
    });
  }

  items.push({
    href: '/inbox',
    labelKey: 'inbox',
    icon: MessageSquare,
    moduleCode: 'inbox',
    group: 'main',
  });
  items.push({
    href: '/notifications',
    labelKey: 'notifications',
    icon: Bell,
    group: 'main',
  });
  items.push({
    href: '/contacts',
    labelKey: 'contacts',
    icon: Users,
    moduleCode: 'crm',
    group: 'main',
  });

  if (hasActiveModule('tasks')) {
    items.push({
      href: '/tasks',
      labelKey: 'tasks',
      icon: ClipboardList,
      moduleCode: 'tasks',
      group: 'main',
    });
  }

  if (hasActiveModule('crm')) {
    items.push({
      href: '/pipelines',
      labelKey: 'pipelines',
      icon: GitBranch,
      moduleCode: 'crm',
      group: 'main',
    });
  }
  items.push({
    href: '/agenda',
    label: 'Agenda',
    icon: CalendarDays,
    group: 'main',
  });

  // Dynamic vertical module entry:
  // 0 active verticals -> hidden
  // 1 active vertical -> direct link to /modules/<slug> with its own name & icon
  // 2+ active verticals -> /modules overview
  const activeVerticals = VERTICAL_MODULES.filter((v) =>
    hasActiveModule(v.code)
  );
  if (activeVerticals.length === 1) {
    const onlyVertical = activeVerticals[0];
    items.push({
      href: `/modules/${onlyVertical.slug}`,
      label: onlyVertical.name,
      icon: VERTICAL_ICONS[onlyVertical.code] ?? Boxes,
      moduleCode: onlyVertical.code,
      group: 'main',
    });
  } else if (activeVerticals.length > 1) {
    items.push({
      href: '/modules',
      labelKey: 'modules',
      icon: Boxes,
      group: 'main',
    });
  }

  // Sales / outbound group
  if (hasActiveModule('prospecting')) {
    items.push({
      href: '/prospecting',
      labelKey: 'prospecting',
      icon: Compass,
      moduleCode: 'prospecting',
      group: 'sales',
    });
  }
  if (hasActiveModule('cadences')) {
    items.push({
      href: '/cadences',
      labelKey: 'cadences',
      icon: FastForward,
      moduleCode: 'cadences',
      group: 'sales',
    });
  }
  if (hasActiveModule('calls')) {
    items.push({
      href: '/calls',
      labelKey: 'calls',
      icon: PhoneCall,
      moduleCode: 'calls',
      group: 'sales',
    });
    items.push({
      href: '/voice-campaigns',
      labelKey: 'voiceCampaigns',
      icon: PhoneOutgoing,
      moduleCode: 'calls',
      group: 'sales',
      beta: true,
    });
  }

  // Automation, channels & AI group (admin+)
  if (isAdminPlus) {
    if (hasActiveModule('broadcasts')) {
      items.push({
        href: '/broadcasts',
        labelKey: 'broadcasts',
        icon: Radio,
        moduleCode: 'broadcasts',
        group: 'automation',
        adminOnly: true,
      });
    }
    items.push({
      href: '/channels',
      labelKey: 'channels',
      icon: Smartphone,
      group: 'automation',
      adminOnly: true,
    });
    if (hasActiveModule('automations')) {
      items.push({
        href: '/automations',
        labelKey: 'automations',
        icon: Zap,
        moduleCode: 'automations',
        group: 'automation',
        adminOnly: true,
      });
    }
    if (hasActiveModule('flows')) {
      items.push({
        href: '/flows',
        labelKey: 'flows',
        icon: Workflow,
        moduleCode: 'flows',
        group: 'automation',
        adminOnly: true,
        beta: true,
      });
    }
    if (hasActiveModule('ai_agents')) {
      items.push({
        href: '/agents',
        labelKey: 'aiAgents',
        icon: Bot,
        moduleCode: 'ai_agents',
        group: 'automation',
        adminOnly: true,
      });
    }
  }

  return items;
}
