import { RestaurantSettings } from '../../types';
import { ZReportData } from '../../lib/reports';
import { formatClock, formatMonthDay } from '../../lib/time';
import { formatCents } from '../../lib/totals';

interface ZReportBodyProps {
  data: ZReportData;
  settings: RestaurantSettings;
  compact?: boolean;
}

export function ZReportBody({ data, settings, compact = false }: ZReportBodyProps) {
  const r = data.report;
  const nowStr = `${formatMonthDay(new Date())}, ${formatClock(new Date())}`;

  return (
    <div className="print-root bg-white p-5 font-sans tabular-nums text-[13px] text-[#2B1B12] space-y-3">
      {/* 1. Header */}
      <div className="text-center space-y-0.5 pb-3 border-b border-dashed border-[#E3D5BE]">
        <div className="font-serif font-bold text-[18px] text-[#2B1B12]">
          {settings.name}
        </div>
        <div className="text-[12px] text-[#6B584C]">{settings.address}</div>
        <div className="text-[12px] text-[#6B584C]">{settings.phone}</div>
        <div className="pt-2 font-bold text-[12px] tracking-[0.12em] uppercase text-[#2B1B12]">
          Z-REPORT · END OF DAY
        </div>
        <div className="text-[12px] text-[#6B584C]">Business date: {data.dateLabel}</div>
        {!compact && (
          <>
            <div className="text-[12px] text-[#6B584C]">Printed: {nowStr}</div>
            <div className="text-[12px] text-[#6B584C]">
              Register: Counter 01 · Report #{data.zNumber}
            </div>
          </>
        )}
      </div>

      {/* 2. Sales */}
      <div className="space-y-1 pb-3 border-b border-dashed border-[#E3D5BE]">
        <div className="flex justify-between">
          <span className="text-[#6B584C]">Gross sales</span>
          <span>{formatCents(r.grossCents)}</span>
        </div>

        {compact ? (
          <div className="flex justify-between">
            <span className="text-[#6B584C]">Discounts & comps</span>
            <span className={r.discountsTotalCents > 0 ? 'text-[#AD3030]' : 'text-[#2B1B12]'}>
              {r.discountsTotalCents > 0 ? `−${formatCents(r.discountsTotalCents)}` : '$0.00'}
            </span>
          </div>
        ) : (
          <>
            {[
              { label: '− Happy hour', cents: r.happyHourCents },
              { label: '− Item discounts', cents: r.itemDiscountCents },
              { label: '− Comps', cents: r.compCents },
              { label: '− Staff discounts', cents: r.staffDiscountCents },
              { label: '− Coupons', cents: r.couponDiscountCents },
            ].map((row) => (
              <div key={row.label} className="flex justify-between">
                <span className="text-[#6B584C]">{row.label}</span>
                <span className={row.cents > 0 ? 'text-[#AD3030]' : 'text-[#2B1B12]'}>
                  {row.cents > 0 ? `−${formatCents(row.cents)}` : '$0.00'}
                </span>
              </div>
            ))}
          </>
        )}

        <div className="flex justify-between font-bold pt-1 border-t border-dashed border-[#E3D5BE]">
          <span>Net sales</span>
          <span>{formatCents(r.netCents)}</span>
        </div>

        {!compact && r.serviceChargeCents > 0 && (
          <div className="flex justify-between">
            <span className="text-[#6B584C]">Service charge</span>
            <span>{formatCents(r.serviceChargeCents)}</span>
          </div>
        )}

        <div className="flex justify-between">
          <span className="text-[#6B584C]">Tax ({settings.taxRatePercent}%)</span>
          <span>{formatCents(r.taxCents)}</span>
        </div>

        {!compact && (
          <div className="flex justify-between font-bold pt-1 border-t border-dashed border-[#E3D5BE]">
            <span>Total collected</span>
            <span>{formatCents(r.totalCollectedCents)}</span>
          </div>
        )}
      </div>

      {/* 3. Tenders */}
      <div className="space-y-1 pb-3 border-b border-dashed border-[#E3D5BE]">
        <div className="flex justify-between">
          <span className="text-[#6B584C]">Card (demo): {r.cardPaymentsCount}</span>
          <span>{formatCents(r.cardPaymentsCents)}</span>
        </div>
        {r.cardTipsCents > 0 && (
          <div className="flex justify-between">
            <span className="text-[#6B584C]">Card tips</span>
            <span>{formatCents(r.cardTipsCents)}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span className="text-[#6B584C]">Cash: {r.cashPaymentsCount}</span>
          <span>{formatCents(r.cashPaymentsCents)}</span>
        </div>
        {!compact && (
          <>
            <div className="flex justify-between">
              <span className="text-[#6B584C]">Refunds: {r.refundsCount}</span>
              <span className={r.refundsCents > 0 ? 'text-[#AD3030]' : 'text-[#2B1B12]'}>
                {r.refundsCents > 0 ? `−${formatCents(r.refundsCents)}` : '$0.00'}
              </span>
            </div>
            <div className="flex justify-between font-bold pt-1 border-t border-dashed border-[#E3D5BE]">
              <span>Net tenders</span>
              <span>{formatCents(r.netTendersCents)}</span>
            </div>
          </>
        )}
      </div>

      {/* 4. Checks */}
      <div className="space-y-1 pb-3 border-b border-dashed border-[#E3D5BE]">
        <div className="flex justify-between">
          <span className="text-[#6B584C]">Checks</span>
          <span>{r.checks}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#6B584C]">Covers</span>
          <span>{r.covers}</span>
        </div>
        {!compact && (
          <>
            <div className="flex justify-between">
              <span className="text-[#6B584C]">Average check</span>
              <span>{formatCents(r.avgCheckCents)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B584C]">Average per cover</span>
              <span>{formatCents(r.avgCoverCents)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B584C]">Dine-in / Takeaway</span>
              <span>
                {r.dineInChecks} / {r.takeawayChecks}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B584C]">Table turns</span>
              <span>{r.tableTurns}</span>
            </div>
          </>
        )}
      </div>

      {/* 5, 6, 7 (full only) */}
      {!compact && (
        <>
          <div className="space-y-1 pb-3 border-b border-dashed border-[#E3D5BE]">
            <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#6B584C] mb-1">
              Categories
            </div>
            {r.categoryMix.map((c) => (
              <div key={c.categoryId} className="flex justify-between">
                <span className="text-[#6B584C]">
                  {c.categoryName} ({c.itemsSold})
                </span>
                <span>{formatCents(c.netCents)}</span>
              </div>
            ))}
          </div>

          <div className="flex justify-between pb-3 border-b border-dashed border-[#E3D5BE]">
            <span className="text-[#6B584C]">Voided items: {r.voidsCount}</span>
            <span>{formatCents(r.voidsCents)}</span>
          </div>

          {data.shift && (
            <div className="space-y-1 pb-3 border-b border-dashed border-[#E3D5BE]">
              <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#6B584C] mb-1">
                Cash drawer
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B584C]">Opening float</span>
                <span>{formatCents(data.shift.openingFloatCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B584C]">+ Cash sales</span>
                <span>{formatCents(data.shift.cashSalesCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B584C]">− Cash refunds</span>
                <span>−{formatCents(data.shift.cashRefundsCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B584C]">+ Paid in</span>
                <span>{formatCents(data.shift.paidInCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B584C]">− Paid out</span>
                <span>−{formatCents(data.shift.paidOutCents)}</span>
              </div>
              <div className="flex justify-between font-bold pt-1 border-t border-dashed border-[#E3D5BE]">
                <span>Expected in drawer</span>
                <span>{formatCents(data.shift.expectedCashCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B584C]">Counted</span>
                <span>
                  {data.shift.countedCashCents !== null
                    ? formatCents(data.shift.countedCashCents)
                    : 'Not counted yet'}
                </span>
              </div>
              {data.shift.varianceCents !== null && (
                <div className="flex justify-between font-semibold">
                  <span className="text-[#6B584C]">Variance</span>
                  <span
                    className={
                      data.shift.varianceCents < 0
                        ? 'text-[#AD3030]'
                        : data.shift.varianceCents > 0
                        ? 'text-[#256044]'
                        : 'text-[#2B1B12]'
                    }
                  >
                    {data.shift.varianceCents > 0
                      ? `+${formatCents(data.shift.varianceCents)}`
                      : formatCents(data.shift.varianceCents)}
                  </span>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* 8. Footer */}
      <div className="pt-1 text-center text-[11px] text-[#6B584C] space-y-0.5">
        <div>Totals include closed checks only.</div>
        <div>[ Simulated POS report ]</div>
      </div>
    </div>
  );
}
