"""Indian GST billing math. Prices are tax-EXCLUSIVE; GST added on top, split CGST/SGST."""
from decimal import ROUND_HALF_UP, Decimal

D = Decimal
Q = D("0.01")


def r2(x) -> Decimal:
    return D(str(x)).quantize(Q, rounding=ROUND_HALF_UP)


def compute_totals(items: list[dict], discount_type: str, discount_value) -> dict:
    """items: [{qty, unit_price, tax_rate, is_void?}]. Discount is spread pro-rata before tax."""
    live = [i for i in items if not i.get("is_void")]
    subtotal = sum((D(str(i["unit_price"])) * i["qty"] for i in live), D(0))
    dv = D(str(discount_value or 0))
    disc = subtotal * dv / 100 if discount_type == "PERCENT" else dv
    disc = min(max(disc, D(0)), subtotal)
    ratio = (disc / subtotal) if subtotal else D(0)
    slabs: dict[str, dict] = {}
    tax = D(0)
    for i in live:
        base = D(str(i["unit_price"])) * i["qty"] * (1 - ratio)
        rate = D(str(i["tax_rate"]))
        t = base * rate / 100
        tax += t
        s = slabs.setdefault(str(rate.normalize()), {"rate": float(rate), "taxable": D(0), "tax": D(0)})
        s["taxable"] += base
        s["tax"] += t
    breakdown = [{"rate": s["rate"], "taxable": float(r2(s["taxable"])),
                  "cgst": float(r2(s["tax"] / 2)), "sgst": float(r2(s["tax"] / 2))} for s in slabs.values()]
    subtotal, disc, tax = r2(subtotal), r2(disc), r2(tax)
    total = subtotal - disc + tax
    rounded = total.quantize(D("1"), rounding=ROUND_HALF_UP)
    return {"subtotal": subtotal, "discount_amount": disc, "tax_amount": tax,
            "round_off": rounded - total, "total": rounded, "breakdown": breakdown}
