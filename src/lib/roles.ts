import type { ActiveNav, Operator } from '../types';
import type { BackendSession } from './backend';

export type EffectiveRole =
  | 'SUPER_ADMIN'
  | 'CAFE_ADMIN'
  | 'OWNER'
  | 'CASHIER'
  | 'CAPTAIN'
  | 'KITCHEN'
  | 'CUSTOMER';

const CAFE_ADMIN_NAVS: ActiveNav[] = [
  'dashboard',
  'register',
  'orders',
  'kitchen',
  'tables',
  'reservations',
  'menu',
  'inventory',
  'discounts',
  'customers',
  'expenses',
  'reports',
  'shifts',
  'settings',
];

export const ALLOWED_NAVS_BY_ROLE: Record<EffectiveRole, ActiveNav[]> = {
  SUPER_ADMIN: ['admin'],
  CAFE_ADMIN: CAFE_ADMIN_NAVS,
  OWNER: CAFE_ADMIN_NAVS,
  CASHIER: [
    'register',
    'orders',
    'kitchen',
    'tables',
    'reservations',
    'customers',
    'expenses',
    'shifts',
  ],
  CAPTAIN: [
    'register',
    'orders',
    'kitchen',
    'tables',
    'reservations',
    'customers',
  ],
  KITCHEN: ['kitchen'],
  CUSTOMER: [],
};

export const DEFAULT_NAV_BY_ROLE: Record<EffectiveRole, ActiveNav> = {
  SUPER_ADMIN: 'admin',
  CAFE_ADMIN: 'dashboard',
  OWNER: 'dashboard',
  CASHIER: 'register',
  CAPTAIN: 'tables',
  KITCHEN: 'kitchen',
  CUSTOMER: 'menu',
};

export const ROLE_LABELS: Record<EffectiveRole, string> = {
  SUPER_ADMIN: 'Super Admin',
  CAFE_ADMIN: 'Cafe Admin',
  OWNER: 'Owner / Manager',
  CASHIER: 'Cashier',
  CAPTAIN: 'Captain / Server',
  KITCHEN: 'Kitchen / Chef',
  CUSTOMER: 'Customer',
};

export function getEffectiveRole(
  cloudSession: BackendSession | null,
  activeOperator: Operator
): EffectiveRole {
  if (cloudSession) {
    return cloudSession.role;
  }
  if (activeOperator.role === 'manager') return 'OWNER';
  if (activeOperator.role === 'cashier') return 'CASHIER';
  return 'CAPTAIN';
}

export function isNavAllowed(role: EffectiveRole, nav: ActiveNav): boolean {
  return ALLOWED_NAVS_BY_ROLE[role].includes(nav);
}
