import { Order, RestaurantSettings } from '../types';
import { formatCents, formatDateTime } from '../storage';
import { Printer, Share2, X, Zap } from 'lucide-react';
import { OrderTotals } from './OrderTotals';
import { buildBill } from '../lib/escpos';
import { printBytes } from '../lib/printer';

interface ReceiptModalProps {
  order: Order | null;
  settings: RestaurantSettings;
  isOpen: boolean;
  onClose: () => void;
}

export function ReceiptModal({ order, settings, isOpen, onClose }: ReceiptModalProps) {
  if (!isOpen || !order) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleThermalPrint = async () => {
    try {
      await printBytes(buildBill(order, settings, Boolean(settings.upiId)));
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const handleWhatsAppShare = () => {
    const lines = order.lines
      .filter((l) => !l.voided)
      .map((l) => `${l.quantity}x ${l.nameSnapshot} - ${formatCents(l.lineTotalCents)}`)
      .join('\n');
    const msg = [
      `*${settings.name}*`,
      settings.receiptTaxId ? `GSTIN: ${settings.receiptTaxId}` : '',
      `Bill: ${order.orderNumber}`,
      '----------------',
      lines,
      '----------------',
      `Subtotal: ${formatCents(order.subtotalCents)}`,
      order.discountCents > 0 ? `Discount: -${formatCents(order.discountCents)}` : '',
      `GST (${settings.taxRatePercent}%): ${formatCents(order.taxCents)}`,
      `*Total: ${formatCents(order.totalDueCents)}*`,
      '',
      settings.receiptFooter || 'Thank you! Visit again.',
    ]
      .filter(Boolean)
      .join('\n');
    const phone = (order.customerPhone || '').replace(/\D/g, '');
    const url = phone
      ? `https://wa.me/${phone.length === 10 ? '91' + phone : phone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank', 'noopener');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto">
      <div 
        className="bg-[#FFFFFF] rounded-lg border border-[#E3D5BE] w-full max-w-[440px] flex flex-col max-h-[90vh] overflow-hidden"
        style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
      >
        {/* Modal Header (Hidden on print) */}
        <div className="px-4 py-3 border-b border-[#E3D5BE] flex items-center justify-between no-print bg-[#FAF6EE]">
          <h3 className="font-semibold text-[16px] text-[#2B1B12]">Receipt Preview</h3>
          <div className="flex items-center gap-2">
            <button
              onClick={handleWhatsAppShare}
              className="h-[36px] px-3 rounded-md bg-[#256044] text-white text-[13px] font-medium flex items-center gap-1.5 hover:bg-[#1d4c36] transition-colors"
              title="Share bill on WhatsApp"
            >
              <Share2 className="w-4 h-4" />
              WhatsApp
            </button>
            <button
              onClick={handleThermalPrint}
              className="h-[36px] px-3 rounded-md bg-[#6E1414] text-white text-[13px] font-medium flex items-center gap-1.5 hover:bg-[#550E0E] transition-colors"
            >
              <Zap className="w-4 h-4" />
              ESC/POS Print
            </button>
            <button
              onClick={handlePrint}
              className="h-[36px] px-3 rounded-md bg-[#2B1B12] text-white text-[13px] font-medium flex items-center gap-1.5 hover:bg-black transition-colors"
            >
              <Printer className="w-4 h-4" />
              Browser Print
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-md text-[#6B584C] hover:bg-[#E3D5BE]/50"
              aria-label="Close receipt"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Receipt Content Body */}
        <div className="p-6 overflow-y-auto font-sans tabular-nums text-[13px] text-[#2B1B12] flex flex-col gap-4 print-root">
          {/* Header */}
          <div className="text-center flex flex-col gap-1 border-b border-dashed border-[#E3D5BE] pb-4">
            <h2 className="font-bold text-[18px] tracking-tight font-serif">{settings.name}</h2>
            <p className="text-[12px] text-[#6B584C]">{settings.address}</p>
            <p className="text-[12px] text-[#6B584C]">{settings.phone}</p>
            {settings.receiptTaxId && (
              <p className="text-[11px] font-semibold text-[#6B584C]">GSTIN: {settings.receiptTaxId}</p>
            )}
          </div>

          {/* Meta */}
          <div className="flex flex-col gap-1 text-[12px] border-b border-dashed border-[#E3D5BE] pb-3">
            <div className="flex justify-between">
              <span>Order:</span>
              <span className="font-bold">{order.orderNumber}</span>
            </div>
            <div className="flex justify-between">
              <span>Date:</span>
              <span>{formatDateTime(order.openedAt)}</span>
            </div>
            <div className="flex justify-between">
              <span>Service:</span>
              <span>{order.type === 'dine_in' ? `Table ${order.tableNumber ?? 'N/A'} (${order.guestCount} guests)` : 'Takeaway'}</span>
            </div>
            {order.customerName && (
              <div className="flex justify-between">
                <span>Customer:</span>
                <span>{order.customerName}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Operator:</span>
              <span>{order.operatorName}</span>
            </div>
          </div>

          {/* Items */}
          <div className="flex flex-col gap-2.5 border-b border-dashed border-[#E3D5BE] pb-4">
            {order.lines.filter(l => !l.voided).map((line) => (
              <div key={line.id} className="flex flex-col gap-0.5">
                <div className="flex justify-between items-start">
                  <span className="font-semibold">{line.quantity}x {line.nameSnapshot}</span>
                  <span className="tabular-nums">{formatCents(line.lineTotalCents)}</span>
                </div>
                {line.selectedModifiers.map((mod, idx) => (
                  <div key={idx} className="flex justify-between text-[11px] text-[#6B584C] pl-4">
                    <span>+ {mod.optionName}</span>
                    {mod.priceDeltaCents > 0 && (
                      <span className="tabular-nums">+{formatCents(mod.priceDeltaCents * line.quantity)}</span>
                    )}
                  </div>
                ))}
                {line.lineNote && (
                  <p className="text-[11px] text-[#6B584C] italic pl-4">"{line.lineNote}"</p>
                )}
                {line.lineDiscountCents > 0 && (
                  <div className="flex justify-between text-[11px] text-[#AD3030] pl-4">
                    <span>{line.lineDiscountLabel || 'Discount'}</span>
                    <span className="tabular-nums">−{formatCents(line.lineDiscountCents)}</span>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Financial Totals */}
          <div className="border-b border-dashed border-[#E3D5BE] pb-3">
            <OrderTotals order={order} settings={settings} variant="receipt" />
          </div>

          {/* Payments & Refunds */}
          <div className="flex flex-col gap-1 text-[12px] border-b border-dashed border-[#E3D5BE] pb-3">
            {order.payments.map((payment) => (
              <div key={payment.id} className="space-y-0.5">
                <div className="flex justify-between">
                  <span>
                    Paid ({payment.method === 'cash' ? 'Cash' : 'Card (demo)'}):
                  </span>
                  <span className="tabular-nums font-semibold">{formatCents(payment.amountCents)}</span>
                </div>
                {payment.tipCents && payment.tipCents > 0 ? (
                  <div className="flex justify-between text-[11px] text-[#6B584C] pl-3">
                    <span>Tip:</span>
                    <span className="tabular-nums">{formatCents(payment.tipCents)}</span>
                  </div>
                ) : null}
              </div>
            ))}

            {order.payments.some(p => p.tenderedCents) && (
              <div className="flex justify-between text-[#6B584C] text-[11px]">
                <span>Cash Tendered:</span>
                <span className="tabular-nums">
                  {formatCents(order.payments.find(p => p.tenderedCents)?.tenderedCents || 0)}
                </span>
              </div>
            )}

            {order.payments.some(p => p.changeDueCents) && (
              <div className="flex justify-between text-[#6B584C] text-[11px]">
                <span>Change Returned:</span>
                <span className="tabular-nums">
                  {formatCents(order.payments.find(p => p.changeDueCents)?.changeDueCents || 0)}
                </span>
              </div>
            )}

            {order.refunds.map((refund) => (
              <div key={refund.id} className="flex justify-between text-[#AD3030]">
                <span>Refund ({refund.method === 'cash' ? 'Cash' : 'Card'}):</span>
                <span className="tabular-nums">-{formatCents(refund.amountCents)}</span>
              </div>
            ))}

            <div className="flex justify-between font-bold pt-1">
              <span>Remaining Balance:</span>
              <span className="tabular-nums">
                {formatCents(Math.max(0, order.totalDueCents - order.amountPaidCents))}
              </span>
            </div>
          </div>

          {/* Footer Note */}
          <div className="text-center text-[12px] text-[#6B584C] py-2">
            {order.discountCents > 0 && (
              <p className="font-semibold text-[#2B1B12] mb-1.5">
                You saved {formatCents(order.discountCents)}
              </p>
            )}
            <p>{settings.receiptFooter}</p>
            <p className="text-[10px] mt-1 text-[#825400]">[ Simulated POS Receipt ]</p>
          </div>
        </div>

        {/* Action Button (Hidden on print) */}
        <div className="p-3 border-t border-[#E3D5BE] bg-[#FAF6EE] flex justify-end no-print">
          <button
            onClick={onClose}
            className="h-[40px] px-5 rounded-md bg-[#2B1B12] text-white text-[14px] font-medium hover:bg-black transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
