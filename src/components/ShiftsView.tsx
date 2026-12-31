import { useState, useMemo } from 'react';
import { Shift, Operator, Order, CashMovement } from '../types';
import { formatCents, formatDateTime, formatTime } from '../storage';
import { 
  Clock, 
  DollarSign, 
  AlertTriangle, 
  CheckCircle2, 
  PlusCircle, 
  MinusCircle, 
  FileText, 
  Printer, 
  Download, 
  Calendar,
  User,
  ExternalLink
} from 'lucide-react';

interface ShiftsViewProps {
  shifts: Shift[];
  currentShift: Shift | undefined;
  activeOperator: Operator;
  orders: Order[];
  onOpenShift: (openingFloatCents: number, notes: string) => void;
  onCloseShift: (countedCashCents: number, closingNotes: string) => void;
  onAddCashMovement: (type: 'paid_in' | 'paid_out', amountCents: number, reason: string) => void;
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error') => void;
}

export function ShiftsView({
  shifts,
  currentShift,
  activeOperator,
  orders,
  onOpenShift,
  onCloseShift,
  onAddCashMovement,
  onShowToast,
}: ShiftsViewProps) {
  // Modal states
  const [isOpenShiftModalOpen, setIsOpenShiftModalOpen] = useState(false);
  const [openingFloatDollars, setOpeningFloatDollars] = useState('200.00');
  const [openingNotes, setOpeningNotes] = useState('');

  const [isCloseShiftModalOpen, setIsCloseShiftModalOpen] = useState(false);
  const [countedCashDollars, setCountedCashDollars] = useState('');
  const [closingNotes, setClosingNotes] = useState('');

  const [isMovementModalOpen, setIsMovementModalOpen] = useState(false);
  const [movementType, setMovementType] = useState<'paid_in' | 'paid_out'>('paid_out');
  const [movementAmountDollars, setMovementAmountDollars] = useState('20.00');
  const [movementReason, setMovementReason] = useState('');

  // Selected archived shift for detail view
  const [selectedShift, setSelectedShift] = useState<Shift | null>(null);

  // Real-time calculations for active shift
  const shiftMetrics = useMemo(() => {
    if (!currentShift || currentShift.status !== 'open') return null;

    // Include orders belonging to this shift OR any order that received a payment/refund during this shift
    const shiftOrders = orders.filter(
      (o) =>
        o.shiftId === currentShift.id ||
        o.payments.some((p) => p.shiftId === currentShift.id) ||
        o.refunds.some((r) => r.shiftId === currentShift.id)
    );

    let cashSalesCents = 0;
    let cardSalesCents = 0;
    let cashRefundsCents = 0;
    let totalDiscountCents = 0;
    let totalTaxCents = 0;
    let totalRefundsCents = 0;

    for (const ord of shiftOrders) {
      totalDiscountCents += ord.discountCents;
      totalTaxCents += ord.taxCents;

      for (const p of ord.payments) {
        if (p.shiftId === currentShift.id || (!p.shiftId && ord.shiftId === currentShift.id)) {
          if (p.method === 'cash') cashSalesCents += p.amountCents;
          else cardSalesCents += p.amountCents;
        }
      }
      for (const r of ord.refunds) {
        if (r.shiftId === currentShift.id || (!r.shiftId && ord.shiftId === currentShift.id)) {
          totalRefundsCents += r.amountCents;
          if (r.method === 'cash') cashRefundsCents += r.amountCents;
        }
      }
    }

    // Cash movements
    let paidInCents = 0;
    let paidOutCents = 0;
    const movementsList = currentShift.cashMovements || currentShift.movements || [];
    for (const m of movementsList) {
      if (m.type === 'paid_in') paidInCents += m.amountCents;
      else paidOutCents += m.amountCents;
    }

    const expectedDrawerCashCents =
      currentShift.openingFloatCents + cashSalesCents - cashRefundsCents + paidInCents - paidOutCents;

    return {
      orderCount: shiftOrders.length,
      cashSalesCents,
      cardSalesCents,
      totalSalesCents: cashSalesCents + cardSalesCents,
      totalDiscountCents,
      totalTaxCents,
      totalRefundsCents,
      paidInCents,
      paidOutCents,
      expectedDrawerCashCents,
    };
  }, [currentShift, orders]);

  // Handle Open Shift
  const handleConfirmOpenShift = () => {
    const parsed = Math.round(parseFloat(openingFloatDollars || '0') * 100);
    if (isNaN(parsed) || parsed < 0) {
      onShowToast('Enter a valid starting cash float', 'error');
      return;
    }
    onOpenShift(parsed, openingNotes.trim());
    setIsOpenShiftModalOpen(false);
    onShowToast('Shift opened successfully', 'success');
  };

  // Handle Close Shift
  const handleConfirmCloseShift = () => {
    if (!currentShift || !shiftMetrics) return;
    const parsedCounted = Math.round(parseFloat(countedCashDollars || '0') * 100);
    if (isNaN(parsedCounted) || parsedCounted < 0) {
      onShowToast('Enter valid counted cash amount', 'error');
      return;
    }

    const variance = parsedCounted - shiftMetrics.expectedDrawerCashCents;
    if (variance !== 0 && !closingNotes.trim()) {
      onShowToast('Shift notes explaining the variance are required', 'error');
      return;
    }

    onCloseShift(parsedCounted, closingNotes.trim());
    setIsCloseShiftModalOpen(false);
    onShowToast('Shift closed and reconciled', 'success');
  };

  // Handle Cash Movement
  const handleConfirmCashMovement = () => {
    const parsed = Math.round(parseFloat(movementAmountDollars || '0') * 100);
    if (isNaN(parsed) || parsed <= 0) {
      onShowToast('Enter a valid positive amount', 'error');
      return;
    }
    if (!movementReason.trim()) {
      onShowToast('Mandatory explanation required for cash movements', 'error');
      return;
    }

    onAddCashMovement(movementType, parsed, movementReason.trim());
    setIsMovementModalOpen(false);
    onShowToast(`Cash ${movementType === 'paid_in' ? 'Paid-In' : 'Paid-Out'} recorded`, 'success');
  };

  // Print shift report
  const handlePrintReport = (shift: Shift) => {
    window.print();
  };

  return (
    <div className="flex-1 flex flex-col p-4 lg:p-6 max-w-[1440px] w-full mx-auto overflow-y-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-4 border-b border-[#E3D5BE]">
        <div>
          <h1 className="text-[24px] font-semibold text-[#2B1B12] leading-tight">
            Shifts & Cash Management
          </h1>
          <p className="text-[13px] text-[#6B584C] mt-0.5">
            Cash drawer tracking, paid-ins/outs, operator reconciliation, and variance audit
          </p>
        </div>

        {currentShift && currentShift.status === 'open' ? (
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setMovementType('paid_out');
                setMovementAmountDollars('20.00');
                setMovementReason('');
                setIsMovementModalOpen(true);
              }}
              className="h-[40px] px-3.5 rounded-md border border-[#E3D5BE] bg-white text-[13px] font-medium text-[#2B1B12] hover:bg-[#FAF6EE] flex items-center gap-1.5"
            >
              <DollarSign className="w-4 h-4 text-[#6B584C]" />
              Cash Movement
            </button>
            <button
              onClick={() => {
                setCountedCashDollars(
                  shiftMetrics
                    ? (shiftMetrics.expectedDrawerCashCents / 100).toFixed(2)
                    : '0.00'
                );
                setClosingNotes('');
                setIsCloseShiftModalOpen(true);
              }}
              className="h-[40px] px-4 rounded-md bg-[#AD3030] text-white text-[13px] font-semibold hover:bg-[#902424] transition-colors"
            >
              Close Shift
            </button>
          </div>
        ) : (
          <button
            onClick={() => {
              setOpeningFloatDollars('200.00');
              setOpeningNotes('');
              setIsOpenShiftModalOpen(true);
            }}
            className="h-[40px] px-5 rounded-md bg-[#6E1414] text-white text-[14px] font-semibold hover:bg-[#550E0E] transition-colors flex items-center gap-1.5"
          >
            <PlusCircle className="w-4 h-4" />
            Open New Shift
          </button>
        )}
      </div>

      {/* Active Shift Card or Banner */}
      {currentShift && currentShift.status === 'open' && shiftMetrics ? (
        <div className="my-5 p-5 rounded-xl border-2 border-[#256044]/40 bg-white flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 border-b border-[#E3D5BE]">
            <div className="flex items-center gap-2.5">
              <span className="w-3 h-3 rounded-full bg-[#256044] animate-pulse" />
              <h2 className="text-[18px] font-bold text-[#2B1B12]">
                Current Shift Active
              </h2>
              <span className="px-2 py-0.5 rounded text-[12px] font-semibold bg-[#EAF5EE] text-[#256044]">
                Opened {formatTime(currentShift.openedAt)}
              </span>
            </div>
            <div className="flex items-center gap-3 text-[13px] text-[#6B584C]">
              <span className="flex items-center gap-1">
                <User className="w-3.5 h-3.5" />
                Operator: <strong className="text-[#2B1B12]">{currentShift.openedByOperatorName || currentShift.operatorName}</strong>
              </span>
            </div>
          </div>

          {/* Key Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
            <div className="p-3 rounded-lg bg-[#FAF6EE] border border-[#E3D5BE]">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B584C] block">
                Opening Float
              </span>
              <span className="text-[18px] font-bold text-[#2B1B12] tabular-nums">
                {formatCents(currentShift.openingFloatCents)}
              </span>
            </div>

            <div className="p-3 rounded-lg bg-[#FAF6EE] border border-[#E3D5BE]">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B584C] block">
                Cash Sales
              </span>
              <span className="text-[18px] font-bold text-[#2B1B12] tabular-nums">
                {formatCents(shiftMetrics.cashSalesCents)}
              </span>
            </div>

            <div className="p-3 rounded-lg bg-[#FAF6EE] border border-[#E3D5BE]">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B584C] block">
                UPI / Card Sales
              </span>
              <span className="text-[18px] font-bold text-[#2B1B12] tabular-nums">
                {formatCents(shiftMetrics.cardSalesCents)}
              </span>
            </div>

            <div className="p-3 rounded-lg bg-[#FAF6EE] border border-[#E3D5BE]">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B584C] block">
                Cash In / Out
              </span>
              <span className="text-[18px] font-bold text-[#2B1B12] tabular-nums">
                +{formatCents(shiftMetrics.paidInCents)} / -{formatCents(shiftMetrics.paidOutCents)}
              </span>
            </div>

            <div className="p-3 rounded-lg bg-[#FDF4E7] border border-[#6E1414]/40 col-span-2 sm:col-span-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#6E1414] block">
                Expected Drawer Cash
              </span>
              <span className="text-[20px] font-bold text-[#6E1414] tabular-nums">
                {formatCents(shiftMetrics.expectedDrawerCashCents)}
              </span>
            </div>
          </div>

          {/* Cash movements recorded in this shift */}
          {(currentShift.cashMovements || currentShift.movements || []).length > 0 && (
            <div className="flex flex-col gap-2 pt-2 border-t border-[#E3D5BE]">
              <span className="text-[12px] font-bold text-[#6B584C] uppercase tracking-wider">
                Shift Cash Movements ({(currentShift.cashMovements || currentShift.movements || []).length})
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {(currentShift.cashMovements || currentShift.movements || []).map((m) => (
                  <div
                    key={m.id}
                    className="p-2.5 rounded border border-[#E3D5BE] bg-[#FAF6EE] text-[12px] flex justify-between items-center"
                  >
                    <div>
                      <span className="font-semibold text-[#2B1B12] block">
                        {m.type === 'paid_in' ? '+ Paid-In' : '- Paid-Out'}: {formatCents(m.amountCents)}
                      </span>
                      <span className="text-[11px] text-[#6B584C]">{m.reason}</span>
                    </div>
                    <span className="text-[11px] text-[#6B584C] tabular-nums">
                      {formatTime(m.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="my-5 p-6 rounded-xl border border-[#E3D5BE] bg-white flex flex-col items-center justify-center text-center gap-3">
          <div className="w-12 h-12 rounded-full bg-[#FFF2D1] text-[#825400] flex items-center justify-center">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-[18px] font-bold text-[#2B1B12]">
              No Active Shift Open
            </h2>
            <p className="text-[13px] text-[#6B584C] max-w-md mt-1">
              Cash payments on the Register are blocked until a shift is opened with an initial starting drawer float.
            </p>
          </div>
          <button
            onClick={() => {
              setOpeningFloatDollars('200.00');
              setOpeningNotes('');
              setIsOpenShiftModalOpen(true);
            }}
            className="mt-2 h-[42px] px-6 rounded-md bg-[#6E1414] text-white text-[14px] font-semibold hover:bg-[#550E0E] transition-colors"
          >
            Open Shift Now
          </button>
        </div>
      )}

      {/* Shifts History Table */}
      <div className="mt-4 flex flex-col gap-3">
        <h2 className="text-[18px] font-bold text-[#2B1B12]">
          Shift History & Audit Archive
        </h2>

        <div className="bg-white rounded-lg border border-[#E3D5BE] overflow-hidden">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead>
              <tr className="border-b border-[#E3D5BE] bg-[#FAF6EE] text-[11px] font-semibold text-[#6B584C] uppercase tracking-wider">
                <th className="p-3.5">Opened</th>
                <th className="p-3.5">Closed</th>
                <th className="p-3.5">Operator</th>
                <th className="p-3.5 text-right">Opening Float</th>
                <th className="p-3.5 text-right">Counted Cash</th>
                <th className="p-3.5 text-right">Variance</th>
                <th className="p-3.5 text-right">Total Sales</th>
                <th className="p-3.5 text-center">Status</th>
                <th className="p-3.5 text-right">Report</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3D5BE]">
              {shifts.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-[#6B584C]">
                    No past shifts recorded.
                  </td>
                </tr>
              ) : (
                shifts.map((s) => {
                  const isOpen = s.status === 'open';
                  const variance = s.varianceCents || 0;

                  return (
                    <tr key={s.id} className="hover:bg-[#FAF6EE] h-[52px]">
                      <td className="p-3.5 tabular-nums text-[#2B1B12]">
                        {formatDateTime(s.openedAt)}
                      </td>
                      <td className="p-3.5 tabular-nums text-[#6B584C]">
                        {s.closedAt ? formatDateTime(s.closedAt) : 'Currently Open'}
                      </td>
                      <td className="p-3.5 font-medium text-[#2B1B12]">
                        {s.openedByOperatorName || s.operatorName}
                      </td>
                      <td className="p-3.5 text-right tabular-nums">
                        {formatCents(s.openingFloatCents)}
                      </td>
                      <td className="p-3.5 text-right tabular-nums font-semibold">
                        {(s.closingCountedCashCents ?? s.countedCashCents) !== null && (s.closingCountedCashCents ?? s.countedCashCents) !== undefined
                          ? formatCents((s.closingCountedCashCents ?? s.countedCashCents)!)
                          : '-'}
                      </td>
                      <td className="p-3.5 text-right tabular-nums">
                        {s.varianceCents !== null ? (
                          <span
                            className={`font-semibold ${
                              variance === 0
                                ? 'text-[#256044]'
                                : variance > 0
                                ? 'text-[#256044]'
                                : 'text-[#AD3030]'
                            }`}
                          >
                            {variance > 0 ? `+${formatCents(variance)}` : formatCents(variance)}
                          </span>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="p-3.5 text-right tabular-nums font-bold text-[#2B1B12]">
                        {formatCents(
                          s.status === 'open' && shiftMetrics && s.id === currentShift?.id
                            ? shiftMetrics.totalSalesCents
                            : (s.totalSalesCents ?? s.cashSalesCents)
                        )}
                      </td>
                      <td className="p-3.5 text-center">
                        {isOpen ? (
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#EAF5EE] text-[#256044]">
                            Open
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#FAF6EE] text-[#6B584C] border border-[#E3D5BE]">
                            Closed
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-right">
                        <button
                          onClick={() => setSelectedShift(s)}
                          className="h-[32px] px-2.5 rounded border border-[#E3D5BE] bg-white text-[12px] font-medium hover:bg-[#FAF6EE]"
                        >
                          View Report
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Open Shift Modal */}
      {isOpenShiftModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div 
            className="bg-white rounded-lg border border-[#E3D5BE] w-full max-w-md p-6 flex flex-col gap-4"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E3D5BE]">
              <h3 className="font-semibold text-[17px] text-[#2B1B12]">
                Open Shift
              </h3>
              <button
                onClick={() => setIsOpenShiftModalOpen(false)}
                className="text-[#6B584C] hover:text-[#2B1B12]"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-3 text-[13px]">
              <div>
                <label className="font-medium text-[#2B1B12] block mb-1">
                  Active Operator
                </label>
                <div className="p-2.5 rounded bg-[#FAF6EE] border border-[#E3D5BE] font-semibold text-[#2B1B12]">
                  {activeOperator.name} ({activeOperator.role || 'Staff'})
                </div>
              </div>

              <div>
                <label className="font-medium text-[#2B1B12] block mb-1">
                  Starting Cash Float ($) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={openingFloatDollars}
                  onChange={(e) => setOpeningFloatDollars(e.target.value)}
                  className="h-[44px] px-3 w-full rounded border border-[#E3D5BE] text-[16px] font-bold tabular-nums"
                />
                <span className="text-[11px] text-[#6B584C] mt-1 block">
                  Physically count the cash drawer before opening.
                </span>
              </div>

              <div>
                <label className="font-medium text-[#2B1B12] block mb-1">
                  Opening Notes (optional)
                </label>
                <input
                  type="text"
                  value={openingNotes}
                  onChange={(e) => setOpeningNotes(e.target.value)}
                  placeholder="e.g. Extra rolled coins in drawer"
                  className="h-[40px] px-3 w-full rounded border border-[#E3D5BE] text-[13px]"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[#E3D5BE] flex justify-end gap-2">
              <button
                onClick={() => setIsOpenShiftModalOpen(false)}
                className="h-[40px] px-4 rounded border border-[#E3D5BE] text-[14px]"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmOpenShift}
                className="h-[40px] px-5 rounded bg-[#6E1414] text-white text-[14px] font-semibold hover:bg-[#550E0E]"
              >
                Confirm & Open
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Close Shift Modal */}
      {isCloseShiftModalOpen && currentShift && shiftMetrics && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto">
          <div 
            className="bg-white rounded-lg border border-[#E3D5BE] w-full max-w-lg p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E3D5BE]">
              <h3 className="font-semibold text-[17px] text-[#2B1B12]">
                Close & Reconcile Shift
              </h3>
              <button
                onClick={() => setIsCloseShiftModalOpen(false)}
                className="text-[#6B584C] hover:text-[#2B1B12]"
              >
                ✕
              </button>
            </div>

            {/* Shift Summary Breakdown */}
            <div className="p-4 rounded-lg bg-[#FAF6EE] border border-[#E3D5BE] flex flex-col gap-1.5 text-[13px]">
              <div className="flex justify-between">
                <span className="text-[#6B584C]">Opening Float:</span>
                <span className="tabular-nums font-semibold">
                  {formatCents(currentShift.openingFloatCents)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B584C]">Cash Sales:</span>
                <span className="tabular-nums font-semibold">
                  +{formatCents(shiftMetrics.cashSalesCents)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B584C]">Card Demo Sales:</span>
                <span className="tabular-nums font-semibold">
                  {formatCents(shiftMetrics.cardSalesCents)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B584C]">Net Cash In / Out:</span>
                <span className="tabular-nums">
                  {formatCents(shiftMetrics.paidInCents - shiftMetrics.paidOutCents)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#E3D5BE] font-bold text-[15px] text-[#2B1B12]">
                <span>Expected Drawer Cash:</span>
                <span className="tabular-nums text-[#6E1414]">
                  {formatCents(shiftMetrics.expectedDrawerCashCents)}
                </span>
              </div>
            </div>

            {/* Counted Cash Input */}
            <div className="flex flex-col gap-1.5 text-[13px]">
              <label className="font-medium text-[#2B1B12]">
                Actual Counted Cash in Drawer ($) *
              </label>
              <input
                type="number"
                step="0.01"
                value={countedCashDollars}
                onChange={(e) => setCountedCashDollars(e.target.value)}
                className="h-[44px] px-3 w-full rounded border border-[#E3D5BE] text-[16px] font-bold tabular-nums"
              />

              {/* Dynamic Variance calculation */}
              {countedCashDollars && (
                <div className="p-3 rounded-lg border flex justify-between items-center text-[14px]">
                  <span>Variance (Counted vs Expected):</span>
                  {(() => {
                    const parsed = Math.round(parseFloat(countedCashDollars || '0') * 100);
                    const diff = parsed - shiftMetrics.expectedDrawerCashCents;
                    return (
                      <span
                        className={`font-bold tabular-nums ${
                          diff === 0
                            ? 'text-[#256044]'
                            : diff > 0
                            ? 'text-[#256044]'
                            : 'text-[#AD3030]'
                        }`}
                      >
                        {diff === 0
                          ? 'Exact match ($0.00)'
                          : diff > 0
                          ? `+$${(diff / 100).toFixed(2)} (Over)`
                          : `-$${(Math.abs(diff) / 100).toFixed(2)} (Short)`}
                      </span>
                    );
                  })()}
                </div>
              )}
            </div>

            <div>
              <label className="text-[13px] font-medium text-[#2B1B12] block mb-1">
                Closing Notes (Required if variance exists)
              </label>
              <textarea
                rows={2}
                value={closingNotes}
                onChange={(e) => setClosingNotes(e.target.value)}
                placeholder="e.g. Cash drawer balanced; or explain reasons for any over/short variance"
                className="p-2.5 w-full rounded border border-[#E3D5BE] text-[13px]"
              />
            </div>

            <div className="pt-3 border-t border-[#E3D5BE] flex justify-end gap-2">
              <button
                onClick={() => setIsCloseShiftModalOpen(false)}
                className="h-[40px] px-4 rounded border border-[#E3D5BE] text-[14px]"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmCloseShift}
                className="h-[40px] px-5 rounded bg-[#AD3030] text-white text-[14px] font-semibold hover:bg-[#8f2525]"
              >
                Reconcile & Close Shift
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cash Movement Modal */}
      {isMovementModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div 
            className="bg-white rounded-lg border border-[#E3D5BE] w-full max-w-md p-6 flex flex-col gap-4"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E3D5BE]">
              <h3 className="font-semibold text-[17px] text-[#2B1B12]">
                Record Cash Movement
              </h3>
              <button
                onClick={() => setIsMovementModalOpen(false)}
                className="text-[#6B584C] hover:text-[#2B1B12]"
              >
                ✕
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMovementType('paid_out')}
                className={`flex-1 h-[40px] rounded text-[13px] font-semibold border ${
                  movementType === 'paid_out'
                    ? 'bg-[#FDF4E7] border-[#6E1414] text-[#6E1414]'
                    : 'bg-white border-[#E3D5BE]'
                }`}
              >
                - Paid-Out (Expense / Safe)
              </button>
              <button
                type="button"
                onClick={() => setMovementType('paid_in')}
                className={`flex-1 h-[40px] rounded text-[13px] font-semibold border ${
                  movementType === 'paid_in'
                    ? 'bg-[#EAF5EE] border-[#256044] text-[#256044]'
                    : 'bg-white border-[#E3D5BE]'
                }`}
              >
                + Paid-In (Float add)
              </button>
            </div>

            <div className="flex flex-col gap-3 text-[13px]">
              <div>
                <label className="font-medium text-[#2B1B12] block mb-1">
                  Amount ($) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={movementAmountDollars}
                  onChange={(e) => setMovementAmountDollars(e.target.value)}
                  className="h-[44px] px-3 w-full rounded border border-[#E3D5BE] text-[16px] font-bold tabular-nums"
                />
              </div>

              <div>
                <label className="font-medium text-[#2B1B12] block mb-1">
                  Mandatory Reason / Description *
                </label>
                <input
                  type="text"
                  value={movementReason}
                  onChange={(e) => setMovementReason(e.target.value)}
                  placeholder="e.g. Bought emergency limes from grocery, milk restock"
                  className="h-[40px] px-3 w-full rounded border border-[#E3D5BE] text-[13px]"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[#E3D5BE] flex justify-end gap-2">
              <button
                onClick={() => setIsMovementModalOpen(false)}
                className="h-[40px] px-4 rounded border border-[#E3D5BE] text-[14px]"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmCashMovement}
                className="h-[40px] px-5 rounded bg-[#6E1414] text-white text-[14px] font-semibold hover:bg-[#550E0E]"
              >
                Save Movement
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shift Report Detail Modal */}
      {selectedShift && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div 
            className="bg-white rounded-lg border border-[#E3D5BE] w-full max-w-lg p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E3D5BE]">
              <h3 className="font-semibold text-[17px] text-[#2B1B12]">
                Shift Summary Report
              </h3>
              <button
                onClick={() => setSelectedShift(null)}
                className="text-[#6B584C] hover:text-[#2B1B12]"
              >
                ✕
              </button>
            </div>

            <div className="p-4 rounded-lg bg-[#FAF6EE] border border-[#E3D5BE] text-[13px] flex flex-col gap-2">
              <div className="flex justify-between">
                <span className="text-[#6B584C]">Shift Status:</span>
                <span className="font-bold capitalize">{selectedShift.status}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B584C]">Opened:</span>
                <span className="tabular-nums font-medium">{formatDateTime(selectedShift.openedAt)}</span>
              </div>
              {selectedShift.closedAt && (
                <div className="flex justify-between">
                  <span className="text-[#6B584C]">Closed:</span>
                  <span className="tabular-nums font-medium">{formatDateTime(selectedShift.closedAt)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[#6B584C]">Operator:</span>
                <span className="font-medium">{selectedShift.openedByOperatorName || selectedShift.operatorName}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#E3D5BE]">
                <span className="text-[#6B584C]">Opening Float:</span>
                <span className="tabular-nums font-semibold">{formatCents(selectedShift.openingFloatCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B584C]">Cash Sales:</span>
                <span className="tabular-nums">{formatCents(selectedShift.cashSalesCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B584C]">Card Demo Sales:</span>
                <span className="tabular-nums">{formatCents(selectedShift.cardSalesCents || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B584C]">Total Sales:</span>
                <span className="tabular-nums font-bold text-[#2B1B12]">{formatCents(selectedShift.totalSalesCents ?? selectedShift.cashSalesCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B584C]">Taxes Collected:</span>
                <span className="tabular-nums">{formatCents(selectedShift.totalTaxCents || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B584C]">Discounts Given:</span>
                <span className="tabular-nums">-{formatCents(selectedShift.totalDiscountCents || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B584C]">Refunds Issued:</span>
                <span className="tabular-nums text-[#AD3030]">-{formatCents(selectedShift.totalRefundsCents || 0)}</span>
              </div>
              {(selectedShift.closingCountedCashCents ?? selectedShift.countedCashCents) !== null && (
                <>
                  <div className="flex justify-between pt-2 border-t border-[#E3D5BE]">
                    <span className="text-[#6B584C]">Counted Cash:</span>
                    <span className="tabular-nums font-bold">
                      {formatCents((selectedShift.closingCountedCashCents ?? selectedShift.countedCashCents) || 0)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6B584C]">Variance:</span>
                    <span className="tabular-nums font-bold">
                      {formatCents(selectedShift.varianceCents || 0)}
                    </span>
                  </div>
                </>
              )}
              {(selectedShift.closingNotes || selectedShift.varianceNote) && (
                <div className="pt-2 border-t border-[#E3D5BE] text-[12px] text-[#6B584C]">
                  <strong>Closing Notes:</strong> {selectedShift.closingNotes || selectedShift.varianceNote}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-[#E3D5BE] flex justify-end gap-2">
              <button
                onClick={() => handlePrintReport(selectedShift)}
                className="h-[40px] px-4 rounded border border-[#E3D5BE] bg-white text-[13px] font-medium flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                Print report
              </button>
              <button
                onClick={() => setSelectedShift(null)}
                className="h-[40px] px-5 rounded bg-[#2B1B12] text-white text-[13px] font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
