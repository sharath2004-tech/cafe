import React, { useEffect, useState } from 'react';
import { ActiveNav, Operator, Shift } from '../types';
import { useNow } from '../hooks/useNow';
import { formatClock } from '../lib/time';
import {
  getPendingSyncCount,
  isSyncingNow,
  SYNC_STATUS_EVENT,
} from '../lib/backend';
import {
  isSoundAlertsEnabled,
  playOrderAlert,
  requestPushNotificationPermission,
  setSoundAlertsEnabled,
} from '../lib/alerts';
import {
  BadgePercent,
  Bell,
  BellOff,
  Boxes,
  CalendarClock,
  ChartColumn,
  ChefHat,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  Grid2x2,
  Menu as HamburgerIcon,
  ReceiptText,
  Settings as SettingsIcon,
  ShieldCheck,
  SquareAsterisk,
  TrendingUp,
  Users,
  UtensilsCrossed,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';

interface NavigationProps {
  activeNav: ActiveNav;
  onSelectNav: (nav: ActiveNav) => void;
  allowedNavs?: ActiveNav[];
  restaurantName?: string;
  operators: Operator[];
  activeOperator: Operator;
  onSelectOperator: (operatorId: string) => void;
  currentShift: Shift | undefined;
  openOrdersCount?: number;
  activeTicketsCount?: number;
  waitlistCount?: number;
  inventoryAlertCount?: number;
  happyHourLive?: boolean;
  cloudLabel?: string;
  onOpenCloudLogin?: () => void;
  children?: React.ReactNode;
}

interface NavItemDef {
  id: ActiveNav;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_GROUPS: Array<{ title: string; items: NavItemDef[] }> = [
  {
    title: 'Service',
    items: [
      { id: 'register', label: 'Register', icon: SquareAsterisk },
      { id: 'orders', label: 'Orders', icon: ReceiptText },
      { id: 'kitchen', label: 'Kitchen', icon: ChefHat },
      { id: 'tables', label: 'Tables', icon: Grid2x2 },
      { id: 'reservations', label: 'Reservations', icon: CalendarClock },
    ],
  },
  {
    title: 'Back office',
    items: [
      { id: 'menu', label: 'Menu', icon: UtensilsCrossed },
      { id: 'inventory', label: 'Inventory', icon: Boxes },
      { id: 'discounts', label: 'Discounts', icon: BadgePercent },
      { id: 'customers', label: 'Customers', icon: Users },
    ],
  },
  {
    title: 'Manage',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: TrendingUp },
      { id: 'expenses', label: 'Expenses', icon: Wallet },
      { id: 'reports', label: 'Reports', icon: ChartColumn },
      { id: 'shifts', label: 'Shifts', icon: Clock },
      { id: 'admin', label: 'Super Admin', icon: ShieldCheck },
      { id: 'settings', label: 'Settings', icon: SettingsIcon },
    ],
  },
];

export function Navigation({
  activeNav,
  onSelectNav,
  allowedNavs,
  restaurantName = 'Urban Crave',
  operators,
  activeOperator,
  onSelectOperator,
  currentShift,
  openOrdersCount = 0,
  activeTicketsCount = 0,
  waitlistCount = 0,
  inventoryAlertCount = 0,
  happyHourLive = false,
  cloudLabel,
  onOpenCloudLogin,
  children,
}: NavigationProps) {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('pos_sidebar_collapsed_v1') === '1';
    } catch {
      return false;
    }
  });
  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('pos_sidebar_collapsed_v1', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };
  const [soundEnabled, setSoundEnabled] = useState(() => isSoundAlertsEnabled());
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [pendingSyncCount, setPendingSyncCount] = useState(() => getPendingSyncCount());
  const [syncingNow, setSyncingNow] = useState(() => isSyncingNow());
  const now = useNow(30000);

  useEffect(() => {
    const refresh = () => {
      setIsOnline(navigator.onLine);
      setPendingSyncCount(getPendingSyncCount());
      setSyncingNow(isSyncingNow());
    };
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    window.addEventListener(SYNC_STATUS_EVENT, refresh);
    return () => {
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
      window.removeEventListener(SYNC_STATUS_EVENT, refresh);
    };
  }, []);

  const toggleSoundAlerts = async () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setSoundAlertsEnabled(next);
    if (next) {
      await requestPushNotificationPermission();
      playOrderAlert(true);
    }
  };

  const currentDateFormatted = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const handleNavClick = (nav: ActiveNav) => {
    onSelectNav(nav);
    setMobileDrawerOpen(false);
  };

  const getBadge = (id: ActiveNav) => {
    if (id === 'orders' && openOrdersCount > 0) {
      return {
        count: openOrdersCount,
        aria: `${openOrdersCount} open orders`,
        cls: 'bg-[#6E1414] text-white',
        dotCls: 'bg-[#6E1414]',
      };
    }
    if (id === 'kitchen' && activeTicketsCount > 0) {
      return {
        count: activeTicketsCount,
        aria: `${activeTicketsCount} active tickets`,
        cls: 'bg-[#6E1414] text-white',
        dotCls: 'bg-[#6E1414]',
      };
    }
    if (id === 'reservations' && waitlistCount > 0) {
      return {
        count: waitlistCount,
        aria: `${waitlistCount} parties on waitlist`,
        cls: 'bg-[#6E1414] text-white',
        dotCls: 'bg-[#6E1414]',
      };
    }
    if (id === 'inventory' && inventoryAlertCount > 0) {
      return {
        count: inventoryAlertCount,
        aria: `${inventoryAlertCount} inventory alerts`,
        cls: 'bg-[#FFF2D1] text-[#825400] border border-[#825400]/40',
        dotCls: 'bg-[#825400]',
      };
    }
    if (id === 'discounts' && happyHourLive) {
      return {
        count: null,
        aria: 'Happy hour live',
        cls: 'bg-[#6E1414]',
        dotCls: 'bg-[#6E1414]',
      };
    }
    return null;
  };

  const renderNavItems = (isDrawer: boolean) => {
    const collapsed = !isDrawer && sidebarCollapsed;
    return NAV_GROUPS.map((group) => ({
      ...group,
      items: allowedNavs ? group.items.filter((i) => allowedNavs.includes(i.id)) : group.items,
    }))
      .filter((group) => group.items.length > 0)
      .map((group, gIdx) => (
      <div key={group.title} className={gIdx > 0 ? 'mt-1' : ''}>
        {collapsed ? (
          gIdx > 0 && <div className="w-6 h-px bg-[#E3D5BE] mx-auto my-2" />
        ) : (
          <div className="px-3 pt-4 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6B584C]">
            {group.title}
          </div>
        )}

        <div className="flex flex-col gap-0.5">
          {group.items.map((item) => {
            const Icon = item.icon;
            const isSelected = activeNav === item.id;
            const badge = getBadge(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                title={collapsed ? item.label : undefined}
                aria-current={isSelected ? 'page' : undefined}
                className={`h-[44px] w-full rounded-md flex items-center ${
                  collapsed ? 'justify-center px-0' : 'px-3 gap-3'
                } transition-colors relative text-left group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414] ${
                  isSelected
                    ? 'bg-[#FDF4E7] text-[#6E1414] font-semibold'
                    : 'text-[#2B1B12] hover:bg-[#FAF6EE] font-normal'
                }`}
              >
                {isSelected && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] bg-[#6E1414] rounded-r" />
                )}
                <span className="relative shrink-0">
                  <Icon
                    className={`w-5 h-5 ${
                      isSelected ? 'text-[#6E1414]' : 'text-[#6B584C]'
                    }`}
                  />
                  {collapsed && badge && (
                    <span
                      aria-hidden="true"
                      className={`absolute -top-1 -right-1 w-2 h-2 rounded-full ${badge.dotCls}`}
                    />
                  )}
                </span>

                {!collapsed && (
                  <span className="text-[14px] truncate leading-none">
                    {item.label}
                  </span>
                )}

                {!collapsed && badge && badge.count !== null && (
                  <span
                    aria-label={badge.aria}
                    className={`inline-flex ml-auto text-[11px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${badge.cls}`}
                  >
                    {badge.count}
                  </span>
                )}

                {!collapsed && badge && badge.count === null && (
                  <span
                    aria-label={badge.aria}
                    className="inline-block ml-auto w-1.5 h-1.5 rounded-full bg-[#6E1414]"
                  />
                )}

                {collapsed && <span className="sr-only">{item.label}</span>}
              </button>
            );
          })}
        </div>
      </div>
    ));
  };

  return (
    <div className="flex-1 flex flex-col w-full h-[100dvh] overflow-hidden pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* 56px Top Bar */}
      <header className="h-[56px] bg-[#FFFFFF] border-b border-[#E3D5BE] px-2.5 sm:px-4 flex items-center justify-between gap-2 z-20 shrink-0 select-none no-print">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="md:hidden w-10 h-10 -ml-1 rounded-lg text-[#2B1B12] hover:bg-[#FAF6EE] flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414]"
            aria-label="Open navigation menu"
          >
            <HamburgerIcon className="w-5 h-5 text-[#2B1B12]" />
          </button>

          <a
            href="#/"
            aria-label={`${restaurantName}, back to the overview`}
            className="flex items-center gap-2 sm:gap-2.5 min-w-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414] focus-visible:ring-offset-2"
          >
            <img
              src="/urban-crave-logo.jpg"
              alt={restaurantName}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border-2 border-[#B88635] object-cover shrink-0 shadow-sm"
            />
            <div className="flex flex-col min-w-0">
              <span className="font-bold text-[15px] sm:text-[17px] leading-tight text-[#2B1B12] tracking-tight font-serif truncate">
                {restaurantName}
              </span>
              <span className="hidden sm:block text-[11px] leading-none text-[#B88635] font-semibold tracking-wide uppercase truncate">
                The Kitchen · Continental · Italian · Chinese
              </span>
            </div>
          </a>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {/* Live Offline-First / Cloud Sync Pill */}
          <div
            title={
              !isOnline
                ? `Offline mode — billing, KOT printing & tables work locally. ${pendingSyncCount} change(s) queued for auto-sync.`
                : syncingNow
                ? 'Syncing local changes to cloud…'
                : pendingSyncCount > 0
                ? `${pendingSyncCount} change(s) waiting to sync`
                : 'Online & synced with cloud'
            }
            className={`h-[34px] sm:h-[36px] px-2 sm:px-2.5 rounded-md border text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 ${
              !isOnline
                ? 'bg-[#FFF2D1] border-[#825400]/40 text-[#825400]'
                : syncingNow || pendingSyncCount > 0
                ? 'bg-[#FDF4E7] border-[#6E1414]/30 text-[#6E1414]'
                : 'hidden sm:inline-flex bg-[#EAF5EE] border-[#256044]/25 text-[#256044]'
            }`}
          >
            {!isOnline ? (
              <>
                <WifiOff className="w-3.5 h-3.5 shrink-0" />
                <span>Offline{pendingSyncCount > 0 ? ` · ${pendingSyncCount}` : ''}</span>
              </>
            ) : syncingNow ? (
              <>
                <Wifi className="w-3.5 h-3.5 shrink-0 animate-pulse" />
                <span className="hidden md:inline">Syncing…</span>
              </>
            ) : pendingSyncCount > 0 ? (
              <>
                <Wifi className="w-3.5 h-3.5 shrink-0" />
                <span>{pendingSyncCount} pending</span>
              </>
            ) : (
              <>
                <Wifi className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xl:inline">Synced</span>
              </>
            )}
          </div>

          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FAF6EE] border border-[#E3D5BE] text-[12px]">
            <span
              className={`w-2 h-2 rounded-full ${
                currentShift && currentShift.status === 'open'
                  ? 'bg-[#256044]'
                  : 'bg-[#AD3030]'
              }`}
            />
            <span className="font-medium text-[#2B1B12]">
              {currentShift && currentShift.status === 'open' ? 'Shift Open' : 'Shift Closed'}
            </span>
          </div>

          <div className="hidden lg:flex items-center gap-2 text-[12px] text-[#6B584C] tabular-nums">
            <span>{formatClock(now)}</span>
            <span>·</span>
            <span>{currentDateFormatted}</span>
          </div>

          {/* Sound & Push Alerts Toggle */}
          <button
            type="button"
            onClick={toggleSoundAlerts}
            title={soundEnabled ? 'Order & KOT sound alerts ON (click to mute)' : 'Order & KOT sound alerts MUTED (click to enable)'}
            aria-label={soundEnabled ? 'Mute sound alerts' : 'Enable sound alerts'}
            className={`h-[40px] px-2.5 rounded-md border text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              soundEnabled
                ? 'bg-[#EAF5EE] border-[#256044]/30 text-[#256044]'
                : 'bg-[#FAF6EE] border-[#E3D5BE] text-[#6B584C]'
            }`}
          >
            {soundEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
            <span className="hidden xl:inline">{soundEnabled ? 'Alerts On' : 'Muted'}</span>
          </button>

          {/* Locked Role Badge + Switch Role (requires re-login / PIN) */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="h-[36px] sm:h-[40px] px-2 sm:px-3 rounded-md bg-[#FAF6EE] border border-[#E3D5BE] text-[#2B1B12] text-[11px] sm:text-[12px] font-semibold flex items-center gap-1.5">
              <Cloud className="w-3.5 h-3.5 text-[#6E1414] shrink-0" />
              <span className="max-w-[78px] sm:max-w-[160px] truncate">{cloudLabel || activeOperator.name}</span>
            </div>
            {onOpenCloudLogin && (
              <button
                type="button"
                onClick={onOpenCloudLogin}
                className="h-[36px] sm:h-[40px] px-2 sm:px-3 rounded-md bg-white border border-[#E3D5BE] text-[#6E1414] text-[11px] sm:text-[12px] font-bold hover:bg-[#FDF4E7] transition-colors cursor-pointer whitespace-nowrap"
                title="Sign out to switch role (requires PIN or OTP)"
              >
                <span className="sm:hidden">Switch</span>
                <span className="hidden sm:inline">Switch Role</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Desktop & Tablet Collapsible Sidebar */}
        <aside
          className={`hidden md:flex flex-col ${
            sidebarCollapsed ? 'w-[68px] px-1.5' : 'w-[216px] px-2.5'
          } bg-[#FFFFFF] border-r border-[#E3D5BE] py-2.5 shrink-0 overflow-y-auto transition-all duration-200 no-print`}
        >
          <div className={`flex items-center mb-1 ${sidebarCollapsed ? 'justify-center' : 'justify-end px-1'}`}>
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="w-8 h-8 rounded-md border border-[#E3D5BE] bg-[#FAF6EE] hover:bg-[#FDF4E7] text-[#6E1414] flex items-center justify-center transition-colors cursor-pointer"
            >
              {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>
          <nav className="flex-1 flex flex-col" aria-label="Main navigation">
            {renderNavItems(false)}
          </nav>
        </aside>

        {/* Main View Container */}
        <main key={activeNav} className="flex-1 flex flex-col min-w-0 overflow-y-auto bg-[#FAF6EE] view-enter">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Quick-Nav Bar (Petpooja-style) */}
      <nav className="md:hidden h-[58px] bg-white border-t border-[#E3D5BE] flex items-center justify-around px-1 shrink-0 no-print" aria-label="Quick navigation">
        {NAV_GROUPS.flatMap((g) => g.items)
          .filter((it) => (!allowedNavs || allowedNavs.includes(it.id)) && ['register', 'tables', 'orders', 'kitchen', 'expenses'].includes(it.id))
          .slice(0, 5)
          .map((it) => {
            const Icon = it.icon;
            const active = activeNav === it.id;
            return (
              <button
                key={it.id}
                type="button"
                onClick={() => handleNavClick(it.id)}
                className={`flex-1 h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                  active ? 'text-[#6E1414]' : 'text-[#6B584C]'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'scale-110 transition-transform' : ''}`} />
                <span className="truncate max-w-[64px]">{it.label}</span>
              </button>
            );
          })}
      </nav>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden no-print flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div
            className="relative w-[260px] bg-[#FFFFFF] h-full flex flex-col z-50 p-3 overflow-y-auto"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 mb-1 border-b border-[#E3D5BE]">
              <div className="flex items-center gap-2.5">
                <img
                  src="/urban-crave-logo.jpg"
                  alt={restaurantName}
                  className="w-8 h-8 rounded-full border-2 border-[#B88635] object-cover shrink-0"
                />
                <span className="font-semibold text-[18px] text-[#2B1B12] font-serif">
                  {restaurantName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="w-11 h-11 rounded-lg text-[#6B584C] hover:bg-[#FAF6EE] flex items-center justify-center"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 flex flex-col" aria-label="Mobile navigation">
              {renderNavItems(true)}
            </nav>
          </div>
        </div>
      )}
    </div>
  );
}
