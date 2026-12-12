export interface SavedAddress {
  id: string;
  label: 'Home' | 'Work' | 'Other';
  address: string;
  lat: number;
  lng: number;
  isDefault: boolean;
}

export interface CustomerOrderRecord {
  id: string;
  cafeSlug: string;
  cafeName: string;
  createdAt: string;
  status: string;
  paymentMethod: 'UPI' | 'COD';
  total: number;
  address?: string;
  phone?: string;
  items: Array<{
    slug: string;
    name: string;
    price: number;
    qty: number;
    image?: string;
  }>;
}

export interface CustomerProfileData {
  defaultPhone: string;
  addresses: SavedAddress[];
  orders: CustomerOrderRecord[];
}

const PROFILE_KEY = 'urban_crave_customer_profile_v1';

const EMPTY_PROFILE: CustomerProfileData = {
  defaultPhone: '',
  addresses: [],
  orders: [],
};

export function loadCustomerProfile(): CustomerProfileData {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return EMPTY_PROFILE;
    const parsed = JSON.parse(raw);
    return {
      defaultPhone: typeof parsed?.defaultPhone === 'string' ? parsed.defaultPhone : '',
      addresses: Array.isArray(parsed?.addresses) ? parsed.addresses : [],
      orders: Array.isArray(parsed?.orders) ? parsed.orders : [],
    };
  } catch {
    return EMPTY_PROFILE;
  }
}

export function saveCustomerProfile(data: CustomerProfileData): CustomerProfileData {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
  return data;
}

export function getDefaultAddress(profile: CustomerProfileData): SavedAddress | null {
  return profile.addresses.find((a) => a.isDefault) || profile.addresses[0] || null;
}

export function addSavedAddress(
  profile: CustomerProfileData,
  addr: Omit<SavedAddress, 'id'>
): CustomerProfileData {
  const created: SavedAddress = {
    ...addr,
    id: `addr-${Date.now()}`,
  };
  const nextAddresses = addr.isDefault
    ? [created, ...profile.addresses.map((a) => ({ ...a, isDefault: false }))]
    : [...profile.addresses, created];
  return saveCustomerProfile({ ...profile, addresses: nextAddresses });
}

export function setDefaultAddressId(
  profile: CustomerProfileData,
  id: string
): CustomerProfileData {
  const nextAddresses = profile.addresses.map((a) => ({ ...a, isDefault: a.id === id }));
  return saveCustomerProfile({ ...profile, addresses: nextAddresses });
}

export function removeSavedAddress(
  profile: CustomerProfileData,
  id: string
): CustomerProfileData {
  let nextAddresses = profile.addresses.filter((a) => a.id !== id);
  if (nextAddresses.length > 0 && !nextAddresses.some((a) => a.isDefault)) {
    nextAddresses = nextAddresses.map((a, idx) => ({ ...a, isDefault: idx === 0 }));
  }
  return saveCustomerProfile({ ...profile, addresses: nextAddresses });
}

export function recordCustomerOrder(
  profile: CustomerProfileData,
  order: CustomerOrderRecord
): CustomerProfileData {
  const deduped = [order, ...profile.orders.filter((o) => o.id !== order.id)].slice(0, 40);
  return saveCustomerProfile({
    ...profile,
    defaultPhone: order.phone || profile.defaultPhone,
    orders: deduped,
  });
}
