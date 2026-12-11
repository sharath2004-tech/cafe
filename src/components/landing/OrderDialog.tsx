import { useState } from 'react';
import { Check, ShoppingBag, X } from 'lucide-react';

interface OrderDialogProps {
  open: boolean;
  onClose: () => void;
  onProceedToPos: () => void;
}

const SIZES = [
  { id: 'regular', label: 'Regular 9"', price: 320 },
  { id: 'medium', label: 'Medium 11"', price: 460 },
  { id: 'large', label: 'Large 13"', price: 590 },
] as const;

const CRUSTS = [
  { id: 'neapolitan', label: 'Neapolitan Hand-Tossed', delta: 0 },
  { id: 'thin', label: 'Roman Thin Crisp', delta: 30 },
  { id: 'cheese', label: 'Cheese Burst', delta: 95 },
] as const;

const TOPPINGS = [
  { id: 'burrata', label: 'Fresh Burrata', price: 120 },
  { id: 'basil', label: 'Sweet Basil', price: 30 },
  { id: 'olives', label: 'Kalamata Olives', price: 55 },
  { id: 'garlic', label: 'Roasted Garlic', price: 45 },
  { id: 'jalapeno', label: 'Pickled Jalapeños', price: 45 },
  { id: 'truffle', label: 'Black Truffle Oil', price: 110 },
] as const;

export function OrderDialog({ open, onClose, onProceedToPos }: OrderDialogProps) {
  const [sizeId, setSizeId] = useState<(typeof SIZES)[number]['id']>('medium');
  const [crustId, setCrustId] = useState<(typeof CRUSTS)[number]['id']>('neapolitan');
  const [selectedToppings, setSelectedToppings] = useState<string[]>(['basil']);
  const [confirmed, setConfirmed] = useState(false);

  if (!open) return null;

  const size = SIZES.find((s) => s.id === sizeId) ?? SIZES[1];
  const crust = CRUSTS.find((c) => c.id === crustId) ?? CRUSTS[0];
  const toppingsTotal = TOPPINGS.filter((t) => selectedToppings.includes(t.id)).reduce((s, t) => s + t.price, 0);
  const subtotal = size.price + crust.delta + toppingsTotal;
  const gst = Math.round(subtotal * 0.05);
  const total = subtotal + gst;

  const toggleTopping = (id: string) => {
    setSelectedToppings((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-[#E3D5BE] w-full max-w-lg overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-[#FAF6EC] border-b border-[#E3D5BE] flex items-center justify-between">
          <div>
            <h3 className="font-serif text-[20px] font-bold text-[#2B1B12]">Quick Order · Wood-Fired Pizza</h3>
            <p className="text-[12px] text-[#6B584C]">Customize your artisan Margherita &amp; send straight to the kitchen</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick order"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#6B584C] hover:bg-[#E3D5BE]/50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {confirmed ? (
          <div className="p-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-[#EAF5EE] text-[#256044] mx-auto flex items-center justify-center">
              <Check className="w-7 h-7" />
            </div>
            <h4 className="font-serif text-[22px] font-bold text-[#2B1B12]">Ready for the Oven!</h4>
            <p className="text-[14px] text-[#6B584C]">
              {size.label} · {crust.label} · Total <b>₹{total}</b> (incl. 5% GST)
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => { setConfirmed(false); onClose(); }}
                className="flex-1 h-11 rounded-xl border border-[#E3D5BE] font-semibold text-[14px]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => { setConfirmed(false); onClose(); onProceedToPos(); }}
                className="flex-1 h-11 rounded-xl bg-[#6E1414] text-white font-semibold text-[14px]"
              >
                Open in POS Register
              </button>
            </div>
          </div>
        ) : (
          <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
            {/* Size */}
            <div className="space-y-2">
              <label className="text-[12px] font-bold uppercase tracking-wider text-[#6B584C]">1. Pick Size</label>
              <div className="grid grid-cols-3 gap-2">
                {SIZES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSizeId(s.id)}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      sizeId === s.id
                        ? 'bg-[#FDF4E7] border-[#6E1414] text-[#6E1414]'
                        : 'bg-white border-[#E3D5BE] text-[#2B1B12] hover:bg-[#FAF6EC]'
                    }`}
                  >
                    <div className="text-[13px] font-bold">{s.label}</div>
                    <div className="text-[12px] opacity-80">₹{s.price}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Crust */}
            <div className="space-y-2">
              <label className="text-[12px] font-bold uppercase tracking-wider text-[#6B584C]">2. Choose Crust</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {CRUSTS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCrustId(c.id)}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      crustId === c.id
                        ? 'bg-[#FDF4E7] border-[#6E1414] text-[#6E1414]'
                        : 'bg-white border-[#E3D5BE] text-[#2B1B12] hover:bg-[#FAF6EC]'
                    }`}
                  >
                    <div className="text-[13px] font-bold leading-snug">{c.label}</div>
                    <div className="text-[12px] opacity-80">{c.delta > 0 ? `+₹${c.delta}` : 'Included'}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Toppings */}
            <div className="space-y-2">
              <label className="text-[12px] font-bold uppercase tracking-wider text-[#6B584C]">3. Extra Toppings</label>
              <div className="flex flex-wrap gap-2">
                {TOPPINGS.map((t) => {
                  const active = selectedToppings.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => toggleTopping(t.id)}
                      className={`h-10 px-3 rounded-full border text-[13px] font-semibold transition-colors ${
                        active
                          ? 'bg-[#6E1414] border-[#6E1414] text-white'
                          : 'bg-white border-[#E3D5BE] text-[#2B1B12] hover:bg-[#FAF6EC]'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {t.label} (₹{t.price})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Summary & Submit */}
            <div className="pt-4 border-t border-[#E3D5BE] flex items-center justify-between gap-4">
              <div>
                <div className="text-[12px] text-[#6B584C]">Total (incl. 5% GST ₹{gst})</div>
                <div className="font-serif text-[24px] font-bold text-[#6E1414] tabular-nums">₹{total}</div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmed(true)}
                className="h-12 px-6 rounded-xl bg-[#6E1414] hover:bg-[#550E0E] text-white font-semibold text-[15px] inline-flex items-center gap-2 shadow-sm"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Place Quick Order</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
