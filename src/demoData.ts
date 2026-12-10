import {
  Category,
  Customer,
  DiscountRule,
  MenuItem,
  ModifierGroup,
  Operator,
  Order,
  OrderDiscount,
  OrderLine,
  OrderLineModifier,
  PaymentRecord,
  RefundRecord,
  Reservation,
  ReservationStatus,
  RestaurantSettings,
  RestaurantTable,
  Shift,
  Station,
  StockLogEntry,
  WaitlistEntry,
} from './types';
import { recalculateOrderTotals } from './lib/totals';
import { addDays, dateKey } from './lib/time';

export const DISH_IMAGES_BASE_URL =
  'https://www.gstatic.com/aistudio/starter-apps/counter-pos/dishes';

const LEGACY_DISH_IMAGES_PREFIX = '/images/dishes/';

export function normalizeDishImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith(LEGACY_DISH_IMAGES_PREFIX)) {
    return `${DISH_IMAGES_BASE_URL}/${url.slice(LEGACY_DISH_IMAGES_PREFIX.length)}`;
  }
  return url;
}

export interface PhotoLibraryEntry {
  file: string;
  alt: string;
  sourceItemId: string;
}

export const PHOTO_LIBRARY: PhotoLibraryEntry[] = [
  { file: 'item-1-wood-fired-focaccia.jpg', sourceItemId: 'item-1', alt: 'Four squares of rosemary focaccia with sea salt on a stoneware plate, with a small dish of olive oil, seen from above.' },
  { file: 'item-2-burrata-heirloom-tomato.jpg', sourceItemId: 'item-2', alt: 'Burrata torn open on heirloom tomato wedges with basil and balsamic on a stoneware plate, seen from above.' },
  { file: 'item-3-crispy-calamari.jpg', sourceItemId: 'item-3', alt: 'Golden fried calamari with pickled cherry peppers, a lemon wedge and aioli in a stoneware bowl, seen from above.' },
  { file: 'item-4-seasonal-veloute-soup.jpg', sourceItemId: 'item-4', alt: 'Butternut squash velouté with brown butter, toasted pepitas and crisp sage in a wide stoneware bowl, seen from above.' },
  { file: 'item-5-market-caesar-salad.jpg', sourceItemId: 'item-5', alt: 'Caesar salad of romaine, shaved parmesan and garlic croutons on a stoneware plate, seen from above.' },
  { file: 'item-6-local-charcuterie-board.jpg', sourceItemId: 'item-6', alt: 'Prosciutto, finocchiona, aged gouda, cornichons and grilled sourdough on an oval stoneware platter, seen from above.' },
  { file: 'item-7-hand-rolled-tagliatelle.jpg', sourceItemId: 'item-7', alt: 'Twirled egg tagliatelle with ragù bolognese and grated parmigiano in a wide stoneware bowl, seen from above.' },
  { file: 'item-8-grass-fed-ribeye.jpg', sourceItemId: 'item-8', alt: 'Seared ribeye steak with melting garlic herb butter and charred shallots on a stoneware plate, seen from above.' },
  { file: 'item-9-pan-seared-king-salmon.jpg', sourceItemId: 'item-9', alt: 'Crisp-skinned king salmon fillet on braised lentils and Swiss chard with green dill emulsion in a stoneware bowl, seen from above.' },
  { file: 'item-10-counter-smash-burger.jpg', sourceItemId: 'item-10', alt: 'Smash burger with melted cheddar on a brioche bun with house pickles on a stoneware plate, seen from above.' },
  { file: 'item-11-roasted-half-chicken.jpg', sourceItemId: 'item-11', alt: 'Roasted half chicken with salsa verde on potato purée and chicken jus on a stoneware plate, seen from above.' },
  { file: 'item-12-wild-mushroom-risotto.jpg', sourceItemId: 'item-12', alt: 'Creamy wild mushroom risotto with chanterelles, truffle and crispy thyme in a wide stoneware bowl, seen from above.' },
  { file: 'item-13-eggplant-parmigiana.jpg', sourceItemId: 'item-13', alt: 'Baked eggplant parmigiana with melted mozzarella, tomato sauce and basil in an oval stoneware dish, seen from above.' },
  { file: 'item-14-crispy-duck-confit.jpg', sourceItemId: 'item-14', alt: 'Crispy duck confit leg with orange glaze on white bean and pancetta cassoulet in a stoneware bowl, seen from above.' },
  { file: 'item-15-rosemary-garlic-fries.jpg', sourceItemId: 'item-15', alt: 'Hand-cut fries with fried rosemary, garlic confit and sea salt in a parchment-lined stoneware bowl, seen from above.' },
  { file: 'item-16-charred-broccolini.jpg', sourceItemId: 'item-16', alt: 'Charred broccolini with garlic chips, calabrian chili and lemon zest in an oval stoneware dish, seen from above.' },
  { file: 'item-17-truffle-mac-cheese.jpg', sourceItemId: 'item-17', alt: 'Baked truffle mac and cheese with a golden breadcrumb crust in an oval stoneware dish, seen from above.' },
  { file: 'item-18-herb-garden-salad.jpg', sourceItemId: 'item-18', alt: 'Baby lettuce salad with chervil, tarragon and sliced breakfast radish in a small stoneware bowl, seen from above.' },
  { file: 'item-19-roasted-fingerling-potatoes.jpg', sourceItemId: 'item-19', alt: 'Crisp roasted fingerling potatoes with green chimichurri in a small stoneware bowl, seen from above.' },
  { file: 'item-20-drip-coffee.jpg', sourceItemId: 'item-20', alt: 'A stoneware mug of black drip coffee on a saucer, seen from above.' },
  { file: 'item-21-espresso-americano.jpg', sourceItemId: 'item-21', alt: 'A double espresso with thick crema in a stoneware cup and saucer, seen from above.' },
  { file: 'item-22-nitro-cold-brew.jpg', sourceItemId: 'item-22', alt: 'A glass of nitro cold brew with a creamy foam head, seen from above.' },
  { file: 'item-23-iced-hibiscus-berry-tea.jpg', sourceItemId: 'item-23', alt: 'Iced hibiscus tea with ice and a mint sprig in a clear tumbler, seen from above.' },
  { file: 'item-24-sparkling-mineral-water.jpg', sourceItemId: 'item-24', alt: 'A clear tumbler of sparkling water with lime beside an unlabelled green glass bottle, seen from above.' },
  { file: 'item-25-fresh-meyer-lemonade.jpg', sourceItemId: 'item-25', alt: 'Fresh Meyer lemonade with ice, a lemon wheel and lemon thyme in a clear tumbler, seen from above.' },
  { file: 'item-26-local-hazy-ipa.jpg', sourceItemId: 'item-26', alt: 'A hazy golden IPA with a thick white head in a tulip glass, seen from above.' },
  { file: 'item-27-willamette-pinot-noir.jpg', sourceItemId: 'item-27', alt: 'A glass of ruby pinot noir seen from above.' },
  { file: 'item-28-flourless-chocolate-cake.jpg', sourceItemId: 'item-28', alt: 'A warm flourless chocolate cake with salted caramel and vanilla mascarpone on a stoneware plate, seen from above.' },
  { file: 'item-29-vanilla-bean-panna-cotta.jpg', sourceItemId: 'item-29', alt: 'Vanilla bean panna cotta with macerated blackberries on a stoneware plate, seen from above.' },
  { file: 'item-30-meyer-lemon-tart.jpg', sourceItemId: 'item-30', alt: 'An individual Meyer lemon tart with torched meringue peaks on a stoneware plate, seen from above.' },
];

const PHOTO_BY_ITEM_ID = new Map(PHOTO_LIBRARY.map((p) => [p.sourceItemId, p]));

export const initialSettings: RestaurantSettings = {
  name: 'Urban Crave',
  restaurantName: 'Urban Crave',
  address: 'The Kitchen · Continental · Italian · Chinese',
  phone: '+91 98765 43210',
  receiptHeader: 'URBAN CRAVE — THE KITCHEN',
  receiptFooter: 'Thank you for dining at Urban Crave! Continental · Italian · Chinese.',
  timezone: 'Asia/Kolkata (IST)',
  currency: '₹',
  upiId: 'urbancrave@upi',
  taxRatePercent: 5,
  serviceChargeEnabled: false,
  serviceChargePercent: 10,
  receiptPrefix: 'ORD-',
  nextReceiptNumber: 1650,
  kdsWarnMinutes: 8,
  kdsLateMinutes: 15,
  registerTileStyle: 'photo',
  compReasons: [
    'Kitchen error',
    'Long wait',
    'Guest not satisfied',
    'VIP / goodwill',
    'Birthday',
    'Staff meal',
  ],
};

export const initialOperators: Operator[] = [
  { id: 'op-1', name: 'Elena Rostova', initials: 'ER', active: true, role: 'manager', pin: '1234' },
  { id: 'op-2', name: 'Marcus Vance', initials: 'MV', active: true, role: 'manager', pin: '5678' },
  { id: 'op-3', name: 'Chloe Bennett', initials: 'CB', active: true, role: 'server', pin: '2468' },
  { id: 'op-4', name: 'Sam Davies', initials: 'SD', active: true, role: 'cashier', pin: '1357' },
];

export const initialCategories: Category[] = [
  { id: 'starters', name: 'Starters', sortOrder: 1, visible: true },
  { id: 'mains', name: 'Mains', sortOrder: 2, visible: true },
  { id: 'sides', name: 'Sides', sortOrder: 3, visible: true },
  { id: 'drinks', name: 'Drinks', sortOrder: 4, visible: true },
  { id: 'desserts', name: 'Desserts', sortOrder: 5, visible: true },
];

export const initialModifierGroups: ModifierGroup[] = [
  {
    id: 'mod-steak-temp',
    name: 'Steak Temperature',
    selectionType: 'single',
    minRequired: 1,
    maxAllowed: 1,
    options: [
      { id: 'opt-rare', name: 'Rare', priceDeltaCents: 0 },
      { id: 'opt-med-rare', name: 'Medium Rare', priceDeltaCents: 0 },
      { id: 'opt-med', name: 'Medium', priceDeltaCents: 0 },
      { id: 'opt-med-well', name: 'Medium Well', priceDeltaCents: 0 },
      { id: 'opt-well', name: 'Well Done', priceDeltaCents: 0 },
    ],
  },
  {
    id: 'mod-dressing',
    name: 'Salad Dressing',
    selectionType: 'single',
    minRequired: 1,
    maxAllowed: 1,
    options: [
      { id: 'opt-vinaigrette', name: 'House Vinaigrette', priceDeltaCents: 0 },
      { id: 'opt-caesar', name: 'Creamy Caesar', priceDeltaCents: 0 },
      { id: 'opt-lemon-tahini', name: 'Lemon Tahini', priceDeltaCents: 0 },
      { id: 'opt-oil-vinegar', name: 'Olive Oil & Vinegar', priceDeltaCents: 0 },
    ],
  },
  {
    id: 'mod-bread',
    name: 'Bread Choice',
    selectionType: 'single',
    minRequired: 0,
    maxAllowed: 1,
    options: [
      { id: 'opt-brioche', name: 'Brioche Bun', priceDeltaCents: 0 },
      { id: 'opt-sourdough', name: 'Rustic Sourdough', priceDeltaCents: 0 },
      { id: 'opt-gf-bread', name: 'Gluten-Free Bun', priceDeltaCents: 150 },
    ],
  },
  {
    id: 'mod-milk',
    name: 'Milk Choice',
    selectionType: 'single',
    minRequired: 0,
    maxAllowed: 1,
    options: [
      { id: 'opt-whole-milk', name: 'Whole Milk', priceDeltaCents: 0 },
      { id: 'opt-oat-milk', name: 'Oat Milk', priceDeltaCents: 75 },
      { id: 'opt-almond-milk', name: 'Almond Milk', priceDeltaCents: 75 },
    ],
  },
  {
    id: 'mod-add-ons',
    name: 'Extra Add-ons',
    selectionType: 'multiple',
    minRequired: 0,
    maxAllowed: 3,
    options: [
      { id: 'opt-bacon', name: 'Smoked Bacon', priceDeltaCents: 300 },
      { id: 'opt-egg', name: 'Fried Egg', priceDeltaCents: 200 },
      { id: 'opt-avocado', name: 'Fresh Avocado', priceDeltaCents: 250 },
      { id: 'opt-chicken', name: 'Grilled Chicken Breast', priceDeltaCents: 500 },
    ],
  },
  {
    id: 'mod-spice',
    name: 'Spice Level',
    selectionType: 'single',
    minRequired: 1,
    maxAllowed: 1,
    options: [
      { id: 'opt-mild', name: 'Mild', priceDeltaCents: 0 },
      { id: 'opt-med-spice', name: 'Medium', priceDeltaCents: 0 },
      { id: 'opt-hot', name: 'Hot', priceDeltaCents: 0 },
    ],
  },
];

interface StockSeedSpec {
  station: Station;
  trackStock: boolean;
  onHand: number;
  par: number;
  lowAt: number;
}

const ITEM_SPECS: Record<string, StockSeedSpec> = {
  'item-1': { station: 'pastry', trackStock: true, onHand: 16, par: 24, lowAt: 6 },
  'item-2': { station: 'cold', trackStock: true, onHand: 9, par: 16, lowAt: 4 },
  'item-3': { station: 'fry', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-4': { station: 'grill', trackStock: true, onHand: 18, par: 24, lowAt: 5 },
  'item-5': { station: 'cold', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-6': { station: 'cold', trackStock: true, onHand: 7, par: 12, lowAt: 3 },
  'item-7': { station: 'grill', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-8': { station: 'grill', trackStock: true, onHand: 4, par: 18, lowAt: 4 },
  'item-9': { station: 'grill', trackStock: true, onHand: 11, par: 16, lowAt: 4 },
  'item-10': { station: 'grill', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-11': { station: 'grill', trackStock: true, onHand: 8, par: 14, lowAt: 3 },
  'item-12': { station: 'grill', trackStock: true, onHand: 14, par: 20, lowAt: 4 },
  'item-13': { station: 'grill', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-14': { station: 'grill', trackStock: true, onHand: 3, par: 12, lowAt: 3 },
  'item-15': { station: 'fry', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-16': { station: 'grill', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-17': { station: 'grill', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-18': { station: 'cold', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-19': { station: 'fry', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-20': { station: 'bar', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-21': { station: 'bar', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-22': { station: 'bar', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-23': { station: 'bar', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-24': { station: 'bar', trackStock: true, onHand: 20, par: 36, lowAt: 6 },
  'item-25': { station: 'bar', trackStock: false, onHand: 0, par: 0, lowAt: 0 },
  'item-26': { station: 'bar', trackStock: true, onHand: 48, par: 80, lowAt: 12 },
  'item-27': { station: 'bar', trackStock: true, onHand: 22, par: 32, lowAt: 6 },
  'item-28': { station: 'pastry', trackStock: true, onHand: 6, par: 12, lowAt: 3 },
  'item-29': { station: 'pastry', trackStock: true, onHand: 10, par: 14, lowAt: 3 },
  'item-30': { station: 'pastry', trackStock: true, onHand: 0, par: 10, lowAt: 2 },
};

function makeMenuItem(
  base: Omit<
    MenuItem,
    | 'station'
    | 'image'
    | 'imageAlt'
    | 'trackStock'
    | 'stockOnHand'
    | 'parLevel'
    | 'lowStockAt'
    | 'autoEightySixed'
  >
): MenuItem {
  const spec = ITEM_SPECS[base.id];
  const photo = PHOTO_BY_ITEM_ID.get(base.id);
  return {
    ...base,
    station: spec.station,
    image: photo ? `${DISH_IMAGES_BASE_URL}/${photo.file}` : null,
    imageAlt: photo ? photo.alt : '',
    trackStock: spec.trackStock,
    stockOnHand: spec.onHand,
    parLevel: spec.par,
    lowStockAt: spec.lowAt,
    autoEightySixed: base.id === 'item-30',
  };
}

export const initialMenuItems: MenuItem[] = [
  makeMenuItem({ id: 'item-1', code: 'STR-01', name: 'Wood-Fired Focaccia', category: 'starters', description: 'Fresh baked rosemary focaccia, sea salt, extra virgin olive oil', priceCents: 800, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Wheat/Gluten, Rosemary, Olive Oil', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-2', code: 'STR-02', name: 'Burrata & Heirloom Tomato', category: 'starters', description: 'Pugliese burrata, ripe heirloom tomatoes, torn basil, aged balsamic', priceCents: 1450, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Dairy (Burrata), Basil, Balsamic Vinegar', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-3', code: 'STR-03', name: 'Crispy Calamari', category: 'starters', description: 'Point Judith squid, pickled cherry peppers, lemon caper aioli', priceCents: 1600, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Seafood (Squid), Egg (Aioli), Wheat', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-4', code: 'STR-04', name: 'Seasonal Velouté Soup', category: 'starters', description: 'Roasted butternut squash, toasted pepitas, sage brown butter', priceCents: 950, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Dairy (Butter), Seeds (Pepitas)', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-5', code: 'STR-05', name: 'Market Caesar Salad', category: 'starters', description: 'Crisp romaine, shaved parmesan, garlic croutons, anchovy lemon dressing', priceCents: 1200, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Dairy (Parmesan), Fish (Anchovy), Wheat (Croutons)', modifierGroupIds: ['mod-dressing', 'mod-add-ons'] }),
  makeMenuItem({ id: 'item-6', code: 'STR-06', name: 'Local Charcuterie Board', category: 'starters', description: 'Prosciutto di Parma, finocchiona, aged gouda, cornichons, grilled sourdough', priceCents: 1900, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Dairy, Wheat, Pork', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-7', code: 'MAIN-01', name: 'Hand-Rolled Tagliatelle', category: 'mains', description: 'Slow-cooked heritage pork and beef ragù bolognese, parmigiano-reggiano', priceCents: 2200, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Egg, Wheat, Dairy, Beef, Pork', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-8', code: 'MAIN-02', name: 'Grass-Fed Ribeye 10oz', category: 'mains', description: 'Cast iron seared beef ribeye, roasted garlic compound butter, charred shallots', priceCents: 3800, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Dairy (Butter), Beef', modifierGroupIds: ['mod-steak-temp', 'mod-add-ons'] }),
  makeMenuItem({ id: 'item-9', code: 'MAIN-03', name: 'Pan-Seared King Salmon', category: 'mains', description: 'Wild caught salmon fillet, braised French lentils, wilted Swiss chard, dill emulsion', priceCents: 2850, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Fish (Salmon), Citrus', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-10', code: 'MAIN-04', name: 'Counter Smash Burger', category: 'mains', description: 'Two dry-aged beef patties, sharp American cheddar, shaved red onion, house pickles, special sauce', priceCents: 1750, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Beef, Dairy, Egg, Wheat', modifierGroupIds: ['mod-bread', 'mod-add-ons'] }),
  makeMenuItem({ id: 'item-11', code: 'MAIN-05', name: 'Roasted Half Chicken', category: 'mains', description: 'Crisp organic chicken, salsa verde, Yukon gold potato purée, chicken jus', priceCents: 2500, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Dairy, Poultry', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-12', code: 'MAIN-06', name: 'Wild Mushroom Risotto', category: 'mains', description: 'Acquerello carnaroli rice, chanterelles, black truffle paste, mascarpone, crispy thyme', priceCents: 2100, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Dairy (Mascarpone), Mushrooms', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-13', code: 'MAIN-07', name: 'Eggplant Parmigiana', category: 'mains', description: 'Layered roasted Japanese eggplant, San Marzano tomato sauce, fresh mozzarella, basil', priceCents: 1950, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Dairy, Nightshades', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-14', code: 'MAIN-08', name: 'Crispy Duck Confit', category: 'mains', description: 'Slow-cured duck leg, warm white bean cassoulet, pancetta, bitter orange glaze', priceCents: 3100, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Poultry, Pork', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-15', code: 'SIDE-01', name: 'Rosemary Garlic Fries', category: 'sides', description: 'Hand-cut russet potatoes, fried rosemary, garlic confit oil, sea salt', priceCents: 750, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'None', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-16', code: 'SIDE-02', name: 'Charred Broccolini', category: 'sides', description: 'Wood-grilled broccolini, toasted garlic chips, calabrian chili, lemon zest', priceCents: 850, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Chili', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-17', code: 'SIDE-03', name: 'Truffle Mac & Cheese', category: 'sides', description: 'Cavatappi pasta, aged gruyère, sharp white cheddar, black truffle crumb', priceCents: 1100, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Dairy, Wheat', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-18', code: 'SIDE-04', name: 'Herb Garden Salad', category: 'sides', description: 'Tender baby lettuces, chervil, tarragon, breakfast radish', priceCents: 650, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'None', modifierGroupIds: ['mod-dressing'] }),
  makeMenuItem({ id: 'item-19', code: 'SIDE-05', name: 'Roasted Fingerling Potatoes', category: 'sides', description: 'Crisped fingerlings with smoked sea salt and chimichurri herb sauce', priceCents: 700, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'None', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-20', code: 'DRK-01', name: 'Drip Coffee (Medium Roast)', category: 'drinks', description: 'Specialty estate Colombian beans, freshly brewed batch brew', priceCents: 350, taxCategory: 'exempt', available: true, archived: false, ingredientsAllergens: 'Caffeine', modifierGroupIds: ['mod-milk'] }),
  makeMenuItem({ id: 'item-21', code: 'DRK-02', name: 'Espresso / Americano', category: 'drinks', description: 'Double shot of house espresso with hot water upon request', priceCents: 400, taxCategory: 'exempt', available: true, archived: false, ingredientsAllergens: 'Caffeine', modifierGroupIds: ['mod-milk'] }),
  makeMenuItem({ id: 'item-22', code: 'DRK-03', name: 'Nitro Cold Brew', category: 'drinks', description: '16-hour slow steeped cold brew on draft with smooth nitrogen cascade', priceCents: 450, taxCategory: 'exempt', available: true, archived: false, ingredientsAllergens: 'Caffeine', modifierGroupIds: ['mod-milk'] }),
  makeMenuItem({ id: 'item-23', code: 'DRK-04', name: 'Iced Hibiscus Berry Tea', category: 'drinks', description: 'Caffeine-free botanical iced tea, dried hibiscus flowers, mint', priceCents: 400, taxCategory: 'exempt', available: true, archived: false, ingredientsAllergens: 'None', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-24', code: 'DRK-05', name: 'Sparkling Mineral Water 750ml', category: 'drinks', description: 'Lurisia natural Italian sparkling mineral water in glass bottle', priceCents: 600, taxCategory: 'exempt', available: true, archived: false, ingredientsAllergens: 'None', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-25', code: 'DRK-06', name: 'Fresh Meyer Lemonade', category: 'drinks', description: 'Squeezed to order with raw cane sugar and lemon thyme sprig', priceCents: 450, taxCategory: 'exempt', available: true, archived: false, ingredientsAllergens: 'Citrus', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-26', code: 'DRK-07', name: 'Local Hazy IPA (Draft)', category: 'drinks', description: 'Juicy tropical hop profile, 6.8% ABV, 16oz draft pour', priceCents: 800, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Alcohol, Wheat/Gluten', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-27', code: 'DRK-08', name: 'Willamette Valley Pinot Noir', category: 'drinks', description: 'Bright red cherry, forest floor, elegant fine tannins, 6oz glass pour', priceCents: 1300, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Alcohol, Sulfites', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-28', code: 'DES-01', name: 'Warm Flourless Chocolate Cake', category: 'desserts', description: 'Valrhona 70% dark chocolate, salted caramel drizzle, vanilla mascarpone', priceCents: 1000, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Dairy, Egg, Soy (Gluten-Free)', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-29', code: 'DES-02', name: 'Vanilla Bean Panna Cotta', category: 'desserts', description: 'Silky cooked cream with Madagascar vanilla bean and macerated blackberries', priceCents: 900, taxCategory: 'standard', available: true, archived: false, ingredientsAllergens: 'Dairy, Gelatin', modifierGroupIds: [] }),
  makeMenuItem({ id: 'item-30', code: 'DES-03', name: 'Meyer Lemon Tart', category: 'desserts', description: 'Crisp butter sablé crust, tart citrus curd, lightly torched Swiss meringue', priceCents: 950, taxCategory: 'standard', available: false, archived: false, ingredientsAllergens: 'Dairy, Egg, Wheat', modifierGroupIds: [] }),
];

export const initialTables: RestaurantTable[] = [
  { id: 'tbl-1', number: 1, area: 'Dining room', capacity: 2, shape: 'round', status: 'available', currentOrderId: null },
  { id: 'tbl-2', number: 2, area: 'Dining room', capacity: 2, shape: 'round', status: 'available', currentOrderId: null },
  { id: 'tbl-3', number: 3, area: 'Dining room', capacity: 4, shape: 'square', status: 'available', currentOrderId: null },
  { id: 'tbl-4', number: 4, area: 'Dining room', capacity: 4, shape: 'square', status: 'available', currentOrderId: null },
  { id: 'tbl-5', number: 5, area: 'Dining room', capacity: 6, shape: 'booth', status: 'needs_cleaning', currentOrderId: null },
  { id: 'tbl-6', number: 6, area: 'Dining room', capacity: 4, shape: 'square', status: 'available', currentOrderId: null },
  { id: 'tbl-7', number: 7, area: 'Dining room', capacity: 2, shape: 'round', status: 'available', currentOrderId: null },
  { id: 'tbl-8', number: 8, area: 'Dining room', capacity: 8, shape: 'booth', status: 'available', currentOrderId: null },
  { id: 'tbl-11', number: 11, area: 'Patio', capacity: 2, shape: 'round', status: 'available', currentOrderId: null },
  { id: 'tbl-12', number: 12, area: 'Patio', capacity: 4, shape: 'square', status: 'available', currentOrderId: null },
  { id: 'tbl-13', number: 13, area: 'Patio', capacity: 4, shape: 'square', status: 'available', currentOrderId: null },
  { id: 'tbl-14', number: 14, area: 'Patio', capacity: 6, shape: 'booth', status: 'available', currentOrderId: null },
];

const CUSTOMER_BASE: Array<Omit<Customer, 'lastVisit'> & { daysAgo: number }> = [
  { id: 'cust-1', name: 'Eleanor Brooks', phone: '555-432-1100', email: 'eleanor.b@example.com', serviceNotes: 'Prefers quiet corner table; gluten sensitivity', orderCount: 14, daysAgo: 2, netPaidCents: 68450 },
  { id: 'cust-2', name: 'David Kim', phone: '555-891-2300', email: 'dkim@workplace.org', serviceNotes: 'Frequent lunch takeaway; extra napkins always', orderCount: 22, daysAgo: 0, netPaidCents: 41200 },
  { id: 'cust-3', name: 'Sophia Martinez', phone: '555-778-9944', email: 'sophia.m@gmail.com', serviceNotes: 'Likes pinot noir chilled slightly', orderCount: 8, daysAgo: 4, netPaidCents: 39500 },
  { id: 'cust-4', name: "Liam O'Connor", phone: '555-667-1234', email: 'liam.oc@example.com', serviceNotes: 'Takes business clients; prompt bill presentation', orderCount: 11, daysAgo: 8, netPaidCents: 91400 },
  { id: 'cust-5', name: 'Aaliyah Patel', phone: '555-223-4567', email: 'aaliyah.p@outlook.com', serviceNotes: 'Vegetarian; loves mushroom risotto', orderCount: 6, daysAgo: 6, netPaidCents: 18200 },
  { id: 'cust-6', name: 'Benjamin Chen', phone: '555-334-5678', email: 'bchen@techmail.io', serviceNotes: 'Always orders espresso after dinner', orderCount: 19, daysAgo: 1, netPaidCents: 74800 },
  { id: 'cust-7', name: 'Hannah Schmidt', phone: '555-445-6789', email: 'hannah.s@example.de', serviceNotes: 'Nut allergy noted on file', orderCount: 4, daysAgo: 14, netPaidCents: 16500 },
  { id: 'cust-8', name: 'Gabriel Santos', phone: '555-556-7890', email: 'gabriel.s@agency.com', serviceNotes: 'Regular Sunday brunch guest', orderCount: 15, daysAgo: 2, netPaidCents: 52000 },
  { id: 'cust-9', name: 'Olivia Wright', phone: '555-667-8901', email: 'olivia.w@studio.net', serviceNotes: 'Prefers patio seating weather permitting', orderCount: 9, daysAgo: 7, netPaidCents: 38900 },
  { id: 'cust-10', name: 'Noah Taylor', phone: '555-778-9012', email: 'noah.t@domain.com', serviceNotes: 'Steak medium rare every time', orderCount: 12, daysAgo: 3, netPaidCents: 64200 },
  { id: 'cust-11', name: 'Maya Lin', phone: '555-889-0123', email: 'mayalin@craft.org', serviceNotes: 'Enjoys iced hibiscus tea with lunch', orderCount: 7, daysAgo: 11, netPaidCents: 21500 },
  { id: 'cust-12', name: 'Lucas Rossi', phone: '555-990-1234', email: 'lucas.rossi@italy.com', serviceNotes: 'Praises the hand-rolled tagliatelle ragu', orderCount: 18, daysAgo: 1, netPaidCents: 83100 },
  { id: 'cust-13', name: 'Zoe Washington', phone: '555-101-2345', email: 'zoe.w@media.co', serviceNotes: 'Host for book club monthly meetings', orderCount: 5, daysAgo: 19, netPaidCents: 34000 },
  { id: 'cust-14', name: 'Ethan Morales', phone: '555-212-3456', email: 'ethan.m@firm.com', serviceNotes: 'Prefers quick takeaway during lunch shift', orderCount: 13, daysAgo: 5, netPaidCents: 29800 },
  { id: 'cust-15', name: 'Harper Scott', phone: '555-323-4567', email: 'harper.s@example.org', serviceNotes: 'Friendly neighbor; regular dessert and coffee', orderCount: 10, daysAgo: 3, netPaidCents: 27500 },
];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeighted<T>(rng: () => number, items: Array<{ value: T; weight: number }>): T {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let r = rng() * total;
  for (const it of items) {
    r -= it.weight;
    if (r <= 0) return it.value;
  }
  return items[items.length - 1].value;
}

export function buildSeed(now: Date): {
  settings: RestaurantSettings;
  operators: Operator[];
  categories: Category[];
  modifierGroups: ModifierGroup[];
  menuItems: MenuItem[];
  tables: RestaurantTable[];
  customers: Customer[];
  orders: Order[];
  orderHistory: Order[];
  shifts: Shift[];
  reservations: Reservation[];
  waitlist: WaitlistEntry[];
  discountRules: DiscountRule[];
  stockLog: StockLogEntry[];
  currentRegisterOrderId: string;
} {
  const rng = mulberry32(8125);
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

  const at = (dayOffset: number, hhmm: string): string => {
    const [h, m] = hhmm.split(':').map(Number);
    const d = new Date(todayMidnight.getTime());
    d.setDate(d.getDate() + dayOffset);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
  };

  const atMin = (dayOffset: number, totalMin: number): string => {
    const d = new Date(todayMidnight.getTime());
    d.setDate(d.getDate() + dayOffset);
    d.setHours(Math.floor(totalMin / 60), totalMin % 60, 0, 0);
    return d.toISOString();
  };

  const ago = (minutes: number): string =>
    new Date(now.getTime() - minutes * 60000).toISOString();

  const plusMin = (iso: string, minutes: number): string =>
    new Date(new Date(iso).getTime() + minutes * 60000).toISOString();

  const customers: Customer[] = CUSTOMER_BASE.map(({ daysAgo, ...rest }) => ({
    ...rest,
    lastVisit: dateKey(addDays(todayMidnight, -daysAgo)),
  }));

  const created30 = at(-30, '10:00');
  const discountRules: DiscountRule[] = [
    {
      id: 'hh-drinks',
      name: 'Weekday happy hour: drinks',
      description: '25% off every drink, Monday to Friday, 3 to 6 PM.',
      trigger: 'scheduled',
      scope: 'category',
      kind: 'percent',
      value: 25,
      categoryIds: ['drinks'],
      itemIds: [],
      days: [1, 2, 3, 4, 5],
      startTime: '15:00',
      endTime: '18:00',
      couponCode: null,
      minSubtotalCents: 0,
      expiresOn: null,
      requiresManager: false,
      active: true,
      createdAt: created30,
    },
    {
      id: 'hh-bites',
      name: 'Happy hour bites',
      description: '$3 off focaccia, calamari and fries during happy hour.',
      trigger: 'scheduled',
      scope: 'item',
      kind: 'amount',
      value: 300,
      categoryIds: [],
      itemIds: ['item-1', 'item-3', 'item-15'],
      days: [1, 2, 3, 4, 5],
      startTime: '15:00',
      endTime: '18:00',
      couponCode: null,
      minSubtotalCents: 0,
      expiresOn: null,
      requiresManager: false,
      active: true,
      createdAt: created30,
    },
    {
      id: 'late-desserts',
      name: 'Late-night desserts',
      description: 'Half-price desserts after 9:30 PM, Thursday to Saturday.',
      trigger: 'scheduled',
      scope: 'category',
      kind: 'percent',
      value: 50,
      categoryIds: ['desserts'],
      itemIds: [],
      days: [4, 5, 6],
      startTime: '21:30',
      endTime: '23:00',
      couponCode: null,
      minSubtotalCents: 0,
      expiresOn: null,
      requiresManager: false,
      active: true,
      createdAt: created30,
    },
    {
      id: 'neighbor-10',
      name: 'Neighbor 10%',
      description: 'For regulars from the Elm Street blocks.',
      trigger: 'manual',
      scope: 'order',
      kind: 'percent',
      value: 10,
      categoryIds: [],
      itemIds: [],
      days: [],
      startTime: null,
      endTime: null,
      couponCode: null,
      minSubtotalCents: 0,
      expiresOn: null,
      requiresManager: false,
      active: true,
      createdAt: created30,
    },
    {
      id: 'industry-15',
      name: 'Industry 15%',
      description: 'Hospitality staff with a pay stub or badge.',
      trigger: 'manual',
      scope: 'order',
      kind: 'percent',
      value: 15,
      categoryIds: [],
      itemIds: [],
      days: [],
      startTime: null,
      endTime: null,
      couponCode: null,
      minSubtotalCents: 0,
      expiresOn: null,
      requiresManager: true,
      active: true,
      createdAt: created30,
    },
    {
      id: 'staff-50',
      name: 'Staff meal 50%',
      description: 'On-shift staff meal, one per shift.',
      trigger: 'manual',
      scope: 'order',
      kind: 'percent',
      value: 50,
      categoryIds: [],
      itemIds: [],
      days: [],
      startTime: null,
      endTime: null,
      couponCode: null,
      minSubtotalCents: 0,
      expiresOn: null,
      requiresManager: true,
      active: true,
      createdAt: created30,
    },
    {
      id: 'five-off',
      name: '$5 off',
      description: 'Service recovery for small misses.',
      trigger: 'manual',
      scope: 'order',
      kind: 'amount',
      value: 500,
      categoryIds: [],
      itemIds: [],
      days: [],
      startTime: null,
      endTime: null,
      couponCode: null,
      minSubtotalCents: 0,
      expiresOn: null,
      requiresManager: false,
      active: true,
      createdAt: created30,
    },
    {
      id: 'welcome10',
      name: 'WELCOME10',
      description: '10% off a first visit over $40.',
      trigger: 'coupon',
      scope: 'order',
      kind: 'percent',
      value: 10,
      categoryIds: [],
      itemIds: [],
      days: [],
      startTime: null,
      endTime: null,
      couponCode: 'WELCOME10',
      minSubtotalCents: 4000,
      expiresOn: dateKey(addDays(todayMidnight, 30)),
      requiresManager: false,
      active: true,
      createdAt: created30,
    },
    {
      id: 'brunch5',
      name: 'BRUNCH5',
      description: '$5 off weekend checks over $25.',
      trigger: 'coupon',
      scope: 'order',
      kind: 'amount',
      value: 500,
      categoryIds: [],
      itemIds: [],
      days: [0, 6],
      startTime: null,
      endTime: null,
      couponCode: 'BRUNCH5',
      minSubtotalCents: 2500,
      expiresOn: null,
      requiresManager: false,
      active: true,
      createdAt: created30,
    },
    {
      id: 'spring20',
      name: 'SPRING20',
      description: 'Spring menu launch, expired.',
      trigger: 'coupon',
      scope: 'order',
      kind: 'percent',
      value: 20,
      categoryIds: [],
      itemIds: [],
      days: [],
      startTime: null,
      endTime: null,
      couponCode: 'SPRING20',
      minSubtotalCents: 0,
      expiresOn: dateKey(addDays(todayMidnight, -20)),
      requiresManager: false,
      active: true,
      createdAt: created30,
    },
  ];

  const menuMap = new Map(initialMenuItems.map((m) => [m.id, m]));
  const modGroupMap = new Map(initialModifierGroups.map((g) => [g.id, g]));
  const discountRuleMap = new Map(discountRules.map((r) => [r.id, r]));

  const checksByWeekday = [30, 22, 24, 26, 30, 38, 42];
  const hourWeights = [
    { value: 11, weight: 4 },
    { value: 12, weight: 12 },
    { value: 13, weight: 10 },
    { value: 14, weight: 4 },
    { value: 15, weight: 3 },
    { value: 16, weight: 4 },
    { value: 17, weight: 8 },
    { value: 18, weight: 14 },
    { value: 19, weight: 16 },
    { value: 20, weight: 12 },
    { value: 21, weight: 7 },
    { value: 22, weight: 2 },
  ];

  const partyWeights = [
    { value: 1, weight: 10 },
    { value: 2, weight: 46 },
    { value: 3, weight: 14 },
    { value: 4, weight: 20 },
    { value: 5, weight: 4 },
    { value: 6, weight: 4 },
    { value: 7, weight: 1 },
    { value: 8, weight: 1 },
  ];

  const starterIds = [
    { value: 'item-1', weight: 14 },
    { value: 'item-2', weight: 10 },
    { value: 'item-3', weight: 12 },
    { value: 'item-4', weight: 7 },
    { value: 'item-5', weight: 9 },
    { value: 'item-6', weight: 6 },
  ];
  const mainIds = [
    { value: 'item-7', weight: 14 },
    { value: 'item-8', weight: 9 },
    { value: 'item-9', weight: 11 },
    { value: 'item-10', weight: 18 },
    { value: 'item-11', weight: 8 },
    { value: 'item-12', weight: 8 },
    { value: 'item-13', weight: 5 },
    { value: 'item-14', weight: 5 },
  ];
  const sideIds = [
    { value: 'item-15', weight: 20 },
    { value: 'item-16', weight: 8 },
    { value: 'item-17', weight: 10 },
    { value: 'item-18', weight: 5 },
    { value: 'item-19', weight: 7 },
  ];
  const dessertIds = [
    { value: 'item-28', weight: 10 },
    { value: 'item-29', weight: 7 },
    { value: 'item-30', weight: 6 },
  ];

  const drinkWeightsForHour = (hour: number) => {
    const coffeeMult = hour < 16 ? 2 : 1;
    const alcMult = hour < 16 ? 0.4 : 1;
    return [
      { value: 'item-20', weight: 6 * coffeeMult },
      { value: 'item-21', weight: 7 * coffeeMult },
      { value: 'item-22', weight: 4 * coffeeMult },
      { value: 'item-23', weight: 5 },
      { value: 'item-24', weight: 9 },
      { value: 'item-25', weight: 6 },
      { value: 'item-26', weight: 14 * alcMult },
      { value: 'item-27', weight: 16 * alcMult },
    ];
  };

  const voidReasons = [
    'Rang in wrong item',
    'Guest changed order',
    'Kitchen out of item',
    'Duplicate entry',
  ];

  const pickModifiersForItem = (item: MenuItem): OrderLineModifier[] => {
    const mods: OrderLineModifier[] = [];
    for (const gid of item.modifierGroupIds) {
      const grp = modGroupMap.get(gid);
      if (!grp) continue;
      if (gid === 'mod-steak-temp') {
        const optId = pickWeighted(rng, [
          { value: 'opt-med-rare', weight: 50 },
          { value: 'opt-med', weight: 25 },
          { value: 'opt-rare', weight: 15 },
          { value: 'opt-med-well', weight: 10 },
        ]);
        const opt = grp.options.find((o) => o.id === optId)!;
        mods.push({ groupId: grp.id, groupName: grp.name, optionId: opt.id, optionName: opt.name, priceDeltaCents: opt.priceDeltaCents });
      } else if (grp.minRequired > 0) {
        const opt = grp.options[Math.floor(rng() * grp.options.length)];
        mods.push({ groupId: grp.id, groupName: grp.name, optionId: opt.id, optionName: opt.name, priceDeltaCents: opt.priceDeltaCents });
      } else if (rng() < 0.15) {
        const opt = grp.options[Math.floor(rng() * grp.options.length)];
        mods.push({ groupId: grp.id, groupName: grp.name, optionId: opt.id, optionName: opt.name, priceDeltaCents: opt.priceDeltaCents });
      }
    }
    return mods;
  };

  const createSeedLine = (
    id: string,
    item: MenuItem,
    quantity: number,
    mods: OrderLineModifier[],
    addedAtIso: string,
    sentAtIso: string,
    bumpedAtIso: string | null,
    dayOfWeek: number,
    openHour: number,
    openMin: number,
    lineNote = ''
  ): OrderLine => {
    const delta = mods.reduce((s, m) => s + m.priceDeltaCents, 0);
    const unitPrice = item.priceCents + delta;
    const totalMinutes = openHour * 60 + openMin;

    let lineDiscountType: OrderLine['lineDiscountType'] = 'none';
    let lineDiscountKind: OrderLine['lineDiscountKind'] = null;
    let lineDiscountValue = 0;
    let lineDiscountLabel: string | null = null;
    let lineDiscountRuleId: string | null = null;

    if (dayOfWeek >= 1 && dayOfWeek <= 5 && totalMinutes >= 15 * 60 && totalMinutes < 18 * 60) {
      if (item.category === 'drinks') {
        lineDiscountType = 'happy_hour';
        lineDiscountKind = 'percent';
        lineDiscountValue = 25;
        lineDiscountLabel = 'Happy hour 25%';
        lineDiscountRuleId = 'hh-drinks';
      } else if (item.id === 'item-1' || item.id === 'item-3' || item.id === 'item-15') {
        lineDiscountType = 'happy_hour';
        lineDiscountKind = 'amount';
        lineDiscountValue = 300;
        lineDiscountLabel = 'Happy hour $3 off';
        lineDiscountRuleId = 'hh-bites';
      }
    } else if (
      (dayOfWeek === 4 || dayOfWeek === 5 || dayOfWeek === 6) &&
      totalMinutes >= 21 * 60 + 30 &&
      totalMinutes < 23 * 60 &&
      item.category === 'desserts'
    ) {
      lineDiscountType = 'happy_hour';
      lineDiscountKind = 'percent';
      lineDiscountValue = 50;
      lineDiscountLabel = 'Late-night desserts 50%';
      lineDiscountRuleId = 'late-desserts';
    }

    return {
      id,
      menuItemId: item.id,
      nameSnapshot: item.name,
      basePriceCentsSnapshot: item.priceCents,
      quantity,
      selectedModifiers: mods,
      unitPriceCentsSnapshot: unitPrice,
      lineTotalCents: unitPrice * quantity,
      station: item.station,
      addedAt: addedAtIso,
      sent: true,
      sentAt: sentAtIso,
      bumpedAt: bumpedAtIso,
      voided: false,
      voidReason: null,
      voidedAt: null,
      lineNote,
      lineDiscountType,
      lineDiscountKind,
      lineDiscountValue,
      lineDiscountLabel,
      lineDiscountRuleId,
      lineDiscountCents: 0,
      compReason: null,
      approvedBy: null,
    };
  };

  let nextOrdNum = 1001;
  let lineCounter = 1;
  let payCounter = 1;
  let refCounter = 1;
  let discCounter = 1;
  let globalCheckSeq = 0;

  const orderHistory: Order[] = [];
  const shifts: Shift[] = [];

  const varianceCycle = [0, 0, -200, 150, 0, -50, 0];

  const generateDayChecks = (dayOffset: number, maxCloseBeforeNowMin?: number): Order[] => {
    const dayDate = addDays(todayMidnight, dayOffset);
    const dow = dayDate.getDay();
    const targetCount = checksByWeekday[dow];
    const dayChecks: Array<{
      openTotalMin: number;
      closeTotalMin: number;
      isTakeaway: boolean;
      guests: number;
      tableNumber: number | null;
      hour: number;
      min: number;
    }> = [];

    for (let i = 0; i < targetCount; i++) {
      const hour = pickWeighted(rng, hourWeights);
      const min = Math.floor(rng() * 60);
      const openTotalMin = hour * 60 + min;
      const isTakeaway = rng() < 0.18;
      const guests = isTakeaway ? (rng() < 0.7 ? 1 : 2) : pickWeighted(rng, partyWeights);
      const dur = isTakeaway
        ? 15 + Math.floor(rng() * 11)
        : 45 + Math.floor(rng() * 51);
      const closeTotalMin = openTotalMin + dur;

      if (maxCloseBeforeNowMin !== undefined) {
        if (openTotalMin < 11 * 60 || closeTotalMin > maxCloseBeforeNowMin) {
          continue;
        }
      }

      let tableNumber: number | null = null;
      if (!isTakeaway) {
        const eligibleTables = initialTables.filter((t) => t.capacity >= guests);
        tableNumber = eligibleTables[Math.floor(rng() * eligibleTables.length)].number;
      }

      dayChecks.push({
        openTotalMin,
        closeTotalMin,
        isTakeaway,
        guests,
        tableNumber,
        hour,
        min,
      });
    }

    dayChecks.sort((a, b) => a.openTotalMin - b.openTotalMin);

    const compIdx = dayChecks.findIndex((c) => !c.isTakeaway);
    const dayOrders: Order[] = [];

    dayChecks.forEach((slot, idx) => {
      globalCheckSeq++;
      const ordNum = nextOrdNum++;
      const ordId = `ord-${ordNum}`;
      const orderNumber = `ORD-${ordNum}`;
      const shiftId = dayOffset < 0 ? `shift-hist-${dayOffset}` : 'shift-today';

      const openIso = atMin(dayOffset, slot.openTotalMin);
      const addedIso = atMin(dayOffset, slot.openTotalMin + 2);
      const sentIso = atMin(dayOffset, slot.openTotalMin + 4);
      const closeIso = atMin(dayOffset, slot.closeTotalMin);
      const payIso = atMin(dayOffset, slot.closeTotalMin - 2);

      const isMorning = slot.hour < 16;
      const op = isMorning
        ? idx % 2 === 0
          ? initialOperators[0]
          : initialOperators[2]
        : idx % 2 === 0
        ? initialOperators[1]
        : initialOperators[3];

      const cust = rng() < 0.22 ? customers[Math.floor(rng() * customers.length)] : null;

      const rawItems: Array<{ item: MenuItem; mods: OrderLineModifier[] }> = [];
      for (let g = 0; g < slot.guests; g++) {
        if (rng() < 0.85) {
          const item = menuMap.get(pickWeighted(rng, mainIds))!;
          rawItems.push({ item, mods: pickModifiersForItem(item) });
        } else {
          const item = menuMap.get(pickWeighted(rng, starterIds))!;
          rawItems.push({ item, mods: pickModifiersForItem(item) });
        }
      }

      const sharedCount = Math.round(slot.guests / 2);
      for (let s = 0; s < sharedCount; s++) {
        if (rng() < 0.5) {
          const item = menuMap.get(pickWeighted(rng, starterIds))!;
          rawItems.push({ item, mods: pickModifiersForItem(item) });
        }
      }

      const mainCount = rawItems.filter((r) => r.item.category === 'mains').length;
      for (let m = 0; m < mainCount; m++) {
        if (rng() < 0.4) {
          const item = menuMap.get(pickWeighted(rng, sideIds))!;
          rawItems.push({ item, mods: pickModifiersForItem(item) });
        }
      }

      const drinkCount = Math.max(1, Math.round(slot.guests * 1.1));
      const dWeights = drinkWeightsForHour(slot.hour);
      const primaryDrink = menuMap.get(pickWeighted(rng, dWeights))!;
      const secondaryDrink = drinkCount > 2 ? menuMap.get(pickWeighted(rng, dWeights))! : primaryDrink;
      for (let d = 0; d < drinkCount; d++) {
        const item = d % 2 === 0 ? primaryDrink : secondaryDrink;
        rawItems.push({ item, mods: pickModifiersForItem(item) });
      }

      for (let g = 0; g < slot.guests; g++) {
        if (rng() < 0.3) {
          const item = menuMap.get(pickWeighted(rng, dessertIds))!;
          rawItems.push({ item, mods: pickModifiersForItem(item) });
        }
      }

      // Merge identical items without modifiers
      const merged: OrderLine[] = [];
      const noModMap = new Map<string, OrderLine>();
      for (const entry of rawItems) {
        const bumpMin = 6 + Math.floor(rng() * 13);
        const bumpedIso = atMin(dayOffset, slot.openTotalMin + 4 + bumpMin);
        if (entry.mods.length === 0) {
          const existing = noModMap.get(entry.item.id);
          if (existing) {
            existing.quantity += 1;
            existing.lineTotalCents = existing.unitPriceCentsSnapshot * existing.quantity;
            continue;
          }
        }
        const line = createSeedLine(
          `line-${lineCounter++}`,
          entry.item,
          1,
          entry.mods,
          addedIso,
          sentIso,
          bumpedIso,
          dow,
          slot.hour,
          slot.min
        );
        if (entry.mods.length === 0) {
          noModMap.set(entry.item.id, line);
        }
        merged.push(line);
      }

      // 1 comp per day
      if (idx === compIdx) {
        const compCandidate =
          merged.find((l) => {
            const m = menuMap.get(l.menuItemId);
            return m && (m.category === 'mains' || m.category === 'desserts');
          }) || merged[0];
        if (compCandidate) {
          const reason =
            initialSettings.compReasons[
              Math.floor(rng() * initialSettings.compReasons.length)
            ];
          compCandidate.lineDiscountType = 'comp';
          compCandidate.lineDiscountKind = null;
          compCandidate.lineDiscountValue = 0;
          compCandidate.lineDiscountLabel = `Comp: ${reason}`;
          compCandidate.compReason = reason;
          compCandidate.approvedBy = isMorning ? 'Elena Rostova' : 'Marcus Vance';
        }
      }

      // 3% voided line
      if (rng() < 0.03) {
        const vItem = menuMap.get(pickWeighted(rng, starterIds))!;
        const vLine = createSeedLine(
          `line-${lineCounter++}`,
          vItem,
          1,
          [],
          addedIso,
          sentIso,
          null,
          dow,
          slot.hour,
          slot.min
        );
        vLine.voided = true;
        vLine.voidReason = voidReasons[Math.floor(rng() * voidReasons.length)];
        vLine.voidedAt = atMin(dayOffset, slot.openTotalMin + 7);
        merged.push(vLine);
      }

      const orderDiscounts: OrderDiscount[] = [];
      const prelimSubtotal = merged
        .filter((l) => !l.voided && l.lineDiscountType !== 'comp')
        .reduce((s, l) => s + l.lineTotalCents, 0);

      const dRoll = rng();
      if (dRoll < 0.05) {
        orderDiscounts.push({
          id: `od-${discCounter++}`,
          ruleId: 'neighbor-10',
          name: 'Neighbor 10%',
          kind: 'percent',
          value: 10,
          source: 'manual',
          couponCode: null,
          reason: 'Regular',
          approvedBy: null,
          appliedAt: payIso,
          amountCents: 0,
          note: null,
        });
      } else if (dRoll < 0.065) {
        orderDiscounts.push({
          id: `od-${discCounter++}`,
          ruleId: 'industry-15',
          name: 'Industry 15%',
          kind: 'percent',
          value: 15,
          source: 'manual',
          couponCode: null,
          reason: 'Industry',
          approvedBy: isMorning ? 'Elena Rostova' : 'Marcus Vance',
          appliedAt: payIso,
          amountCents: 0,
          note: null,
        });
      } else if (dRoll < 0.095 && prelimSubtotal >= 4000) {
        orderDiscounts.push({
          id: `od-${discCounter++}`,
          ruleId: 'welcome10',
          name: 'WELCOME10',
          kind: 'percent',
          value: 10,
          source: 'coupon',
          couponCode: 'WELCOME10',
          reason: 'Coupon WELCOME10',
          approvedBy: null,
          appliedAt: payIso,
          amountCents: 0,
          note: null,
        });
      }

      let order: Order = {
        id: ordId,
        orderNumber,
        type: slot.isTakeaway ? 'takeaway' : 'dine_in',
        tableNumber: slot.tableNumber,
        guestCount: slot.guests,
        customerId: cust ? cust.id : null,
        customerName: cust ? cust.name : null,
        operatorId: op.id,
        operatorName: op.name,
        shiftId,
        serviceStatus: 'closed',
        paymentStatus: 'paid',
        openedAt: openIso,
        sentAt: sentIso,
        closedAt: closeIso,
        lines: merged,
        prepNote: '',
        internalNote: '',
        orderDiscounts,
        subtotalCents: 0,
        lineDiscountCents: 0,
        compCents: 0,
        happyHourCents: 0,
        orderDiscountCents: 0,
        discountCents: 0,
        serviceChargeCents: 0,
        taxCents: 0,
        totalDueCents: 0,
        amountPaidCents: 0,
        refundedAmountCents: 0,
        payments: [],
        refunds: [],
        timeline: [],
        reservationId: null,
      };

      order = recalculateOrderTotals(order, initialSettings, menuMap, discountRuleMap);

      const isCash = rng() < 0.28;
      let payment: PaymentRecord;
      if (isCash) {
        const total = order.totalDueCents;
        const step = total < 2000 ? 500 : 2000;
        const tendered = Math.ceil(total / step) * step;
        payment = {
          id: `pay-${payCounter++}`,
          timestamp: payIso,
          shiftId,
          method: 'cash',
          amountCents: total,
          tenderedCents: tendered,
          changeDueCents: Math.max(0, tendered - total),
          operatorId: op.id,
          operatorName: op.name,
        };
      } else {
        payment = {
          id: `pay-${payCounter++}`,
          timestamp: payIso,
          shiftId,
          method: 'card_demo',
          amountCents: order.totalDueCents,
          operatorId: op.id,
          operatorName: op.name,
        };
      }
      order.payments.push(payment);

      if (globalCheckSeq % 90 === 0) {
        const refLine = order.lines.find((l) => !l.voided && l.lineTotalCents > 0);
        if (refLine) {
          const refAmt = Math.min(
            order.totalDueCents,
            Math.max(100, refLine.lineTotalCents - refLine.lineDiscountCents)
          );
          const refund: RefundRecord = {
            id: `ref-${refCounter++}`,
            timestamp: closeIso,
            shiftId,
            amountCents: refAmt,
            method: 'card_demo',
            reason: 'Guest satisfaction',
            operatorId: isMorning ? 'op-1' : 'op-2',
            operatorName: isMorning ? 'Elena Rostova' : 'Marcus Vance',
          };
          order.refunds.push(refund);
        }
      }

      const payLabel = isCash ? 'Cash' : 'Card';
      order.timeline = [
        { timestamp: openIso, description: 'Order opened', operatorName: op.name },
        {
          timestamp: payIso,
          description: `Paid ${(order.totalDueCents / 100).toFixed(2)} by ${payLabel}`,
          operatorName: op.name,
        },
        { timestamp: closeIso, description: 'Order closed', operatorName: op.name },
      ];

      order = recalculateOrderTotals(order, initialSettings, menuMap, discountRuleMap);
      dayOrders.push(order);
    });

    return dayOrders;
  };

  for (let dayOffset = -14; dayOffset <= -1; dayOffset++) {
    const dayOrders = generateDayChecks(dayOffset);
    orderHistory.push(...dayOrders);

    const manager = Math.abs(dayOffset) % 2 === 0 ? initialOperators[0] : initialOperators[1];
    const cashSalesCents = dayOrders.reduce(
      (s, o) => s + o.payments.filter((p) => p.method === 'cash').reduce((ps, p) => ps + p.amountCents, 0),
      0
    );
    const cashRefundsCents = dayOrders.reduce(
      (s, o) => s + o.refunds.filter((r) => r.method === 'cash').reduce((rs, r) => rs + r.amountCents, 0),
      0
    );
    const hasIcePaidOut = dayOffset === -9 || dayOffset === -3;
    const paidOutCents = hasIcePaidOut ? 3500 : 0;
    const openingFloatCents = 20000;
    const expectedCashCents =
      openingFloatCents + cashSalesCents - cashRefundsCents - paidOutCents;
    const variance = varianceCycle[(dayOffset + 14) % varianceCycle.length];
    const countedCashCents = expectedCashCents + variance;

    shifts.push({
      id: `shift-hist-${dayOffset}`,
      operatorId: manager.id,
      operatorName: manager.name,
      openedAt: at(dayOffset, '10:30'),
      closedAt: at(dayOffset, '23:15'),
      openingFloatCents,
      status: 'closed',
      cashSalesCents,
      cashRefundsCents,
      paidInCents: 0,
      paidOutCents,
      expectedCashCents,
      countedCashCents,
      varianceCents: variance,
      varianceNote: variance === 0 ? 'Balanced' : 'Counted twice, recorded variance',
      movements: hasIcePaidOut
        ? [
            {
              id: `mov-ice-${dayOffset}`,
              timestamp: at(dayOffset, '18:15'),
              type: 'paid_out',
              amountCents: 3500,
              reason: 'Bags of ice',
              operatorId: manager.id,
              operatorName: manager.name,
            },
          ]
        : [],
    });
  }

  // Today's closed orders
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const todayClosed = generateDayChecks(0, nowMinutes - 60);

  const todayCashSales = todayClosed.reduce(
    (s, o) => s + o.payments.filter((p) => p.method === 'cash').reduce((ps, p) => ps + p.amountCents, 0),
    0
  );
  const todayShiftOpenIso =
    at(0, '10:30') < ago(45) ? at(0, '10:30') : ago(45);

  const todayShift: Shift = {
    id: 'shift-today',
    operatorId: initialOperators[0].id,
    operatorName: initialOperators[0].name,
    openedAt: todayShiftOpenIso,
    closedAt: null,
    openingFloatCents: 20000,
    status: 'open',
    cashSalesCents: todayCashSales,
    cashRefundsCents: 0,
    paidInCents: 0,
    paidOutCents: 0,
    expectedCashCents: 20000 + todayCashSales,
    countedCashCents: null,
    varianceCents: null,
    varianceNote: null,
    movements: [],
  };

  // Live orders L1-L6
  const makeLiveLine = (
    itemId: string,
    qty: number,
    sentAgoMin: number | null,
    bumpedAgoMin: number | null,
    mods: OrderLineModifier[] = [],
    note = ''
  ): OrderLine => {
    const item = menuMap.get(itemId)!;
    const delta = mods.reduce((s, m) => s + m.priceDeltaCents, 0);
    const unit = item.priceCents + delta;
    const sent = sentAgoMin !== null;
    const sentIso = sent ? ago(sentAgoMin) : null;
    const addedIso = sent ? ago(sentAgoMin! + 1) : ago(1);
    return {
      id: `line-live-${lineCounter++}`,
      menuItemId: item.id,
      nameSnapshot: item.name,
      basePriceCentsSnapshot: item.priceCents,
      quantity: qty,
      selectedModifiers: mods,
      unitPriceCentsSnapshot: unit,
      lineTotalCents: unit * qty,
      station: item.station,
      addedAt: addedIso,
      sent,
      sentAt: sentIso,
      bumpedAt: bumpedAgoMin !== null ? ago(bumpedAgoMin) : null,
      voided: false,
      voidReason: null,
      voidedAt: null,
      lineNote: note,
      lineDiscountType: 'none',
      lineDiscountKind: null,
      lineDiscountValue: 0,
      lineDiscountLabel: null,
      lineDiscountRuleId: null,
      lineDiscountCents: 0,
      compReason: null,
      approvedBy: null,
    };
  };

  const modOption = (groupId: string, optionId: string): OrderLineModifier => {
    const g = modGroupMap.get(groupId)!;
    const o = g.options.find((opt) => opt.id === optionId)!;
    return {
      groupId: g.id,
      groupName: g.name,
      optionId: o.id,
      optionName: o.name,
      priceDeltaCents: o.priceDeltaCents,
    };
  };

  const buildLiveOrder = (cfg: {
    tableNumber: number | null;
    type: 'dine_in' | 'takeaway';
    guests: number;
    customer: Customer | null;
    op: Operator;
    sentAgo: number;
    serviceStatus: Order['serviceStatus'];
    prepNote?: string;
    lines: OrderLine[];
    halfPaid?: boolean;
  }): Order => {
    const num = nextOrdNum++;
    const ord: Order = {
      id: `ord-${num}`,
      orderNumber: `ORD-${num}`,
      type: cfg.type,
      tableNumber: cfg.tableNumber,
      guestCount: cfg.guests,
      customerId: cfg.customer ? cfg.customer.id : null,
      customerName: cfg.customer ? cfg.customer.name : null,
      operatorId: cfg.op.id,
      operatorName: cfg.op.name,
      shiftId: 'shift-today',
      serviceStatus: cfg.serviceStatus,
      paymentStatus: 'unpaid',
      openedAt: ago(cfg.sentAgo + 3),
      sentAt: ago(cfg.sentAgo),
      closedAt: null,
      lines: cfg.lines,
      prepNote: cfg.prepNote || '',
      internalNote: '',
      orderDiscounts: [],
      subtotalCents: 0,
      lineDiscountCents: 0,
      compCents: 0,
      happyHourCents: 0,
      orderDiscountCents: 0,
      discountCents: 0,
      serviceChargeCents: 0,
      taxCents: 0,
      totalDueCents: 0,
      amountPaidCents: 0,
      refundedAmountCents: 0,
      payments: [],
      refunds: [],
      timeline: [
        { timestamp: ago(cfg.sentAgo + 3), description: 'Order opened', operatorName: cfg.op.name },
        { timestamp: ago(cfg.sentAgo), description: 'Order sent to kitchen', operatorName: cfg.op.name },
      ],
      reservationId: null,
    };

    const calc = recalculateOrderTotals(ord, initialSettings, menuMap, discountRuleMap);
    if (cfg.halfPaid) {
      const half = Math.floor(calc.totalDueCents / 2);
      calc.payments.push({
        id: `pay-${payCounter++}`,
        timestamp: ago(20),
        shiftId: 'shift-today',
        method: 'card_demo',
        amountCents: half,
        operatorId: cfg.op.id,
        operatorName: cfg.op.name,
      });
      return recalculateOrderTotals(calc, initialSettings, menuMap, discountRuleMap);
    }
    return calc;
  };

  // L1: T2
  const l1 = buildLiveOrder({
    tableNumber: 2,
    type: 'dine_in',
    guests: 2,
    customer: customers[0],
    op: initialOperators[0],
    sentAgo: 4,
    serviceStatus: 'sent',
    prepNote: 'Gluten sensitivity: clean tongs for the burrata',
    lines: [
      makeLiveLine('item-2', 1, 4, null, [], 'Balsamic on the side please'),
      makeLiveLine('item-7', 1, 4, null),
      makeLiveLine('item-24', 1, 4, null),
    ],
  });

  // L2: T4
  const l2 = buildLiveOrder({
    tableNumber: 4,
    type: 'dine_in',
    guests: 4,
    customer: customers[3],
    op: initialOperators[0],
    sentAgo: 52,
    serviceStatus: 'served',
    halfPaid: true,
    lines: [
      makeLiveLine('item-10', 2, 52, 38, [modOption('mod-bread', 'opt-brioche'), modOption('mod-add-ons', 'opt-bacon')]),
      makeLiveLine('item-15', 2, 52, 38, [], 'Extra crispy'),
      makeLiveLine('item-26', 2, 52, 38),
    ],
  });

  // L3: T12
  const l3 = buildLiveOrder({
    tableNumber: 12,
    type: 'dine_in',
    guests: 3,
    customer: null,
    op: initialOperators[2],
    sentAgo: 11,
    serviceStatus: 'preparing',
    lines: [
      makeLiveLine('item-5', 1, 11, 5, [modOption('mod-dressing', 'opt-caesar')]),
      makeLiveLine('item-6', 1, 11, 5),
      makeLiveLine('item-9', 1, 11, null),
      makeLiveLine('item-12', 1, 11, null),
      makeLiveLine('item-23', 3, 11, 5),
    ],
  });

  // L4: T6
  const l4 = buildLiveOrder({
    tableNumber: 6,
    type: 'dine_in',
    guests: 5,
    customer: customers[9],
    op: initialOperators[1],
    sentAgo: 17,
    serviceStatus: 'preparing',
    prepNote: 'Birthday at this table: hold desserts until called',
    lines: [
      makeLiveLine('item-8', 2, 17, null, [modOption('mod-steak-temp', 'opt-med-rare')]),
      makeLiveLine('item-11', 1, 17, null),
      makeLiveLine('item-14', 1, 17, null),
      makeLiveLine('item-13', 1, 17, null),
      makeLiveLine('item-17', 2, 17, null),
      makeLiveLine('item-16', 1, 17, null),
      makeLiveLine('item-27', 2, 17, 12),
      makeLiveLine('item-3', 1, 17, 10),
    ],
  });

  // L5: Takeaway
  const l5 = buildLiveOrder({
    tableNumber: null,
    type: 'takeaway',
    guests: 1,
    customer: customers[1],
    op: initialOperators[3],
    sentAgo: 2,
    serviceStatus: 'sent',
    prepNote: 'Extra napkins',
    lines: [
      makeLiveLine('item-15', 2, 2, null),
      makeLiveLine('item-3', 1, 2, null),
      makeLiveLine('item-22', 1, 2, null, [modOption('mod-milk', 'opt-oat-milk')]),
    ],
  });

  // L6: T3 (current register order)
  const l6 = buildLiveOrder({
    tableNumber: 3,
    type: 'dine_in',
    guests: 2,
    customer: null,
    op: initialOperators[0],
    sentAgo: 1,
    serviceStatus: 'sent',
    lines: [
      makeLiveLine('item-1', 1, 1, null),
      makeLiveLine('item-12', 1, null, null),
      makeLiveLine('item-25', 2, null, null),
    ],
  });

  const liveOrders = [l1, l2, l3, l4, l5, l6];
  const todayOrders = [...todayClosed, ...liveOrders];

  const liveByTable = new Map<number, Order>([
    [2, l1],
    [4, l2],
    [12, l3],
    [6, l4],
    [3, l6],
  ]);

  const tables: RestaurantTable[] = initialTables.map((t) => {
    const live = liveByTable.get(t.number);
    if (live) {
      return {
        ...t,
        status: 'seated',
        currentOrderId: live.id,
        currentGuestCount: live.guestCount,
        seatedAt: live.openedAt,
      };
    }
    return { ...t };
  });

  // Stock log seed (4.5)
  const soldTodayByItem = new Map<string, number>();
  for (const ord of todayOrders) {
    for (const line of ord.lines) {
      if (!line.sent || line.voided) continue;
      soldTodayByItem.set(
        line.menuItemId,
        (soldTodayByItem.get(line.menuItemId) || 0) + line.quantity
      );
    }
  }

  const stockLog: StockLogEntry[] = [];
  let logSeq = 1;
  for (const item of initialMenuItems) {
    if (!item.trackStock) continue;
    const sold = soldTodayByItem.get(item.id) || 0;
    const opening = item.stockOnHand + sold;
    stockLog.push({
      id: `slog-${logSeq++}`,
      timestamp: todayShiftOpenIso,
      menuItemId: item.id,
      itemName: item.name,
      change: opening,
      balanceAfter: opening,
      reason: 'opening',
      note: 'Opening count',
      operatorName: 'Elena Rostova',
    });
    if (sold > 0) {
      stockLog.push({
        id: `slog-${logSeq++}`,
        timestamp: ago(1),
        menuItemId: item.id,
        itemName: item.name,
        change: -sold,
        balanceAfter: item.stockOnHand,
        reason: 'sale',
        note: 'Service so far',
        operatorName: 'Elena Rostova',
      });
    }
    if (item.id === 'item-30') {
      stockLog.push({
        id: `slog-${logSeq++}`,
        timestamp: sold > 0 ? plusMin(ago(1), 1) : todayShiftOpenIso,
        menuItemId: item.id,
        itemName: item.name,
        change: 0,
        balanceAfter: 0,
        reason: 'auto_86',
        note: 'Sold out: auto-86 at zero',
        operatorName: 'Elena Rostova',
      });
    }
  }

  stockLog.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  // Reservations (4.6)
  const todayKey = dateKey(todayMidnight);
  const tomorrowKey = dateKey(addDays(todayMidnight, 1));

  const todayResSpecs: Array<{
    time: string;
    guestName: string;
    partySize: number;
    tableId: string | null;
    notes: string;
    customerId: string | null;
    durationMin?: 60 | 90 | 120;
  }> = [
    { time: '12:00', guestName: 'Ines Lindqvist', partySize: 2, tableId: 'tbl-7', notes: 'Window if possible', customerId: null },
    { time: '12:30', guestName: 'Haruto Tanaka', partySize: 3, tableId: 'tbl-13', notes: '', customerId: null },
    { time: '13:15', guestName: 'Eleanor Brooks', partySize: 2, tableId: 'tbl-1', notes: 'Gluten sensitivity', customerId: 'cust-1' },
    { time: '17:30', guestName: 'Camille Moreau', partySize: 2, tableId: 'tbl-11', notes: 'Patio', customerId: null },
    { time: '18:00', guestName: 'Minh Nguyen', partySize: 4, tableId: 'tbl-3', notes: '', customerId: null },
    { time: '18:30', guestName: 'Sophia Martinez', partySize: 2, tableId: 'tbl-7', notes: 'Pinot slightly chilled', customerId: 'cust-3' },
    { time: '19:00', guestName: 'Declan Brennan', partySize: 5, tableId: 'tbl-14', notes: 'Stroller', customerId: null },
    { time: '19:30', guestName: 'Ada Okafor', partySize: 4, tableId: 'tbl-6', notes: 'Anniversary', customerId: null },
    { time: '19:30', guestName: 'Lucas Rossi', partySize: 2, tableId: 'tbl-2', notes: 'Tagliatelle regular', customerId: 'cust-12' },
    { time: '20:00', guestName: 'Yara Haddad', partySize: 6, tableId: 'tbl-8', notes: 'Two vegetarians', customerId: null },
    { time: '20:15', guestName: 'Tom Alvarez', partySize: 2, tableId: null, notes: '', customerId: null },
    { time: '21:00', guestName: 'Zoe Washington', partySize: 6, tableId: 'tbl-14', notes: 'Book club', customerId: 'cust-13', durationMin: 120 },
    { time: '21:00', guestName: 'Priya Raman', partySize: 2, tableId: 'tbl-1', notes: '', customerId: null },
    { time: '21:30', guestName: 'Gabriel Santos', partySize: 4, tableId: 'tbl-13', notes: '', customerId: 'cust-8' },
  ];

  let arrivedAssigned = false;
  let resSeq = 1;
  const reservations: Reservation[] = todayResSpecs.map((spec, i) => {
    const startIso = at(0, spec.time);
    const startMs = new Date(startIso).getTime();
    const dur = spec.durationMin || 90;
    const endMs = startMs + dur * 60000;
    const nowMs = now.getTime();

    let status: ReservationStatus = 'booked';
    let createdAt = at(-2, '14:00');
    let notes = spec.notes;
    let arrivedAt: string | null = null;
    let seatedAt: string | null = null;

    if (spec.guestName === 'Camille Moreau') {
      status = 'cancelled';
      createdAt = at(-3, '11:20');
      notes = 'Cancelled by phone';
    } else if (spec.guestName === 'Haruto Tanaka' && nowMs > startMs + 30 * 60000) {
      status = 'no_show';
    } else if (endMs <= nowMs) {
      status = 'seated';
      arrivedAt = new Date(startMs + 2 * 60000).toISOString();
      seatedAt = new Date(startMs + 5 * 60000).toISOString();
    } else if (!arrivedAssigned && startMs <= nowMs + 20 * 60000 && startMs >= nowMs - 25 * 60000) {
      status = 'arrived';
      arrivedAssigned = true;
      arrivedAt = new Date(Math.min(nowMs - 3 * 60000, startMs + 2 * 60000)).toISOString();
    }

    return {
      id: `res-${resSeq++}`,
      guestName: spec.guestName,
      phone: `555-${String(100 + i).padStart(4, '0')}`,
      partySize: spec.partySize,
      date: todayKey,
      time: spec.time,
      durationMin: dur,
      tableId: spec.tableId,
      status,
      notes,
      customerId: spec.customerId,
      createdAt,
      arrivedAt,
      seatedAt,
      orderId: null,
    };
  });

  const tomorrowSpecs: Array<{
    time: string;
    guestName: string;
    partySize: number;
    customerId: string | null;
    notes: string;
  }> = [
    { time: '12:15', guestName: 'Ines Lindqvist', partySize: 2, customerId: null, notes: '' },
    { time: '18:00', guestName: 'Benjamin Chen', partySize: 2, customerId: 'cust-6', notes: 'Espresso after dinner' },
    { time: '19:00', guestName: 'Maya Lin', partySize: 3, customerId: 'cust-11', notes: '' },
    { time: '19:45', guestName: 'Noor Haddad', partySize: 4, customerId: null, notes: '' },
    { time: '20:30', guestName: 'Olivia Wright', partySize: 2, customerId: 'cust-9', notes: 'Patio' },
  ];

  tomorrowSpecs.forEach((spec, idx) => {
    reservations.push({
      id: `res-${resSeq++}`,
      guestName: spec.guestName,
      phone: `555-${String(200 + idx).padStart(4, '0')}`,
      partySize: spec.partySize,
      date: tomorrowKey,
      time: spec.time,
      durationMin: 90,
      tableId: null,
      status: 'booked',
      notes: spec.notes,
      customerId: spec.customerId,
      createdAt: at(-1, '16:00'),
      arrivedAt: null,
      seatedAt: null,
      orderId: null,
    });
  });

  const waitlist: WaitlistEntry[] = [
    {
      id: 'wl-1',
      guestName: 'Jonah Price',
      phone: '555-310-1102',
      partySize: 2,
      addedAt: ago(4),
      quotedMinutes: 15,
      status: 'waiting',
      notifiedAt: null,
      seatedAt: null,
      tableId: null,
      notes: 'Bar seats OK',
    },
    {
      id: 'wl-2',
      guestName: 'Rosa Delgado',
      phone: '555-310-4418',
      partySize: 4,
      addedAt: ago(11),
      quotedMinutes: 25,
      status: 'notified',
      notifiedAt: ago(2),
      seatedAt: null,
      tableId: null,
      notes: '',
    },
    {
      id: 'wl-3',
      guestName: 'Sam Whitfield',
      phone: '555-310-8890',
      partySize: 3,
      addedAt: ago(23),
      quotedMinutes: 20,
      status: 'waiting',
      notifiedAt: null,
      seatedAt: null,
      tableId: null,
      notes: '',
    },
  ];

  return {
    settings: {
      ...initialSettings,
      nextReceiptNumber: 1001,
    },
    operators: [
      { id: 'op-owner', name: 'Owner', initials: 'OW', active: true, role: 'manager', pin: '1234' },
    ],
    categories: [] as Category[],
    modifierGroups: [] as ModifierGroup[],
    menuItems: [] as MenuItem[],
    tables: [] as RestaurantTable[],
    customers: [] as Customer[],
    orders: [] as Order[],
    orderHistory: [] as Order[],
    shifts: [] as Shift[],
    reservations: [] as Reservation[],
    waitlist: [] as WaitlistEntry[],
    discountRules: [] as DiscountRule[],
    stockLog: [] as StockLogEntry[],
    currentRegisterOrderId: '',
  };
}
