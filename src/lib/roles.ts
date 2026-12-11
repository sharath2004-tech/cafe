import type { ActiveNav, Operator } from '../types';
import type { BackendSession } from './backend';

export type EffectiveRole = 'SUPER_ADMIN' | 'OWNER' | 'CASHIER' | 'CAPTAIN' | 'KITCHEN';

export const ALLOWED_NAVS_BY_ROLE: Record<EffectiveRole, ActiveNav[]> = {
  SUPER_ADMIN: ['admin'],
  OWNER: [
    'register',
    'orders',
    'kitchen',
    'tables',
    'reservations',
    'menu',
    'inventory',
    'discounts',
    'customers',
    'dashboard',
    'expenses',
    'reports',
    'shifts',
    'settings',
  ],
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
};

export const DEFAULT_NAV_BY_ROLE: Record<EffectiveRole, ActiveNav> = {
  SUPER_ADMIN: 'admin',
  OWNER: 'register',
  CASHIER: 'register',
  CAPTAIN: 'tables',
  KITCHEN: 'kitchen',
};

export const ROLE_LABELS: Record<EffectiveRole, string> = {
  SUPER_ADMIN: 'Super Admin',
  OWNER: 'Owner / Manager',
  CASHIER: 'Cashier',
  CAPTAIN: 'Captain / Server',
  KITCHEN: 'Kitchen / Chef',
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
