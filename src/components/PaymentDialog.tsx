import { useState, useEffect } from 'react';
import { Order, Shift, Operator, RestaurantSettings, PaymentRecord } from '../types';
import { formatCents } from '../storage';
import { CreditCard, DollarSign, Split, CheckCircle2, AlertTriangle, Printer, X } from 'lucide-react';

interface PaymentDialogProps {
  isOpen: boolean;
  order: Order | null;
  currentShift: Shift | undefined;
  activeOperator: Operator;
  settings: RestaurantSettings;
  onClose: () => void;
  onRecordPayment: (payments: PaymentRecord[]) => void;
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
  onOpenReceipt,
}: PaymentDialogProps) {
  const [activeTab, setActiveTab] = useState<PaymentTab>('card_demo');
  const [tenderedCents, setTenderedCents] = useState<number>(0);
  const [splitMethod, setSplitMethod] = useState<'cash' | 'card_demo'>('card_demo');
  const [splitAmountInput, setSplitAmountInput] = useState<string>('');
  const [pendingPayments, setPendingPayments] = useState<PaymentRecord[]>([]);
  const [isCompleted, setIsCompleted] = useState(false);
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
      setActiveTab('card_demo');
      setTenderedCents(remainingBalanceCents);
      setSplitAmountInput((remainingBalanceCents / 100).toFixed(2));
      setPendingPayments([]);
      setIsCompleted(false);
      setErrorMessage(null);
      setTipMode('none');
      setCustomTipDollars('');
    }
  }, [isOpen, order]);

  if (!isOpen || !order) return null;

  const isShiftOpen = currentShift && currentShift.status === 'open';

  // Quick tender buttons for Cash
  const quickAmounts = [
    { label: 'Exact', value: currentRemainingCents },
    { label: '$20', value: 2000 },
    { label: '$50', value: 5000 },
    { label: '$100', value: 10000 },
    {
      label: `Next $5 (${formatCents(Math.ceil(currentRemainingCents / 500) * 500)})`,
      value: Math.ceil(currentRemainingCents / 500) * 500,
    },
    {
      label: `Next $10 (${formatCents(Math.ceil(currentRemainingCents / 1000) * 1000)})`,
      value: Math.ceil(currentRemainingCents / 1000) * 1000,
    },
  ].filter((a) => a.value >= currentRemainingCents);

  // Single Cash Payment
  const handleProcessCash = () => {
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

    onRecordPayment([payment]);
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
  const handleProcessCardDemo = () => {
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

    onRecordPayment([payment]);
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
    onRecordPayment(pendingPayments);
    setIsCompleted(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto">
      <div
        className="bg-[#FFFFFF] rounded-lg border border-[#DEDFD8] w-full max-w-[600px] flex flex-col overflow-hidden"
        style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#DEDFD8] flex items-center justify-between bg-[#F7F6F3]">
          <div>
            <h3 className="font-semibold text-[17px] text-[#282824]">
              {isCompleted ? 'Payment Complete' : 'Take Payment'}
            </h3>
            <p className="text-[13px] text-[#63635D]">
              Order {order.orderNumber} • {order.type === 'dine_in' ? `Table ${order.tableNumber ?? 'N/A'}` : 'Takeaway'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-md text-[#63635D] hover:bg-[#DEDFD8]/50"
            aria-label="Close payment dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isCompleted ? (
          /* Completion Screen */
          <div className="p-8 flex flex-col items-center text-center gap-5">
            <div className="w-14 h-14 rounded-full bg-[#EAF5EE] text-[#256044] flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <h4 className="text-[20px] font-bold text-[#282824]">Payment Recorded</h4>
              <p className="text-[14px] text-[#63635D] mt-1">
                Total paid: {formatCents(remainingBalanceCents)}
              </p>
            </div>

            <div className="p-4 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8] w-full max-w-sm text-left text-[13px] flex flex-col gap-1.5">
              <div className="flex justify-between">
                <span className="text-[#63635D]">Order:</span>
                <span className="font-semibold">{order.orderNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#63635D]">Operator:</span>
                <span>{activeOperator.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#63635D]">Service Status:</span>
                <span className="capitalize">{order.serviceStatus}</span>
              </div>
              <div className="text-[11px] text-[#825400] mt-2 border-t border-[#DEDFD8] pt-2">
                * Note: Meal service and table state remain independent until explicitly marked served or closed.
              </div>
            </div>

            <div className="flex items-center gap-3 w-full max-w-sm">
              <button
                onClick={() => onOpenReceipt(order)}
                className="flex-1 h-[44px] rounded-md border border-[#DEDFD8] bg-[#FFFFFF] text-[14px] font-medium text-[#282824] flex items-center justify-center gap-2 hover:bg-[#F7F6F3] transition-colors"
              >
                <Printer className="w-4 h-4" />
                Print receipt
              </button>
              <button
                onClick={onClose}
                className="flex-1 h-[44px] rounded-md bg-[#3D580B] text-white text-[14px] font-semibold hover:bg-[#314609] transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          /* Payment Selection Body */
          <div className="p-6 flex flex-col gap-5">
            {/* Balance Card */}
            <div className="p-4 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8] flex items-center justify-between">
              <div>
                <span className="text-[12px] text-[#63635D] block uppercase tracking-wider font-semibold">
                  Amount Due
                </span>
                <span className="text-[24px] font-bold text-[#282824] tabular-nums">
                  {formatCents(currentRemainingCents)}
                </span>
              </div>
              {order.amountPaidCents > 0 && (
                <div className="text-right text-[12px] text-[#63635D]">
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
            <div className="grid grid-cols-3 gap-2 border-b border-[#DEDFD8] pb-3">
              <button
                onClick={() => setActiveTab('card_demo')}
                className={`h-[44px] rounded-md border flex items-center justify-center gap-2 text-[14px] font-semibold transition-colors ${
                  activeTab === 'card_demo'
                    ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]'
                    : 'bg-[#FFFFFF] border-[#DEDFD8] text-[#282824] hover:bg-[#F7F6F3]'
                }`}
              >
                <CreditCard className="w-4 h-4" />
                Card demo
              </button>
              <button
                onClick={() => setActiveTab('cash')}
                className={`h-[44px] rounded-md border flex items-center justify-center gap-2 text-[14px] font-semibold transition-colors ${
                  activeTab === 'cash'
                    ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]'
                    : 'bg-[#FFFFFF] border-[#DEDFD8] text-[#282824] hover:bg-[#F7F6F3]'
                }`}
              >
                <DollarSign className="w-4 h-4" />
                Cash
              </button>
              <button
                onClick={() => setActiveTab('split')}
                className={`h-[44px] rounded-md border flex items-center justify-center gap-2 text-[14px] font-semibold transition-colors ${
                  activeTab === 'split'
                    ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]'
                    : 'bg-[#FFFFFF] border-[#DEDFD8] text-[#282824] hover:bg-[#F7F6F3]'
                }`}
              >
                <Split className="w-4 h-4" />
                Split payment
              </button>
            </div>

            {/* Tab 1: Card Demo */}
            {activeTab === 'card_demo' && (
              <div className="flex flex-col gap-4 py-2">
                <div className="p-4 rounded-lg bg-[#EAF5EE] border border-[#256044]/20 text-[#256044] text-[13px] flex flex-col gap-1">
                  <span className="font-bold">Simulated payment — no card will be charged</span>
                  <span>
                    In demo mode, card transactions are processed locally without connecting to payment hardware.
                  </span>
                </div>

                <div>
                  <span className="block text-[12px] font-semibold uppercase tracking-[0.06em] text-[#63635D] mb-2">
                    Tip
                  </span>
                  <div className="grid grid-cols-5 gap-2">
                    {(
                      [
                        { id: '18', label: '18%', sub: formatCents(Math.round(currentRemainingCents * 0.18)) },
                        { id: '20', label: '20%', sub: formatCents(Math.round(currentRemainingCents * 0.2)) },
                        { id: '22', label: '22%', sub: formatCents(Math.round(currentRemainingCents * 0.22)) },
                        { id: 'custom', label: 'Custom', sub: 'Amount' },
                        { id: 'none', label: 'No tip', sub: '$0.00' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={tipMode === opt.id}
                        onClick={() => setTipMode(opt.id)}
                        className={`h-16 rounded-lg border px-1 flex flex-col items-center justify-center text-center transition-colors ${
                          tipMode === opt.id
                            ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]'
                            : 'bg-white border-[#DEDFD8] text-[#282824] hover:bg-[#F7F6F3]'
                        }`}
                      >
                        <span className="text-[13px] font-semibold">{opt.label}</span>
                        <span className="text-[11px] opacity-80 tabular-nums">{opt.sub}</span>
                      </button>
                    ))}
                  </div>
                  {tipMode === 'custom' && (
                    <div className="mt-2 relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#63635D]">$</span>
                      <input
                        type="number"
                        min={0}
                        step="0.50"
                        aria-label="Custom tip amount"
                        value={customTipDollars}
                        onChange={(e) => setCustomTipDollars(e.target.value)}
                        placeholder="0.00"
                        className="w-full h-11 pl-7 pr-3 rounded-[6px] border border-[#DEDFD8] text-[14px] tabular-nums"
                      />
                    </div>
                  )}
                </div>

                <div className="flex justify-between items-center py-2 text-[15px]">
                  <span className="text-[#63635D]">Charge Amount{cardTipCents > 0 ? ' (incl. tip)' : ''}:</span>
                  <span className="font-bold text-[#282824] tabular-nums text-[18px]">
                    {formatCents(currentRemainingCents + cardTipCents)}
                  </span>
                </div>

                <button
                  onClick={handleProcessCardDemo}
                  className="h-[48px] rounded-md bg-[#3D580B] text-white text-[15px] font-semibold hover:bg-[#314609] transition-colors flex items-center justify-center gap-2"
                >
                  <CreditCard className="w-5 h-5" />
                  Process Card Demo ({formatCents(currentRemainingCents + cardTipCents)})
                </button>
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
                  <label className="text-[13px] font-medium text-[#282824]">
                    Tendered Cash Amount
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-3 text-[#63635D] text-[16px]">$</span>
                    <input
                      type="number"
                      step="0.01"
                      disabled={!isShiftOpen}
                      value={(tenderedCents / 100).toFixed(2)}
                      onChange={(e) => {
                        const val = Math.round(parseFloat(e.target.value || '0') * 100);
                        setTenderedCents(isNaN(val) ? 0 : val);
                      }}
                      className="h-[44px] pl-7 pr-3 w-full rounded-md border border-[#DEDFD8] text-[16px] font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#3D580B]"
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
                      className="h-[36px] px-3 rounded border border-[#DEDFD8] bg-[#F7F6F3] text-[13px] font-medium hover:bg-[#e8e7e1] transition-colors"
                    >
                      {q.label}
                    </button>
                  ))}
                </div>

                {/* Change Due Display */}
                <div className="p-3 rounded-lg border border-[#DEDFD8] bg-[#F7F6F3] flex justify-between items-center">
                  <span className="text-[14px] font-medium text-[#282824]">Change Due:</span>
                  <span className="text-[18px] font-bold text-[#256044] tabular-nums">
                    {formatCents(Math.max(0, tenderedCents - currentRemainingCents))}
                  </span>
                </div>

                <button
                  onClick={handleProcessCash}
                  disabled={!isShiftOpen || tenderedCents < currentRemainingCents}
                  className="h-[48px] rounded-md bg-[#3D580B] disabled:opacity-50 text-white text-[15px] font-semibold hover:bg-[#314609] transition-colors flex items-center justify-center gap-2"
                >
                  <DollarSign className="w-5 h-5" />
                  Record Cash Payment
                </button>
              </div>
            )}

            {/* Tab 3: Split Payment */}
            {activeTab === 'split' && (
              <div className="flex flex-col gap-4">
                <div className="text-[13px] text-[#63635D]">
                  Enter sequential payment slices until balance reaches zero.
                </div>

                {/* Allocated payments list */}
                {pendingPayments.length > 0 && (
                  <div className="flex flex-col gap-1.5 p-3 rounded-md border border-[#DEDFD8] bg-[#F7F6F3]">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#63635D]">
                      Allocated Payments
                    </span>
                    {pendingPayments.map((p, i) => (
                      <div key={p.id} className="flex justify-between items-center text-[13px]">
                        <span>
                          {i + 1}. {p.method === 'cash' ? 'Cash' : 'Card demo'}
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
                      <label className="text-[12px] text-[#63635D] block mb-1">Method</label>
                      <select
                        value={splitMethod}
                        onChange={(e) => setSplitMethod(e.target.value as 'cash' | 'card_demo')}
                        className="h-[44px] px-3 w-full rounded-md border border-[#DEDFD8] text-[13px] bg-white focus:outline-none focus:ring-2 focus:ring-[#3D580B]"
                      >
                        <option value="card_demo">Card demo</option>
                        <option value="cash">Cash</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[12px] text-[#63635D] block mb-1">Amount ($)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={splitAmountInput}
                        onChange={(e) => setSplitAmountInput(e.target.value)}
                        className="h-[44px] px-3 w-full rounded-md border border-[#DEDFD8] text-[14px] font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#3D580B]"
                      />
                    </div>

                    <div className="flex items-end">
                      <button
                        onClick={handleAddSplitPayment}
                        className="h-[44px] w-full rounded-md border border-[#3D580B] text-[#3D580B] font-semibold text-[13px] hover:bg-[#EDF3E4]"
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
                  className="h-[48px] rounded-md bg-[#3D580B] disabled:opacity-50 text-white text-[15px] font-semibold hover:bg-[#314609] transition-colors"
                >
                  Complete Split Payment
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
