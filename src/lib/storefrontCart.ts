import { MENU_SHOWCASE_ITEMS } from '../components/landing/MenuScrollShowcase';

export const PENDING_CART_KEY = 'pending_cart_item';
export const STOREFRONT_CART_KEY = 'cafe_wheat_cart_v1';

export interface StorefrontCatalogItem {
  slug: string;
  name: string;
  category: string;
  price: number;
  desc: string;
  image?: string;
  isVeg: boolean;
}

export interface StorefrontCartEntry {
  slug: string;
  name: string;
  price: number;
  image?: string;
  qty: number;
}

export const CAFE_WHEAT_CATALOG: StorefrontCatalogItem[] = [
  ...MENU_SHOWCASE_ITEMS.map((s) => ({
    slug: s.id,
    name: s.title,
    category: s.category,
    price: s.price,
    desc: s.tagline,
    image: s.image,
    isVeg: !/pepperoni|burger|chicken/i.test(s.title),
  })),
  {
    slug: 'wood-fired-margherita',
    name: 'Wood-Fired Margherita',
    category: 'Wood-Fired Pizza',
    price: 360,
    desc: 'San Marzano tomato, fior di latte, fresh sweet basil',
    image: '/images/full-pizza.png',
    isVeg: true,
  },
  {
    slug: 'truffle-burrata-pie',
    name: 'Truffle Burrata Pie',
    category: 'Wood-Fired Pizza',
    price: 490,
    desc: 'Creamy burrata, black truffle oil, cracked black pepper',
    image: '/images/full-pizza.png',
    isVeg: true,
  },
  {
    slug: 'smoky-peri-peri-paneer',
    name: 'Smoky Peri-Peri Paneer',
    category: 'Wood-Fired Pizza',
    price: 420,
    desc: 'Charred cottage cheese, pickled jalapeños, red onion',
    image: '/images/full-pizza.png',
    isVeg: true,
  },
  {
    slug: 'artisan-cappuccino',
    name: 'Artisan Cappuccino',
    category: 'Beverages',
    price: 180,
    desc: 'Double-shot estate espresso with velvety microfoam',
    isVeg: true,
  },
  {
    slug: 'herb-garlic-focaccia',
    name: 'Herb Garlic Focaccia',
    category: 'Crispy Sides',
    price: 240,
    desc: 'Flaky sea salt, rosemary, extra virgin olive oil dip',
    isVeg: true,
  },
  {
    slug: 'classic-tiramisu',
    name: 'Classic Tiramisu',
    category: 'Desserts',
    price: 260,
    desc: 'Espresso-soaked savoiardi, whipped mascarpone',
    isVeg: true,
  },
];

export function slugifyItemName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getStorefrontCart(): StorefrontCartEntry[] {
  try {
    const raw = localStorage.getItem(STOREFRONT_CART_KEY);
    return raw ? (JSON.parse(raw) as StorefrontCartEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveStorefrontCart(cart: StorefrontCartEntry[]): void {
  localStorage.setItem(STOREFRONT_CART_KEY, JSON.stringify(cart));
}

export function addSlugToStorefrontCart(
  slug: string,
  extraCatalog: StorefrontCatalogItem[] = []
): StorefrontCartEntry[] {
  const all = [...CAFE_WHEAT_CATALOG, ...extraCatalog];
  const item =
    all.find((i) => i.slug === slug) ??
    all.find((i) => slugifyItemName(i.name) === slug) ??
    CAFE_WHEAT_CATALOG[0];

  const current = getStorefrontCart();
  const idx = current.findIndex((c) => c.slug === item.slug);
  const next =
    idx >= 0
      ? current.map((c, i) => (i === idx ? { ...c, qty: c.qty + 1 } : c))
      : [...current, { slug: item.slug, name: item.name, price: item.price, image: item.image, qty: 1 }];
  saveStorefrontCart(next);
  return next;
}

export function setPendingCartItem(slug: string): void {
  localStorage.setItem(PENDING_CART_KEY, slug);
}

export function consumePendingCartItem(queryAdd?: string | null): string | null {
  const pending = (queryAdd && queryAdd.trim()) || localStorage.getItem(PENDING_CART_KEY);
  localStorage.removeItem(PENDING_CART_KEY);
  return pending || null;
}
