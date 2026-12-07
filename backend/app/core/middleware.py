"""HTTP observability middleware."""
import logging
import time
import uuid

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

from app.core.logging import REQUEST_ID
from app.core.metrics import HTTP_DURATION, HTTP_REQUESTS

logger = logging.getLogger(__name__)


class ObservabilityMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        incoming = request.headers.get("X-Request-ID", "")
        request_id = incoming if 0 < len(incoming) <= 100 else str(uuid.uuid4())
        token = REQUEST_ID.set(request_id)
        started = time.perf_counter()
        status_code = 500
        try:
            response = await call_next(request)
            status_code = response.status_code
            response.headers["X-Request-ID"] = request_id
            response.headers["X-Content-Type-Options"] = "nosniff"
            response.headers["X-Frame-Options"] = "DENY"
            response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
            return response
        except Exception:
            logger.exception("Unhandled request error")
            raise
        finally:
            route = request.scope.get("route")
            route_path = getattr(route, "path", "unmatched") or "unmatched"
            duration = time.perf_counter() - started
            HTTP_REQUESTS.labels(request.method, route_path, str(status_code)).inc()
            HTTP_DURATION.labels(request.method, route_path).observe(duration)
            logger.info(
                "HTTP request completed",
                extra={
                    "http_method": request.method,
                    "route": route_path,
                    "status_code": status_code,
                    "duration_ms": round(duration * 1000, 2),
                },
            )
            REQUEST_ID.reset(token)
