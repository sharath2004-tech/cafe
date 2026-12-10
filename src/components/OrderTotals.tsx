import { Order, RestaurantSettings } from '../types';
import { formatCents } from '../lib/totals';

interface OrderTotalsProps {
  order: Order;
  settings: Pick<RestaurantSettings, 'taxRatePercent' | 'serviceChargeEnabled' | 'serviceChargePercent'>;
  variant?: 'default' | 'receipt';
  showPaymentRows?: boolean;
}

export function OrderTotals({
  order,
  settings,
  variant = 'default',
  showPaymentRows = false,
}: OrderTotalsProps) {
  const isReceipt = variant === 'receipt';
  const rowCls = isReceipt
    ? 'flex items-center justify-between text-[13px] leading-snug tabular-nums'
    : 'flex items-center justify-between text-[13px] leading-snug tabular-nums';

  const itemDiscountOnlyCents = Math.max(0, order.lineDiscountCents - order.happyHourCents);
  const remainingBalance = Math.max(0, order.totalDueCents - order.amountPaidCents);

  return (
    <div className="space-y-1.5">
      <div className={rowCls}>
        <span className="text-[#6B584C]">Subtotal</span>
        <span className="font-medium text-[#2B1B12]">{formatCents(order.subtotalCents)}</span>
      </div>

      {order.happyHourCents > 0 && (
        <div className={rowCls}>
          <span className="text-[#6B584C]">Happy hour</span>
          <span className="font-medium text-[#AD3030]">−{formatCents(order.happyHourCents)}</span>
        </div>
      )}

      {itemDiscountOnlyCents > 0 && (
        <div className={rowCls}>
          <span className="text-[#6B584C]">Item discounts</span>
          <span className="font-medium text-[#AD3030]">−{formatCents(itemDiscountOnlyCents)}</span>
        </div>
      )}

      {order.compCents > 0 && (
        <div className={rowCls}>
          <span className="text-[#6B584C]">Comps</span>
          <span className="font-medium text-[#AD3030]">−{formatCents(order.compCents)}</span>
        </div>
      )}

      {order.orderDiscounts.map((od) => (
        <div key={od.id} className={rowCls}>
          <span className="text-[#6B584C] truncate pr-2">
            {od.name}
            {od.source === 'coupon' && od.couponCode && od.couponCode !== od.name
              ? ` (${od.couponCode})`
              : ''}
            {od.note ? ` · ${od.note}` : ''}
          </span>
          <span className={`font-medium shrink-0 ${od.amountCents > 0 ? 'text-[#AD3030]' : 'text-[#825400]'}`}>
            {od.amountCents > 0 ? `−${formatCents(od.amountCents)}` : formatCents(0)}
          </span>
        </div>
      ))}

      {order.serviceChargeCents > 0 && (
        <div className={rowCls}>
          <span className="text-[#6B584C]">
            Service charge ({settings.serviceChargePercent}%)
          </span>
          <span className="font-medium text-[#2B1B12]">
            {formatCents(order.serviceChargeCents)}
          </span>
        </div>
      )}

      <div className={rowCls}>
        <span className="text-[#6B584C]">CGST ({(settings.taxRatePercent / 2).toFixed(1).replace(/\.0$/, '')}%)</span>
        <span className="font-medium text-[#2B1B12]">{formatCents(Math.floor(order.taxCents / 2))}</span>
      </div>
      <div className={rowCls}>
        <span className="text-[#6B584C]">SGST ({(settings.taxRatePercent / 2).toFixed(1).replace(/\.0$/, '')}%)</span>
        <span className="font-medium text-[#2B1B12]">{formatCents(order.taxCents - Math.floor(order.taxCents / 2))}</span>
      </div>

      <div
        className={`flex items-center justify-between pt-2 mt-1.5 tabular-nums ${
          isReceipt
            ? 'border-t border-dashed border-[#E3D5BE] text-[15px] font-bold text-[#2B1B12]'
            : 'border-t border-[#E3D5BE] text-[16px] font-bold text-[#2B1B12]'
        }`}
      >
        <span>Total due</span>
        <span>{formatCents(order.totalDueCents)}</span>
      </div>

      {showPaymentRows && order.amountPaidCents > 0 && (
        <>
          <div className={rowCls}>
            <span className="text-[#6B584C]">Amount paid</span>
            <span className="font-medium text-[#256044]">
              {formatCents(order.amountPaidCents)}
            </span>
          </div>
          {remainingBalance > 0 && (
            <div className={rowCls}>
              <span className="font-semibold text-[#2B1B12]">Balance due</span>
              <span className="font-bold text-[#2B1B12]">
                {formatCents(remainingBalance)}
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
