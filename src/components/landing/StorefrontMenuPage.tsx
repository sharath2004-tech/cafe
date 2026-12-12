import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Banknote, Check, LocateFixed, LogOut, MapPin, Minus, Phone, Plus, QrCode, Search, ShoppingBag, Smartphone, Trash2, X } from 'lucide-react';
import QRCode from 'qrcode';
import { API_BASE, type BackendSession } from '../../lib/backend';
import { getSavedCustomerLocation, requestCustomerLocation, saveCustomerLocation } from '../../lib/location';
import { CafeLoader3D } from '../CafeLoader3D';
import type { MenuItem } from '../../types';
import {
  addSlugToStorefrontCart,
  CAFE_WHEAT_CATALOG,
  consumePendingCartItem,
  getStorefrontCart,
  saveStorefrontCart,
  slugifyItemName,
  StorefrontCartEntry,
  StorefrontCatalogItem,
} from '../../lib/storefrontCart';

interface StorefrontMenuPageProps {
  cafeSlug?: string;
  menuItems: MenuItem[];
  session: BackendSession | null;
  initialAddSlug?: string | null;
  openCartInitially?: boolean;
  onLogout: () => void;
}

interface RemoteDeliveryConfig {
  lat: number | null;
  lng: number | null;
  radius_km: number;
  require_location: boolean;
  delivery_charge?: number;
  extra_charge?: number;
  extra_charge_label?: string;
  free_delivery_above?: number;
  allow_cod?: boolean;
}

interface RemotePublicOutlet {
  name: string;
  address?: string | null;
  phone?: string | null;
  upi_id?: string | null;
  delivery?: RemoteDeliveryConfig;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(Math.max(0, Math.min(1, a))));
}

export function StorefrontMenuPage({
  cafeSlug = 'cafe-wheat',
  menuItems,
  session,
  initialAddSlug,
  openCartInitially = false,
  onLogout,
}: StorefrontMenuPageProps) {
  const activeSlug = (cafeSlug || 'cafe-wheat').trim().toLowerCase();
  const isDefaultCafe = activeSlug === 'cafe-wheat';
  const [remoteOutlet, setRemoteOutlet] = useState<RemotePublicOutlet | null>(null);
  const [remoteItems, setRemoteItems] = useState<Array<StorefrontCatalogItem & { backendId?: string }>>([]);
  const [cafeNotFound, setCafeNotFound] = useState(false);
  const [loadingMenu, setLoadingMenu] = useState(!isDefaultCafe);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [cart, setCart] = useState<StorefrontCartEntry[]>(() => getStorefrontCart());
  const [cartOpen, setCartOpen] = useState(openCartInitially);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [orderPlacedMethod, setOrderPlacedMethod] = useState<'UPI' | 'COD'>('UPI');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');

  // Mandatory delivery location & geofence check (pre-populated from login prompt!)
  const [customerCoords, setCustomerCoords] = useState<{ lat: number; lng: number } | null>(() => {
    const saved = getSavedCustomerLocation();
    return saved ? { lat: saved.lat, lng: saved.lng } : null;
  });
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'COD'>('UPI');
  const [upiRef, setUpiRef] = useState('');
  const [upiQrDataUrl, setUpiQrDataUrl] = useState<string | null>(null);

  // Auto-request GPS once on storefront load if customer is logged in and location not saved yet
  useEffect(() => {
    if (session?.role === 'CUSTOMER' && !customerCoords) {
      requestCustomerLocation().then((loc) => {
        if (loc) setCustomerCoords({ lat: loc.lat, lng: loc.lng });
      });
    }
  }, [session?.role]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch live multi-tenant menu from backend for this cafe slug
  useEffect(() => {
    let cancelled = false;
    setCafeNotFound(false);
    setLoadingMenu(!isDefaultCafe);
    fetch(`${API_BASE}/public/${encodeURIComponent(activeSlug)}/menu`)
      .then(async (res) => {
        if (!res.ok) {
          if (res.status === 404 && !isDefaultCafe && !cancelled) {
            setCafeNotFound(true);
            setRemoteOutlet(null);
            setRemoteItems([]);
          }
          return;
        }
        const data = await res.json().catch(() => null);
        if (!data || cancelled) return;
        if (data.outlet) {
          setRemoteOutlet(data.outlet);
        }
        const catById = new Map<string, string>(
          (data.categories || []).map((c: { id: string; name: string }) => [c.id, c.name])
        );
        const mapped = (data.items || []).map((i: any) => ({
          backendId: i.id,
          slug: slugifyItemName(i.name),
          name: i.name,
          category: catById.get(i.category_id) || 'Specials',
          price: Math.round(Number(i.price) || 0),
          desc: 'Freshly prepared to order',
          image: i.image_url || undefined,
          isVeg: i.is_veg !== false,
        }));
        setRemoteItems(mapped);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoadingMenu(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeSlug, isDefaultCafe]);

  // Merge live backend menu (and Cafe Wheat signature catalog for default cafe)
  const catalog = useMemo<StorefrontCatalogItem[]>(() => {
    if (!isDefaultCafe) {
      return remoteItems;
    }
    const live: StorefrontCatalogItem[] = (remoteItems.length > 0
      ? remoteItems
      : menuItems
          .filter((m) => !m.archived && m.available)
          .map((m) => ({
            slug: slugifyItemName(m.name),
            name: m.name,
            category: m.category || 'Specials',
            price: Math.round(m.priceCents / 100),
            desc: m.description || 'Freshly prepared to order',
            image: m.image,
            isVeg: !/chicken|pepperoni|mutton|fish|egg|salmon|prawn/i.test(m.name),
          })));
    const seen = new Set(CAFE_WHEAT_CATALOG.map((i) => i.slug));
    return [...CAFE_WHEAT_CATALOG, ...live.filter((l) => !seen.has(l.slug))];
  }, [isDefaultCafe, remoteItems, menuItems]);

  const cafeDisplayName = remoteOutlet?.name || (isDefaultCafe ? 'Cafe Wheat' : activeSlug.replace(/-/g, ' '));

  // Auto-consume any pending_cart_item or ?add=<slug> after login/signup
  useEffect(() => {
    const pending = consumePendingCartItem(initialAddSlug);
    if (pending) {
      const updated = addSlugToStorefrontCart(pending, catalog);
      setCart(updated);
      setCartOpen(true);
    }
  }, [initialAddSlug, catalog]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(catalog.map((i) => i.category)))],
    [catalog]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return item.name.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q);
    });
  }, [catalog, search, selectedCategory]);

  const updateQty = (item: StorefrontCatalogItem, delta: number) => {
    setOrderPlaced(false);
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.slug === item.slug);
      let next: StorefrontCartEntry[];
      if (idx === -1 && delta > 0) {
        next = [...prev, { slug: item.slug, name: item.name, price: item.price, image: item.image, qty: 1 }];
      } else if (idx >= 0) {
        const newQty = prev[idx].qty + delta;
        next =
          newQty <= 0
            ? prev.filter((_, i) => i !== idx)
            : prev.map((c, i) => (i === idx ? { ...c, qty: newQty } : c));
      } else {
        next = prev;
      }
      saveStorefrontCart(next);
      return next;
    });
  };

  const clearCart = () => {
    saveStorefrontCart([]);
    setCart([]);
  };

  const totalItems = cart.reduce((s, c) => s + c.qty, 0);
  const subtotal = cart.reduce((s, c) => s + c.price * c.qty, 0);
  const gst = Math.round(subtotal * 0.05);

  const deliveryCfg = remoteOutlet?.delivery || {
    lat: null,
    lng: null,
    radius_km: 10,
    require_location: true,
    delivery_charge: 0,
    extra_charge: 0,
    extra_charge_label: 'Packaging & Handling',
    free_delivery_above: 0,
    allow_cod: true,
  };
  const ownerUpiId = (remoteOutlet?.upi_id || '').trim();
  const rawDeliveryCharge = Math.max(0, Number(deliveryCfg.delivery_charge) || 0);
  const freeAbove = Math.max(0, Number(deliveryCfg.free_delivery_above) || 0);
  const deliveryFee = freeAbove > 0 && subtotal >= freeAbove ? 0 : rawDeliveryCharge;
  const extraFee = Math.max(0, Number(deliveryCfg.extra_charge) || 0);
  const extraFeeLabel = deliveryCfg.extra_charge_label || 'Packaging & Handling';
  const allowCod = deliveryCfg.allow_cod !== false;
  const grandTotal = subtotal + gst + deliveryFee + extraFee;

  const upiPayUri = ownerUpiId
    ? `upi://pay?pa=${encodeURIComponent(ownerUpiId)}&pn=${encodeURIComponent(cafeDisplayName)}&am=${grandTotal}&cu=INR&tn=${encodeURIComponent(`${cafeDisplayName} Order`)}`
    : '';

  // Generate UPI QR code dynamically whenever grandTotal or ownerUpiId changes
  useEffect(() => {
    if (!upiPayUri || paymentMethod !== 'UPI' || !cartOpen || grandTotal <= 0) {
      setUpiQrDataUrl(null);
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(upiPayUri, { width: 170, margin: 1 })
      .then((url) => {
        if (!cancelled) setUpiQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setUpiQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [upiPayUri, paymentMethod, cartOpen, grandTotal]);

  const distanceKm = useMemo(() => {
    if (
      !customerCoords ||
      deliveryCfg.lat === null ||
      deliveryCfg.lng === null
    ) {
      return null;
    }
    return haversineKm(deliveryCfg.lat, deliveryCfg.lng, customerCoords.lat, customerCoords.lng);
  }, [customerCoords, deliveryCfg.lat, deliveryCfg.lng]);

  const isOutOfRange = distanceKm !== null && distanceKm > deliveryCfg.radius_km;
  const locationMissing = deliveryCfg.require_location && !customerCoords;
  const phoneDigits = customerPhone.replace(/[^\d+]/g, '');
  const phoneValid = /^\+?\d{10,13}$/.test(phoneDigits);
  const canPlaceOrder = !locationMissing && !isOutOfRange && phoneValid && !submittingOrder;

  const handleDetectCustomerLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('Location is not supported on this device/browser.');
      return;
    }
    setLocating(true);
    setLocationError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const saved = saveCustomerLocation(pos.coords.latitude, pos.coords.longitude);
        setCustomerCoords({ lat: saved.lat, lng: saved.lng });
        setLocating(false);
      },
      () => {
        setLocating(false);
        setLocationError('Location permission denied. Please allow location access to verify delivery range.');
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const handlePlaceOrder = async () => {
    if (!canPlaceOrder) return;
    setCheckoutError('');
    setSubmittingOrder(true);
    try {
      // Map cart items to backend menu_item_id when available
      const bySlug = new Map(remoteItems.map((i) => [i.slug, i.backendId]));
      const backendLines = cart
        .map((c) => {
          const id = bySlug.get(c.slug);
          return id ? { menu_item_id: id, qty: c.qty, variant: '', addons: [] } : null;
        })
        .filter(Boolean);

      if (backendLines.length > 0) {
        const res = await fetch(`${API_BASE}/public/${encodeURIComponent(activeSlug)}/orders`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customer_name: session?.name || 'Guest Customer',
            customer_phone: phoneDigits,
            source: 'WEB',
            lines: backendLines,
            pay_online: false,
            payment_method: paymentMethod,
            upi_ref: upiRef.trim(),
            customer_lat: customerCoords?.lat ?? null,
            customer_lng: customerCoords?.lng ?? null,
            delivery_address: deliveryAddress.trim(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setCheckoutError(typeof data?.detail === 'string' ? data.detail : 'Unable to place order right now.');
          return;
        }
      }
      setOrderPlacedMethod(paymentMethod);
      clearCart();
      setOrderPlaced(true);
    } catch {
      setCheckoutError('Unable to reach the cafe server. Please check your internet and try again.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF6EC] text-[#2B1B12] pb-28">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-[#FAF6EC]/90 backdrop-blur-md border-b border-[#E3D5BE]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <a
              href="#/"
              className="w-9 h-9 rounded-lg border border-[#E3D5BE] bg-white flex items-center justify-center text-[#6B584C] hover:text-[#6E1414]"
              aria-label="Back to home"
            >
              <ArrowLeft className="w-4 h-4" />
            </a>
            <div>
              <h1 className="font-serif font-bold text-[18px] text-[#6E1414] leading-tight capitalize">
                {cafeDisplayName} · Full Menu
              </h1>
              <p className="text-[12px] text-[#6B584C]">
                {session
                  ? `Signed in as ${session.name}`
                  : remoteOutlet?.address || 'Fresh wood-fired & wok dishes'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="h-10 px-4 rounded-full bg-[#6E1414] hover:bg-[#550E0E] text-white text-[13px] font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Cart ({totalItems})</span>
              {subtotal > 0 && <span className="hidden sm:inline">· ₹{grandTotal}</span>}
            </button>
            {session ? (
              <button
                type="button"
                onClick={onLogout}
                className="h-10 px-3 rounded-lg border border-[#E3D5BE] bg-white text-[13px] font-medium text-[#6B584C] hover:text-[#2B1B12] inline-flex items-center gap-1.5"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            ) : (
              <a
                href={`#/login?redirect=${encodeURIComponent(isDefaultCafe ? '/menu' : `/c/${activeSlug}`)}&cafe=${encodeURIComponent(activeSlug)}`}
                className="h-10 px-4 rounded-lg border border-[#E3D5BE] bg-white text-[13px] font-semibold text-[#6E1414] inline-flex items-center"
              >
                Sign In
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Search + Category Pills */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#6B584C] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search pizza, burger, fries, noodles..."
              className="w-full h-11 pl-10 pr-4 rounded-xl bg-white border border-[#E3D5BE] text-[14px] focus:outline-none focus:border-[#6E1414]"
            />
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`h-9 px-4 rounded-full text-[13px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#6E1414] text-white'
                    : 'bg-white border border-[#E3D5BE] text-[#6B584C] hover:text-[#2B1B12]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Menu Grid */}
        {cafeNotFound ? (
          <div className="bg-white rounded-2xl border border-[#E3D5BE] p-10 text-center space-y-3">
            <h2 className="font-serif text-2xl font-bold text-[#2B1B12]">Cafe not found</h2>
            <p className="text-[14px] text-[#6B584C]">
              We couldn&apos;t find an active menu for <code>/{activeSlug}</code>.
            </p>
            <a
              href="#/menu"
              className="inline-flex h-10 px-5 rounded-xl bg-[#6E1414] text-white text-[13px] font-bold items-center"
            >
              Browse Cafe Wheat Menu
            </a>
          </div>
        ) : loadingMenu ? (
          <div className="bg-white rounded-2xl border border-[#E3D5BE]">
            <CafeLoader3D label={`Loading ${cafeDisplayName}'s menu…`} sublabel="Fresh from the kitchen" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E3D5BE] p-10 text-center text-[14px] text-[#6B584C]">
            No menu items published for {cafeDisplayName} yet.
          </div>
        ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((item) => {
            const inCart = cart.find((c) => c.slug === item.slug);
            return (
              <div
                key={item.slug}
                className="bg-white rounded-2xl border border-[#E3D5BE] p-4 flex flex-col justify-between gap-4 shadow-sm hover:border-[#6E1414]/60 transition-colors"
              >
                <div className="flex gap-4">
                  {item.image && (
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-20 h-20 rounded-xl object-contain bg-[#FAF6EC] p-1.5 border border-[#E3D5BE]/70 shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`w-3 h-3 rounded-sm border flex items-center justify-center ${
                          item.isVeg ? 'border-emerald-600' : 'border-red-600'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            item.isVeg ? 'bg-emerald-600' : 'bg-red-600'
                          }`}
                        />
                      </span>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#B88635]">
                        {item.category}
                      </span>
                    </div>
                    <h3 className="font-serif text-[17px] font-bold text-[#2B1B12] leading-snug">
                      {item.name}
                    </h3>
                    <p className="text-[12px] text-[#6B584C] line-clamp-2">{item.desc}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#F2E9D8]">
                  <span className="font-serif text-[20px] font-bold text-[#6E1414] tabular-nums">
                    ₹{item.price}
                  </span>

                  {inCart ? (
                    <div className="inline-flex items-center gap-2 bg-[#FDF4E7] border border-[#6E1414] rounded-full px-2 h-9">
                      <button
                        type="button"
                        onClick={() => updateQty(item, -1)}
                        aria-label={`Remove one ${item.name}`}
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[#6E1414] hover:bg-[#6E1414]/10"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-5 text-center font-bold text-[14px] text-[#6E1414] tabular-nums">
                        {inCart.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(item, 1)}
                        aria-label={`Add one ${item.name}`}
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[#6E1414] hover:bg-[#6E1414]/10"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => updateQty(item, 1)}
                      className="h-9 px-4 rounded-full bg-[#6E1414] hover:bg-[#550E0E] text-white text-[13px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        )}
      </main>

      {/* Bottom Sticky Cart Bar */}
      {totalItems > 0 && !cartOpen && (
        <div className="fixed bottom-4 left-4 right-4 z-30 max-w-2xl mx-auto">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="w-full h-14 px-5 rounded-2xl bg-[#231815] text-white shadow-xl flex items-center justify-between cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-[#6E1414] font-bold text-[13px] flex items-center justify-center">
                {totalItems}
              </span>
              <div className="text-left">
                <div className="text-[13px] font-bold">
                  {totalItems} {totalItems === 1 ? 'item' : 'items'} in cart
                </div>
                <div className="text-[11px] text-white/70">Incl. 5% GST · Tap to review</div>
              </div>
            </div>
            <div className="font-serif text-[19px] font-bold tabular-nums">₹{grandTotal} →</div>
          </button>
        </div>
      )}

      {/* Slide-Over Cart Drawer */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex justify-end"
          onClick={() => setCartOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#FAF6EC] border-b border-[#E3D5BE] flex items-center justify-between">
              <div>
                <h2 className="font-serif text-[20px] font-bold text-[#2B1B12]">Your Order Cart</h2>
                <p className="text-[12px] text-[#6B584C]">Cafe Wheat · Prices in INR (₹)</p>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close cart"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[#6B584C] hover:bg-[#E3D5BE]/50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {orderPlaced ? (
                <div className="py-12 text-center space-y-3">
                  <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center">
                    <Check className="w-7 h-7" />
                  </div>
                  <h3 className="font-serif text-[22px] font-bold text-[#2B1B12]">
                    {orderPlacedMethod === 'COD' ? 'Order Sent · Awaiting Call Confirmation' : 'Order Sent to Cafe!'}
                  </h3>
                  <p className="text-[14px] text-[#6B584C]">
                    {orderPlacedMethod === 'COD'
                      ? `Our cashier at ${cafeDisplayName} will call you shortly to confirm your Cash on Delivery order before starting preparation.`
                      : `Your ${cafeDisplayName} UPI order has been sent directly to the counter & kitchen.`}
                  </p>
                  <button
                    type="button"
                    onClick={() => { setOrderPlaced(false); setCartOpen(false); }}
                    className="h-11 px-6 rounded-xl bg-[#6E1414] text-white font-semibold text-[14px]"
                  >
                    Continue Browsing
                  </button>
                </div>
              ) : cart.length === 0 ? (
                <div className="py-16 text-center text-[#6B584C] space-y-2">
                  <ShoppingBag className="w-10 h-10 mx-auto opacity-30" />
                  <p className="text-[15px] font-semibold">Your cart is empty</p>
                  <p className="text-[13px]">Tap “+ Add” on any dish to start your order.</p>
                </div>
              ) : (
                cart.map((c) => (
                  <div
                    key={c.slug}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#FAF6EC] border border-[#E3D5BE]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {c.image && (
                        <img
                          src={c.image}
                          alt={c.name}
                          className="w-12 h-12 rounded-lg object-contain bg-white p-1 border border-[#E3D5BE] shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-[14px] text-[#2B1B12] truncate">{c.name}</div>
                        <div className="text-[13px] font-bold text-[#6E1414]">₹{c.price * c.qty}</div>
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateQty({ ...c, category: '', desc: '', isVeg: true }, -1)}
                        className="w-7 h-7 rounded-lg border border-[#E3D5BE] bg-white flex items-center justify-center"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-6 text-center font-bold text-[13px] tabular-nums">{c.qty}</span>
                      <button
                        type="button"
                        onClick={() => updateQty({ ...c, category: '', desc: '', isVeg: true }, 1)}
                        className="w-7 h-7 rounded-lg border border-[#E3D5BE] bg-white flex items-center justify-center"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {cart.length > 0 && !orderPlaced && (
              <div className="p-4 sm:p-5 border-t border-[#E3D5BE] bg-[#FAF6EC] space-y-3 max-h-[62vh] overflow-y-auto">
                {/* Mandatory Delivery Location & Radius Check */}
                <div className="p-3 rounded-xl bg-white border border-[#E3D5BE] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-bold uppercase tracking-wider text-[#2B1B12] inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#6E1414]" />
                      Delivery Location {deliveryCfg.require_location ? '(Required)' : ''}
                    </span>
                    <button
                      type="button"
                      onClick={handleDetectCustomerLocation}
                      disabled={locating}
                      className="h-8 px-2.5 rounded-lg bg-[#FDF4E7] border border-[#E3D5BE] text-[12px] font-bold text-[#6E1414] hover:bg-[#F5E6CC] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <LocateFixed className="w-3.5 h-3.5" />
                      <span>{locating ? 'Locating…' : customerCoords ? 'Update GPS' : 'Detect Location'}</span>
                    </button>
                  </div>

                  {locationError && (
                    <div className="text-[12px] text-[#AD3030] font-medium">{locationError}</div>
                  )}

                  {customerCoords ? (
                    isOutOfRange ? (
                      <div className="p-2 rounded-lg bg-[#FDECEC] border border-[#AD3030]/30 text-[12px] text-[#AD3030] font-semibold">
                        Outside delivery range — you are {distanceKm?.toFixed(1)} km away. {cafeDisplayName} delivers within {deliveryCfg.radius_km} km only.
                      </div>
                    ) : (
                      <div className="p-2 rounded-lg bg-[#EAF5EE] border border-[#256044]/25 text-[12px] text-[#256044] font-semibold">
                        {distanceKm !== null
                          ? `Within delivery zone (${distanceKm.toFixed(1)} km away · max ${deliveryCfg.radius_km} km)`
                          : `Location verified (${customerCoords.lat.toFixed(4)}, ${customerCoords.lng.toFixed(4)})`}
                      </div>
                    )
                  ) : (
                    <div className="text-[12px] text-[#6B584C]">
                      Tap <b>Detect Location</b> to confirm you are within {deliveryCfg.radius_km} km of {cafeDisplayName}.
                    </div>
                  )}

                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => { setCustomerPhone(e.target.value); setCheckoutError(''); }}
                    placeholder="Mobile number (required for delivery / COD call)"
                    className="w-full h-9 px-3 rounded-lg border border-[#E3D5BE] text-[13px] focus:outline-none focus:border-[#6E1414]"
                  />
                  <input
                    type="text"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Flat / Street / Landmark"
                    className="w-full h-9 px-3 rounded-lg border border-[#E3D5BE] text-[13px] focus:outline-none focus:border-[#6E1414]"
                  />
                </div>

                {/* Payment Method: Direct UPI vs Cash on Delivery */}
                <div className="p-3 rounded-xl bg-white border border-[#E3D5BE] space-y-2.5">
                  <div className="text-[12px] font-bold uppercase tracking-wider text-[#2B1B12]">
                    Payment Method
                  </div>
                  <div className={`grid gap-2 ${allowCod ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('UPI')}
                      className={`h-10 px-3 rounded-lg border text-[12px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        paymentMethod === 'UPI'
                          ? 'bg-[#6E1414] text-white border-[#6E1414]'
                          : 'bg-[#FAF6EC] text-[#2B1B12] border-[#E3D5BE]'
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      UPI Direct
                    </button>
                    {allowCod && (
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('COD')}
                        className={`h-10 px-3 rounded-lg border text-[12px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                          paymentMethod === 'COD'
                            ? 'bg-[#6E1414] text-white border-[#6E1414]'
                            : 'bg-[#FAF6EC] text-[#2B1B12] border-[#E3D5BE]'
                        }`}
                      >
                        <Banknote className="w-3.5 h-3.5" />
                        Cash on Delivery
                      </button>
                    )}
                  </div>

                  {paymentMethod === 'UPI' ? (
                    ownerUpiId ? (
                      <div className="p-2.5 rounded-lg bg-[#FAF6EC] border border-[#E3D5BE] space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[12px]">
                          <span className="text-[#6B584C]">Pay directly to UPI ID:</span>
                          <b className="font-mono text-[#6E1414] select-all">{ownerUpiId}</b>
                        </div>
                        <div className="flex items-center gap-3">
                          {upiQrDataUrl && (
                            <img
                              src={upiQrDataUrl}
                              alt="UPI QR Code"
                              className="w-24 h-24 rounded-lg border border-[#E3D5BE] bg-white p-1 shrink-0"
                            />
                          )}
                          <div className="flex-1 space-y-1.5">
                            <a
                              href={upiPayUri}
                              className="w-full h-9 px-3 rounded-lg bg-[#256044] hover:bg-[#1C4B35] text-white text-[12px] font-bold inline-flex items-center justify-center gap-1.5"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              Pay ₹{grandTotal} in UPI App
                            </a>
                            <input
                              type="text"
                              value={upiRef}
                              onChange={(e) => setUpiRef(e.target.value)}
                              placeholder="UPI Ref / UTR (optional)"
                              className="w-full h-8 px-2.5 rounded border border-[#E3D5BE] bg-white text-[12px]"
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-[12px] text-[#825400] bg-[#FFF2D1] p-2 rounded-lg">
                        Cafe UPI ID not set yet — owner can add it in Owner Dashboard settings.
                      </div>
                    )
                  ) : (
                    <div className="p-2.5 rounded-lg bg-[#FFF2D1] border border-[#825400]/25 text-[12px] text-[#825400] flex items-start gap-2">
                      <Phone className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        <b>Cash on Delivery:</b> Cashier will call <b>{customerPhone || 'your number'}</b> to confirm your order before kitchen preparation starts.
                      </span>
                    </div>
                  )}
                </div>

                {/* Detailed Order Pre-Check Summary */}
                <div className="space-y-1 text-[13px] bg-white p-3 rounded-xl border border-[#E3D5BE]">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B584C] pb-1">
                    Order Pre-Check Summary
                  </div>
                  <div className="flex justify-between text-[#6B584C]">
                    <span>Items Subtotal ({totalItems})</span>
                    <span className="tabular-nums">₹{subtotal}</span>
                  </div>
                  <div className="flex justify-between text-[#6B584C]">
                    <span>GST (5%)</span>
                    <span className="tabular-nums">₹{gst}</span>
                  </div>
                  {(rawDeliveryCharge > 0 || freeAbove > 0) && (
                    <div className="flex justify-between text-[#6B584C]">
                      <span>Delivery Charge</span>
                      <span className="tabular-nums font-semibold">
                        {deliveryFee === 0 ? <span className="text-[#256044]">FREE</span> : `₹${deliveryFee}`}
                      </span>
                    </div>
                  )}
                  {extraFee > 0 && (
                    <div className="flex justify-between text-[#6B584C]">
                      <span>{extraFeeLabel}</span>
                      <span className="tabular-nums">₹{extraFee}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[16px] font-bold text-[#2B1B12] pt-1.5 border-t border-[#E3D5BE]">
                    <span>Grand Total ({paymentMethod})</span>
                    <span className="font-serif text-[#6E1414] tabular-nums">₹{grandTotal}</span>
                  </div>
                </div>

                {checkoutError && (
                  <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-[12px] text-red-700 font-medium">
                    {checkoutError}
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={clearCart}
                    aria-label="Clear cart"
                    className="h-12 w-12 rounded-xl border border-[#E3D5BE] bg-white flex items-center justify-center text-[#6B584C] hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={!canPlaceOrder}
                    onClick={handlePlaceOrder}
                    className="flex-1 h-12 rounded-xl bg-[#6E1414] hover:bg-[#550E0E] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-[15px] cursor-pointer"
                  >
                    {submittingOrder
                      ? 'Sending Order…'
                      : locationMissing
                      ? 'Detect Location to Order'
                      : isOutOfRange
                      ? `Out of ${deliveryCfg.radius_km} km Range`
                      : !phoneValid
                      ? 'Enter 10-Digit Mobile Number'
                      : `Confirm ${paymentMethod} Order · ₹${grandTotal}`}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
