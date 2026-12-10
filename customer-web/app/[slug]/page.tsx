"use client";
/** Mobile ordering page: /{cafe-slug}?table=4. Prices shown here are for display only;
 *  the server recomputes every price/tax from its own menu data. */
import { use, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
type Opt = { name: string; price: number };
type Item = { id: string; category_id: string; name: string; is_veg: boolean; price: number; variants: Opt[]; addons: Opt[] };
type Line = { item: Item; qty: number; variant: string; addons: string[] };

declare global { interface Window { Razorpay: any } }

const lineKey = (l: Line) => [l.item.id, l.variant, l.addons.join()].join("|");
const unit = (l: Line) => (l.item.variants.find((v) => v.name === l.variant)?.price ?? l.item.price) +
  l.item.addons.filter((a) => l.addons.includes(a.name)).reduce((s, a) => s + a.price, 0);

export default function CafePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const table = useSearchParams().get("table");
  const [menu, setMenu] = useState<any>(null);
  const [err, setErr] = useState("");
  const [cart, setCart] = useState<Line[]>([]);
  const [sel, setSel] = useState<Item | null>(null);
  const [checkout, setCheckout] = useState(false);
  const [name, setName] = useState(""), [phone, setPhone] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`${API}/public/${slug}/menu`).then((r) => (r.ok ? r.json() : Promise.reject())).then(setMenu).catch(() => setErr("This cafe is not available right now."));
    const s = document.createElement("script"); s.src = "https://checkout.razorpay.com/v1/checkout.js"; document.body.appendChild(s);
  }, [slug]);

  const total = useMemo(() => cart.reduce((s, l) => s + unit(l) * l.qty, 0), [cart]);
  const add = (item: Item, variant = "", addons: string[] = []) => {
    setCart((c) => {
      const nl: Line = { item, qty: 1, variant, addons };
      const ex = c.find((l) => lineKey(l) === lineKey(nl));
      return ex ? c.map((l) => (l === ex ? { ...l, qty: l.qty + 1 } : l)) : [...c, nl];
    });
    setSel(null);
  };
  const tap = (i: Item) => (i.variants.length || i.addons.length ? setSel(i) : add(i));

  const place = async () => {
    setBusy(true); setErr("");
    try {
      const r = await fetch(`${API}/public/${slug}/orders`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customer_name: name, customer_phone: phone, table_label: table, pay_online: true,
          lines: cart.map((l) => ({ menu_item_id: l.item.id, qty: l.qty, variant: l.variant, addons: l.addons })) }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(typeof d.detail === "string" ? d.detail : "Check your details and try again");
      if (d.razorpay_order_id && window.Razorpay) {
        new window.Razorpay({ key: d.razorpay_key, order_id: d.razorpay_order_id, amount: Math.round(d.total * 100), currency: "INR",
          name: menu.outlet.name, prefill: { name, contact: phone }, method: { upi: true, card: false, netbanking: false, wallet: false },
          handler: () => setDone(d.order_id), modal: { ondismiss: () => setBusy(false) } }).open();
      } else setDone(d.order_id); // pay at counter
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };

  if (err && !menu) return <p className="p-8 text-center text-[#6B584C]">{err}</p>;
  if (!menu) return <p className="p-8 text-center text-[#6B584C]">Loading menu…</p>;
  if (done) return (
    <div className="max-w-md mx-auto p-8 text-center space-y-3">
      <img src="/urban-crave-logo.jpg" alt="Urban Crave" className="w-20 h-20 rounded-full mx-auto border-2 border-[#B88635] shadow-md object-cover" />
      <h1 className="text-2xl font-bold text-[#6E1414]">Order Placed!</h1>
      <p className="text-[#6B584C]">{menu.outlet.name} will confirm it shortly{table ? ` (Table ${table})` : ""}. You&apos;ll get a WhatsApp confirmation.</p>
    </div>);

  return (
    <div className="max-w-md mx-auto pb-28 min-h-screen bg-[#FAF6EE]">
      <header className="p-4 bg-[#FDFBF7] sticky top-0 z-10 border-b border-[#E3D5BE] shadow-sm flex items-center gap-3">
        <img src="/urban-crave-logo.jpg" alt={menu.outlet.name} className="w-11 h-11 rounded-full border-2 border-[#B88635] object-cover shrink-0" />
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-[#2B1B12] truncate">{menu.outlet.name}</h1>
          <p className="text-xs text-[#B88635] font-semibold tracking-wide uppercase">
            {table ? `Table ${table} · ` : ""}The Kitchen · Continental · Italian · Chinese
          </p>
        </div>
      </header>
      {menu.categories.map((c: any) => (
        <section key={c.id} className="p-4">
          <h2 className="font-bold mb-2.5 text-sm uppercase tracking-wider text-[#6E1414] border-b border-[#E3D5BE] pb-1">{c.name}</h2>
          <div className="space-y-2.5">
            {menu.items.filter((i: Item) => i.category_id === c.id).map((i: Item) => (
              <div key={i.id} className="bg-white rounded-xl p-3.5 flex items-center gap-3 border border-[#E3D5BE] shadow-sm">
                <span className={`w-3 h-3 rounded-full shrink-0 ${i.is_veg ? "bg-[#256044]" : "bg-[#6E1414]"}`} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-[#2B1B12]">{i.name}</div>
                  <div className="text-sm text-[#6B584C]">₹{i.variants.length ? Math.min(...i.variants.map((v) => v.price)) : i.price}{i.variants.length ? " onwards" : ""}</div>
                </div>
                <button onClick={() => tap(i)} className="px-4 py-1.5 border border-[#6E1414] bg-[#FDF4E7] text-[#6E1414] hover:bg-[#6E1414] hover:text-white transition-colors rounded-lg font-bold text-sm">ADD</button>
              </div>))}
          </div>
        </section>))}

      {cart.length > 0 && !checkout && (
        <button onClick={() => setCheckout(true)} className="fixed bottom-4 inset-x-4 max-w-md mx-auto bg-[#6E1414] hover:bg-[#550E0E] text-white p-4 rounded-xl font-bold flex justify-between shadow-lg border border-[#B88635]/50">
          <span>{cart.reduce((s, l) => s + l.qty, 0)} items</span><span>View cart · ₹{total} + GST</span></button>)}

      {sel && <Sheet onClose={() => setSel(null)}><Picker item={sel} onAdd={add} /></Sheet>}
      {checkout && (
        <Sheet onClose={() => setCheckout(false)}>
          <h3 className="font-bold text-lg mb-2 text-[#2B1B12]">Your order</h3>
          {cart.map((l) => (
            <div key={lineKey(l)} className="flex items-center gap-2 py-1.5 border-b border-[#E3D5BE]/60">
              <div className="flex-1 text-sm text-[#2B1B12]">{l.item.name}{l.variant && ` (${l.variant})`}{l.addons.length > 0 && <div className="text-xs text-[#6B584C]">+ {l.addons.join(", ")}</div>}</div>
              <button onClick={() => setCart((c) => c.flatMap((x) => x === l ? (x.qty > 1 ? [{ ...x, qty: x.qty - 1 }] : []) : [x]))} className="w-7 h-7 bg-[#F2E9D8] text-[#2B1B12] rounded font-bold">−</button>
              <span className="w-5 text-center text-sm font-semibold">{l.qty}</span>
              <button onClick={() => setCart((c) => c.map((x) => (x === l ? { ...x, qty: x.qty + 1 } : x)))} className="w-7 h-7 bg-[#F2E9D8] text-[#2B1B12] rounded font-bold">+</button>
              <span className="w-14 text-right font-semibold">₹{unit(l) * l.qty}</span>
            </div>))}
          <p className="text-xs text-[#6B584C] mt-2">GST added at checkout. Subtotal ₹{total}</p>
          <input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} className="w-full border border-[#E3D5BE] rounded-lg p-3 mt-3 bg-[#FAF6EE]" />
          <input placeholder="WhatsApp number" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d+]/g, ""))} className="w-full border border-[#E3D5BE] rounded-lg p-3 mt-2 bg-[#FAF6EE]" />
          {err && <p className="text-[#AD3030] text-sm mt-1">{err}</p>}
          <button disabled={busy || !name || phone.length < 10 || !cart.length} onClick={place} className="w-full mt-3 py-4 bg-[#6E1414] hover:bg-[#550E0E] text-white rounded-xl font-bold disabled:opacity-40">Pay with UPI</button>
        </Sheet>)}
    </div>
  );
}

function Sheet({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return <div className="fixed inset-0 bg-black/50 z-20 flex items-end" onClick={onClose}>
    <div className="bg-[#FDFBF7] w-full max-w-md mx-auto rounded-t-2xl p-4 max-h-[85vh] overflow-y-auto border-t-2 border-[#B88635]" onClick={(e) => e.stopPropagation()}>{children}</div></div>;
}

function Picker({ item, onAdd }: { item: Item; onAdd: (i: Item, v: string, a: string[]) => void }) {
  const [v, setV] = useState(item.variants[0]?.name ?? "");
  const [a, setA] = useState<string[]>([]);
  return <div className="space-y-3"><h3 className="font-bold text-lg text-[#2B1B12]">{item.name}</h3>
    {item.variants.map((o) => <label key={o.name} className="flex gap-2 items-center text-sm"><input type="radio" checked={v === o.name} onChange={() => setV(o.name)} className="accent-[#6E1414]" />{o.name} — ₹{o.price}</label>)}
    {item.addons.map((o) => <label key={o.name} className="flex gap-2 items-center text-sm"><input type="checkbox" checked={a.includes(o.name)} onChange={() => setA(a.includes(o.name) ? a.filter((x) => x !== o.name) : [...a, o.name])} className="accent-[#6E1414]" />+ {o.name} — ₹{o.price}</label>)}
    <button onClick={() => onAdd(item, v, a)} className="w-full py-3 bg-[#6E1414] hover:bg-[#550E0E] text-white rounded-xl font-bold">Add to cart</button></div>;
}
