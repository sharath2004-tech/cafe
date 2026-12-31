import { useState, useEffect } from 'react';
import { Order, Shift, Operator, RestaurantSettings, PaymentRecord } from '../types';
import { formatCents } from '../storage';
import QRCode from 'qrcode';
import { CreditCard, DollarSign, Split, CheckCircle2, AlertTriangle, Printer, X, Clock } from 'lucide-react';

interface PaymentDialogProps {
  isOpen: boolean;
  order: Order | null;
  currentShift: Shift | undefined;
  activeOperator: Operator;
  settings: RestaurantSettings;
  onClose: () => void;
  onRecordPayment: (payments: PaymentRecord[], closeAfter?: boolean) => void;
  onCloseOrder?: (order: Order) => void;
  onKeepDue?: (order: Order) => void;
  onOpenReceipt: (order: Order) => void;
}

type PaymentTab = 'cash' | 'card_demo' | 'split';

export function PaymentDialog({
  isOpen,
  order,
  currentShift,
  activeOperator,
  settings,
  onClose,
  onRecordPayment,
  onCloseOrder,
  onKeepDue,
  onOpenReceipt,
}: PaymentDialogProps) {
  const [activeTab, setActiveTab] = useState<PaymentTab>('card_demo');
  const [tenderedCents, setTenderedCents] = useState<number>(0);
  const [splitMethod, setSplitMethod] = useState<'cash' | 'card_demo'>('card_demo');
  const [splitAmountInput, setSplitAmountInput] = useState<string>('');
  const [pendingPayments, setPendingPayments] = useState<PaymentRecord[]>([]);
  const [isCompleted, setIsCompleted] = useState(false);
  const [completedSummary, setCompletedSummary] = useState<{
    paidCents: number;
    changeDueCents: number;
    methodLabel: string;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [tipMode, setTipMode] = useState<'none' | '18' | '20' | '22' | 'custom'>('none');
  const [customTipDollars, setCustomTipDollars] = useState('');

  const remainingBalanceCents = order
    ? Math.max(0, order.totalDueCents - order.amountPaidCents)
    : 0;

  // Track balance considering pending split payments
  const pendingPaidCents = pendingPayments.reduce((acc, p) => acc + p.amountCents, 0);
  const currentRemainingCents = Math.max(0, remainingBalanceCents - pendingPaidCents);

  useEffect(() => {
    if (isOpen && order) {
      const rem = Math.max(0, order.totalDueCents - order.amountPaidCents);
      setActiveTab('card_demo');
      setTenderedCents(rem);
      setSplitAmountInput((rem / 100).toFixed(2));
      setPendingPayments([]);
      setIsCompleted(false);
      setCompletedSummary(null);
      setErrorMessage(null);
      setTipMode('none');
      setCustomTipDollars('');
    }
  }, [isOpen, order?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!isOpen || !order) return null;

  const isShiftOpen = currentShift && currentShift.status === 'open';

  // Quick tender buttons for Cash
  const quickAmounts = [
    { label: 'Exact', value: currentRemainingCents },
    { label: '₹100', value: 10000 },
    { label: '₹200', value: 20000 },
    { label: '₹500', value: 50000 },
    {
      label: `Next ₹10 (${formatCents(Math.ceil(currentRemainingCents / 1000) * 1000)})`,
      value: Math.ceil(currentRemainingCents / 1000) * 1000,
    },
    {
      label: `Next ₹50 (${formatCents(Math.ceil(currentRemainingCents / 5000) * 5000)})`,
      value: Math.ceil(currentRemainingCents / 5000) * 5000,
    },
  ].filter((a) => a.value >= currentRemainingCents);

  // Single Cash Payment
  const handleProcessCash = (closeAfter = false) => {
    setErrorMessage(null);
    if (!isShiftOpen) {
      setErrorMessage('Cash payment blocked: No shift is currently open. Please open a shift first in the Shifts tab.');
      return;
    }
    if (tenderedCents < currentRemainingCents) {
      setErrorMessage(`Tendered amount must be at least the remaining balance (${formatCents(currentRemainingCents)})`);
      return;
    }

    const changeDue = tenderedCents - currentRemainingCents;
    const payment: PaymentRecord = {
      id: `pay-${Date.now()}`,
      timestamp: new Date().toISOString(),
      shiftId: currentShift.id,
      method: 'cash',
      amountCents: currentRemainingCents,
      tenderedCents: tenderedCents,
      changeDueCents: changeDue,
      operatorId: activeOperator.id,
      operatorName: activeOperator.name,
    };

    setCompletedSummary({
      paidCents: currentRemainingCents,
      changeDueCents: changeDue,
      methodLabel: 'Cash',
    });
    onRecordPayment([payment], closeAfter);
    if (closeAfter) {
      onClose();
      return;
    }
    setIsCompleted(true);
  };

  const cardTipCents =
    tipMode === '18'
      ? Math.round(currentRemainingCents * 0.18)
      : tipMode === '20'
      ? Math.round(currentRemainingCents * 0.2)
      : tipMode === '22'
      ? Math.round(currentRemainingCents * 0.22)
      : tipMode === 'custom'
      ? Math.max(0, Math.round((parseFloat(customTipDollars) || 0) * 100))
      : 0;

  // Single Card Demo Payment
  const handleProcessCardDemo = (closeAfter = false) => {
    setErrorMessage(null);
    const payment: PaymentRecord = {
      id: `pay-${Date.now()}`,
      timestamp: new Date().toISOString(),
      shiftId: currentShift?.id || null,
      method: 'card_demo',
      amountCents: currentRemainingCents,
      tipCents: cardTipCents > 0 ? cardTipCents : undefined,
      operatorId: activeOperator.id,
      operatorName: activeOperator.name,
    };

    setCompletedSummary({
      paidCents: currentRemainingCents + cardTipCents,
      changeDueCents: 0,
      methodLabel: 'UPI',
    });
    onRecordPayment([payment], closeAfter);
    if (closeAfter) {
      onClose();
      return;
    }
    setIsCompleted(true);
  };

  // Add Split Payment slice
  const handleAddSplitPayment = () => {
    setErrorMessage(null);
    const parsedAmount = Math.round(parseFloat(splitAmountInput || '0') * 100);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrorMessage('Please enter a valid positive payment amount.');
      return;
    }

    if (parsedAmount > currentRemainingCents) {
      setErrorMessage(`Split amount cannot exceed remaining balance of ${formatCents(currentRemainingCents)}`);
      return;
    }

    if (splitMethod === 'cash' && !isShiftOpen) {
      setErrorMessage('Cash payment blocked: No shift is currently open.');
      return;
    }

    const newPayment: PaymentRecord = {
      id: `pay-${Date.now()}-${pendingPayments.length}`,
      timestamp: new Date().toISOString(),
      shiftId: currentShift?.id || null,
      method: splitMethod,
      amountCents: parsedAmount,
      operatorId: activeOperator.id,
      operatorName: activeOperator.name,
    };

    const updated = [...pendingPayments, newPayment];
    setPendingPayments(updated);

    const nextRemaining = currentRemainingCents - parsedAmount;
    setSplitAmountInput((nextRemaining / 100).toFixed(2));
  };

  // Commit split payments once balance is zero
  const handleCommitSplitPayments = () => {
    setErrorMessage(null);
    if (currentRemainingCents > 0) {
      setErrorMessage(`Cannot complete: ${formatCents(currentRemainingCents)} remaining to be allocated.`);
      return;
    }
    const totalSplit = pendingPayments.reduce((s, p) => s + p.amountCents, 0);
    setCompletedSummary({
      paidCents: totalSplit,
      changeDueCents: 0,
      methodLabel: 'Split Payment',
    });
    onRecordPayment(pendingPayments);
    setIsCompleted(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto">
      <div
        className="bg-[#FFFFFF] rounded-lg border border-[#E3D5BE] w-full max-w-[600px] flex flex-col overflow-hidden"
        style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E3D5BE] flex items-center justify-between bg-[#FAF6EE]">
          <div>
            <h3 className="font-semibold text-[17px] text-[#2B1B12]">
              {isCompleted ? 'Payment Complete' : 'Take Payment'}
            </h3>
            <p className="text-[13px] text-[#6B584C]">
              Order {order.orderNumber} • {order.type === 'dine_in' ? `Table ${order.tableNumber ?? 'N/A'}` : 'Takeaway'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-md text-[#6B584C] hover:bg-[#E3D5BE]/50"
            aria-label="Close payment dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isCompleted || remainingBalanceCents === 0 ? (
          /* Completion / Zero-Balance Screen */
          <div className="p-8 flex flex-col items-center text-center gap-5">
            <div className="w-14 h-14 rounded-full bg-[#EAF5EE] text-[#256044] flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <h4 className="text-[20px] font-bold text-[#2B1B12]">
                {isCompleted ? 'Payment Recorded' : 'No Balance Due'}
              </h4>
              <p className="text-[14px] text-[#6B584C] mt-1">
                Total paid ({completedSummary?.methodLabel || 'Paid'}):{' '}
                <b>{formatCents(completedSummary?.paidCents ?? order.amountPaidCents)}</b>
              </p>
              {completedSummary && completedSummary.changeDueCents > 0 && (
                <p className="text-[15px] font-bold text-[#256044] mt-1">
                  Change to return: {formatCents(completedSummary.changeDueCents)}
                </p>
              )}
            </div>

            <div className="p-4 rounded-lg bg-[#FAF6EE] border border-[#E3D5BE] w-full max-w-sm text-left text-[13px] flex flex-col gap-1.5">
              <div className="flex justify-between">
                <span className="text-[#6B584C]">Order:</span>
                <span className="font-semibold">{order.orderNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B584C]">Operator:</span>
                <span>{activeOperator.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B584C]">Service Status:</span>
                <span className="capitalize">{order.serviceStatus}</span>
              </div>
              <div className="text-[11px] text-[#825400] mt-2 border-t border-[#E3D5BE] pt-2">
                * Note: Meal service and table state remain independent until explicitly marked served or closed.
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full max-w-sm">
              <button
                onClick={() => onOpenReceipt(order)}
                className="flex-1 h-[44px] rounded-md border border-[#E3D5BE] bg-[#FFFFFF] text-[14px] font-medium text-[#2B1B12] flex items-center justify-center gap-2 hover:bg-[#FAF6EE] transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Print receipt
              </button>
              {onCloseOrder && order.serviceStatus !== 'closed' ? (
                <button
                  onClick={() => {
                    onCloseOrder(order);
                    onClose();
                  }}
                  className="flex-1 h-[44px] rounded-md bg-[#256044] text-white text-[14px] font-semibold hover:bg-[#1D4D36] transition-colors cursor-pointer"
                >
                  Close Order
                </button>
              ) : null}
              <button
                onClick={onClose}
                className="h-[44px] px-4 rounded-md bg-[#6E1414] text-white text-[14px] font-semibold hover:bg-[#550E0E] transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          /* Payment Selection Body */
          <div className="p-6 flex flex-col gap-5">
            {/* Balance Card */}
            <div className="p-4 rounded-lg bg-[#FAF6EE] border border-[#E3D5BE] flex items-center justify-between">
              <div>
                <span className="text-[12px] text-[#6B584C] block uppercase tracking-wider font-semibold">
                  Amount Due
                </span>
                <span className="text-[24px] font-bold text-[#2B1B12] tabular-nums">
                  {formatCents(currentRemainingCents)}
                </span>
              </div>
              {order.amountPaidCents > 0 && (
                <div className="text-right text-[12px] text-[#6B584C]">
                  <span>Prior payments: {formatCents(order.amountPaidCents)}</span>
                </div>
              )}
            </div>

            {/* Error Message */}
            {errorMessage && (
              <div className="p-3 rounded-md bg-[#FDECEC] border border-[#AD3030]/30 text-[#AD3030] text-[13px] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Payment Method Tabs */}
            <div className="grid grid-cols-3 gap-2 border-b border-[#E3D5BE] pb-3">
              <button
                onClick={() => setActiveTab('card_demo')}
                className={`h-[44px] rounded-md border flex items-center justify-center gap-2 text-[14px] font-semibold transition-colors ${
                  activeTab === 'card_demo'
                    ? 'bg-[#FDF4E7] border-[#6E1414] text-[#6E1414]'
                    : 'bg-[#FFFFFF] border-[#E3D5BE] text-[#2B1B12] hover:bg-[#FAF6EE]'
                }`}
              >
                <CreditCard className="w-4 h-4" />
                UPI
              </button>
              <button
                onClick={() => setActiveTab('cash')}
                className={`h-[44px] rounded-md border flex items-center justify-center gap-2 text-[14px] font-semibold transition-colors ${
                  activeTab === 'cash'
                    ? 'bg-[#FDF4E7] border-[#6E1414] text-[#6E1414]'
                    : 'bg-[#FFFFFF] border-[#E3D5BE] text-[#2B1B12] hover:bg-[#FAF6EE]'
                }`}
              >
                <DollarSign className="w-4 h-4" />
                Cash
              </button>
              <button
                onClick={() => setActiveTab('split')}
                className={`h-[44px] rounded-md border flex items-center justify-center gap-2 text-[14px] font-semibold transition-colors ${
                  activeTab === 'split'
                    ? 'bg-[#FDF4E7] border-[#6E1414] text-[#6E1414]'
                    : 'bg-[#FFFFFF] border-[#E3D5BE] text-[#2B1B12] hover:bg-[#FAF6EE]'
                }`}
              >
                <Split className="w-4 h-4" />
                Split payment
              </button>
            </div>

            {/* Tab 1: Card Demo */}
            {activeTab === 'card_demo' && (
              <div className="flex flex-col gap-4 py-2">
                <UpiQr upiId={settings.upiId} name={settings.name} amountCents={currentRemainingCents} note={order.id} />

                <div className="flex justify-between items-center py-2 text-[15px]">
                  <span className="text-[#6B584C]">Charge Amount{cardTipCents > 0 ? ' (incl. tip)' : ''}:</span>
                  <span className="font-bold text-[#2B1B12] tabular-nums text-[18px]">
                    {formatCents(currentRemainingCents + cardTipCents)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    onClick={() => handleProcessCardDemo(false)}
                    disabled={currentRemainingCents <= 0}
                    className="h-[48px] rounded-md border border-[#6E1414] bg-white disabled:opacity-50 text-[#6E1414] text-[14px] font-semibold hover:bg-[#FDF4E7] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4" />
                    Record UPI ({formatCents(currentRemainingCents + cardTipCents)})
                  </button>
                  <button
                    onClick={() => handleProcessCardDemo(true)}
                    disabled={currentRemainingCents <= 0}
                    className="h-[48px] rounded-md bg-[#256044] disabled:opacity-50 text-white text-[14px] font-semibold hover:bg-[#1D4D36] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Pay UPI &amp; Close Order
                  </button>
                </div>
              </div>
            )}

            {/* Tab 2: Cash */}
            {activeTab === 'cash' && (
              <div className="flex flex-col gap-4">
                {!isShiftOpen && (
                  <div className="p-3 rounded-md bg-[#FFF2D1] border border-[#825400]/30 text-[#825400] text-[13px] flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Cash payments are blocked because no shift is currently open.</span>
                  </div>
                )}

                <div className="flex flex-col gap-1.5">
                  <label className="text-[13px] font-medium text-[#2B1B12]">
                    Tendered Cash Amount
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-3 text-[#6B584C] text-[16px]">₹</span>
                    <input
                      type="number"
                      step="0.01"
                      disabled={!isShiftOpen}
                      value={(tenderedCents / 100).toFixed(2)}
                      onChange={(e) => {
                        const val = Math.round(parseFloat(e.target.value || '0') * 100);
                        setTenderedCents(isNaN(val) ? 0 : val);
                      }}
                      className="h-[44px] pl-7 pr-3 w-full rounded-md border border-[#E3D5BE] text-[16px] font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#6E1414]"
                    />
                  </div>
                </div>

                {/* Quick Cash Buttons */}
                <div className="flex flex-wrap gap-2">
                  {quickAmounts.map((q, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={!isShiftOpen}
                      onClick={() => setTenderedCents(q.value)}
                      className="h-[36px] px-3 rounded border border-[#E3D5BE] bg-[#FAF6EE] text-[13px] font-medium hover:bg-[#e8e7e1] transition-colors"
                    >
                      {q.label}
                    </button>
                  ))}
                </div>

                {/* Change Due Display */}
                <div className="p-3 rounded-lg border border-[#E3D5BE] bg-[#FAF6EE] flex justify-between items-center">
                  <span className="text-[14px] font-medium text-[#2B1B12]">Change Due:</span>
                  <span className="text-[18px] font-bold text-[#256044] tabular-nums">
                    {formatCents(Math.max(0, tenderedCents - currentRemainingCents))}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    onClick={() => handleProcessCash(false)}
                    disabled={!isShiftOpen || currentRemainingCents <= 0 || tenderedCents < currentRemainingCents}
                    className="h-[48px] rounded-md border border-[#6E1414] bg-white disabled:opacity-50 text-[#6E1414] text-[14px] font-semibold hover:bg-[#FDF4E7] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <DollarSign className="w-4 h-4" />
                    Record Cash Only
                  </button>
                  <button
                    onClick={() => handleProcessCash(true)}
                    disabled={!isShiftOpen || currentRemainingCents <= 0 || tenderedCents < currentRemainingCents}
                    className="h-[48px] rounded-md bg-[#256044] disabled:opacity-50 text-white text-[14px] font-semibold hover:bg-[#1D4D36] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Pay Cash &amp; Close Order
                  </button>
                </div>
              </div>
            )}

            {/* Tab 3: Split Payment */}
            {activeTab === 'split' && (
              <div className="flex flex-col gap-4">
                <div className="text-[13px] text-[#6B584C]">
                  Enter sequential payment slices until balance reaches zero.
                </div>

                {/* Allocated payments list */}
                {pendingPayments.length > 0 && (
                  <div className="flex flex-col gap-1.5 p-3 rounded-md border border-[#E3D5BE] bg-[#FAF6EE]">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B584C]">
                      Allocated Payments
                    </span>
                    {pendingPayments.map((p, i) => (
                      <div key={p.id} className="flex justify-between items-center text-[13px]">
                        <span>
                          {i + 1}. {p.method === 'cash' ? 'Cash' : 'UPI'}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold tabular-nums">
                            {formatCents(p.amountCents)}
                          </span>
                          <button
                            onClick={() => {
                              const filtered = pendingPayments.filter((_, idx) => idx !== i);
                              setPendingPayments(filtered);
                            }}
                            className="text-[#AD3030] hover:underline text-[12px]"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {currentRemainingCents > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="text-[12px] text-[#6B584C] block mb-1">Method</label>
                      <select
                        value={splitMethod}
                        onChange={(e) => setSplitMethod(e.target.value as 'cash' | 'card_demo')}
                        className="h-[44px] px-3 w-full rounded-md border border-[#E3D5BE] text-[13px] bg-white focus:outline-none focus:ring-2 focus:ring-[#6E1414]"
                      >
                        <option value="card_demo">UPI</option>
                        <option value="cash">Cash</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[12px] text-[#6B584C] block mb-1">Amount (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={splitAmountInput}
                        onChange={(e) => setSplitAmountInput(e.target.value)}
                        className="h-[44px] px-3 w-full rounded-md border border-[#E3D5BE] text-[14px] font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#6E1414]"
                      />
                    </div>

                    <div className="flex items-end">
                      <button
                        onClick={handleAddSplitPayment}
                        className="h-[44px] w-full rounded-md border border-[#6E1414] text-[#6E1414] font-semibold text-[13px] hover:bg-[#FDF4E7]"
                      >
                        + Add slice
                      </button>
                    </div>
                  </div>
                )}

                {currentRemainingCents === 0 && (
                  <div className="p-3 rounded-md bg-[#EAF5EE] text-[#256044] text-[13px] font-medium flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Balance fully allocated across split payments.</span>
                  </div>
                )}

                <button
                  onClick={handleCommitSplitPayments}
                  disabled={currentRemainingCents > 0 || pendingPayments.length === 0}
                  className="h-[48px] rounded-md bg-[#6E1414] disabled:opacity-50 text-white text-[15px] font-semibold hover:bg-[#550E0E] transition-colors"
                >
                  Complete Split Payment
                </button>
              </div>
            )}

            {/* Pay Later / Keep Due (Khata) */}
            {onKeepDue && currentRemainingCents > 0 && (
              <div className="pt-3 border-t border-[#E3D5BE] flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const hasPhone = (order.customerPhone || '').replace(/\D/g, '').length >= 10;
                    if (!order.customerId && !hasPhone) {
                      setErrorMessage('Attach a customer (with mobile number) to this order first to keep it as Due (Pay Later).');
                      return;
                    }
                    onKeepDue(order);
                    onClose();
                  }}
                  className="h-[44px] w-full rounded-md border border-[#B88635] bg-[#FDF4E7] text-[#825400] hover:bg-[#FFF2D1] text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <Clock className="w-4 h-4" />
                  Pay Later — Keep {formatCents(currentRemainingCents)} as Due
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function UpiQr({ upiId, name, amountCents, note }: { upiId?: string; name: string; amountCents: number; note: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    if (!upiId || amountCents <= 0) { setSrc(''); return; }
    const link = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(name)}&am=${(amountCents / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent(note.slice(-8))}`;
    QRCode.toDataURL(link, { width: 220, margin: 1 }).then(setSrc);
  }, [upiId, name, amountCents, note]);
  if (!upiId) {
    return <div className="p-3 rounded-md bg-[#FFF2D1] text-[#825400] text-[13px]">Add your UPI ID in Settings to show a payment QR. You can still confirm the payment below once the customer has paid.</div>;
  }
  return (
    <div className="flex flex-col items-center gap-1">
      {src && <img src={src} alt="UPI QR code" width={220} height={220} />}
      <span className="text-[12px] text-[#6B584C]">Scan with any UPI app · {upiId}</span>
    </div>
  );
}
