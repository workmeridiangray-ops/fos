# SPDX-License-Identifier: AGPL-3.0-only
"""Public, account-free kundli app: web UI and calculation in one process.

Birth details are used for the calculation and never stored or logged.
"""
import gzip
import json
import os
import secrets
import sys
import time
import unicodedata
from collections import defaultdict, deque
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo
import re

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(ROOT / "chart-service"))
# The bundled chart service stays key-protected; this process is its only caller.
os.environ["CHART_API_KEY"] = secrets.token_urlsafe(32)
import api as engine  # noqa: E402

from fastapi import FastAPI, HTTPException, Request  # noqa: E402
from fastapi.middleware.gzip import GZipMiddleware  # noqa: E402
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse  # noqa: E402
from pydantic import BaseModel, ConfigDict, Field, ValidationError  # noqa: E402

app = FastAPI(title="Flames of Shiva Kundli", docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(GZipMiddleware, minimum_size=1000)


def fold(text):
    text = unicodedata.normalize("NFKD", text.lower())
    return "".join(c for c in text if not unicodedata.combining(c) or "\u0900" <= c < "\u0980").strip()


PLACES = []
with gzip.open(HERE / "data" / "places.tsv.gz", "rt", encoding="utf-8") as source:
    for line in source:  # already ordered by population
        name, admin, country, lat, lon, zone, alts = line.rstrip("\n").split("\t")
        PLACES.append((fold(name), "|" + fold(alts), fold(f"{admin} {country}"), name, admin, country, lat, lon, zone))

HITS = defaultdict(deque)


def limit(request, bucket, count):
    who = (request.headers.get("x-forwarded-for", "").split(",")[0] or (request.client.host if request.client else "")).strip()
    now, queue = time.monotonic(), HITS[(bucket, who)]
    while queue and now - queue[0] > 60:
        queue.popleft()
    if len(queue) >= count:
        raise HTTPException(429, "Too many requests. Please wait a minute and try again.")
    queue.append(now)
    if len(HITS) > 5000:
        for key in [k for k, q in HITS.items() if not q or now - q[-1] > 60]:
            del HITS[key]


@app.middleware("http")
async def guard(request, call_next):
    if request.method == "POST" and int(request.headers.get("content-length") or 8193) > 8192:
        return JSONResponse({"error": "Request too large."}, 413)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Content-Security-Policy"] = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'"
    response.headers["Cache-Control"] = "no-store" if request.url.path.startswith("/api/") else "public, max-age=300"
    return response


@app.exception_handler(HTTPException)
async def friendly(_, exc):
    return JSONResponse({"error": exc.detail}, exc.status_code)


@app.get("/health")
def health():
    return {"ok": True, "places": len(PLACES)}


@app.get("/api/places")
def places(request: Request, q: str = ""):
    limit(request, "places", 240)
    parts = [fold(p) for p in q[:100].split(",") if p.strip()]
    if not parts or len(parts[0]) < 2:
        return []
    want, rest = parts[0], parts[1:]
    exact, starts, other = [], [], []
    for row in PLACES:
        if rest and not all(r in row[2] for r in rest):
            continue
        if row[0] == want or f"|{want}|" in row[1] + "|":
            exact.append(row)
        elif len(starts) < 8 and row[0].startswith(want):
            starts.append(row)
        elif len(other) < 8 and "|" + want in row[1]:
            other.append(row)
    return [
        {"name": ", ".join(x for x in dict.fromkeys(r[3:6]) if x), "latitude": float(r[6]), "longitude": float(r[7]), "timezone": r[8]}
        for r in (exact + starts + other)[:8]
    ]


class Moment(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    time: str = Field(pattern=r"^\d{2}:\d{2}$")
    timezone: str = Field(min_length=1, max_length=100)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    dasha_path: list[str] | None = None


def offset_hours(local, name):
    fixed = re.fullmatch(r"UTC(?:([+-])(\d{1,2})(?::(\d{2}))?)?", name)
    if fixed:
        hours = int(fixed[2] or 0) + int(fixed[3] or 0) / 60
        return -hours if fixed[1] == "-" else hours
    try:
        zone = ZoneInfo(name)
    except Exception:
        raise HTTPException(422, "Unknown timezone. Pick your town from the list, or use a form like UTC+05:30.")
    good = [d for d in (local.replace(tzinfo=zone, fold=f) for f in (0, 1))
            if d.astimezone(timezone.utc).astimezone(zone).replace(tzinfo=None) == local]
    if not good:
        raise HTTPException(422, "That clock time was skipped by a daylight saving change. Check the birth time.")
    if len({d.utcoffset() for d in good}) > 1:
        raise HTTPException(422, "That clock time happened twice because of daylight saving. Enter the timezone as a fixed offset, such as UTC-04:00.")
    return good[0].utcoffset().total_seconds() / 3600


@app.post("/api/chart")
async def chart(request: Request):
    limit(request, "chart", 20)
    try:
        m = Moment.model_validate_json(await request.body())
        local = datetime.fromisoformat(f"{m.date}T{m.time}")
    except (ValidationError, ValueError):
        raise HTTPException(422, "Check the birth date, time and coordinates.")
    offset = offset_hours(local, m.timezone)
    try:
        birth = engine.Birth(
            name="Chart", year=local.year, month=local.month, day=local.day, hour=local.hour, minute=local.minute,
            place="Birthplace", latitude=m.latitude, longitude=m.longitude, timezone=offset, timezone_name=m.timezone,
            include_sookshma=bool(m.dasha_path), dasha_path=m.dasha_path)
    except ValidationError as exc:
        text = exc.errors()[0]["msg"].removeprefix("Value error, ")
        raise HTTPException(422, "Birth year must be between 1600 and today." if exc.errors()[0]["loc"][:1] == ("year",) else text)
    result = await engine.chart(birth, os.environ["CHART_API_KEY"])
    # The upstream engine misspells one sign.
    result = json.loads(json.dumps(result).replace("Saggitarius", "Sagittarius"))
    if m.dasha_path:
        prefix = "-".join(m.dasha_path) + "-"
        periods = {k: v for k, v in result["Dashas"]["Vimshottari"].get("sookshmadashas", {}).items() if k.startswith(prefix)}
        if not periods:
            raise HTTPException(422, "No Sookshma periods exist for that branch.")
        return periods
    return result


PUBLIC = {p: ROOT / "public" / p for p in ("kundli.js", "kundli-model.js", "kundli.css", "styles.css", "fonts.css", "AGPL-3.0.txt")}
PUBLIC |= {"assets/" + n: ROOT / "public" / "assets" / n for n in ("kundli-emblem.webp", "kundli-wordmark.webp", *(f"font-{i}.ttf" for i in range(7)))}
PUBLIC |= {n: HERE / "web" / n for n in ("app.js", "app.css", "source.html")}


@app.get("/")
def home():
    return RedirectResponse("/birth-details")


@app.get("/{path:path}")
def files(path: str):
    if path in PUBLIC:
        return FileResponse(PUBLIC[path])
    if path in ("birth-details", "kundli", "kundli-saved", "kundli-overview"):
        return FileResponse(HERE / "web" / "index.html")
    raise HTTPException(404, "Page not found.")
