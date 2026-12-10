import React, { useState } from 'react';
import { ActiveNav, Operator, Shift } from '../types';
import { useNow } from '../hooks/useNow';
import { formatClock } from '../lib/time';
import {
  BadgePercent,
  Boxes,
  CalendarClock,
  ChartColumn,
  ChefHat,
  ChevronDown,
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
  const [operatorDropdownOpen, setOperatorDropdownOpen] = useState(false);
  const now = useNow(30000);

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

  const renderNavItems = (isDrawer: boolean) =>
    NAV_GROUPS.map((group) => ({
      ...group,
      items: allowedNavs ? group.items.filter((i) => allowedNavs.includes(i.id)) : group.items,
    }))
      .filter((group) => group.items.length > 0)
      .map((group, gIdx) => (
      <div key={group.title} className={gIdx > 0 ? 'mt-1' : ''}>
        {isDrawer ? (
          <div className="px-3 pt-4 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6B584C]">
            {group.title}
          </div>
        ) : (
          <>
            <div className="hidden lg:block px-3 pt-4 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6B584C]">
              {group.title}
            </div>
            {gIdx > 0 && (
              <div className="hidden md:block lg:hidden w-6 h-px bg-[#E3D5BE] mx-auto my-2" />
            )}
          </>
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
                title={!isDrawer ? item.label : undefined}
                aria-current={isSelected ? 'page' : undefined}
                className={`h-[44px] w-full rounded-md flex items-center px-3 gap-3 transition-colors relative text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414] ${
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
                  {!isDrawer && badge && (
                    <span
                      aria-hidden="true"
                      className={`hidden md:block lg:hidden absolute -top-1 -right-1 w-2 h-2 rounded-full ${badge.dotCls}`}
                    />
                  )}
                </span>

                <span
                  className={`text-[14px] truncate leading-none ${
                    isDrawer ? 'inline' : 'md:hidden lg:inline'
                  }`}
                >
                  {item.label}
                </span>

                {badge && badge.count !== null && (
                  <span
                    aria-label={badge.aria}
                    className={`${
                      isDrawer ? 'inline-flex' : 'hidden lg:inline-flex'
                    } ml-auto text-[11px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                      badge.cls
                    }`}
                  >
                    {badge.count}
                  </span>
                )}

                {badge && badge.count === null && (
                  <span
                    aria-label={badge.aria}
                    className={`${
                      isDrawer ? 'inline-block' : 'hidden lg:inline-block'
                    } ml-auto w-1.5 h-1.5 rounded-full bg-[#6E1414]`}
                  />
                )}

                {!isDrawer && (
                  <span className="hidden md:inline lg:hidden sr-only">
                    {item.label}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    ));

  return (
    <div className="flex-1 flex flex-col w-full h-screen overflow-hidden pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* 56px Top Bar */}
      <header className="h-[56px] bg-[#FFFFFF] border-b border-[#E3D5BE] px-4 flex items-center justify-between z-20 shrink-0 select-none no-print">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="md:hidden w-11 h-11 -ml-2 rounded-lg text-[#2B1B12] hover:bg-[#FAF6EE] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414]"
            aria-label="Open navigation menu"
          >
            <HamburgerIcon className="w-5 h-5 text-[#2B1B12]" />
          </button>

          <a
            href="#/"
            aria-label={`${restaurantName}, back to the overview`}
            className="flex items-center gap-2.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414] focus-visible:ring-offset-2"
          >
            <img
              src="/urban-crave-logo.jpg"
              alt={restaurantName}
              className="w-9 h-9 rounded-full border-2 border-[#B88635] object-cover shrink-0 shadow-sm"
            />
            <div className="flex flex-col">
              <span className="font-bold text-[17px] leading-tight text-[#2B1B12] tracking-tight font-serif">
                {restaurantName}
              </span>
              <span className="text-[11px] leading-none text-[#B88635] font-semibold tracking-wide uppercase">
                The Kitchen · Continental · Italian · Chinese
              </span>
            </div>
          </a>
        </div>

        <div className="flex items-center gap-3 sm:gap-4">
          {onOpenCloudLogin && (
            <button
              type="button"
              onClick={onOpenCloudLogin}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FAF6EE] border border-[#E3D5BE] text-[12px] font-medium text-[#2B1B12] hover:bg-[#EAE8E1]"
            >
              <Cloud className="w-3.5 h-3.5 text-[#6E1414]" />
              <span>{cloudLabel || 'Cloud Login'}</span>
            </button>
          )}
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

          {/* Operator Selector Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOperatorDropdownOpen(!operatorDropdownOpen)}
              className="h-[44px] px-2.5 rounded-md bg-[#FAF6EE] border border-[#E3D5BE] text-[#2B1B12] text-[13px] font-medium flex items-center gap-2 hover:bg-[#ecebe6] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414]"
              aria-expanded={operatorDropdownOpen}
              aria-haspopup="true"
            >
              <span className="w-6 h-6 rounded-full bg-[#6E1414] text-white text-[11px] font-bold flex items-center justify-center">
                {activeOperator.initials}
              </span>
              <span className="hidden sm:inline">{activeOperator.name}</span>
              <ChevronDown className="w-4 h-4 text-[#6B584C]" />
            </button>

            {operatorDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setOperatorDropdownOpen(false)}
                />
                <div
                  className="absolute right-0 mt-1.5 w-52 bg-white rounded-lg border border-[#E3D5BE] py-1 z-40"
                  style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
                >
                  <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B584C] border-b border-[#E3D5BE]">
                    Switch Operator
                  </div>
                  {operators
                    .filter((o) => o.active)
                    .map((op) => (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => {
                          onSelectOperator(op.id);
                          setOperatorDropdownOpen(false);
                        }}
                        className={`w-full min-h-[44px] px-3 py-2 text-left text-[13px] flex items-center gap-2.5 hover:bg-[#FAF6EE] ${
                          op.id === activeOperator.id
                            ? 'bg-[#FDF4E7]/60 text-[#6E1414] font-semibold'
                            : 'text-[#2B1B12]'
                        }`}
                      >
                        <span className="w-6 h-6 rounded-full bg-[#2B1B12] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                          {op.initials}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate">{op.name}</div>
                          <div className="text-[11px] text-[#6B584C] capitalize">{op.role}</div>
                        </div>
                      </button>
                    ))}
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Desktop & Tablet Sidebar */}
        <aside className="hidden md:flex flex-col md:w-[76px] lg:w-[216px] bg-[#FFFFFF] border-r border-[#E3D5BE] py-3 px-2.5 shrink-0 overflow-y-auto no-print">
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
