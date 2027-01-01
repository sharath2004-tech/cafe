/** Backend API client, JWT session, WebSocket URL, and offline-first 10s order + state sync. */
import type { Category, MenuItem, ModifierGroup, Order, RestaurantSettings, RestaurantTable } from '../types';

export interface BackendOutlet {
  id: string;
  name: string;
  slug: string;
  gstin: string;
  fssai: string;
  address: string;
  phone: string;
  upi_id: string;
  paper_width: 58 | 80;
  default_gst_rate: number;
}

export interface BackendSession {
  token: string;
  refresh_token?: string;
  role: 'SUPER_ADMIN' | 'CAFE_ADMIN' | 'OWNER' | 'CASHIER' | 'CAPTAIN' | 'KITCHEN' | 'CUSTOMER';
  name: string;
  email?: string | null;
  cafe_id?: string | null;
  must_change_password?: boolean;
  outlet: BackendOutlet | null;
}

export const AUTH_EVENT = 'cafe-auth-changed';
export const SYNC_STATUS_EVENT = 'cafe-sync-status-changed';

function emitSyncStatus() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SYNC_STATUS_EVENT));
  }
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const SESSION_KEY = 'counter_pos_backend_session_v1';
const REMEMBER_KEY = 'cafe_remember_me';

// "Remember me" unchecked => the session only lives until the browser tab / app process is closed.
if (typeof window !== 'undefined') {
  if (localStorage.getItem(REMEMBER_KEY) === '0' && !sessionStorage.getItem('cafe_alive')) {
    localStorage.removeItem(SESSION_KEY);
  }
  sessionStorage.setItem('cafe_alive', '1');
}
export const setRemember = (remember: boolean) => localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0');
const DIRTY_KEY = 'counter_pos_dirty_orders_v1';
const PENDING_MUTATIONS_KEY = 'counter_pos_pending_mutations_v1';
const UUID_MAP_KEY = 'counter_pos_uuid_map_v1';

interface PendingMutation {
  id: string;
  dedupeKey?: string;
  path: string;
  method: 'PUT' | 'POST';
  json: unknown;
  queuedAt: string;
}

function readPendingMutations(): PendingMutation[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PENDING_MUTATIONS_KEY) ?? '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function writePendingMutations(list: PendingMutation[]) {
  try {
    localStorage.setItem(PENDING_MUTATIONS_KEY, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
  emitSyncStatus();
}

export function enqueueMutation(m: Omit<PendingMutation, 'id' | 'queuedAt'>) {
  const list = readPendingMutations();
  const entry: PendingMutation = {
    ...m,
    id: `mut-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    queuedAt: new Date().toISOString(),
  };
  const next = m.dedupeKey
    ? [...list.filter((x) => x.dedupeKey !== m.dedupeKey), entry]
    : [...list, entry];
  writePendingMutations(next);
}

export async function flushPendingMutations(): Promise<number> {
  if (!navigator.onLine || !getSession()?.outlet) return 0;
  const list = readPendingMutations();
  if (!list.length) return 0;
  const remaining: PendingMutation[] = [];
  let flushed = 0;
  for (const m of list) {
    try {
      await api(m.path, { method: m.method, json: m.json });
      flushed++;
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      // Keep network / 5xx failures for retry; drop permanent 4xx errors
      if (status === 0 || status >= 500) {
        remaining.push(m);
      }
    }
  }
  writePendingMutations(remaining);
  return flushed;
}

export function getPendingSyncCount(): number {
  return getDirtyCount() + readPendingMutations().length;
}

export function isSyncingNow(): boolean {
  return syncing;
}
export const API_BASE: string =
  (import.meta as any).env?.VITE_API_URL ||
  ((import.meta as any).env?.PROD ? 'https://cafe-3nim.onrender.com' : '/api');
const BASE = API_BASE;

export const getSession = (): BackendSession | null => {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null'); } catch { return null; }
};

export const setSession = (s: BackendSession | null) => {
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  else localStorage.removeItem(SESSION_KEY);
  window.dispatchEvent(new Event(AUTH_EVENT));
};

export const wsUrl = (token: string) =>
  (BASE.startsWith('http')
    ? BASE.replace(/^http/, 'ws')
    : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${BASE}`) + `/ws?token=${token}`;

/** Decode JWT `exp` claim (seconds) without external libs; returns null if malformed. */
function jwtExp(token: string): number | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    return typeof payload?.exp === 'number' ? payload.exp : null;
  } catch {
    return null;
  }
}

export function isTokenExpiringSoon(token: string, skewSeconds = 30): boolean {
  const exp = jwtExp(token);
  if (exp === null) return false;
  return exp <= Math.floor(Date.now() / 1000) + skewSeconds;
}

/** Single-flight refresh. Resolves true (new tokens saved), false (refresh token rejected) or null (network down). */
let refreshing: Promise<boolean | null> | null = null;
export function tryRefresh(): Promise<boolean | null> {
  const s = getSession();
  if (!s?.refresh_token) return Promise.resolve(false);
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const r = await fetch(BASE + '/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: s.refresh_token }),
        });
        if (r.status === 401) return false;
        if (!r.ok) return null;
        const d = await r.json();
        const cur = getSession() ?? s;
        localStorage.setItem(SESSION_KEY, JSON.stringify({ ...cur, token: d.token, refresh_token: d.refresh_token }));
        window.dispatchEvent(new Event(AUTH_EVENT));
        return true;
      } catch {
        return null;
      } finally {
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

/** Ensure we have a non-expired access token before opening WebSockets or making direct fetch calls. */
export async function ensureFreshToken(): Promise<string | null> {
  const s = getSession();
  if (!s?.token) return null;
  if (!isTokenExpiringSoon(s.token)) return s.token;
  const refreshed = await tryRefresh();
  if (refreshed === true) return getSession()?.token ?? null;
  if (refreshed === false) {
    forceLogout();
    return null;
  }
  return null;
}

/** Session is dead: clear it and send the user to the login screen. */
export function forceLogout() {
  setSession(null);
  if (!window.location.hash.startsWith('#/auth')) window.location.hash = '#/auth/login';
}

export async function api<T = any>(path: string, init: RequestInit & { json?: unknown; silentAuth?: boolean } = {}, retried = false): Promise<T> {
  let s = getSession();
  if (s && !path.startsWith('/auth/') && !retried && isTokenExpiringSoon(s.token)) {
    const refreshed = await tryRefresh();
    if (refreshed === true) {
      s = getSession();
    } else if (refreshed === false) {
      if (init.silentAuth) setSession(null);
      else forceLogout();
      throw new ApiError('Your session has expired. Please sign in again.', 401, 'unauthorized');
    } else {
      throw new ApiError("Can't reach the server. Check your internet connection.", 0, 'network');
    }
  }
  const headers: Record<string, string> = { ...(init.headers as any) };
  if (s) headers.Authorization = `Bearer ${s.token}`;
  const body = init.json !== undefined ? JSON.stringify(init.json) : init.body;
  if (init.json !== undefined) headers['Content-Type'] = 'application/json';

  let r: Response;
  try {
    r = await fetch(BASE + path, { ...init, body, headers });
  } catch {
    throw new ApiError("Can't reach the server. Check your internet connection and try again.", 0, 'network');
  }

  if (r.status === 401 && s && !path.startsWith('/auth/')) {
    if (!retried) {
      const refreshed = await tryRefresh();
      if (refreshed) return api<T>(path, init, true);
      if (refreshed === null) throw new ApiError("Can't reach the server. Check your internet connection.", 0, 'network');
    }
    if (init.silentAuth) {
      setSession(null);
    } else {
      forceLogout();
    }
    throw new ApiError('Your session has expired. Please sign in again.', 401, 'unauthorized');
  }

  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    const d = e.detail;
    let msg: string;
    let code: string | undefined;
    if (typeof d === 'string') msg = d;
    else if (Array.isArray(d)) msg = d.map((x: any) => String(x.msg ?? '').replace(/^Value error, /, '')).filter(Boolean).join('. ') || 'Please check the details you entered.';
    else if (d && typeof d === 'object') { msg = d.message ?? 'Request failed'; code = d.code; }
    else msg = r.status >= 500 ? 'Something went wrong on our side. Please try again shortly.' : r.statusText || 'Request failed';
    throw new ApiError(msg, r.status, code);
  }
  return r.headers.get('content-type')?.includes('json') ? r.json() : (r.text() as any);
}

/** Look up the backend UUID previously assigned to a legacy local `ord-...` ID without creating a new mapping. */
export function getMappedUuid(localId: string): string | null {
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(localId)) return localId;
  try {
    const map: Record<string, string> = JSON.parse(localStorage.getItem(UUID_MAP_KEY) ?? '{}');
    return map[localId] ?? null;
  } catch {
    return null;
  }
}

/** Deterministic UUID per local string ID so offline retries are always idempotent on the server. */
function toUuid(localId: string): string {
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(localId)) return localId;
  const map: Record<string, string> = JSON.parse(localStorage.getItem(UUID_MAP_KEY) ?? '{}');
  if (!map[localId]) {
    map[localId] = crypto.randomUUID();
    localStorage.setItem(UUID_MAP_KEY, JSON.stringify(map));
  }
  return map[localId];
}

function mapOrderToBackend(o: Order, settings: RestaurantSettings) {
  const kotId = o.lines.some((l) => l.sent) ? toUuid(`${o.id}-kot-1`) : null;
  const status =
    o.serviceStatus === 'canceled'
      ? 'CANCELLED'
      : o.paymentStatus === 'paid' || (o.payments.length > 0 && o.amountPaidCents >= o.totalDueCents)
      ? 'PAID'
      : o.serviceStatus === 'closed'
      ? 'BILLED'
      : 'RUNNING';

  return {
    id: toUuid(o.id),
    table_id: null,
    order_type: o.type === 'dine_in' ? 'DINE_IN' : 'TAKEAWAY',
    status,
    bill_no: o.orderNumber,
    customer_name: o.customerName || '',
    customer_phone: o.customerPhone || '',
    discount_type: 'FLAT',
    discount_value: o.discountCents / 100,
    payments: o.payments.map((p) => ({
      mode: p.method === 'cash' ? 'CASH' : 'UPI',
      amount: p.amountCents / 100,
    })),
    kots: kotId ? [{ id: kotId, kot_no: 1 }] : [],
    items: o.lines.map((l) => ({
      id: toUuid(l.id),
      menu_item_id: null,
      kot_id: l.sent ? kotId : null,
      name: l.nameSnapshot,
      variant: l.selectedModifiers.map((m) => m.optionName).join(', '),
      addons: [],
      qty: l.quantity,
      unit_price: l.unitPriceCentsSnapshot / 100,
      tax_rate: l.taxRatePercentSnapshot ?? settings.taxRatePercent ?? 5,
      is_void: l.voided,
    })),
    voids: o.lines
      .filter((l) => l.voided && l.sent && l.voidReason)
      .map((l) => ({ item_id: toUuid(l.id), reason: l.voidReason || 'Voided' })),
    created_at: o.openedAt,
  };
}

export function getDirtyCount(): number {
  const q: Record<string, Order> = JSON.parse(localStorage.getItem(DIRTY_KEY) ?? '{}');
  return Object.keys(q).length;
}

export function getDirtyOrderIds(): Set<string> {
  try {
    const q: Record<string, Order> = JSON.parse(localStorage.getItem(DIRTY_KEY) ?? '{}');
    return new Set(Object.keys(q));
  } catch {
    return new Set();
  }
}

export function markOrderDirty(order: Order) {
  const q: Record<string, Order> = JSON.parse(localStorage.getItem(DIRTY_KEY) ?? '{}');
  q[order.id] = order;
  localStorage.setItem(DIRTY_KEY, JSON.stringify(q));
  emitSyncStatus();
}

let syncing = false;
let resyncRequested = false;
export async function syncDirtyOrders(settings: RestaurantSettings): Promise<number> {
  if (!navigator.onLine || !getSession()?.outlet) return 0;
  if (syncing) {
    resyncRequested = true;
    return 0;
  }
  const q: Record<string, Order> = JSON.parse(localStorage.getItem(DIRTY_KEY) ?? '{}');
  const entries = Object.entries(q);
  const hasMutations = readPendingMutations().length > 0;
  if (!entries.length && !hasMutations) return 0;
  syncing = true;
  resyncRequested = false;
  emitSyncStatus();
  try {
    let synced = 0;
    if (entries.length > 0) {
      const payload = entries.map(([, o]) => mapOrderToBackend(o, settings));
      const res: { id: string; ok: boolean; permanent?: boolean }[] = await api('/orders/sync', {
        method: 'POST',
        json: payload,
      });
      for (const [idx, r] of res.entries()) {
        if (r.ok || r.permanent) {
          delete q[entries[idx][0]];
          if (r.ok) synced++;
        }
      }
      localStorage.setItem(DIRTY_KEY, JSON.stringify(q));
    }
    synced += await flushPendingMutations();
    return synced;
  } catch {
    return 0;
  } finally {
    syncing = false;
    emitSyncStatus();
    if (resyncRequested) {
      resyncRequested = false;
      syncDirtyOrders(settings).catch(() => undefined);
    }
  }
}

export function startAutoSync(getSettings: () => RestaurantSettings, ms = 10_000) {
  const run = () => syncDirtyOrders(getSettings());
  const onOnline = () => {
    emitSyncStatus();
    run();
  };
  const onOffline = () => emitSyncStatus();
  const id = window.setInterval(run, ms);
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  run();
  return () => {
    window.clearInterval(id);
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', onOffline);
  };
}

export async function uploadImage(file: File): Promise<string> {
  const s = getSession();
  if (!s?.outlet) throw new Error('Sign in to Cloud POS to upload images');
  const token = (await ensureFreshToken()) ?? s.token;
  const form = new FormData();
  form.set('file', file);
  const r = await fetch(`${BASE}/upload`, {
    method: 'POST',
    body: form,
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    throw new Error(typeof e.detail === 'string' ? e.detail : 'Image upload failed');
  }
  const data = await r.json();
  return data.url as string;
}

export function pushSettings(s: RestaurantSettings) {
  const sess = getSession();
  if (!sess?.outlet || (sess.role !== 'OWNER' && sess.role !== 'CAFE_ADMIN')) return;
  const { name, address, phone, receiptTaxId, upiId, paperWidth, taxRatePercent, ...ui_settings } = s;
  const payload = {
    name: s.restaurantName || name,
    address: address || '',
    phone: phone || '',
    gstin: receiptTaxId || '',
    fssai: '',
    upi_id: upiId || '',
    paper_width: paperWidth ?? 80,
    default_gst_rate: taxRatePercent ?? 5,
    ui_settings,
  };
  if (!navigator.onLine) {
    enqueueMutation({ dedupeKey: 'settings', path: '/settings', method: 'PUT', json: payload });
    return;
  }
  api('/settings', { method: 'PUT', json: payload }).catch((err) => {
    const st = err instanceof ApiError ? err.status : 0;
    if (st === 0 || st >= 500) {
      enqueueMutation({ dedupeKey: 'settings', path: '/settings', method: 'PUT', json: payload });
    }
  });
}

export function pushCatalog(categories: Category[], menuItems: MenuItem[], modifierGroups: ModifierGroup[]) {
  const s = getSession();
  if (!s?.outlet || (s.role !== 'OWNER' && s.role !== 'CAFE_ADMIN')) return;
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const grpMap = new Map(modifierGroups.map((g) => [g.id, g]));
  const payload = {
    categories: categories.map((c, idx) => ({ name: c.name, color: '#3D580B', sort: c.sortOrder ?? idx })),
    items: menuItems
      .filter((m) => !m.archived)
      .map((m) => {
        const singleGrp = m.modifierGroupIds.map((id) => grpMap.get(id)).find((g) => g?.selectionType === 'single');
        const multiGrps = m.modifierGroupIds.map((id) => grpMap.get(id)).filter((g) => g && g.selectionType === 'multiple');
        return {
          category_name: catMap.get(m.category) || m.category || 'General',
          name: m.name,
          description: m.description || '',
          shortcode: m.code || m.name.slice(0, 3).toUpperCase(),
          is_veg: m.isVeg ?? true,
          price: m.priceCents / 100,
          tax_rate: m.taxCategory === 'exempt' ? 0 : (m.taxRatePercent && m.taxRatePercent > 0 ? m.taxRatePercent : null),
          variants: singleGrp
            ? singleGrp.options.map((o) => ({ name: o.name, price: (m.priceCents + o.priceDeltaCents) / 100 }))
            : [],
          addons: multiGrps.flatMap((g) =>
            g!.options.map((o) => ({ name: o.name, price: o.priceDeltaCents / 100 }))
          ),
          image_url: m.image || '',
          available: m.available,
        };
      }),
  };
  if (!navigator.onLine) {
    enqueueMutation({ dedupeKey: 'menu_sync', path: '/menu/sync', method: 'PUT', json: payload });
    return;
  }
  api('/menu/sync', { method: 'PUT', json: payload }).catch((err) => {
    const st = err instanceof ApiError ? err.status : 0;
    if (st === 0 || st >= 500) {
      enqueueMutation({ dedupeKey: 'menu_sync', path: '/menu/sync', method: 'PUT', json: payload });
    }
  });
}

export function pushTables(tables: RestaurantTable[]) {
  const s = getSession();
  if (!s?.outlet || (s.role !== 'OWNER' && s.role !== 'CAFE_ADMIN')) return;
  const payload = tables.map((t) => ({
    label: `T${t.number}`,
    section: t.area || 'Main',
    seats: t.capacity || 4,
    x: 0,
    y: 0,
  }));
  if (!navigator.onLine) {
    enqueueMutation({ dedupeKey: 'tables_sync', path: '/tables/sync', method: 'PUT', json: payload });
    return;
  }
  api('/tables/sync', { method: 'PUT', json: payload }).catch((err) => {
    const st = err instanceof ApiError ? err.status : 0;
    if (st === 0 || st >= 500) {
      enqueueMutation({ dedupeKey: 'tables_sync', path: '/tables/sync', method: 'PUT', json: payload });
    }
  });
}

export function pushState(key: string, data: unknown) {
  if (!getSession()?.outlet) return;
  const path = `/state/${key}`;
  const payload = { data };
  if (!navigator.onLine) {
    enqueueMutation({ dedupeKey: `state:${key}`, path, method: 'PUT', json: payload });
    return;
  }
  api(path, { method: 'PUT', json: payload }).catch((err) => {
    const st = err instanceof ApiError ? err.status : 0;
    if (st === 0 || st >= 500) {
      enqueueMutation({ dedupeKey: `state:${key}`, path, method: 'PUT', json: payload });
    }
  });
}

export async function fetchCloudSnapshot() {
  if (!getSession()?.outlet) return null;
  const [settingsRes, stateRes, menuRes, tablesRes, ordersRes] = await Promise.all([
    api('/settings').catch(() => null),
    api('/state').catch(() => ({})),
    api('/menu').catch(() => null),
    api('/tables').catch(() => null),
    api('/orders?include_closed=true').catch(() => null),
  ]);
  return { settingsRes, stateRes: stateRes || {}, menuRes, tablesRes, ordersRes };
}

export interface BackendCategory {
  id: string;
  name: string;
  color: string;
  sort: number;
}

export interface BackendMenuItem {
  id: string;
  category_id: string;
  name: string;
  shortcode: string;
  is_veg: boolean;
  price: number;
  tax_rate: number | null;
  variants: { name: string; price: number }[];
  addons: { name: string; price: number }[];
  image_url?: string;
  available: boolean;
}

export interface BackendTable {
  id: string;
  label: string;
  section: string;
  seats: number;
  x: number;
  y: number;
}

export async function fetchBackendMenu(): Promise<{ categories: BackendCategory[]; items: BackendMenuItem[] }> {
  return api('/menu');
}

export async function fetchBackendTables(): Promise<BackendTable[]> {
  return api('/tables');
}

export async function fetchBackendOrders(): Promise<any[]> {
  return api('/orders');
}

export function mapBackendOrderToPosOrder(
  r: any,
  operator: { id: string; name: string } = { id: 'web', name: r?.source || 'WEB' },
  shiftId: string | null = null
): Order {
  const now = new Date().toISOString();
  const source = r?.source || 'WEB';
  const tableLabel = r?.table_label ?? r?.table ?? null;
  const parsedTableNum = tableLabel ? Number(String(tableLabel).replace(/[^\d]/g, '')) || null : null;
  const lines = (r?.items || []).map((i: any) => {
    const unitCents = Math.round((Number(i.unit_price) || 0) * 100);
    const qty = Math.max(1, Number(i.qty) || 1);
    return {
      id: String(i.id || crypto.randomUUID()),
      menuItemId: String(i.menu_item_id || i.id || 'web-item'),
      nameSnapshot: `${i.name || 'Item'}${i.variant ? ` (${i.variant})` : ''}`,
      basePriceCentsSnapshot: unitCents,
      quantity: qty,
      selectedModifiers: Array.isArray(i.addons)
        ? i.addons.map((a: string) => ({
            groupId: 'addon',
            groupName: 'Addon',
            optionId: a,
            optionName: a,
            priceDeltaCents: 0,
          }))
        : [],
      unitPriceCentsSnapshot: unitCents,
      taxRatePercentSnapshot: i.tax_rate ?? 5,
      lineTotalCents: unitCents * qty,
      station: 'grill' as const,
      addedAt: r?.created_at || now,
      sent: true,
      sentAt: r?.created_at || now,
      bumpedAt: null,
      voided: Boolean(i.is_void),
      voidReason: null,
      voidedAt: null,
      lineNote: '',
      lineDiscountType: 'none' as const,
      lineDiscountKind: null,
      lineDiscountValue: 0,
      lineDiscountLabel: null,
      lineDiscountRuleId: null,
      lineDiscountCents: 0,
      compReason: null,
      approvedBy: null,
    };
  });

  const statusMap: Record<string, Order['serviceStatus']> = {
    RUNNING: 'sent',
    BILLED: 'closed',
    PAID: 'closed',
    CANCELLED: 'canceled',
    REJECTED: 'canceled',
  };
  const serviceStatus = statusMap[String(r?.status || 'RUNNING')] ?? 'sent';
  const hasPayments = Array.isArray(r?.payments) && r.payments.length > 0;
  const totalCents = Math.round((Number(r?.total) || 0) * 100);
  const deliveryAddress = String(r?.delivery_address || '').trim();
  const upiRef = String(r?.upi_ref || '').trim();
  const payMethod = String(r?.payment_method || '').trim();
  const noteParts = [
    payMethod && payMethod !== 'DINE_IN' ? `Payment: ${payMethod}` : '',
    upiRef ? `UPI Ref: ${upiRef}` : '',
    deliveryAddress ? `Address: ${deliveryAddress}` : '',
  ].filter(Boolean);

  return {
    id: String(r.id),
    orderNumber:
      r?.bill_no ||
      `${source === 'WHATSAPP' ? 'WA' : source === 'POS' ? 'POS' : 'WEB'}-${String(r.id).slice(0, 6).toUpperCase()}`,
    type: tableLabel || String(r?.order_type || '').toUpperCase() === 'DINE_IN' ? 'dine_in' : 'takeaway',
    tableNumber: parsedTableNum,
    guestCount: 1,
    customerId: null,
    customerName: r?.customer_name || null,
    customerPhone: r?.customer_phone || null,
    operatorId: operator.id,
    operatorName: operator.name,
    serviceStatus,
    paymentStatus: hasPayments || r?.status === 'PAID' ? 'paid' : 'unpaid',
    lines,
    orderDiscounts: [],
    subtotalCents: Math.round((Number(r?.subtotal) || 0) * 100),
    lineDiscountCents: 0,
    compCents: 0,
    happyHourCents: 0,
    orderDiscountCents: 0,
    discountCents: Math.round((Number(r?.discount_amount) || 0) * 100),
    serviceChargeCents: 0,
    taxCents: Math.round((Number(r?.tax_amount) || 0) * 100),
    totalDueCents: totalCents,
    amountPaidCents: hasPayments || r?.status === 'PAID' ? totalCents : 0,
    refundedAmountCents: 0,
    payments: (r?.payments || []).map((p: any, idx: number) => ({
      id: `pay-${idx}`,
      timestamp: now,
      shiftId,
      method: p.mode === 'CASH' ? 'cash' : 'card_demo',
      amountCents: Math.round((Number(p.amount) || 0) * 100),
      operatorId: operator.id,
      operatorName: operator.name,
    })),
    refunds: [],
    openedAt: r?.created_at || now,
    sentAt: now,
    closedAt: serviceStatus === 'closed' || serviceStatus === 'canceled' ? now : null,
    shiftId,
    prepNote: deliveryAddress ? `Delivery: ${deliveryAddress}` : '',
    internalNote: noteParts.join(' · '),
    reservationId: null,
    timeline: [
      {
        timestamp: now,
        description: `Accepted ${source} order`,
        operatorName: operator.name,
      },
    ],
  };
}

export async function fetchDayClosingSummary(day?: string): Promise<{
  date: string;
  cash_sales: number;
  upi_sales: number;
  cash_expenses: number;
  already_closed: boolean;
}> {
  return api(day ? `/day-closing/summary?day=${encodeURIComponent(day)}` : '/day-closing/summary');
}

export async function submitDayClosing(actual_cash: number, notes = ''): Promise<{
  id: string;
  expected_cash: number;
  actual_cash: number;
  variance: number;
}> {
  return api('/day-closing', { method: 'POST', json: { actual_cash, notes } });
}
