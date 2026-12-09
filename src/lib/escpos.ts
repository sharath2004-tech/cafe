/** ESC/POS byte builder + 58mm (32 cols) / 80mm (48 cols) KOT & Bill templates.
 *  Compatible with EZO, Epson TM, and TVS RP thermal printers. */
import type { Order, OrderLine, RestaurantSettings } from '../types';

export const COLS = { 58: 32, 80: 48 } as const;
const enc = new TextEncoder();

export class Esc {
  private b: number[] = [];
  raw(...x: number[]) { this.b.push(...x); return this; }
  init() { return this.raw(0x1b, 0x40); }
  align(a: 'l' | 'c' | 'r') { return this.raw(0x1b, 0x61, { l: 0, c: 1, r: 2 }[a]); }
  bold(on: boolean) { return this.raw(0x1b, 0x45, on ? 1 : 0); }
  size(big: boolean) { return this.raw(0x1d, 0x21, big ? 0x11 : 0); }
  text(s: string) {
    this.b.push(...enc.encode(s.replace(/[^\x20-\x7e\n]/g, '?')));
    return this;
  }
  line(s = '') { return this.text(s + '\n'); }
  feed(n = 3) { return this.raw(0x1b, 0x64, n); }
  cut() { return this.raw(0x1d, 0x56, 0x42, 0x00); }
  qr(data: string, size = 6) {
    const d = enc.encode(data), n = d.length + 3;
    this.raw(0x1d, 0x28, 0x6b, 4, 0, 49, 65, 50, 0);
    this.raw(0x1d, 0x28, 0x6b, 3, 0, 49, 67, size);
    this.raw(0x1d, 0x28, 0x6b, 3, 0, 49, 69, 49);
    this.raw(0x1d, 0x28, 0x6b, n & 255, n >> 8, 49, 80, 48, ...d);
    return this.raw(0x1d, 0x28, 0x6b, 3, 0, 49, 81, 48);
  }
  bytes() { return new Uint8Array(this.b); }
}

const rule = (w: number, ch = '-') => ch.repeat(w);
const lr = (l: string, r: string, w: number) => {
  const room = Math.max(1, w - r.length - 1);
  return (l.length > room ? l.slice(0, room) : l.padEnd(room)) + ' ' + r;
};
const center = (s: string, w: number) => s.length >= w ? s.slice(0, w) : ' '.repeat((w - s.length) >> 1) + s;
const money = (cents: number) => (cents / 100).toFixed(2);

export function wrap(s: string, w: number, indent = 0): string[] {
  const out: string[] = [];
  let cur = '';
  for (const word of s.split(/\s+/)) {
    if ((cur + ' ' + word).trim().length > w - (out.length ? indent : 0)) {
      if (cur) out.push(cur);
      cur = word.slice(0, w);
    } else cur = (cur + ' ' + word).trim();
  }
  if (cur) out.push(cur);
  return out.map((l, i) => (i ? ' '.repeat(indent) : '') + l);
}

/** Delta KOT: prints ONLY `newlySentLines` (or all unsent if called directly). */
export function buildKot(
  order: Order,
  lines: OrderLine[],
  settings: RestaurantSettings,
  kotNo: number,
  isAdditional = false
): Uint8Array {
  const pw = settings.paperWidth ?? 80;
  const w = COLS[pw];
  const e = new Esc().init().align('c').bold(true).size(pw === 80).line(`KOT #${kotNo}`).size(false);
  e.line(order.type === 'dine_in' && order.tableNumber !== null ? `TABLE ${order.tableNumber}` : 'TAKEAWAY').bold(false);
  if (isAdditional) e.bold(true).line('*** ADDITIONAL ITEMS ***').bold(false);
  e.align('l').line(rule(w)).line(`${order.orderNumber} | ${new Date().toLocaleString('en-IN')}`).line(rule(w)).bold(true);
  for (const l of lines.filter((x) => !x.voided)) {
    for (const row of wrap(`${l.quantity} x ${l.nameSnapshot}`, w, 4)) e.line(row);
    if (l.selectedModifiers.length) {
      for (const row of wrap('+ ' + l.selectedModifiers.map((m) => m.optionName).join(', '), w, 4)) e.line('   ' + row);
    }
    if (l.lineNote) e.line(`   Note: ${l.lineNote}`);
  }
  e.bold(false).line(rule(w)).line(`Items: ${lines.reduce((s, l) => s + l.quantity, 0)}`).feed(4).cut();
  return e.bytes();
}

export function buildBill(order: Order, settings: RestaurantSettings, showQr = false): Uint8Array {
  const pw = settings.paperWidth ?? 80;
  const w = COLS[pw];
  const e = new Esc().init().align('c').bold(true).line(center((settings.restaurantName || settings.name).toUpperCase(), w)).bold(false);
  if (settings.address) for (const l of wrap(settings.address, w)) e.line(l);
  if (settings.phone) e.line('Ph: ' + settings.phone);
  if (settings.receiptTaxId) e.line('GSTIN: ' + settings.receiptTaxId);
  e.line(rule(w)).align('l');
  e.line(lr(`Bill: ${order.orderNumber}`, order.type === 'dine_in' && order.tableNumber ? `Table: ${order.tableNumber}` : 'Takeaway', w));
  e.line(new Date(order.openedAt).toLocaleString('en-IN')).line(rule(w));

  const qtyW = 4, amtW = 9, nameW = w - qtyW - amtW;
  e.bold(true).line('Item'.padEnd(nameW) + 'Qty'.padStart(qtyW) + 'Amount'.padStart(amtW)).bold(false).line(rule(w));
  for (const l of order.lines.filter((x) => !x.voided)) {
    const [first, ...rest] = wrap(l.nameSnapshot, nameW - 1, 1);
    e.line(first.padEnd(nameW) + String(l.quantity).padStart(qtyW) + money(l.lineTotalCents).padStart(amtW));
    rest.forEach((r) => e.line(r));
  }
  e.line(rule(w)).line(lr('Subtotal', money(order.subtotalCents), w));
  if (order.discountCents > 0) e.line(lr('Discount', '-' + money(order.discountCents), w));
  if (order.serviceChargeCents > 0) e.line(lr(`Service (${settings.serviceChargePercent}%)`, money(order.serviceChargeCents), w));
  const halfRate = (settings.taxRatePercent / 2).toFixed(1).replace(/\.0$/, '');
  const cgst = Math.floor(order.taxCents / 2);
  const sgst = order.taxCents - cgst;
  e.line(lr(`CGST ${halfRate}%`, money(cgst), w));
  e.line(lr(`SGST ${halfRate}%`, money(sgst), w));
  e.line(rule(w)).bold(true).size(pw === 80);
  e.line(lr('TOTAL', 'Rs.' + money(order.totalDueCents), pw === 80 ? w / 2 : w)).size(false).bold(false);
  if (order.payments.length) {
    e.line(rule(w)).line(order.payments.map((p) => `${p.method === 'cash' ? 'CASH' : 'UPI'} ${money(p.amountCents)}`).join(' | '));
  }
  if (showQr && settings.upiId && order.totalDueCents > 0) {
    const upi = `upi://pay?pa=${settings.upiId}&pn=${encodeURIComponent(settings.name)}&am=${money(order.totalDueCents)}&cu=INR&tn=${encodeURIComponent(order.orderNumber)}`;
    e.align('c').line('Scan to pay (UPI)').qr(upi, pw === 80 ? 6 : 5);
  }
  if (settings.receiptFooter) e.align('c').line(settings.receiptFooter);
  e.feed(4).cut();
  return e.bytes();
}
