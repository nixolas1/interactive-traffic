"""Build a compact service-day cache from Entur's published GTFS archive."""
import csv
import gzip
from functools import lru_cache
import io
import json
import shutil
import sys
import tempfile
from datetime import date, datetime, time
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile
from zoneinfo import ZoneInfo

OSLO = ZoneInfo("Europe/Oslo")
ROOT = Path(__file__).resolve().parent / "output"
FEEDS = {"ruter": "rut", "nsb": "vyg", "all": "norway"}


def rows(archive, filename):
    with archive.open(filename + ".txt") as raw:
        yield from csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig", newline=""))


def services(archive, day):
    stamp = day.strftime("%Y%m%d")
    active = set()
    if "calendar.txt" in archive.namelist():
        weekday = day.strftime("%A").lower()
        for row in rows(archive, "calendar"):
            if row["start_date"] <= stamp <= row["end_date"] and row[weekday] == "1":
                active.add(row["service_id"])
    if "calendar_dates.txt" in archive.namelist():
        for row in rows(archive, "calendar_dates"):
            if row["date"] == stamp:
                if row["exception_type"] == "1":
                    active.add(row["service_id"])
                else:
                    active.discard(row["service_id"])
    return active


def vehicle(code):
    if 700 <= code < 800 or code == 3:
        return 700
    if 400 <= code < 500 or code == 1:
        return 401
    if 900 <= code < 1000 or code == 0:
        return 900
    if 100 <= code < 200 or code == 2:
        return 100
    if code in (4, 1200):
        return 1000
    return code


def build(archive, day):
    active = services(archive, day)
    stops = {r["stop_id"]: {"lat": float(r["stop_lat"]), "lon": float(r["stop_lon"]),
                            "name": r["stop_name"]} for r in rows(archive, "stops")
             if r["stop_lat"] and r["stop_lon"]}
    modes = {r["route_id"]: (vehicle(int(r["route_type"])), r["route_short_name"]) for r in rows(archive, "routes")}
    trips = {r["trip_id"]: (modes[r["route_id"]], []) for r in rows(archive, "trips")
             if r["service_id"] in active}
    for r in rows(archive, "stop_times"):
        if r["trip_id"] in trips and r["stop_id"] in stops:
            trips[r["trip_id"]][1].append((int(r["stop_sequence"]), r["stop_id"],
                                            r["arrival_time"], r["departure_time"]))
    # GTFS measures elapsed time from noon minus twelve hours, including DST days.
    midnight = int(datetime.combine(day, time(12), OSLO).timestamp() - 43200)

    @lru_cache(maxsize=86400)
    def timestamp(value):
        h, m, s = map(int, value.split(":"))
        return (midnight + h * 3600 + m * 60 + s) * 1000

    journeys = {}
    for trip_id, ((mode, route), calls) in trips.items():
        calls.sort()
        if len(calls) < 2 or not calls[0][3] or not calls[-1][2]:
            continue
        start, end = timestamp(calls[0][3]), timestamp(calls[-1][2])
        if end > start:
            journeys.setdefault(start // 60000 * 60000, {})[trip_id] = {
                "startTime": start, "endTime": end, "vehicleType": mode, "route": route,
                "stops": [call[1] for call in calls]}
    return stops, journeys


def main(agency, day, today):
    folder = ROOT / today / agency
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / day.isoformat()
    if target.is_dir():
        return
    archive = folder / "feed.zip"
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        tmp = Path(tmp)
        if not archive.exists():
            url = f"https://storage.googleapis.com/marduk-production/outbound/gtfs/rb_{FEEDS[agency]}-aggregated-gtfs.zip"
            with urlopen(url, timeout=180) as response, (tmp / "feed.zip").open("wb") as out:
                shutil.copyfileobj(response, out)
            (tmp / "feed.zip").replace(archive)
        with ZipFile(archive) as feed:
            stops, journeys = build(feed, day)
        result = tmp / "result"
        result.mkdir()
        for name, data in [("stops", stops), ("journeys", journeys)]:
            with gzip.open(result / f"{name}.json.gz", "wt", compresslevel=3) as out:
                json.dump(data, out, separators=(",", ":"))
        if not target.exists():
            result.rename(target)


if __name__ == "__main__":
    main(sys.argv[1], date.fromisoformat(sys.argv[2]), sys.argv[3])
