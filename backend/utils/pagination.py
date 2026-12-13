from math import ceil


def page_params(request, default_size: int = 20, max_size: int = 100) -> tuple[int, int]:
    def as_int(name, default):
        try:
            return int(request.query_params.get(name, default))
        except (TypeError, ValueError):
            return default

    page = max(as_int("page", 1), 1)
    size = min(max(as_int("page_size", default_size), 1), max_size)
    return page, size


def page_meta(page: int, size: int, total: int) -> dict:
    return {"page": page, "page_size": size, "total": total, "total_pages": max(ceil(total / size), 1)}
