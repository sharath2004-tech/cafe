import { MENU_SHOWCASE_ITEMS } from '../components/landing/MenuScrollShowcase';

export const PENDING_CART_KEY = 'pending_cart_item';
export const STOREFRONT_CART_KEY = 'urban_crave_cart_v1';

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
  // Veg Pizza
  { slug: 'the-italian-classic', name: 'The Italian Classic', category: 'Veg Pizza', price: 179, desc: 'A timeless Italian favourite featuring a delicate tomato base, creamy mozzarella baked to golden perfection.', isVeg: true },
  { slug: 'mediterranean-garden-pizza', name: 'Mediterranean Garden Pizza', category: 'Veg Pizza', price: 189, desc: 'A colourful medley of fresh garden vegetables layered over rich pizza sauce and melted mozzarella.', isVeg: true },
  { slug: 'royal-paneer-delight', name: 'Royal Paneer Delight', category: 'Veg Pizza', price: 219, desc: 'Soft, succulent paneer cubes combined with signature pizza sauce, premium cheese and aromatic seasonings.', isVeg: true },
  { slug: 'mexican-fiesta-pizza', name: 'Mexican Fiesta Pizza', category: 'Veg Pizza', price: 199, desc: 'A vibrant combination of fresh vegetables, zesty Mexican flavours, spicy seasonings and melted cheese.', isVeg: true },
  { slug: 'exotic-harvest-pizza', name: 'Exotic Harvest Pizza', category: 'Veg Pizza', price: 219, desc: 'An indulgent selection of exotic vegetables, rich sauces and premium cheese.', isVeg: true },
  { slug: 'forest-mushroom-delight', name: 'Forest Mushroom Delight', category: 'Veg Pizza', price: 219, desc: 'Tender mushrooms, sweet golden corn, creamy mozzarella and veggies.', isVeg: true },
  { slug: 'the-vegetarian-signature', name: 'The Vegetarian Signature', category: 'Veg Pizza', price: 249, desc: 'Our exclusive vegetarian creation, generously topped with assorted vegetables, signature sauces and premium cheese.', isVeg: true },
  // Chicken Pizza
  { slug: 'supreme-chicken-feast', name: 'Supreme Chicken Feast', category: 'Chicken Pizza', price: 239, desc: 'A generous combination of flavourful chicken toppings, rich pizza sauce and melted mozzarella.', isVeg: false },
  { slug: 'royal-tikka-pizza', name: 'Royal Tikka Pizza', category: 'Chicken Pizza', price: 249, desc: 'Tender chicken tikka infused with aromatic Indian spices, layered over creamy cheese and our signature pizza base.', isVeg: false },
  { slug: 'mexican-fiesta-chicken', name: 'Mexican Fiesta Chicken', category: 'Chicken Pizza', price: 279, desc: 'Juicy chicken, vibrant vegetables and bold Mexican-inspired seasonings.', isVeg: false },
  { slug: 'fiery-tandoori-delight', name: 'Fiery Tandoori Delight', category: 'Chicken Pizza', price: 269, desc: 'Smoky tandoori chicken, aromatic spices, rich sauces and melted cheese.', isVeg: false },
  { slug: 'smoky-barbecue-bliss', name: 'Smoky Barbecue Bliss', category: 'Chicken Pizza', price: 269, desc: 'Tender chicken coated in a rich barbecue sauce, delivering a smoky, sweet and savoury balance.', isVeg: false },
  { slug: 'the-ultimate-crave-signature', name: 'The Ultimate Crave Signature', category: 'Chicken Pizza', price: 299, desc: 'Our exclusive signature chicken pizza loaded with flavourful chicken, premium cheese and house seasonings.', isVeg: false },
  { slug: 'tandoori-bbq-fusion', name: 'Tandoori & BBQ Fusion', category: 'Chicken Pizza', price: 299, desc: 'Smoky tandoori flavours and rich barbecue goodness topped with delicious chicken and premium cheese.', isVeg: false },
  // Gourmet Burgers
  { slug: 'classic-garden-burger', name: 'Classic Garden Burger', category: 'Gourmet Burgers', price: 129, desc: 'Vegetable patty inside a soft toasted bun with fresh vegetables and our signature sauce.', isVeg: true },
  { slug: 'royal-paneer-burger', name: 'Royal Paneer Burger', category: 'Gourmet Burgers', price: 169, desc: 'Flavourful paneer patty layered with fresh vegetables, creamy sauces and a toasted bun.', isVeg: true },
  { slug: 'golden-crunch-chicken-burger', name: 'Golden Crunch Chicken Burger', category: 'Gourmet Burgers', price: 169, desc: 'Golden, crispy chicken fillet and creamy signature dressing in a soft bun.', isVeg: false },
  { slug: 'signature-grilled-chicken-burger', name: 'Signature Grilled Chicken Burger', category: 'Gourmet Burgers', price: 179, desc: 'Grilled chicken patty combined with fresh vegetables and house-made sauces.', isVeg: false },
  // Crispy Chicken Bites
  { slug: 'crispy-chicken-delights', name: 'Crispy Chicken Delights', category: 'Crispy Chicken Bites', price: 239, desc: 'Tender chicken pieces prepared with a flavourful coating and cooked to a golden finish.', isVeg: false },
  { slug: 'crispy-chicken-tenders', name: 'Crispy Chicken Tenders', category: 'Crispy Chicken Bites', price: 189, desc: 'Tender strips of chicken coated in a crunchy golden layer (5 pcs ₹189 / 8 pcs ₹299).', isVeg: false },
  { slug: 'signature-golden-fried-chicken', name: 'Signature Golden Fried Chicken', category: 'Crispy Chicken Bites', price: 249, desc: 'Succulent chicken with a seasoned crispy coating (2 pcs ₹249 / 4 pcs ₹349).', isVeg: false },
  { slug: 'golden-chicken-nuggets', name: 'Golden Chicken Nuggets', category: 'Crispy Chicken Bites', price: 239, desc: 'Juicy chicken bites coated in a crispy golden crust.', isVeg: false },
  { slug: 'crunchy-chicken-popcorn', name: 'Crunchy Chicken Popcorn', category: 'Crispy Chicken Bites', price: 219, desc: 'Bite-sized chicken pieces coated with a delicious crispy crust, perfect for sharing.', isVeg: false },
  { slug: 'signature-crispy-wings', name: 'Signature Crispy Wings', category: 'Crispy Chicken Bites', price: 189, desc: 'Chicken wings prepared with a flavourful coating (5 pcs ₹189 / 8 pcs ₹299).', isVeg: false },
  { slug: 'fiery-bbq-chicken-wings', name: 'Fiery BBQ Chicken Wings', category: 'Crispy Chicken Bites', price: 249, desc: 'Spicy, flavour-packed chicken wings finished with a smoky barbecue glaze.', isVeg: false },
  // Gourmet Fries
  { slug: 'grilled-chicken-supreme-fries', name: 'Grilled Chicken Supreme Fries', category: 'Gourmet Fries', price: 199, desc: 'Crispy golden fries generously topped with grilled chicken, creamy sauces and signature seasonings.', isVeg: false },
  { slug: 'crave-signature-chicken-fries', name: 'Crave Signature Chicken Fries', category: 'Gourmet Fries', price: 219, desc: 'Golden fries topped with crispy fried chicken pieces and rich, flavourful sauces.', isVeg: false },
  { slug: 'cheesy-indulgence-fries', name: 'Cheesy Indulgence Fries', category: 'Gourmet Fries', price: 179, desc: 'Crispy fries generously topped with rich, melted cheese.', isVeg: true },
  { slug: 'royal-paneer-loaded-fries', name: 'Royal Paneer Loaded Fries', category: 'Gourmet Fries', price: 199, desc: 'Golden fries topped with flavourful paneer, creamy sauces and signature seasonings.', isVeg: true },
  // Belgian Waffles
  { slug: 'belgian-golden-classic', name: 'Belgian Golden Classic', category: 'Belgian Waffles', price: 119, desc: 'Freshly prepared golden waffle with a delicate crisp exterior and soft, fluffy centre.', isVeg: true },
  { slug: 'chocolate-chip-sensation', name: 'Chocolate Chip Sensation', category: 'Belgian Waffles', price: 139, desc: 'Golden waffle generously sprinkled with chocolate chips.', isVeg: true },
  { slug: 'rich-chocolate-indulgence', name: 'Rich Chocolate Indulgence', category: 'Belgian Waffles', price: 149, desc: 'Freshly baked waffle enriched with smooth, luscious chocolate.', isVeg: true },
  { slug: 'strawberry-bliss', name: 'Strawberry Bliss', category: 'Belgian Waffles', price: 139, desc: 'Golden waffle paired with sweet strawberry flavours.', isVeg: true },
  { slug: 'nutella-royal-treat', name: 'Nutella Royal Treat', category: 'Belgian Waffles', price: 179, desc: 'Freshly baked waffle generously spread with creamy Nutella.', isVeg: true },
  { slug: 'caramelised-banana-delight', name: 'Caramelised Banana Delight', category: 'Belgian Waffles', price: 139, desc: 'Golden waffle paired with delicious caramelised banana flavours.', isVeg: true },
  { slug: 'royal-nut-crunch', name: 'Royal Nut Crunch', category: 'Belgian Waffles', price: 199, desc: 'Waffle topped with a tempting assortment of crunchy nuts.', isVeg: true },
  { slug: 'nutella-banana-symphony', name: 'Nutella Banana Symphony', category: 'Belgian Waffles', price: 189, desc: 'Creamy Nutella and sweet banana served over a freshly baked golden waffle.', isVeg: true },
  { slug: 'double-chocolate-temptation', name: 'Double Chocolate Temptation', category: 'Belgian Waffles', price: 199, desc: 'Indulgent waffle featuring rich chocolate flavours and creamy Nutella.', isVeg: true },
  { slug: 'berrylicious-belgian-waffle', name: 'Berrylicious Belgian Waffle', category: 'Belgian Waffles', price: 189, desc: 'Golden waffle complemented by the refreshing sweetness of mixed berries.', isVeg: true },
  { slug: 'triple-chocolate-extravaganza', name: 'Triple Chocolate Extravaganza', category: 'Belgian Waffles', price: 229, desc: 'Three layers of chocolate goodness over a freshly baked waffle.', isVeg: true },
  // Classic Milkshakes
  { slug: 'choco-bliss', name: 'Choco Bliss', category: 'Classic Milkshakes', price: 149, desc: 'Rich and creamy chocolate shake blended with smooth milk.', isVeg: true },
  { slug: 'berry-blush', name: 'Berry Blush', category: 'Classic Milkshakes', price: 139, desc: 'Smooth and refreshing strawberry shake bursting with fruity goodness.', isVeg: true },
  { slug: 'oreo-crush', name: 'Oreo Crush', category: 'Classic Milkshakes', price: 159, desc: 'Creamy milkshake loaded with crunchy Oreo cookies.', isVeg: true },
  { slug: 'kitkat-crunch', name: 'KitKat Crunch', category: 'Classic Milkshakes', price: 169, desc: 'Chocolate shake blended with crispy KitKat wafer pieces.', isVeg: true },
  { slug: 'mango-mania', name: 'Mango Mania', category: 'Classic Milkshakes', price: 139, desc: 'Thick and creamy mango delight made with sweet mango and chilled milk.', isVeg: true },
  { slug: 'butterscotch-delight', name: 'Butterscotch Delight', category: 'Classic Milkshakes', price: 149, desc: 'Smooth shake with rich butterscotch flavour and caramel sweetness.', isVeg: true },
  { slug: 'berry-blast', name: 'Berry Blast', category: 'Classic Milkshakes', price: 159, desc: 'Fruity combination of mixed berries blended into a chilled, creamy shake.', isVeg: true },
  { slug: 'royal-dry-fruit-shake', name: 'Royal Dry Fruit Shake', category: 'Classic Milkshakes', price: 139, desc: 'Rich and creamy blend of milk, almonds, cashews, pistachios and premium dry fruits.', isVeg: true },
  // Signature Thickshakes
  { slug: 'choco-overload', name: 'Choco Overload', category: 'Signature Thickshakes', price: 179, desc: 'Extra-thick chocolate shake packed with rich chocolate flavour.', isVeg: true },
  { slug: 'strawberry-dream', name: 'Strawberry Dream', category: 'Signature Thickshakes', price: 159, desc: 'Luscious and velvety strawberry thickshake.', isVeg: true },
  { slug: 'mango-madness', name: 'Mango Madness', category: 'Signature Thickshakes', price: 159, desc: 'Rich and creamy mango thickshake bursting with tropical goodness.', isVeg: true },
  { slug: 'oreo-extreme', name: 'Oreo Extreme', category: 'Signature Thickshakes', price: 179, desc: 'Extra-thick cookie shake blended with Oreo chunks and creamy chocolate.', isVeg: true },
  { slug: 'kitkat-temptation', name: 'KitKat Temptation', category: 'Signature Thickshakes', price: 199, desc: 'Decadent thickshake featuring chocolate and crispy KitKat pieces.', isVeg: true },
  { slug: 'butterscotch-royale', name: 'Butterscotch Royale', category: 'Signature Thickshakes', price: 149, desc: 'Luxurious thickshake with buttery butterscotch notes and caramel richness.', isVeg: true },
  { slug: 'berrylicious-thickshake', name: 'Berrylicious Thickshake', category: 'Signature Thickshakes', price: 169, desc: 'Creamy, extra-thick blend of juicy mixed berries.', isVeg: true },
  // Mojitos & Refreshers
  { slug: 'classic-mint-mojito', name: 'Classic Mint Mojito', category: 'Mojitos & Refreshers', price: 89, desc: 'Fresh mint, zesty lime and sparkling soda.', isVeg: true },
  { slug: 'blue-lagoon', name: 'Blue Lagoon', category: 'Mojitos & Refreshers', price: 99, desc: 'Vibrant blue citrus cooler with a sweet, tangy fizzy finish.', isVeg: true },
  { slug: 'citrus-mint-cooler', name: 'Citrus Mint Cooler', category: 'Mojitos & Refreshers', price: 99, desc: 'Zesty fresh lime, crushed mint and chilled soda.', isVeg: true },
  { slug: 'watermelon-splash', name: 'Watermelon Splash', category: 'Mojitos & Refreshers', price: 89, desc: 'Cool and refreshing watermelon drink with naturally sweet, juicy flavour.', isVeg: true },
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
  try {
    // Never bloat localStorage with inline base64 data: images (causes QuotaExceededError)
    const slim = cart.map((c) =>
      c.image && c.image.startsWith('data:') ? { ...c, image: undefined } : c
    );
    localStorage.setItem(STOREFRONT_CART_KEY, JSON.stringify(slim));
  } catch {
    // Ignore storage quota / private-mode errors so adding to cart never crashes the UI
  }
}

export function addSlugToStorefrontCart(
  slug: string,
  extraCatalog: StorefrontCatalogItem[] = []
): StorefrontCartEntry[] {
  const clean = (slug || '').trim();
  if (!clean) return getStorefrontCart();
  const all = [...extraCatalog, ...CAFE_WHEAT_CATALOG];
  const item =
    all.find((i) => i.slug === clean) ??
    all.find((i) => slugifyItemName(i.name) === clean);
  if (!item) return getStorefrontCart();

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
