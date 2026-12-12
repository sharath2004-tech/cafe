import { useEffect, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { RestaurantTable } from '../../types';
import { Modal } from '../Modal';

interface SeatPartyDialogProps {
  open: boolean;
  guestName: string;
  initialPartySize: number;
  allowPartyEdit?: boolean;
  preferredTableId?: string | null;
  tables: RestaurantTable[];
  onConfirm: (tableNumber: number, partySize: number) => void;
  onClose: () => void;
}

export function SeatPartyDialog({
  open,
  guestName,
  initialPartySize,
  allowPartyEdit = false,
  preferredTableId = null,
  tables,
  onConfirm,
  onClose,
}: SeatPartyDialogProps) {
  const safeCapacity = (t: RestaurantTable) => {
    const c = Number((t as any).capacity ?? (t as any).seats);
    return Number.isFinite(c) && c > 0 ? Math.round(c) : 4;
  };
  const safeInitialParty =
    Number.isFinite(initialPartySize) && initialPartySize >= 1
      ? Math.min(12, Math.round(initialPartySize))
      : 2;

  const [partySize, setPartySize] = useState(safeInitialParty);
  const [selectedTableNum, setSelectedTableNum] = useState<number | null>(null);
  const [occupiedNote, setOccupiedNote] = useState('');

  useEffect(() => {
    if (!open) return;
    setPartySize(safeInitialParty);
    setOccupiedNote('');

    const pref = preferredTableId
      ? tables.find((t) => t.id === preferredTableId)
      : null;

    if (pref && pref.status === 'available' && safeCapacity(pref) >= safeInitialParty) {
      setSelectedTableNum(pref.number);
    } else {
      if (pref && pref.status !== 'available') {
        setOccupiedNote(`T${pref.number} is currently occupied. Please choose another available table.`);
      }
      const firstAvail = tables.find(
        (t) => t.status === 'available' && safeCapacity(t) >= safeInitialParty
      );
      setSelectedTableNum(firstAvail ? firstAvail.number : null);
    }
  }, [open, safeInitialParty, preferredTableId, tables]);

  return (
    <Modal open={open} onClose={onClose} titleId="seat-party-title" maxWidthClass="max-w-[540px]">
      <div className="p-4 border-b border-[#E3D5BE] flex items-center justify-between">
        <h2 id="seat-party-title" className="font-serif font-semibold text-[20px] text-[#2B1B12]">
          Seat {guestName || 'walk-in'}, party of {partySize}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close seat party dialog"
          className="w-11 h-11 -mr-2 rounded-lg flex items-center justify-center text-[#6B584C] hover:bg-[#FAF6EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-5 overflow-y-auto space-y-4">
        {allowPartyEdit && (
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-[#2B1B12]">Party size</span>
            <div className="inline-flex items-center border border-[#E3D5BE] rounded-[6px]">
              <button
                type="button"
                aria-label="Decrease party size"
                disabled={partySize <= 1}
                onClick={() => setPartySize((p) => Math.max(1, (Number.isFinite(p) ? p : 2) - 1))}
                className="w-11 h-11 flex items-center justify-center text-[#2B1B12] hover:bg-[#FAF6EE] disabled:opacity-40"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-10 text-center font-semibold text-[15px] tabular-nums">{partySize}</span>
              <button
                type="button"
                aria-label="Increase party size"
                disabled={partySize >= 12}
                onClick={() => setPartySize((p) => Math.min(12, (Number.isFinite(p) ? p : 2) + 1))}
                className="w-11 h-11 flex items-center justify-center text-[#2B1B12] hover:bg-[#FAF6EE] disabled:opacity-40"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {occupiedNote && (
          <div className="px-3 py-2 rounded-lg bg-[#FFF2D1] border border-[#825400]/30 text-[13px] font-medium text-[#825400]">
            {occupiedNote}
          </div>
        )}

        <div
          className="grid gap-2.5"
          style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))' }}
        >
          {tables.map((t) => {
            const cap = safeCapacity(t);
            const tooSmall = cap < partySize;
            const notAvail = t.status !== 'available';
            const disabled = tooSmall || notAvail;
            const selected = selectedTableNum === t.number && !disabled;

            let reason = 'Available';
            if (t.status === 'seated') reason = 'Seated';
            else if (t.status === 'needs_cleaning') reason = 'Needs cleaning';
            else if (tooSmall) reason = `Max ${cap}`;

            return (
              <button
                key={t.id}
                type="button"
                disabled={disabled}
                aria-pressed={selected}
                onClick={() =>
                  setSelectedTableNum((prev) => (prev === t.number ? null : t.number))
                }
                className={`h-[72px] px-3 py-2 rounded-[10px] border text-left flex flex-col justify-between transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414] ${
                  disabled
                    ? 'bg-[#FAF6EE] border-[#E3D5BE] opacity-55 cursor-not-allowed'
                    : selected
                    ? 'bg-[#FDF4E7] border-[#6E1414] ring-1 ring-[#6E1414]'
                    : 'bg-white border-[#E3D5BE] hover:border-[#6E1414]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-sans font-bold text-[15px] text-[#2B1B12]">
                    T{t.number}
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${
                      disabled ? 'text-[#6B584C]' : 'text-[#256044]'
                    }`}
                  >
                    {selected ? 'Selected' : reason}
                  </span>
                </div>
                <span className="text-[11px] text-[#6B584C]">
                  {cap}-top · {t.area || 'Dining room'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-4 border-t border-[#E3D5BE] flex items-center justify-between gap-2">
        <div>
          {selectedTableNum !== null && (
            <button
              type="button"
              onClick={() => setSelectedTableNum(null)}
              className="h-10 px-3 rounded-lg text-[13px] font-semibold text-[#6B584C] hover:text-[#6E1414] hover:bg-[#FAF6EE] cursor-pointer"
            >
              Unselect T{selectedTableNum}
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-12 px-4 rounded-lg border border-[#E3D5BE] bg-white text-[14px] font-semibold text-[#2B1B12] hover:bg-[#FAF6EE]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={selectedTableNum === null}
            onClick={() => selectedTableNum !== null && onConfirm(selectedTableNum, partySize)}
            className="h-12 px-5 rounded-lg bg-[#6E1414] text-white text-[14px] font-semibold hover:bg-[#550E0E] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414] focus-visible:ring-offset-2"
          >
            Seat and open check
          </button>
        </div>
      </div>
    </Modal>
  );
}
