"""Seed Cafe Wheat menu from ARTISAN PIZZAS.docx (priced items only, no images — ready for upload).

Usage (from backend/):
    python -m scripts.seed_cafe_wheat_menu
"""
from sqlalchemy import delete, select

from app.db import Base, SessionLocal, engine
from app.models import Category, MenuItem, OrderItem, Outlet
from scripts.seed import ensure_columns, seed_initial_data

# (category_name, color, [(shortcode, name, is_veg, price, variants), ...])
CAFE_WHEAT_MENU: list[tuple[str, str, list[tuple[str, str, bool, float, list[dict]]]]] = [
    (
        "Veg Pizza",
        "#256044",
        [
            ("VP1", "The Italian Classic", True, 179, []),
            ("VP2", "Mediterranean Garden Pizza", True, 189, []),
            ("VP3", "Royal Paneer Delight", True, 219, []),
            ("VP4", "Mexican Fiesta Pizza", True, 199, []),
            ("VP5", "Exotic Harvest Pizza", True, 219, []),
            ("VP6", "Forest Mushroom Delight", True, 219, []),
            ("VP7", "The Vegetarian Signature", True, 249, []),
        ],
    ),
    (
        "Chicken Pizza",
        "#6E1414",
        [
            ("CP1", "Supreme Chicken Feast", False, 239, []),
            ("CP2", "Royal Tikka Pizza", False, 249, []),
            ("CP3", "Mexican Fiesta Chicken", False, 279, []),
            ("CP4", "Fiery Tandoori Delight", False, 269, []),
            ("CP5", "Smoky Barbecue Bliss", False, 269, []),
            ("CP6", "The Ultimate Crave Signature", False, 299, []),
            ("CP7", "Tandoori & BBQ Fusion", False, 299, []),
        ],
    ),
    (
        "Gourmet Burgers",
        "#8C2D19",
        [
            ("GB1", "Classic Garden Burger", True, 129, []),
            ("GB2", "Royal Paneer Burger", True, 169, []),
            ("GB3", "Golden Crunch Chicken Burger", False, 169, []),
            ("GB4", "Signature Grilled Chicken Burger", False, 179, []),
        ],
    ),
    (
        "Crispy Chicken Bites",
        "#A33B20",
        [
            ("CB1", "Crispy Chicken Delights", False, 239, []),
            ("CB2", "Crispy Chicken Tenders", False, 189, [{"name": "5 pcs", "price": 189}, {"name": "8 pcs", "price": 299}]),
            ("CB3", "Signature Golden Fried Chicken", False, 249, [{"name": "2 pcs", "price": 249}, {"name": "4 pcs", "price": 349}]),
            ("CB4", "Golden Chicken Nuggets", False, 239, []),
            ("CB5", "Crunchy Chicken Popcorn", False, 219, []),
            ("CB6", "Signature Crispy Wings", False, 189, [{"name": "5 pcs", "price": 189}, {"name": "8 pcs", "price": 299}]),
            ("CB7", "Fiery BBQ Chicken Wings", False, 249, []),
        ],
    ),
    (
        "Gourmet Fries",
        "#B88635",
        [
            ("GF1", "Grilled Chicken Supreme Fries", False, 199, []),
            ("GF2", "Crave Signature Chicken Fries", False, 219, []),
            ("GF3", "Cheesy Indulgence Fries", True, 179, []),
            ("GF4", "Royal Paneer Loaded Fries", True, 199, []),
        ],
    ),
    (
        "Belgian Waffles",
        "#7C4A21",
        [
            ("BW1", "Belgian Golden Classic", True, 119, []),
            ("BW2", "Chocolate Chip Sensation", True, 139, []),
            ("BW3", "Rich Chocolate Indulgence", True, 149, []),
            ("BW4", "Strawberry Bliss", True, 139, []),
            ("BW5", "Nutella Royal Treat", True, 179, []),
            ("BW6", "Caramelised Banana Delight", True, 139, []),
            ("BW7", "Royal Nut Crunch", True, 199, []),
            ("BW8", "Nutella Banana Symphony", True, 189, []),
            ("BW9", "Double Chocolate Temptation", True, 199, []),
            ("BWA", "Berrylicious Belgian Waffle", True, 189, []),
            ("BWB", "Triple Chocolate Extravaganza", True, 229, []),
        ],
    ),
    (
        "Classic Milkshakes",
        "#5B3A29",
        [
            ("MS1", "Choco Bliss", True, 149, []),
            ("MS2", "Berry Blush", True, 139, []),
            ("MS3", "Oreo Crush", True, 159, []),
            ("MS4", "KitKat Crunch", True, 169, []),
            ("MS5", "Mango Mania", True, 139, []),
            ("MS6", "Butterscotch Delight", True, 149, []),
            ("MS7", "Berry Blast", True, 159, []),
            ("MS8", "Royal Dry Fruit Shake", True, 139, []),
        ],
    ),
    (
        "Signature Thickshakes",
        "#4A2511",
        [
            ("TS1", "Choco Overload", True, 179, []),
            ("TS2", "Strawberry Dream", True, 159, []),
            ("TS3", "Mango Madness", True, 159, []),
            ("TS4", "Oreo Extreme", True, 179, []),
            ("TS5", "KitKat Temptation", True, 199, []),
            ("TS6", "Butterscotch Royale", True, 149, []),
            ("TS7", "Berrylicious Thickshake", True, 169, []),
        ],
    ),
    (
        "Mojitos & Refreshers",
        "#1F5E4B",
        [
            ("MJ1", "Classic Mint Mojito", True, 89, []),
            ("MJ2", "Blue Lagoon", True, 99, []),
            ("MJ3", "Citrus Mint Cooler", True, 99, []),
            ("MJ4", "Watermelon Splash", True, 89, []),
        ],
    ),
]


CAFE_WHEAT_DESCRIPTIONS: dict[str, str] = {
    "The Italian Classic": "A timeless Italian favourite featuring a delicate tomato base, creamy mozzarella baked to golden perfection.",
    "Mediterranean Garden Pizza": "A colourful medley of fresh garden vegetables layered over rich pizza sauce and melted mozzarella for a delightful flavour experience.",
    "Royal Paneer Delight": "Soft, succulent paneer cubes combined with signature pizza sauce, premium cheese and aromatic seasonings.",
    "Mexican Fiesta Pizza": "A vibrant combination of fresh vegetables, zesty Mexican flavours, spicy seasonings and melted cheese.",
    "Exotic Harvest Pizza": "An indulgent selection of exotic vegetables, rich sauces and premium cheese, bringing together a delightful blend of textures and flavours.",
    "Forest Mushroom Delight": "A delicious combination of tender mushrooms, sweet golden corn, creamy mozzarella and veggies.",
    "The Vegetarian Signature": "Our exclusive vegetarian creation, generously topped with a delightful assortment of vegetables, signature sauces and premium cheese.",
    "Supreme Chicken Feast": "A generous combination of flavourful chicken toppings, rich pizza sauce and melted mozzarella, crafted for true chicken lovers.",
    "Royal Tikka Pizza": "Tender chicken tikka infused with aromatic Indian spices, layered over creamy cheese and our signature pizza base.",
    "Mexican Fiesta Chicken": "Juicy chicken, vibrant vegetables and bold Mexican-inspired seasonings come together in this flavour-packed pizza.",
    "Fiery Tandoori Delight": "A delicious fusion of smoky tandoori chicken, aromatic spices, rich sauces and melted cheese.",
    "Smoky Barbecue Bliss": "Tender chicken coated in a rich barbecue sauce, delivering a delicious balance of smoky, sweet and savoury flavours.",
    "The Ultimate Crave Signature": "Our exclusive signature chicken pizza, loaded with flavourful chicken, premium cheese and specially crafted house seasonings.",
    "Tandoori & BBQ Fusion": "An irresistible fusion of smoky tandoori flavours and rich barbecue goodness, topped with delicious chicken and premium cheese.",
    "Classic Garden Burger": "A delicious vegetable patty nestled inside a soft toasted bun, complemented by fresh vegetables and our signature sauce.",
    "Royal Paneer Burger": "A flavourful paneer patty layered with fresh vegetables, creamy sauces and a perfectly toasted burger bun.",
    "Golden Crunch Chicken Burger": "A golden, crispy chicken fillet and creamy signature dressing in a soft bun.",
    "Signature Grilled Chicken Burger": "A perfectly grilled chicken patty combined with fresh vegetables and delicious house-made sauces.",
    "Crispy Chicken Delights": "Tender chicken pieces prepared with a flavourful coating and cooked to a delicious golden finish.",
    "Crispy Chicken Tenders": "Tender strips of chicken coated in a crunchy golden layer and served as a delicious snack.",
    "Signature Golden Fried Chicken": "Succulent chicken prepared with a seasoned crispy coating for an irresistible crunch.",
    "Golden Chicken Nuggets": "Juicy chicken bites coated in a crispy golden crust, perfect for every snack lover.",
    "Crunchy Chicken Popcorn": "Bite-sized chicken pieces coated with a delicious crispy crust, perfect for sharing.",
    "Signature Crispy Wings": "Chicken wings prepared with a flavourful coating and cooked to perfection.",
    "Fiery BBQ Chicken Wings": "Spicy, flavour-packed chicken wings finished with a delicious smoky barbecue glaze.",
    "Grilled Chicken Supreme Fries": "Crispy golden fries generously topped with grilled chicken, creamy sauces and signature seasonings.",
    "Crave Signature Chicken Fries": "Golden fries topped with crispy fried chicken pieces and rich, flavourful sauces.",
    "Cheesy Indulgence Fries": "A delicious serving of crispy fries generously topped with rich, melted cheese.",
    "Royal Paneer Loaded Fries": "Golden fries topped with flavourful paneer, creamy sauces and signature seasonings.",
    "Belgian Golden Classic": "A freshly prepared golden waffle with a delicate crisp exterior and soft, fluffy centre.",
    "Chocolate Chip Sensation": "A golden waffle generously sprinkled with delightful chocolate chips for a deliciously sweet experience.",
    "Rich Chocolate Indulgence": "A freshly baked waffle enriched with smooth, luscious chocolate for every chocolate lover.",
    "Strawberry Bliss": "A delightful golden waffle paired with sweet strawberry flavours for a refreshing dessert experience.",
    "Nutella Royal Treat": "A freshly baked waffle generously spread with rich and creamy Nutella chocolate-hazelnut goodness.",
    "Caramelised Banana Delight": "A golden waffle paired with delicious banana flavours for a naturally sweet and satisfying treat.",
    "Royal Nut Crunch": "A delicious waffle topped with a tempting assortment of nuts for a rich and crunchy experience.",
    "Nutella Banana Symphony": "A delightful combination of creamy Nutella and sweet banana served over a freshly baked golden waffle.",
    "Double Chocolate Temptation": "An indulgent waffle featuring rich chocolate flavours and creamy Nutella in every bite.",
    "Berrylicious Belgian Waffle": "A golden waffle complemented by the delightful sweetness and refreshing flavours of mixed berries.",
    "Triple Chocolate Extravaganza": "The ultimate chocolate lover's indulgence, combining three layers of chocolate goodness over a freshly baked waffle.",
    "Choco Bliss": "A rich and creamy chocolate shake blended with smooth milk and delicious chocolate flavour.",
    "Berry Blush": "A smooth and refreshing strawberry shake bursting with sweet and fruity goodness.",
    "Oreo Crush": "A creamy milkshake loaded with crunchy Oreo cookies and irresistible chocolatey flavour.",
    "KitKat Crunch": "A delicious chocolate shake blended with crispy KitKat wafer pieces for a crunchy treat.",
    "Mango Mania": "A thick and creamy mango delight made with sweet mango flavour and chilled milk.",
    "Butterscotch Delight": "A smooth shake with rich butterscotch flavour and delightful caramel sweetness.",
    "Berry Blast": "A fruity combination of mixed berries blended into a chilled, creamy and refreshing shake.",
    "Royal Dry Fruit Shake": "A rich and creamy blend of milk, almonds, cashews, pistachios and premium dry fruits.",
    "Choco Overload": "An indulgent, extra-thick chocolate shake packed with rich chocolate flavour in every sip.",
    "Strawberry Dream": "A luscious and velvety strawberry thickshake with a delightful fruity sweetness.",
    "Mango Madness": "A rich and creamy mango thickshake bursting with tropical mango goodness.",
    "Oreo Extreme": "An extra-thick cookie shake blended with Oreo chunks and creamy chocolate goodness.",
    "KitKat Temptation": "A decadent thickshake featuring chocolate, crispy KitKat pieces and a creamy texture.",
    "Butterscotch Royale": "A luxurious thickshake with buttery butterscotch notes and delicious caramel richness.",
    "Berrylicious Thickshake": "A creamy, extra-thick blend of juicy mixed berries with a sweet and tangy finish.",
    "Classic Mint Mojito": "A refreshing blend of fresh mint, zesty lime and sparkling soda for the perfect cooler.",
    "Blue Lagoon": "A vibrant blue citrus cooler with a sweet, tangy flavour and a refreshing fizzy finish.",
    "Citrus Mint Cooler": "A zesty combination of fresh lime, crushed mint and chilled soda for an energising refreshment.",
    "Watermelon Splash": "A cool and refreshing watermelon drink with naturally sweet, juicy fruit flavour.",
}


def _apply_menu_to_outlet(db, outlet: Outlet) -> tuple[int, int]:
    from app.models import OrderItem

    # Find existing items referenced by historical OrderItems so we don't violate FKs
    referenced_ids = set(
        db.scalars(
            select(OrderItem.menu_item_id)
            .where(OrderItem.menu_item_id.is_not(None))
            .distinct()
        )
    )
    old_items = list(db.scalars(select(MenuItem).where(MenuItem.outlet_id == outlet.id)))
    kept_cat_ids = set()
    for idx, item in enumerate(old_items):
        if item.id in referenced_ids:
            # Keep historical row but hide it from active menu and free up shortcodes
            item.available = False
            item.shortcode = f"Z{idx:02d}"[:3]
            kept_cat_ids.add(item.category_id)
        else:
            db.delete(item)
    db.flush()

    # Remove old unused categories for this outlet
    old_cats = list(db.scalars(select(Category).where(Category.outlet_id == outlet.id)))
    existing_cats_by_name: dict[str, Category] = {}
    wanted_names = {c[0] for c in CAFE_WHEAT_MENU}
    for cat in old_cats:
        if cat.name in wanted_names:
            existing_cats_by_name[cat.name] = cat
        elif cat.id not in kept_cat_ids:
            db.delete(cat)
    db.flush()

    cat_count = 0
    item_count = 0
    for sort_idx, (cat_name, color, items) in enumerate(CAFE_WHEAT_MENU, start=1):
        cat = existing_cats_by_name.get(cat_name)
        if not cat:
            cat = Category(outlet_id=outlet.id, name=cat_name, color=color, sort=sort_idx)
            db.add(cat)
            db.flush()
        else:
            cat.color = color
            cat.sort = sort_idx
        cat_count += 1

        for shortcode, name, is_veg, price, variants in items:
            db.add(
                MenuItem(
                    outlet_id=outlet.id,
                    category_id=cat.id,
                    name=name,
                    shortcode=shortcode,
                    is_veg=is_veg,
                    price=price,
                    variants=variants,
                    addons=[],
                    image_url="",
                    available=True,
                )
            )
            item_count += 1

    outlet.ui_settings = {**(outlet.ui_settings or {}), "artisan_menu_v1_seeded": True}
    return cat_count, item_count


def seed_menu_for_slug(slug: str) -> tuple[int, int]:
    ensure_columns()
    Base.metadata.create_all(engine)
    seed_initial_data()

    with SessionLocal() as db:
        outlet = db.scalar(select(Outlet).where(Outlet.slug == slug))
        if not outlet:
            raise RuntimeError(f"Outlet '{slug}' not found")
        cat_count, item_count = _apply_menu_to_outlet(db, outlet)
        db.commit()
        return cat_count, item_count


if __name__ == "__main__":
    import sys

    slugs = sys.argv[1:] or ["urban-crave"]
    for s in slugs:
        cats, items = seed_menu_for_slug(s)
        print(f"Seeded {s} menu: {cats} categories, {items} items (images empty, ready for upload).")
