# SPDX-License-Identifier: AGPL-3.0-only
"""Public, account-free kundli app: web UI and calculation in one process.

Birth details are used for the calculation and never stored or logged.
"""
import asyncio
import gzip
import json
import os
import secrets
import sys
import time
import unicodedata
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache
from html import escape
from pathlib import Path
from zoneinfo import ZoneInfo
import re

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(ROOT / "chart-service"))
# The bundled chart service stays key-protected; this process is its only caller.
os.environ["CHART_API_KEY"] = secrets.token_urlsafe(32)
sys.path.insert(0, str(HERE))
import api as engine  # noqa: E402
import market  # noqa: E402
import people  # noqa: E402,F401  (adds its routes)
import practice  # noqa: E402
import tools  # noqa: E402

from fastapi import FastAPI, HTTPException, Request  # noqa: E402
from fastapi.middleware.gzip import GZipMiddleware  # noqa: E402
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, PlainTextResponse, Response  # noqa: E402
from pydantic import BaseModel, ConfigDict, Field, ValidationError  # noqa: E402



@asynccontextmanager
async def running(_):
    async def tidy():
        while True:
            await asyncio.sleep(20)
            try:
                await asyncio.to_thread(market.sweep)
            except Exception as exc:
                print("sweep failed:", type(exc).__name__, flush=True)
    task = asyncio.create_task(tidy())
    yield
    task.cancel()


app = FastAPI(lifespan=running, title="Flames of Shiva Kundli", docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(GZipMiddleware, minimum_size=1000)


def fold(text):
    text = unicodedata.normalize("NFKD", text.lower())
    return "".join(c for c in text if not unicodedata.combining(c) or "\u0900" <= c < "\u0980").strip()


PLACES = []
with gzip.open(HERE / "places.tsv.gz", "rt", encoding="utf-8") as source:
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
    most = 65536 if request.url.path in ("/api/m/wallet/webhook", "/api/m/photo") else 900000 if request.url.path == "/api/m/join/papers" else 16384
    if request.method == "POST" and int(request.headers.get("content-length") or most + 1) > most:
        return JSONResponse({"error": "Request too large."}, 413)
    if practice.COOKIE in request.cookies and request.url.path.startswith("/api/m/"):
        market.db.space.set(practice.find(request.cookies[practice.COOKIE]))
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Content-Security-Policy"] = "default-src 'self'; script-src 'self' https://checkout.razorpay.com; frame-src https://api.razorpay.com https://checkout.razorpay.com; connect-src 'self' https://*.razorpay.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://*.razorpay.com; object-src 'none'; base-uri 'none'; form-action 'self'"
    response.headers["Cache-Control"] = response.headers.get("cache-control", "no-store") if request.url.path.startswith("/api/") else "public, max-age=300"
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


market.limiter = limit
app.include_router(market.router)


class Spot(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    timezone: str = Field(min_length=1, max_length=100)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class DaySpot(Spot):
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")


class YearSpot(Spot):
    year: int = Field(ge=1950, le=2099)


class Birth(Spot):
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    time: str = Field(pattern=r"^\d{2}:\d{2}$")


class Pair(BaseModel):
    model_config = ConfigDict(extra="forbid")
    groom: Birth
    bride: Birth


async def parse(request, model):
    limit(request, "tools", 90)
    try:
        return model.model_validate_json(await request.body())
    except ValidationError:
        raise HTTPException(422, "Check the date, time and place, then try again.")


def zone_of(name):
    offset = re.fullmatch(r"UTC(?:([+-])(\d{1,2})(?::(\d{2}))?)?", name)
    if offset:
        return timezone(timedelta(hours=offset_hours(None, name)))
    try:
        return ZoneInfo(name)
    except Exception:
        raise HTTPException(422, "Unknown timezone. Pick your town from the list.")


def born(b):
    try:
        local = datetime.fromisoformat(f"{b.date}T{b.time}")
    except ValueError:
        raise HTTPException(422, "Check the birth date and time.")
    moment = local.replace(tzinfo=timezone(timedelta(hours=offset_hours(local, b.timezone))))
    if not 1800 <= local.year or moment > datetime.now(timezone.utc):
        raise HTTPException(422, "Birth date must be between 1800 and today.")
    return tools.to_jd(moment)


@app.post("/api/match")
async def match(request: Request):
    p = await parse(request, Pair)
    people = {}
    for who, b in (("groom", p.groom), ("bride", p.bride)):
        jd = born(b)
        people[who] = tools.basics(jd, b.latitude, b.longitude) | {"manglik": tools.manglik(jd, b.latitude, b.longitude)}
    return people | tools.match(people["groom"], people["bride"])


@app.post("/api/about")
async def about(request: Request):
    b = await parse(request, Birth)
    jd, now, zone = born(b), tools.to_jd(datetime.now(timezone.utc)), zone_of(b.timezone)
    basics = tools.basics(jd, b.latitude, b.longitude)
    return basics | {"manglik": tools.manglik(jd, b.latitude, b.longitude), "kaal_sarp": tools.kaal_sarp(jd),
                     "sade_sati": tools.sade_sati(jd, basics["moon_sign"], now, zone),
                     "transits": tools.transits(now, jd, b.latitude, b.longitude)["planets"]}


@app.post("/api/panchang")
async def panchang(request: Request):
    b = await parse(request, DaySpot)
    try:
        day = date.fromisoformat(b.date)
        if not 1800 <= day.year <= 2199:
            raise HTTPException(422, "Choose a year between 1800 and 2199.")
        return tools.panchang(day, zone_of(b.timezone), b.latitude, b.longitude)
    except tools.NoSunrise as exc:
        raise HTTPException(422, str(exc))
    except ValueError:
        raise HTTPException(422, "Check the date.")


@lru_cache(maxsize=300)
def year_calendar(year, zone, lat, lon):
    return tools.calendar(year, zone_of(zone), lat, lon)


@app.post("/api/calendar")
async def calendar(request: Request):
    b = await parse(request, YearSpot)
    try:
        return year_calendar(b.year, b.timezone, round(b.latitude, 2), round(b.longitude, 2))
    except tools.NoSunrise:
        raise HTTPException(422, "The calendar needs a place where the sun rises and sets every day.")


@lru_cache(maxsize=40)
def day_reading(day):
    return tools.rashifal(day)


@app.get("/api/rashifal")
def rashifal(request: Request, day: str = ""):
    limit(request, "tools", 90)
    try:
        when = date.fromisoformat(day)
    except ValueError:
        raise HTTPException(422, "Check the date.")
    if abs((when - date.today()).days) > 40:
        raise HTTPException(422, "Rashifal covers about a month either side of today.")
    return day_reading(when)


class Search(Spot):
    purpose: str
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")


@app.post("/api/muhurat")
async def muhurat(request: Request):
    b = await parse(request, Search)
    try:
        first = date.fromisoformat(b.date)
    except ValueError:
        raise HTTPException(422, "Check the date.")
    if b.purpose not in tools.MUHURAT or not 1950 <= first.year <= 2099:
        raise HTTPException(422, "Choose a purpose and a month.")
    try:
        return await asyncio.to_thread(tools.muhurat, b.purpose, first, 62, zone_of(b.timezone), b.latitude, b.longitude)
    except tools.NoSunrise as exc:
        raise HTTPException(422, str(exc))


PUBLIC = {p: ROOT / "public" / p for p in ("kundli.js", "kundli-model.js", "kundli.css", "styles.css", "fonts.css", "AGPL-3.0.txt")}
PUBLIC |= {"assets/" + n: ROOT / "public" / "assets" / n for n in ("kundli-emblem.webp", "kundli-wordmark.webp", *(f"font-{i}.ttf" for i in range(7)))}
PUBLIC |= {n: HERE / "web" / n for n in ("app.js", "tools.js", "fields.js", "words.js", "tarot.js", "tarot-deck.js", "consult.js", "desk.js", "shell.js", "home.js", "photo.js", "daily.js", "join.js", "office.js", "practice.js", "app.css", "skin.css", "source.html")}


PAGES = {
    "": ("Free Kundli, Panchang and Guna Milan", "Free Vedic astrology tools in English and Hindi: kundli, marriage matching, panchang, Manglik and Sade Sati check, festival dates and numerology."),
    "birth-details": ("Free Kundli with Dashas and all 16 charts", "Generate a full Vedic birth chart: D1 to D60, dashas to Sookshma, Balas and Ashtakavarga. Free, no login."),
    "milan": ("Kundli Milan: 36 Guna matching with Manglik check", "Match two kundlis for marriage. All eight kootas scored out of 36, with a Manglik check for both. Free, no login."),
    "panchang": ("Today's Panchang, Rahu Kaal and Choghadiya", "Tithi, nakshatra, yoga, karana, sunrise, Rahu Kaal and Choghadiya for your own town and date."),
    "dosha": ("Manglik, Kaal Sarp and Sade Sati check", "See whether your chart has Manglik or Kaal Sarp, with every Sade Sati period and its dates."),
    "rashi": ("Find your Rashi, Nakshatra, Lagna and name letters", "Your Moon sign, birth star, pada and ascendant, with the traditional baby name letters."),
    "gochar": ("Gochar: today's planet transits on your chart", "Where each planet is today, counted from your Moon sign and ascendant."),
    "rashifal": ("Aaj ka Rashifal: today's horoscope for all 12 signs", "Free daily rashifal in English and Hindi for every Moon sign, worked out from today's planet positions."),
    "muhurat": ("Shubh Muhurat finder for marriage, griha pravesh, vehicle and more", "Find shubh muhurat dates and times for your own town: marriage, griha pravesh, vehicle, business, naming, property and travel."),
    "choghadiya": ("Today's Choghadiya, Rahu Kaal and Hora", "Good and bad times today for your town, with Rahu Kaal, Choghadiya and planetary hora."),
    "festivals": ("Hindu festival and Ekadashi dates for your city", "Ekadashi, Purnima, Pradosh, Sankashti and major festival dates calculated for your town."),
    "numerology": ("Numerology: Mulank, Bhagyank, name and mobile number", "Work out your Mulank, Bhagyank, name number and mobile number total."),
    "tarot": ("Free Tarot reading: 7 kinds of pull", "Pull tarot cards online: daily card, yes or no, past present future, love, career, decision and Celtic Cross. English and Hindi."),
    "tarot-daily": ("Tarot card of the day", "Pull one tarot card for today and see what it asks you to think about."),
    "tarot-yes-no": ("Yes or No tarot", "Ask one clear question and pull one card for a yes, no or not yet."),
    "tarot-three-card": ("Past, Present, Future tarot reading", "A free three-card tarot pull for how a situation is moving."),
    "tarot-love": ("Love tarot reading", "A free four-card tarot pull about you, the other person and the bond between you."),
    "tarot-career": ("Career and money tarot reading", "A free four-card tarot pull about your work, your strengths and the next step."),
    "tarot-decision": ("Tarot for making a decision", "A free four-card tarot pull to compare two paths."),
    "tarot-celtic-cross": ("Celtic Cross tarot reading", "The classic ten-card tarot reading, free, in English and Hindi."),
    "consult": ("Chat with an astrologer", "Talk to an astrologer by chat and pay by the minute. See rates, languages and reviews first."),
    "how-it-works": ("How consultations, billing and refunds work", "How per-minute chats, wallet money, refunds and privacy work on Flames of Shiva."),
    "join": ("Join as an astrologer", "Apply to offer paid chats on Flames of Shiva. Set your rate and choose when you are online."),
    "astrologer": ("Astrologer", ""), "wallet": ("Wallet", ""), "chat": ("Chat", ""), "my-chats": ("My chats", ""), "account": ("Account", ""), "desk": ("Astrologer desk", ""), "help": ("Help", ""), "practice": ("Practice mode", ""), "admin": ("Admin", ""),
    "kundli": ("My kundli", ""), "kundli-saved": ("Saved charts", ""), "kundli-overview": ("Kundli", ""),
}
SHELL = (HERE / "web" / "index.html").read_text(encoding="utf-8")


def site(request):
    host = request.headers.get("host", "")
    return f"{'http' if host.startswith(('localhost', '127.')) else 'https'}://{host}"


@app.get("/robots.txt")
def robots(request: Request):
    return PlainTextResponse(f"User-agent: *\nDisallow: /api/\nSitemap: {site(request)}/sitemap.xml\n")


@app.get("/sitemap.xml")
def sitemap(request: Request):
    urls = "".join(f"<url><loc>{escape(site(request))}/{p}</loc></url>" for p, (_, text) in PAGES.items() if text)
    return Response(f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>', media_type="application/xml")


@app.get("/{path:path}")
def files(path: str):
    if path in PUBLIC:
        return FileResponse(PUBLIC[path])
    if path in PAGES:
        title, text = (escape(x) for x in PAGES[path])
        extra = f'<meta name="description" content="{text}"><meta property="og:title" content="{title}"><meta property="og:description" content="{text}">' if text else '<meta name="robots" content="noindex">'
        return HTMLResponse(SHELL.replace("<!--head-->", f"<title>{title} · Flames of Shiva</title>{extra}").replace("<!--intro-->", f"<h1>{title}</h1><p>{text}</p>"))
    raise HTTPException(404, "Page not found.")
