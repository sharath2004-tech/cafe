import React, { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, Search, X } from 'lucide-react';
import { Customer, Reservation, RestaurantTable } from '../../types';
import { addDaysKey, dateKey, formatHHMM, parseHHMM } from '../../lib/time';
import { Modal } from '../Modal';

interface ReservationDialogProps {
  open: boolean;
  initialDate: string;
  initialTime?: string;
  initialTableId?: string | null;
  editing?: Reservation | null;
  tables: RestaurantTable[];
  customers: Customer[];
  reservations: Reservation[];
  onSave: (r: Reservation) => void;
  onClose: () => void;
}

const TIME_SLOTS: string[] = [];
for (let m = 11 * 60; m <= 21 * 60 + 30; m += 15) {
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  TIME_SLOTS.push(`${hh}:${mm}`);
}

export function ReservationDialog({
  open,
  initialDate,
  initialTime = '19:00',
  initialTableId = null,
  editing = null,
  tables,
  customers,
  reservations,
  onSave,
  onClose,
}: ReservationDialogProps) {
  const today = dateKey(new Date());
  const minDate = addDaysKey(today, -7);
  const maxDate = addDaysKey(today, 30);

  const [guestName, setGuestName] = useState('');
  const [phone, setPhone] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [linkedCustomer, setLinkedCustomer] = useState<Customer | null>(null);
  const [partySize, setPartySize] = useState(2);
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState(initialTime);
  const [durationMin, setDurationMin] = useState<60 | 90 | 120>(90);
  const [tableId, setTableId] = useState<string>(initialTableId || '');
  const [notes, setNotes] = useState('');
  const [nameError, setNameError] = useState('');
  const [tableError, setTableError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setGuestName(editing.guestName);
      setPhone(editing.phone);
      setLinkedCustomer(
        editing.customerId
          ? customers.find((c) => c.id === editing.customerId) || null
          : null
      );
      setPartySize(editing.partySize);
      setDate(editing.date);
      setTime(editing.time);
      setDurationMin(editing.durationMin);
      setTableId(editing.tableId || '');
      setNotes(editing.notes);
    } else {
      setGuestName('');
      setPhone('');
      setLinkedCustomer(null);
      setPartySize(2);
      setDate(initialDate);
      setTime(initialTime || '19:00');
      setDurationMin(90);
      setTableId(initialTableId || '');
      setNotes('');
    }
    setCustomerSearch('');
    setNameError('');
    setTableError('');
  }, [open, editing, initialDate, initialTime, initialTableId, customers]);

  const matchingCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return [];
    return customers
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [customerSearch, customers]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setNameError('');
    setTableError('');

    if (!guestName.trim()) {
      setNameError("Enter the guest's name.");
      document.getElementById('res-guest-name')?.focus();
      return;
    }

    if (tableId) {
      const startMin = parseHHMM(time);
      const endMin = startMin + durationMin;
      const overlap = reservations.find((r) => {
        if (editing && r.id === editing.id) return false;
        if (r.date !== date || r.tableId !== tableId) return false;
        if (r.status === 'cancelled' || r.status === 'no_show') return false;
        const rStart = parseHHMM(r.time);
        const rEnd = rStart + r.durationMin;
        return startMin < rEnd && endMin > rStart;
      });
      if (overlap) {
        const tbl = tables.find((t) => t.id === tableId);
        const endHHMM = `${String(Math.floor((parseHHMM(overlap.time) + overlap.durationMin) / 60)).padStart(2, '0')}:${String((parseHHMM(overlap.time) + overlap.durationMin) % 60).padStart(2, '0')}`;
        setTableError(
          `Table ${tbl?.number ?? ''} already has ${overlap.guestName} from ${formatHHMM(overlap.time)} to ${formatHHMM(endHHMM)}. Pick another table or time.`
        );
        document.getElementById('res-table-select')?.focus();
        return;
      }
    }

    const res: Reservation = editing
      ? {
          ...editing,
          guestName: guestName.trim(),
          phone: phone.trim(),
          partySize,
          date,
          time,
          durationMin,
          tableId: tableId || null,
          notes: notes.trim(),
          customerId: linkedCustomer?.id || null,
        }
      : {
          id: `res-${Date.now()}`,
          guestName: guestName.trim(),
          phone: phone.trim(),
          partySize,
          date,
          time,
          durationMin,
          tableId: tableId || null,
          status: 'booked',
          notes: notes.trim(),
          customerId: linkedCustomer?.id || null,
          createdAt: new Date().toISOString(),
          arrivedAt: null,
          seatedAt: null,
          orderId: null,
        };

    onSave(res);
  };

  return (
    <Modal open={open} onClose={onClose} titleId="res-dialog-title" maxWidthClass="max-w-[500px]">
      <div className="p-4 border-b border-[#E3D5BE] flex items-center justify-between">
        <h2 id="res-dialog-title" className="font-serif font-semibold text-[20px] text-[#2B1B12]">
          {editing ? 'Edit reservation' : 'New reservation'}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close reservation dialog"
          className="w-11 h-11 -mr-2 rounded-lg flex items-center justify-center text-[#6B584C] hover:bg-[#FAF6EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
        {/* Link customer */}
        <div>
          <label htmlFor="res-customer-search" className="block text-[13px] font-semibold text-[#2B1B12] mb-1">
            Link customer (optional)
          </label>
          {linkedCustomer ? (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#FDF4E7] border border-[#6E1414]/30 text-[13px] font-medium text-[#6E1414]">
              <span>Linked: {linkedCustomer.name}</span>
              <button
                type="button"
                onClick={() => setLinkedCustomer(null)}
                aria-label="Unlink customer"
                className="p-1 rounded hover:bg-white/60"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="relative">
              <Search className="w-4 h-4 text-[#6B584C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="res-customer-search"
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Search guest by name or phone..."
                className="w-full h-11 pl-9 pr-3 rounded-[6px] border border-[#E3D5BE] text-[14px] text-[#2B1B12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414]"
              />
              {matchingCustomers.length > 0 && (
                <div className="mt-1 border border-[#E3D5BE] rounded-[6px] bg-white divide-y divide-[#E3D5BE]">
                  {matchingCustomers.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setLinkedCustomer(c);
                        setGuestName(c.name);
                        setPhone(c.phone);
                        setCustomerSearch('');
                      }}
                      className="w-full min-h-[44px] px-3 py-2 text-left text-[13px] hover:bg-[#FAF6EE] flex items-center justify-between"
                    >
                      <span className="font-semibold text-[#2B1B12]">{c.name}</span>
                      <span className="text-[#6B584C]">{c.phone}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Guest name & Phone */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="res-guest-name" className="block text-[13px] font-semibold text-[#2B1B12] mb-1">
              Guest name
            </label>
            <input
              id="res-guest-name"
              type="text"
              value={guestName}
              onChange={(e) => {
                setGuestName(e.target.value);
                if (nameError) setNameError('');
              }}
              aria-describedby={nameError ? 'res-guest-name-err' : undefined}
              className="w-full h-11 px-3 rounded-[6px] border border-[#E3D5BE] text-[14px] text-[#2B1B12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414]"
            />
            {nameError && (
              <p id="res-guest-name-err" className="mt-1 text-[12px] text-[#AD3030]">
                {nameError}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="res-phone" className="block text-[13px] font-semibold text-[#2B1B12] mb-1">
              Phone
            </label>
            <input
              id="res-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="555-0199"
              className="w-full h-11 px-3 rounded-[6px] border border-[#E3D5BE] text-[14px] text-[#2B1B12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414]"
            />
          </div>
        </div>

        {/* Party size & Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <span className="block text-[13px] font-semibold text-[#2B1B12] mb-1">Party size</span>
            <div className="inline-flex items-center border border-[#E3D5BE] rounded-[6px] bg-white">
              <button
                type="button"
                aria-label="Decrease party size"
                disabled={partySize <= 1}
                onClick={() => setPartySize((p) => Math.max(1, p - 1))}
                className="w-11 h-11 flex items-center justify-center text-[#2B1B12] hover:bg-[#FAF6EE] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414]"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span aria-live="polite" className="w-12 text-center font-semibold text-[15px] tabular-nums">
                {partySize}
              </span>
              <button
                type="button"
                aria-label="Increase party size"
                disabled={partySize >= 12}
                onClick={() => setPartySize((p) => Math.min(12, p + 1))}
                className="w-11 h-11 flex items-center justify-center text-[#2B1B12] hover:bg-[#FAF6EE] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414]"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="res-date" className="block text-[13px] font-semibold text-[#2B1B12] mb-1">
              Date
            </label>
            <input
              id="res-date"
              type="date"
              min={minDate}
              max={maxDate}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-11 px-3 rounded-[6px] border border-[#E3D5BE] text-[14px] text-[#2B1B12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414]"
            />
          </div>
        </div>

        {/* Time & Duration */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="res-time" className="block text-[13px] font-semibold text-[#2B1B12] mb-1">
              Time
            </label>
            <select
              id="res-time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full h-11 px-3 rounded-[6px] border border-[#E3D5BE] bg-white text-[14px] text-[#2B1B12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414]"
            >
              {TIME_SLOTS.map((slot) => (
                <option key={slot} value={slot}>
                  {formatHHMM(slot)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="block text-[13px] font-semibold text-[#2B1B12] mb-1">Duration</span>
            <div className="grid grid-cols-3 gap-1.5">
              {([60, 90, 120] as const).map((dur) => (
                <button
                  key={dur}
                  type="button"
                  aria-pressed={durationMin === dur}
                  onClick={() => setDurationMin(dur)}
                  className={`h-11 rounded-[6px] border text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414] ${
                    durationMin === dur
                      ? 'bg-[#2B1B12] border-[#2B1B12] text-white'
                      : 'bg-white border-[#E3D5BE] text-[#2B1B12] hover:bg-[#FAF6EE]'
                  }`}
                >
                  {dur}m
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Table */}
        <div>
          <label htmlFor="res-table-select" className="block text-[13px] font-semibold text-[#2B1B12] mb-1">
            Table
          </label>
          <select
            id="res-table-select"
            value={tableId}
            onChange={(e) => {
              setTableId(e.target.value);
              if (tableError) setTableError('');
            }}
            aria-describedby={tableError ? 'res-table-err' : undefined}
            className="w-full h-11 px-3 rounded-[6px] border border-[#E3D5BE] bg-white text-[14px] text-[#2B1B12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414]"
          >
            <option value="">Assign later</option>
            {tables.map((t) => {
              const tooSmall = t.capacity < partySize;
              return (
                <option key={t.id} value={t.id} disabled={tooSmall}>
                  T{t.number} · {t.capacity}-top · {t.area}
                  {tooSmall ? ' (too small)' : ''}
                </option>
              );
            })}
          </select>
          {tableError && (
            <p id="res-table-err" className="mt-1 text-[12px] text-[#AD3030]">
              {tableError}
            </p>
          )}
        </div>

        {/* Notes */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="res-notes" className="text-[13px] font-semibold text-[#2B1B12]">
              Notes
            </label>
            <span className="text-[11px] text-[#6B584C] tabular-nums">{notes.length}/200</span>
          </div>
          <textarea
            id="res-notes"
            rows={2}
            maxLength={200}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full p-2.5 rounded-[6px] border border-[#E3D5BE] text-[14px] text-[#2B1B12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414]"
          />
        </div>

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-11 px-4 rounded-lg border border-[#E3D5BE] bg-white text-[14px] font-semibold text-[#2B1B12] hover:bg-[#FAF6EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="h-11 px-5 rounded-lg bg-[#6E1414] text-white text-[14px] font-semibold hover:bg-[#550E0E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414] focus-visible:ring-offset-2"
          >
            Save reservation
          </button>
        </div>
      </form>
    </Modal>
  );
}
