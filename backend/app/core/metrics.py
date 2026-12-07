"""Prometheus metrics for HTTP, agent, approval, and order behavior."""
from prometheus_client import Counter, Gauge, Histogram

HTTP_REQUESTS = Counter(
    "nexus_http_requests_total",
    "Total HTTP requests",
    ["method", "route", "status"],
)
HTTP_DURATION = Histogram(
    "nexus_http_request_duration_seconds",
    "HTTP request latency",
    ["method", "route"],
)
AGENT_TASKS = Counter(
    "nexus_agent_tasks_total",
    "Agent task outcomes",
    ["outcome"],
)
APPROVALS_PENDING = Gauge(
    "nexus_approvals_pending",
    "Current number of pending approvals",
)
ORDER_OPERATIONS = Counter(
    "nexus_order_operations_total",
    "Order operation outcomes",
    ["operation", "outcome"],
)
