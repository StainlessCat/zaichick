from __future__ import annotations

import asyncio
import logging
from typing import Any

from sqlalchemy import select, text

from app.core.database import async_session_factory, engine
from app.models.facility import Facility
from app.models.line import ProjectLine
from app.services.weather.weather_service import (
    make_coord_key,
    refresh_site_weather,
    refresh_station_weather,
)

logger = logging.getLogger(__name__)

REFRESH_INTERVAL_SECONDS = 3 * 3600  # 3 hours
WEATHER_SCHEDULER_ADVISORY_LOCK_KEY = 4_815_162_342


async def _load_active_targets() -> tuple[list[str], list[tuple[str, float, float]]]:
    """Fetch active weather stations and deduplicated facility coordinates in a short DB session."""
    async with async_session_factory() as session:
        stmt = (
            select(ProjectLine.weather_station_id)
            .where(ProjectLine.weather_station_id.is_not(None))
            .distinct()
        )
        res = await session.execute(stmt)
        station_ids = [str(sid) for sid in res.scalars().all() if sid]

        fac_stmt = select(Facility.latitude, Facility.longitude).where(
            Facility.latitude.is_not(None),
            Facility.longitude.is_not(None),
        )
        fac_res = await session.execute(fac_stmt)
        seen_coord_keys: set[str] = set()
        site_targets: list[tuple[str, float, float]] = []
        for lat, lon in fac_res.all():
            if lat is None or lon is None:
                continue
            lat_f, lon_f = float(lat), float(lon)
            ck = make_coord_key(lat_f, lon_f)
            if ck in seen_coord_keys:
                continue
            seen_coord_keys.add(ck)
            site_targets.append((ck, lat_f, lon_f))

    return station_ids, site_targets


async def refresh_active_stations_weather() -> dict[str, Any]:
    """Find all active weather stations/sites and refresh them under a PostgreSQL advisory lock."""
    async with engine.connect() as lock_conn:
        lock_res = await lock_conn.execute(
            text("SELECT pg_try_advisory_lock(:key)"),
            {"key": WEATHER_SCHEDULER_ADVISORY_LOCK_KEY},
        )
        acquired = bool(lock_res.scalar())
        if not acquired:
            logger.info("Weather scheduler cycle skipped: another worker holds the advisory lock.")
            return {
                "status": "skipped_locked",
                "active_stations_count": 0,
                "refreshed_count": 0,
                "active_sites_count": 0,
                "refreshed_sites_count": 0,
            }

        try:
            station_ids, site_targets = await _load_active_targets()

            refreshed_stations: list[dict[str, Any]] = []
            for sid in station_ids:
                async with async_session_factory() as session:
                    try:
                        info = await refresh_station_weather(session, sid, days=1)
                        refreshed_stations.append(info)
                    except Exception as exc:
                        if session.in_transaction():
                            await session.rollback()
                        logger.warning("Error auto-refreshing weather for station %s: %s", sid, exc)

            refreshed_sites: list[dict[str, Any]] = []
            for ck, lat_f, lon_f in site_targets:
                async with async_session_factory() as session:
                    try:
                        site_info = await refresh_site_weather(session, lat_f, lon_f, past_days=2)
                        refreshed_sites.append(site_info)
                    except Exception as exc:
                        if session.in_transaction():
                            await session.rollback()
                        logger.warning("Error auto-refreshing site weather for %s: %s", ck, exc)

            return {
                "status": "ok",
                "active_stations_count": len(station_ids),
                "refreshed_count": len(refreshed_stations),
                "active_sites_count": len(site_targets),
                "refreshed_sites_count": len(refreshed_sites),
            }
        finally:
            try:
                await lock_conn.execute(
                    text("SELECT pg_advisory_unlock(:key)"),
                    {"key": WEATHER_SCHEDULER_ADVISORY_LOCK_KEY},
                )
            except Exception as unlock_exc:
                logger.warning("Failed to release weather scheduler advisory lock: %s", unlock_exc)


async def weather_scheduler_loop() -> None:
    """Background task loop refreshing active weather stations every 3 hours."""
    logger.info("Starting background weather scheduler (interval: %s sec)...", REFRESH_INTERVAL_SECONDS)
    while True:
        try:
            await refresh_active_stations_weather()
        except asyncio.CancelledError:
            logger.info("Weather scheduler loop cancelled.")
            break
        except Exception as exc:
            logger.error("Weather scheduler loop error: %s", exc)

        try:
            await asyncio.sleep(REFRESH_INTERVAL_SECONDS)
        except asyncio.CancelledError:
            break

