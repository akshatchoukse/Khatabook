MAX_AMOUNT_PAISE = 100_000_000_00  # ₹10 crore per entry


def format_inr(paise: int) -> str:
    """Indian digit grouping, e.g. 12500000 -> '1,25,000'; 450050 -> '4,500.50'."""
    sign = "-" if paise < 0 else ""
    paise = abs(int(paise))
    rupees, rem = divmod(paise, 100)
    s = str(rupees)
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        groups = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        if head:
            groups.insert(0, head)
        s = ",".join(groups + [tail])
    return f"{sign}{s}" + (f".{rem:02d}" if rem else "")
