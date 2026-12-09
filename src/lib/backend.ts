/** Backend API client, JWT session, WebSocket URL, and offline-first 10s order sync queue. */
import type { Order, RestaurantSettings } from '../types';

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
  role: 'SUPER_ADMIN' | 'OWNER' | 'CASHIER' | 'CAPTAIN';
  name: string;
  outlet: BackendOutlet | null;
}

const SESSION_KEY = 'counter_pos_backend_session_v1';
const DIRTY_KEY = 'counter_pos_dirty_orders_v1';
const UUID_MAP_KEY = 'counter_pos_uuid_map_v1';
const BASE = (import.meta as any).env?.VITE_API_URL ?? '/api';

export const getSession = (): BackendSession | null => {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null'); } catch { return null; }
};

export const setSession = (s: BackendSession | null) => {
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  else localStorage.removeItem(SESSION_KEY);
};

export const wsUrl = (token: string) =>
  (BASE.startsWith('http')
    ? BASE.replace(/^http/, 'ws')
    : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${BASE}`) + `/ws?token=${token}`;

export async function api<T = any>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const s = getSession();
  const headers: Record<string, string> = { ...(init.headers as any) };
  if (s) headers.Authorization = `Bearer ${s.token}`;
  if (init.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(init.json);
  }
  const r = await fetch(BASE + path, { ...init, headers });
  if (r.status === 401 && s && !path.startsWith('/auth')) {
    setSession(null);
  }
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    throw new Error(typeof e.detail === 'string' ? e.detail : JSON.stringify(e.detail ?? r.statusText));
  }
  return r.headers.get('content-type')?.includes('json') ? r.json() : (r.text() as any);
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
      : o.paymentStatus === 'paid'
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

export function markOrderDirty(order: Order) {
  const q: Record<string, Order> = JSON.parse(localStorage.getItem(DIRTY_KEY) ?? '{}');
  q[order.id] = order;
  localStorage.setItem(DIRTY_KEY, JSON.stringify(q));
}

let syncing = false;
export async function syncDirtyOrders(settings: RestaurantSettings): Promise<number> {
  if (syncing || !navigator.onLine || !getSession()?.outlet) return 0;
  const q: Record<string, Order> = JSON.parse(localStorage.getItem(DIRTY_KEY) ?? '{}');
  const entries = Object.entries(q);
  if (!entries.length) return 0;
  syncing = true;
  try {
    const payload = entries.map(([, o]) => mapOrderToBackend(o, settings));
    const res: { id: string; ok: boolean; permanent?: boolean }[] = await api('/orders/sync', {
      method: 'POST',
      json: payload,
    });
    let synced = 0;
    for (const [idx, r] of res.entries()) {
      if (r.ok || r.permanent) {
        delete q[entries[idx][0]];
        if (r.ok) synced++;
      }
    }
    localStorage.setItem(DIRTY_KEY, JSON.stringify(q));
    return synced;
  } catch {
    return 0;
  } finally {
    syncing = false;
  }
}

export function startAutoSync(getSettings: () => RestaurantSettings, ms = 10_000) {
  const run = () => syncDirtyOrders(getSettings());
  const id = window.setInterval(run, ms);
  window.addEventListener('online', run);
  run();
  return () => {
    window.clearInterval(id);
    window.removeEventListener('online', run);
  };
}
