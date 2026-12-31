import { useState, useMemo } from 'react';
import { Customer, Operator, Order, RestaurantSettings } from '../types';
import { formatCents, formatDateTime } from '../storage';
import { 
  Search, 
  Plus, 
  User, 
  Phone, 
  Mail, 
  Calendar, 
  DollarSign, 
  ShoppingBag, 
  FileText, 
  Pencil, 
  ExternalLink,
  ChevronRight,
  MessageCircle,
  CheckCircle2,
  Clock
} from 'lucide-react';

interface CustomersViewProps {
  customers: Customer[];
  orders: Order[];
  settings?: RestaurantSettings;
  activeOperator?: Operator;
  onSaveCustomer: (customer: Customer) => void;
  onUpdateOrder?: (order: Order) => void;
  onStartOrderForCustomer: (customer: Customer) => void;
  onViewOrderDetail: (order: Order) => void;
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error') => void;
}

export function CustomersView({
  customers,
  orders,
  settings,
  activeOperator,
  onSaveCustomer,
  onUpdateOrder,
  onStartOrderForCustomer,
  onViewOrderDetail,
  onShowToast,
}: CustomersViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    customers.length > 0 ? customers[0].id : ''
  );

  // Customer Edit/Add Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formNotes, setFormNotes] = useState('');

  // Selected customer
  const selectedCustomer = useMemo(() => {
    return customers.find((c) => c.id === selectedCustomerId) || customers[0] || null;
  }, [customers, selectedCustomerId]);

  const phoneTail10 = (raw?: string | null) => {
    const d = (raw || '').replace(/\D/g, '');
    return d.length >= 10 ? d.slice(-10) : '';
  };

  // Customer orders & due balance (matches by customerId OR normalized 10-digit mobile number)
  const customerOrders = useMemo(() => {
    if (!selectedCustomer) return [];
    const custPhone = phoneTail10(selectedCustomer.phone);
    return orders
      .filter((o) => {
        if (o.customerId === selectedCustomer.id) return true;
        if (custPhone && phoneTail10(o.customerPhone) === custPhone) return true;
        return false;
      })
      .sort((a, b) => new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime());
  }, [orders, selectedCustomer]);

  const dueByCustomerId = useMemo(() => {
    const map = new Map<string, number>();
    const phoneToId = new Map<string, string>();
    for (const c of customers) {
      const tail = phoneTail10(c.phone);
      if (tail) phoneToId.set(tail, c.id);
    }
    for (const o of orders) {
      if (o.serviceStatus === 'canceled') continue;
      const cid = o.customerId || phoneToId.get(phoneTail10(o.customerPhone)) || null;
      if (!cid) continue;
      const due = Math.max(0, o.totalDueCents - o.amountPaidCents);
      if (due > 0) map.set(cid, (map.get(cid) || 0) + due);
    }
    return map;
  }, [orders, customers]);

  const selectedDueOrders = useMemo(
    () => customerOrders.filter((o) => o.serviceStatus !== 'canceled' && o.totalDueCents > o.amountPaidCents),
    [customerOrders]
  );

  const selectedTotalDueCents = selectedCustomer ? dueByCustomerId.get(selectedCustomer.id) || 0 : 0;

  const sendWhatsAppBill = (customer: Customer, targetOrders: Order[]) => {
    const digits = (customer.phone || '').replace(/\D/g, '');
    if (digits.length < 10) {
      onShowToast('Customer mobile number is required to send WhatsApp bill', 'error');
      return;
    }
    const cafeName = settings?.name || 'Urban Crave';
    const blocks = targetOrders.map((o) => {
      const items = o.lines
        .filter((l) => !l.voided)
        .map((l) => `  • ${l.quantity}x ${l.nameSnapshot} — ${formatCents(l.lineTotalCents)}`)
        .join('\n');
      const due = Math.max(0, o.totalDueCents - o.amountPaidCents);
      return [
        `*Order ${o.orderNumber}* (${formatDateTime(o.openedAt)})`,
        items || '  (No items)',
        `  Bill Total: ${formatCents(o.totalDueCents)}${due > 0 ? ` | Due: *${formatCents(due)}*` : ' | Paid'}`,
      ].join('\n');
    });
    const grandDue = targetOrders.reduce((s, o) => s + Math.max(0, o.totalDueCents - o.amountPaidCents), 0);
    const grandTotal = targetOrders.reduce((s, o) => s + o.totalDueCents, 0);
    const msg = [
      `Hello *${customer.name}*,`,
      `Here is your bill summary from *${cafeName}*:`,
      '',
      blocks.join('\n\n'),
      '',
      '----------------',
      `Total Bill: *${formatCents(grandTotal)}*`,
      grandDue > 0 ? `*Balance Due: ${formatCents(grandDue)}*` : 'Status: Paid',
      grandDue > 0 && settings?.upiId ? `Pay via UPI: ${settings.upiId}` : '',
      '',
      'Thank you for visiting!',
    ]
      .filter(Boolean)
      .join('\n');
    const waPhone = digits.length === 10 ? `91${digits}` : digits;
    window.open(`https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  };

  const handleMarkOrderPaid = (ord: Order, method: 'cash' | 'card_demo') => {
    if (!onUpdateOrder) return;
    const due = Math.max(0, ord.totalDueCents - ord.amountPaidCents);
    if (due <= 0) return;
    const now = new Date().toISOString();
    onUpdateOrder({
      ...ord,
      serviceStatus: 'closed',
      closedAt: ord.closedAt || now,
      paymentStatus: 'paid',
      amountPaidCents: ord.totalDueCents,
      payments: [
        ...ord.payments,
        {
          id: `pay-${Date.now()}`,
          timestamp: now,
          shiftId: ord.shiftId,
          method,
          amountCents: due,
          operatorId: activeOperator?.id || 'owner',
          operatorName: activeOperator?.name || 'Owner',
        },
      ],
      timeline: [
        ...ord.timeline,
        {
          timestamp: now,
          description: `Due settled via ${method === 'cash' ? 'Cash' : 'UPI'} (${formatCents(due)})`,
          operatorName: activeOperator?.name || 'Owner',
        },
      ],
    });
    onShowToast(`Due of ${formatCents(due)} marked paid via ${method === 'cash' ? 'Cash' : 'UPI'}`, 'success');
  };

  // Filtered customer directory
  const filteredCustomers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
    );
  }, [customers, searchQuery]);

  // Open modal
  const handleOpenModal = (c?: Customer) => {
    if (c) {
      setEditingCustomer(c);
      setFormName(c.name);
      setFormPhone(c.phone);
      setFormEmail(c.email);
      setFormNotes(c.serviceNotes);
    } else {
      setEditingCustomer(null);
      setFormName('');
      setFormPhone('');
      setFormEmail('');
      setFormNotes('');
    }
    setIsModalOpen(true);
  };

  // Save Customer (Mobile number is compulsory)
  const handleSave = () => {
    if (!formName.trim()) {
      onShowToast('Customer name is required', 'error');
      return;
    }
    const phoneDigits = formPhone.replace(/\D/g, '');
    if (phoneDigits.length < 10 || phoneDigits.length > 15) {
      onShowToast('Valid 10-digit mobile number is compulsory', 'error');
      return;
    }

    const now = new Date().toISOString();
    const customerToSave: Customer = {
      id: editingCustomer ? editingCustomer.id : `cust-${Date.now()}`,
      name: formName.trim(),
      phone: formPhone.trim(),
      email: formEmail.trim(),
      serviceNotes: formNotes.trim(),
      orderCount: editingCustomer ? (editingCustomer.orderCount ?? editingCustomer.totalOrdersCount ?? 0) : 0,
      totalOrdersCount: editingCustomer ? (editingCustomer.totalOrdersCount ?? editingCustomer.orderCount ?? 0) : 0,
      netPaidCents: editingCustomer ? (editingCustomer.netPaidCents ?? editingCustomer.totalSpendCents ?? 0) : 0,
      totalSpendCents: editingCustomer ? (editingCustomer.totalSpendCents ?? editingCustomer.netPaidCents ?? 0) : 0,
      lastVisit: editingCustomer ? (editingCustomer.lastVisit ?? editingCustomer.lastVisitAt ?? null) : null,
      lastVisitAt: editingCustomer ? (editingCustomer.lastVisitAt ?? editingCustomer.lastVisit ?? null) : null,
      createdAt: editingCustomer?.createdAt || now,
    };

    onSaveCustomer(customerToSave);
    setSelectedCustomerId(customerToSave.id);
    setIsModalOpen(false);
    onShowToast(`Customer ${customerToSave.name} saved`, 'success');
  };

  // Quick save for service notes in profile panel
  const handleUpdateServiceNotes = (notes: string) => {
    if (!selectedCustomer) return;
    const updated: Customer = {
      ...selectedCustomer,
      serviceNotes: notes,
    };
    onSaveCustomer(updated);
  };

  return (
    <div className="flex-1 flex flex-col p-4 lg:p-6 max-w-[1440px] w-full mx-auto overflow-y-auto">
      {/* Header */}
      <div className="flex justify-between items-center pb-4 border-b border-[#E3D5BE]">
        <div>
          <h1 className="text-[24px] font-semibold text-[#2B1B12] leading-tight">
            Customers
          </h1>
          <p className="text-[13px] text-[#6B584C] mt-0.5">
            Customer directory, preferences, allergens, and complete visit histories
          </p>
        </div>

        <button
          onClick={() => handleOpenModal()}
          className="h-[38px] px-4 rounded-md bg-[#6E1414] text-white text-[13px] font-semibold hover:bg-[#550E0E] transition-colors flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          Add Customer
        </button>
      </div>

      {/* Two-Column Layout */}
      <div className="flex flex-col md:flex-row gap-6 my-4 flex-1 overflow-hidden">
        {/* Left Column: Customer Directory (320px) */}
        <div className="w-full md:w-[320px] flex flex-col gap-3 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6B584C] absolute left-3 top-3.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, phone, email..."
              className="h-[44px] pl-9 pr-3 w-full rounded-lg border border-[#E3D5BE] bg-white text-[13px] focus:outline-none focus:ring-2 focus:ring-[#6E1414]"
            />
          </div>

          <div className="flex-1 overflow-y-auto bg-white rounded-lg border border-[#E3D5BE] divide-y divide-[#E3D5BE]">
            {filteredCustomers.length === 0 ? (
              <div className="p-6 text-center text-[#6B584C] text-[13px]">
                No customers found.
              </div>
            ) : (
              filteredCustomers.map((c) => {
                const isSelected = selectedCustomer?.id === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => setSelectedCustomerId(c.id)}
                    className={`w-full p-3 text-left flex items-start justify-between transition-colors ${
                      isSelected
                        ? 'bg-[#FDF4E7] border-l-4 border-[#6E1414]'
                        : 'hover:bg-[#FAF6EE]'
                    }`}
                  >
                    <div>
                      <span className="font-semibold text-[14px] text-[#2B1B12] block">
                        {c.name}
                      </span>
                      <span className="text-[12px] text-[#6B584C] block">
                        {c.phone || c.email}
                      </span>
                      {c.serviceNotes && (
                        <span className="text-[11px] text-[#825400] italic line-clamp-1 mt-0.5">
                          "{c.serviceNotes}"
                        </span>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#6B584C] mt-1 shrink-0" />
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Customer Profile & Order History */}
        {selectedCustomer ? (
          <div className="flex-1 bg-white rounded-lg border border-[#E3D5BE] p-6 overflow-y-auto flex flex-col gap-6">
            {/* Profile Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-[#E3D5BE]">
              <div>
                <div className="flex items-center gap-3">
                  <h2 className="text-[22px] font-bold text-[#2B1B12]">
                    {selectedCustomer.name}
                  </h2>
                  <button
                    onClick={() => handleOpenModal(selectedCustomer)}
                    className="p-1 rounded text-[#6B584C] hover:text-[#2B1B12] hover:bg-[#FAF6EE]"
                    title="Edit profile"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-[13px] text-[#6B584C] mt-1">
                  {selectedCustomer.phone && (
                    <span className="flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5" />
                      {selectedCustomer.phone}
                    </span>
                  )}
                  {selectedCustomer.email && (
                    <span className="flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5" />
                      {selectedCustomer.email}
                    </span>
                  )}
                </div>
              </div>

              {/* Start Order & WhatsApp Due Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                {selectedTotalDueCents > 0 && (
                  <button
                    onClick={() => sendWhatsAppBill(selectedCustomer, selectedDueOrders)}
                    className="h-[40px] px-4 rounded-md bg-[#256044] text-white text-[13px] font-semibold hover:bg-[#1d4c36] transition-colors flex items-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Send Due Bill on WhatsApp ({formatCents(selectedTotalDueCents)})
                  </button>
                )}
                <button
                  onClick={() => onStartOrderForCustomer(selectedCustomer)}
                  className="h-[40px] px-4 rounded-md bg-[#6E1414] text-white text-[13px] font-semibold hover:bg-[#550E0E] transition-colors flex items-center gap-2"
                >
                  <ShoppingBag className="w-4 h-4" />
                  Start order
                </button>
              </div>
            </div>

            {/* Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className={`p-3 rounded-lg border ${selectedTotalDueCents > 0 ? 'bg-[#FDECEC] border-[#AD3030]/40' : 'bg-[#EAF5EE] border-[#256044]/30'}`}>
                <span className={`text-[11px] font-bold uppercase tracking-wider block ${selectedTotalDueCents > 0 ? 'text-[#AD3030]' : 'text-[#256044]'}`}>
                  Balance Due (Pay Later)
                </span>
                <span className={`text-[20px] font-bold tabular-nums ${selectedTotalDueCents > 0 ? 'text-[#AD3030]' : 'text-[#256044]'}`}>
                  {formatCents(selectedTotalDueCents)}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-[#FAF6EE] border border-[#E3D5BE]">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B584C] block">
                  Total Spend
                </span>
                <span className="text-[20px] font-bold text-[#2B1B12] tabular-nums">
                  {formatCents(selectedCustomer.totalSpendCents)}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-[#FAF6EE] border border-[#E3D5BE]">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B584C] block">
                  Visits / Orders
                </span>
                <span className="text-[20px] font-bold text-[#2B1B12] tabular-nums">
                  {selectedCustomer.totalOrdersCount}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-[#FAF6EE] border border-[#E3D5BE]">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B584C] block">
                  Last Visit
                </span>
                <span className="text-[14px] font-semibold text-[#2B1B12] mt-1 block">
                  {selectedCustomer.lastVisitAt
                    ? formatDateTime(selectedCustomer.lastVisitAt)
                    : 'Today'}
                </span>
              </div>
            </div>

            {/* Service Notes Field (Distinct, auto-saved, preferences & allergens) */}
            <div className="flex flex-col gap-1.5 p-4 rounded-lg bg-[#FFF2D1]/40 border border-[#825400]/20">
              <label className="text-[13px] font-bold text-[#825400] flex items-center gap-1.5">
                <FileText className="w-4 h-4" />
                Dedicated Service Notes (Preferences, Allergies, Seating)
              </label>
              <textarea
                rows={2}
                value={selectedCustomer.serviceNotes}
                onChange={(e) => handleUpdateServiceNotes(e.target.value)}
                placeholder="e.g. Nut allergy, prefers patio corner table, sparkling water on arrival"
                className="p-2.5 rounded border border-[#E3D5BE] bg-white text-[13px] text-[#2B1B12] focus:ring-1 focus:ring-[#6E1414]"
              />
              <span className="text-[11px] text-[#6B584C]">
                These notes persist across all visits and appear when linking this customer to an order.
              </span>
            </div>

            {/* Order History */}
            <div className="flex flex-col gap-3">
              <h3 className="font-bold text-[16px] text-[#2B1B12]">
                Order History ({customerOrders.length})
              </h3>

              {customerOrders.length === 0 ? (
                <div className="p-6 text-center text-[#6B584C] border border-dashed border-[#E3D5BE] rounded-lg text-[13px]">
                  No past orders recorded for this customer.
                </div>
              ) : (
                <div className="border border-[#E3D5BE] rounded-lg divide-y divide-[#E3D5BE]">
                  {customerOrders.map((ord) => {
                    const itemsSummary = ord.lines
                      .filter((l) => !l.voided)
                      .map((l) => `${l.quantity}x ${l.nameSnapshot}`)
                      .join(', ');

                    return (
                      <div
                        key={ord.id}
                        className="p-3.5 flex items-center justify-between hover:bg-[#FAF6EE] transition-colors"
                      >
                        <div className="flex-1 pr-4">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[14px] text-[#2B1B12]">
                              {ord.orderNumber}
                            </span>
                            <span className="text-[12px] text-[#6B584C]">
                              • {formatDateTime(ord.openedAt)}
                            </span>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#FAF6EE] text-[#6B584C] border border-[#E3D5BE]">
                              {ord.type === 'dine_in'
                                ? ord.tableNumber !== null
                                  ? `Table ${ord.tableNumber}`
                                  : 'Dine-In'
                                : 'Takeaway'}
                            </span>
                          </div>
                          <p className="text-[13px] text-[#6B584C] mt-1 line-clamp-1">
                            {itemsSummary || 'No items'}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {ord.serviceStatus !== 'canceled' && ord.totalDueCents > ord.amountPaidCents && (
                            <span className="px-2 py-0.5 rounded bg-[#FDECEC] text-[#AD3030] border border-[#AD3030]/30 text-[11px] font-bold flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              DUE {formatCents(ord.totalDueCents - ord.amountPaidCents)}
                            </span>
                          )}
                          <span className="font-bold text-[15px] tabular-nums text-[#2B1B12]">
                            {formatCents(ord.totalDueCents)}
                          </span>
                          <button
                            onClick={() => sendWhatsAppBill(selectedCustomer, [ord])}
                            className="h-[32px] px-2.5 rounded bg-[#256044] text-white text-[12px] font-medium hover:bg-[#1d4c36] flex items-center gap-1"
                            title="Send itemized bill on WhatsApp"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            WhatsApp
                          </button>
                          {onUpdateOrder && ord.serviceStatus !== 'canceled' && ord.totalDueCents > ord.amountPaidCents && (
                            <>
                              <button
                                onClick={() => handleMarkOrderPaid(ord, 'cash')}
                                className="h-[32px] px-2.5 rounded border border-[#256044] text-[#256044] bg-[#EAF5EE] text-[12px] font-semibold hover:bg-[#d8efe1] flex items-center gap-1 cursor-pointer"
                                title="Mark due as paid via Cash"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Paid Cash
                              </button>
                              <button
                                onClick={() => handleMarkOrderPaid(ord, 'card_demo')}
                                className="h-[32px] px-2.5 rounded border border-[#6E1414] text-[#6E1414] bg-[#FDF4E7] text-[12px] font-semibold hover:bg-[#f7e7cf] flex items-center gap-1 cursor-pointer"
                                title="Mark due as paid via UPI"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Paid UPI
                              </button>
                            </>
                          )}
                          <button
                            onClick={() => onViewOrderDetail(ord)}
                            className="h-[32px] px-2.5 rounded border border-[#E3D5BE] bg-white text-[12px] font-medium text-[#2B1B12] hover:bg-[#FAF6EE] flex items-center gap-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Details
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 p-12 text-center text-[#6B584C] bg-white rounded-lg border border-[#E3D5BE]">
            Select a customer from the directory to view details.
          </div>
        )}
      </div>

      {/* Customer Create/Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div 
            className="bg-white rounded-lg border border-[#E3D5BE] w-full max-w-md p-6 flex flex-col gap-4"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E3D5BE]">
              <h3 className="font-semibold text-[17px] text-[#2B1B12]">
                {editingCustomer ? 'Edit Customer' : 'New Customer'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-[#6B584C] hover:text-[#2B1B12]"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-3 text-[13px]">
              <div>
                <label className="font-medium text-[#2B1B12] block mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Clara Oswald"
                  className="h-[40px] px-3 w-full rounded border border-[#E3D5BE] text-[13px]"
                />
              </div>

              <div>
                <label className="font-medium text-[#2B1B12] block mb-1">
                  Mobile Number * <span className="text-[11px] text-[#AD3030] font-normal">(Compulsory for Pay Later / WhatsApp bills)</span>
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  required
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value.replace(/[^\d+\-\s]/g, ''))}
                  placeholder="e.g. 9876543210"
                  className="h-[40px] px-3 w-full rounded border border-[#E3D5BE] text-[13px]"
                />
              </div>

              <div>
                <label className="font-medium text-[#2B1B12] block mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="e.g. clara@neighborhood.com"
                  className="h-[40px] px-3 w-full rounded border border-[#E3D5BE] text-[13px]"
                />
              </div>

              <div>
                <label className="font-medium text-[#2B1B12] block mb-1">
                  Service Notes / Preferences / Allergies
                </label>
                <textarea
                  rows={3}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="e.g. Allergic to pine nuts, prefers Booth 4"
                  className="p-2.5 w-full rounded border border-[#E3D5BE] text-[13px]"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[#E3D5BE] flex justify-end gap-2">
              <button
                onClick={() => setIsModalOpen(false)}
                className="h-[40px] px-4 rounded border border-[#E3D5BE] text-[14px]"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="h-[40px] px-5 rounded bg-[#6E1414] text-white text-[14px] font-semibold hover:bg-[#550E0E]"
              >
                Save customer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
