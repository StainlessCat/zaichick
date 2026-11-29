from __future__ import annotations

import re
import time
from collections import defaultdict
from typing import ClassVar

_UUID_SEGMENT_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
    re.IGNORECASE,
)
_NUMERIC_SEGMENT_RE = re.compile(r"^\d+$")
_DYNAMIC_API_RESOURCES = frozenset(
    {
        "joints",
        "test_circuits",
        "lab_requests",
        "lines",
        "facilities",
        "users",
        "welders",
        "tech_cards",
        "lrv",
        "templates",
        "naks",
        "wps",
        "executive_docs",
        "welding_journals",
        "admin",
    }
)


def _escape_prometheus_label(value: str) -> str:
    """Escape label values according to the Prometheus text exposition format."""
    return (
        value.replace("\\", "\\\\")
        .replace('"', '\\"')
        .replace("\n", "\\n")
        .replace("\r", "\\r")
    )


class PrometheusMetrics:
    """Bounded-cardinality Prometheus text-format metrics exporter."""

    MAX_PATH_BUCKETS: ClassVar[int] = 512

    _start_time: ClassVar[float] = time.time()
    _request_counts: ClassVar[dict[tuple[str, str, int], int]] = defaultdict(int)
    _request_durations: ClassVar[dict[tuple[str, str], float]] = defaultdict(float)
    _known_paths: ClassVar[set[str]] = set()

    @classmethod
    def reset(cls) -> None:
        """Clear accumulated counters (intended for isolated unit tests)."""
        cls._request_counts.clear()
        cls._request_durations.clear()
        cls._known_paths.clear()

    @classmethod
    def normalize_path(cls, path: str, route_path: str | None = None) -> str:
        """Normalize URL path to prevent unbounded metric cardinality."""
        if route_path:
            return route_path

        clean_path = (path or "/").split("?", 1)[0]
        parts = clean_path.split("/")

        # Pattern: /api/<resource>/<id>[/...]
        if len(parts) > 3 and parts[1] == "api":
            resource = parts[2]
            if resource in {"joints", "test_circuits", "lab_requests"}:
                return f"/api/{resource}/:id"
            if resource == "weather" and len(parts) > 4 and parts[3] == "stations":
                suffix = "/" + "/".join(parts[5:]) if len(parts) > 5 else ""
                return f"/api/weather/stations/:id{suffix}"
            if resource in _DYNAMIC_API_RESOURCES:
                normalized_tail = [
                    ":id" if idx == 3 else (
                        ":id"
                        if (_UUID_SEGMENT_RE.match(seg) or _NUMERIC_SEGMENT_RE.match(seg))
                        else seg
                    )
                    for idx, seg in enumerate(parts[3:], start=3)
                ]
                return "/api/" + resource + "/" + "/".join(normalized_tail)

        # Fallback: collapse UUID or pure-numeric segments anywhere in the path
        if any(_UUID_SEGMENT_RE.match(seg) or _NUMERIC_SEGMENT_RE.match(seg) for seg in parts if seg):
            replaced = [
                ":id" if (seg and (_UUID_SEGMENT_RE.match(seg) or _NUMERIC_SEGMENT_RE.match(seg))) else seg
                for seg in parts
            ]
            return "/".join(replaced)

        return clean_path

    @classmethod
    def record_request(
        cls,
        method: str,
        path: str,
        status_code: int,
        duration: float,
        *,
        route_path: str | None = None,
    ) -> None:
        norm_path = cls.normalize_path(path, route_path=route_path)
        if norm_path not in cls._known_paths:
            if len(cls._known_paths) >= cls.MAX_PATH_BUCKETS:
                norm_path = "<other>"
            else:
                cls._known_paths.add(norm_path)

        safe_method = (method or "UNKNOWN").upper()[:16]
        key = (safe_method, norm_path, status_code)
        cls._request_counts[key] += 1
        cls._request_durations[(safe_method, norm_path)] += duration

    @classmethod
    def render(cls, sse_subscribers: int = 0) -> str:
        uptime = time.time() - cls._start_time
        lines: list[str] = [
            "# HELP process_uptime_seconds Seconds since application startup",
            "# TYPE process_uptime_seconds gauge",
            f"process_uptime_seconds {uptime:.2f}",
            "",
            "# HELP sse_active_connections Current active SSE clients connected to this worker",
            "# TYPE sse_active_connections gauge",
            f"sse_active_connections {sse_subscribers}",
            "",
            "# HELP http_requests_total Total number of HTTP requests processed",
            "# TYPE http_requests_total counter",
        ]

        for (method, path, status_code), count in sorted(cls._request_counts.items()):
            esc_method = _escape_prometheus_label(method)
            esc_path = _escape_prometheus_label(path)
            lines.append(
                f'http_requests_total{{method="{esc_method}",path="{esc_path}",status="{status_code}"}} {count}'
            )

        lines.extend([
            "",
            "# HELP http_request_duration_seconds_total Total duration of HTTP requests in seconds",
            "# TYPE http_request_duration_seconds_total counter",
        ])
        for (method, path), total_sec in sorted(cls._request_durations.items()):
            esc_method = _escape_prometheus_label(method)
            esc_path = _escape_prometheus_label(path)
            lines.append(
                f'http_request_duration_seconds_total{{method="{esc_method}",path="{esc_path}"}} {total_sec:.4f}'
            )

        return "\n".join(lines) + "\n"

