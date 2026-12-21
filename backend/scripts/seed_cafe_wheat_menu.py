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

    slugs = sys.argv[1:] or ["urban-crave", "cafe-wheat"]
    for s in slugs:
        cats, items = seed_menu_for_slug(s)
        print(f"Seeded {s} menu: {cats} categories, {items} items (images empty, ready for upload).")
