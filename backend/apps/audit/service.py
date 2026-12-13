import logging

from config.mongo import get_db
from utils.db import now

log = logging.getLogger(__name__)


def audit(request, action: str, entity: str, entity_id=None, meta: dict | None = None, session=None):
    """Append-only audit trail. Never raises into the request."""
    try:
        user = getattr(request, "user", None)
        get_db().audit_logs.insert_one(
            {
                "business_id": getattr(user, "business_id", None),
                "user_id": getattr(user, "id", None),
                "action": action,
                "entity": entity,
                "entity_id": entity_id,
                "meta": meta or {},
                "ip": request.META.get("REMOTE_ADDR") if request else None,
                "created_at": now(),
            },
            session=session,
        )
    except Exception:  # pragma: no cover
        log.exception("audit log failed")
