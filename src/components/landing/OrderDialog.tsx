import { useEffect, useState } from 'react';
import { Check, Minus, Plus, ShoppingBag, X } from 'lucide-react';

export interface QuickOrderDish {
  title: string;
  price: number;
  tagline?: string;
  image?: string;
}

interface OrderDialogProps {
  open: boolean;
  initialDish?: QuickOrderDish | null;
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

const DISH_ADDONS = [
  { id: 'extra-cheese', label: 'Extra Cheese', price: 45 },
  { id: 'peri-dip', label: 'House Peri-Peri Dip', price: 35 },
  { id: 'extra-spicy', label: 'Extra Fiery Spice', price: 0 },
  { id: 'cold-brew', label: 'Pair with Iced Coffee', price: 120 },
] as const;

export function OrderDialog({ open, initialDish, onClose, onProceedToPos }: OrderDialogProps) {
  const [sizeId, setSizeId] = useState<(typeof SIZES)[number]['id']>('medium');
  const [crustId, setCrustId] = useState<(typeof CRUSTS)[number]['id']>('neapolitan');
  const [selectedToppings, setSelectedToppings] = useState<string[]>(['basil']);
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [qty, setQty] = useState(1);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    if (open) {
      setConfirmed(false);
      setQty(1);
      setSelectedAddons([]);
    }
  }, [open, initialDish?.title]);

  if (!open) return null;

  const isCustomDish =
    Boolean(initialDish) && !initialDish!.title.toLowerCase().includes('pizza');

  const size = SIZES.find((s) => s.id === sizeId) ?? SIZES[1];
  const crust = CRUSTS.find((c) => c.id === crustId) ?? CRUSTS[0];
  const toppingsTotal = TOPPINGS.filter((t) => selectedToppings.includes(t.id)).reduce(
    (s, t) => s + t.price,
    0
  );
  const addonsTotal = DISH_ADDONS.filter((a) => selectedAddons.includes(a.id)).reduce(
    (s, a) => s + a.price,
    0
  );

  const unitSubtotal = isCustomDish
    ? (initialDish?.price ?? 249) + addonsTotal
    : (initialDish ? initialDish.price + (size.price - SIZES[0].price) : size.price) +
      crust.delta +
      toppingsTotal;

  const subtotal = unitSubtotal * qty;
  const gst = Math.round(subtotal * 0.05);
  const total = subtotal + gst;

  const toggleTopping = (id: string) => {
    setSelectedToppings((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleAddon = (id: string) => {
    setSelectedAddons((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const dishTitle = initialDish?.title ?? 'Wood-Fired Pizza';
  const dishSubtitle =
    initialDish?.tagline ?? 'Customize your artisan pizza & send straight to the kitchen';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-[#E3D5BE] w-full max-w-lg overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-[#FAF6EC] border-b border-[#E3D5BE] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {initialDish?.image && (
              <img
                src={initialDish.image}
                alt={dishTitle}
                className="w-12 h-12 rounded-xl object-contain bg-white p-1 border border-[#E3D5BE] shrink-0"
              />
            )}
            <div className="min-w-0">
              <h3 className="font-serif text-[19px] font-bold text-[#2B1B12] truncate">
                Quick Order · {dishTitle}
              </h3>
              <p className="text-[12px] text-[#6B584C] line-clamp-1">{dishSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick order"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#6B584C] hover:bg-[#E3D5BE]/50 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {confirmed ? (
          <div className="p-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-[#EAF5EE] text-[#256044] mx-auto flex items-center justify-center">
              <Check className="w-7 h-7" />
            </div>
            <h4 className="font-serif text-[22px] font-bold text-[#2B1B12]">Ready for the Kitchen!</h4>
            <p className="text-[14px] text-[#6B584C]">
              {qty}× {dishTitle}
              {!isCustomDish ? ` · ${size.label} · ${crust.label}` : ''} · Total <b>₹{total}</b> (incl. 5% GST)
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmed(false);
                  onClose();
                }}
                className="flex-1 h-11 rounded-xl border border-[#E3D5BE] font-semibold text-[14px]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmed(false);
                  onClose();
                  onProceedToPos();
                }}
                className="flex-1 h-11 rounded-xl bg-[#6E1414] text-white font-semibold text-[14px]"
              >
                Open in POS Register
              </button>
            </div>
          </div>
        ) : (
          <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
            {isCustomDish ? (
              <>
                {/* Quantity Selector for Non-Pizza Showcase Dishes */}
                <div className="flex items-center justify-between p-4 rounded-xl bg-[#FAF6EC] border border-[#E3D5BE]">
                  <div>
                    <div className="text-[14px] font-bold text-[#2B1B12]">{dishTitle}</div>
                    <div className="text-[13px] text-[#6B584C]">Base price ₹{initialDish?.price}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      aria-label="Decrease quantity"
                      className="w-9 h-9 rounded-lg border border-[#E3D5BE] bg-white flex items-center justify-center text-[#2B1B12] hover:bg-[#FDF4E7]"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-8 text-center font-bold text-[15px] tabular-nums">{qty}</span>
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.min(20, q + 1))}
                      aria-label="Increase quantity"
                      className="w-9 h-9 rounded-lg border border-[#E3D5BE] bg-white flex items-center justify-center text-[#2B1B12] hover:bg-[#FDF4E7]"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Dish Add-Ons */}
                <div className="space-y-2">
                  <label className="text-[12px] font-bold uppercase tracking-wider text-[#6B584C]">
                    Customize &amp; Add-Ons
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {DISH_ADDONS.map((a) => {
                      const active = selectedAddons.includes(a.id);
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => toggleAddon(a.id)}
                          className={`h-10 px-3.5 rounded-full border text-[13px] font-semibold transition-colors ${
                            active
                              ? 'bg-[#6E1414] border-[#6E1414] text-white'
                              : 'bg-white border-[#E3D5BE] text-[#2B1B12] hover:bg-[#FAF6EC]'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {a.label}
                          {a.price > 0 ? ` (₹${a.price})` : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <>
                {/* Size */}
                <div className="space-y-2">
                  <label className="text-[12px] font-bold uppercase tracking-wider text-[#6B584C]">
                    1. Pick Size
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {SIZES.map((s) => {
                      const displayPrice = initialDish
                        ? initialDish.price + (s.price - SIZES[0].price)
                        : s.price;
                      return (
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
                          <div className="text-[12px] opacity-80">₹{displayPrice}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Crust */}
                <div className="space-y-2">
                  <label className="text-[12px] font-bold uppercase tracking-wider text-[#6B584C]">
                    2. Choose Crust
                  </label>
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
                        <div className="text-[12px] opacity-80">
                          {c.delta > 0 ? `+₹${c.delta}` : 'Included'}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Toppings */}
                <div className="space-y-2">
                  <label className="text-[12px] font-bold uppercase tracking-wider text-[#6B584C]">
                    3. Extra Toppings
                  </label>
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
              </>
            )}

            {/* Summary & Submit */}
            <div className="pt-4 border-t border-[#E3D5BE] flex items-center justify-between gap-4">
              <div>
                <div className="text-[12px] text-[#6B584C]">Total (incl. 5% GST ₹{gst})</div>
                <div className="font-serif text-[24px] font-bold text-[#6E1414] tabular-nums">
                  ₹{total}
                </div>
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
