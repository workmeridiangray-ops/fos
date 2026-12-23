# SPDX-License-Identifier: AGPL-3.0-only
"""Panchang, matching, dosha, transit and calendar calculations.

Pure functions over Swiss Ephemeris. Sidereal values use Lahiri. Names are
returned as indexes; the web client supplies English and Hindi wording.
"""
from datetime import date, datetime, timedelta, timezone
import swisseph as swe

NAK = 360 / 27
BODIES = [("Sun", swe.SUN), ("Moon", swe.MOON), ("Mars", swe.MARS), ("Mercury", swe.MERCURY),
          ("Jupiter", swe.JUPITER), ("Venus", swe.VENUS), ("Saturn", swe.SATURN), ("Rahu", swe.MEAN_NODE)]


class NoSunrise(ValueError):
    pass


def to_jd(moment):
    u = moment.astimezone(timezone.utc)
    return swe.julday(u.year, u.month, u.day, u.hour + u.minute / 60 + u.second / 3600)


def local(jd, zone):
    moment = datetime(1970, 1, 1, tzinfo=timezone.utc) + timedelta(days=jd - 2440587.5)
    return (moment + timedelta(seconds=30)).astimezone(zone).strftime("%Y-%m-%dT%H:%M")


def sidereal(jd, body):
    swe.set_sid_mode(swe.SIDM_LAHIRI)
    return swe.calc_ut(jd, body, swe.FLG_SWIEPH | swe.FLG_SIDEREAL | swe.FLG_SPEED)[0]


def elongation(jd):
    return (swe.calc_ut(jd, swe.MOON)[0][0] - swe.calc_ut(jd, swe.SUN)[0][0]) % 360


def moon(jd):
    return sidereal(jd, swe.MOON)[0]


def yoga_angle(jd):
    return (moon(jd) + sidereal(jd, swe.SUN)[0]) % 360


def reach(angle, jd, target, rate):
    """Moment nearest jd when a steadily growing angle equals target."""
    for _ in range(12):
        jd += ((target - angle(jd) + 180) % 360 - 180) / rate
    return jd


def segments(angle, start, end, size, rate):
    """Indexes active between two moments, with the time each one ends."""
    out, t = [], start
    while t < end:
        index = int(angle(t + 1e-6) // size)
        finish = reach(angle, t + size / rate / 2, (index + 1) * size, rate)
        out.append((index, finish))
        t = finish + 1e-5
    return out


def rise(jd, body, lat, lon, setting=False):
    flag = swe.CALC_SET if setting else swe.CALC_RISE
    code, times = swe.rise_trans(jd, body, flag, (lon, lat, 0))
    return times[0] if code == 0 else None


def sun_day(day, zone, lat, lon):
    start = to_jd(datetime(day.year, day.month, day.day, tzinfo=zone))
    up = rise(start, swe.SUN, lat, lon)
    down = up and rise(up, swe.SUN, lat, lon, True)
    following = down and rise(down, swe.SUN, lat, lon)
    if not following or up - start > 1.05 or following - up > 1.2:
        raise NoSunrise("The sun does not rise and set normally there on this date.")
    return start, up, down, following


def lunar_month(jd):
    """Amanta month index (0 = Chaitra) and whether it is an added month."""
    past = reach(elongation, jd - elongation(jd) / 12.19, 0, 12.19)
    coming = reach(elongation, past + 29.53, 0, 12.19)
    first, last = (int(sidereal(t, swe.SUN)[0] // 30) for t in (past, coming))
    return (first + 1) % 12, first == last


CYCLE = ["udveg", "char", "labh", "amrit", "kaal", "shubh", "rog"]
NIGHT = ["shubh", "amrit", "char", "rog", "kaal", "labh", "udveg"]
# Sunday first.
RAHU, GULIKA, YAMA = (8, 2, 7, 5, 6, 4, 3), (7, 6, 5, 4, 3, 2, 1), (5, 4, 3, 2, 1, 7, 6)


def panchang(day, zone, lat, lon):
    start, up, down, following = sun_day(day, zone, lat, lon)
    show = lambda jd: local(jd, zone) if jd else None
    week = (day.weekday() + 1) % 7
    eighth, night = (down - up) / 8, (following - down) / 8
    part = lambda table: [show(up + (table[week] - 1) * eighth), show(up + table[week] * eighth)]
    listed = lambda angle, size, rate: [{"index": i, "ends": show(e), "after_day": e > following}
                                        for i, e in segments(angle, up, following, size, rate)]
    month, added = lunar_month(up)
    dark = elongation(up) >= 180
    day_first = CYCLE.index(["udveg", "amrit", "rog", "labh", "shubh", "char", "kaal"][week])
    night_first = NIGHT.index(["shubh", "char", "kaal", "udveg", "amrit", "rog", "labh"][week])
    moonrise, moonset = rise(start, swe.MOON, lat, lon), rise(start, swe.MOON, lat, lon, True)
    fifteenth = (down - up) / 15
    return {
        "date": day.isoformat(), "weekday": week, "sunrise": show(up), "sunset": show(down), "next_sunrise": show(following),
        "moonrise": show(moonrise) if moonrise and moonrise < start + 1 else None,
        "moonset": show(moonset) if moonset and moonset < start + 1 else None,
        "tithi": listed(elongation, 12, 12.19), "nakshatra": listed(moon, NAK, 13.18),
        "yoga": listed(yoga_angle, NAK, 14.16), "karana": listed(elongation, 6, 12.19),
        "month": month, "added": added, "month_north": None if added else (month + 1) % 12 if dark else month,
        "sun_sign": int(sidereal(up, swe.SUN)[0] // 30), "moon_sign": int(moon(up) // 30),
        "rahu": part(RAHU), "gulika": part(GULIKA), "yamaganda": part(YAMA),
        "abhijit": [show(up + 7 * fifteenth), show(up + 8 * fifteenth)],
        "day_choghadiya": [{"name": CYCLE[(day_first + i) % 7], "from": show(up + i * eighth), "to": show(up + (i + 1) * eighth)} for i in range(8)],
        "night_choghadiya": [{"name": NIGHT[(night_first + i) % 7], "from": show(down + i * night), "to": show(down + (i + 1) * night)} for i in range(8)],
    }


# (name, tithi 0-29, time of day that decides, amanta month or None for monthly)
OBSERVANCES = [
    ("ekadashi", 10, "sunrise", None), ("ekadashi", 25, "sunrise", None), ("purnima", 14, "sunrise", None),
    ("amavasya", 29, "sunrise", None), ("pradosh", 12, "pradosh", None), ("pradosh", 27, "pradosh", None),
    ("sankashti", 18, "moonrise", None), ("shivaratri", 28, "midnight", None),
    ("gudi_padwa", 0, "sunrise", 0), ("ram_navami", 8, "midday", 0), ("hanuman_jayanti", 14, "sunrise", 0),
    ("akshaya_tritiya", 2, "midmorning", 1), ("guru_purnima", 14, "sunrise", 3), ("nag_panchami", 4, "sunrise", 4),
    ("raksha_bandhan", 14, "sunrise", 4), ("janmashtami", 22, "midnight", 4), ("ganesh_chaturthi", 3, "midday", 5),
    ("navratri", 0, "sunrise", 6), ("dussehra", 9, "afternoon", 6), ("karwa_chauth", 18, "moonrise", 6),
    ("dhanteras", 27, "pradosh", 6), ("diwali", 29, "pradosh", 6), ("bhai_dooj", 1, "afternoon", 7),
    ("basant_panchami", 4, "midmorning", 10), ("maha_shivaratri", 28, "midnight", 10), ("holika_dahan", 14, "pradosh", 11),
]


def calendar(year, zone, lat, lon):
    days, d = [], date(year - 1, 12, 30)
    while d <= date(year + 1, 1, 2):
        start, up, down, following = sun_day(d, zone, lat, lon)
        length = down - up
        times = {"sunrise": up, "midmorning": up + length * .25, "midday": up + length / 2, "afternoon": up + length * .7,
                 "pradosh": down + (following - down) * .08, "midnight": (down + following) / 2}
        moonrise = rise(up, swe.MOON, lat, lon)
        times["moonrise"] = moonrise if moonrise and moonrise < following + .1 else following
        days.append((d, {k: (t, int(elongation(t) // 12)) for k, t in times.items()}))
        d += timedelta(days=1)
    found = []
    for name, tithi, when, month in OBSERVANCES:
        for (_, before), (d, now) in zip(days, days[1:]):
            (t0, a), (t1, b) = before[when], now[when]
            if b == tithi and a != tithi:
                pick, moment = d, t1
            elif 0 < (tithi - a) % 30 < (b - a) % 30:  # began and ended between two checks
                # Kept on the day whose sunrise falls in the tithi, if there is one.
                pick, moment = d if when not in ("sunrise", "midmorning") and now["sunrise"][1] == tithi else d - timedelta(days=1), (t0 + t1) / 2
            else:
                continue
            if month is not None and lunar_month(moment) != (month, False):
                continue
            if pick.year == year:
                found.append({"date": pick.isoformat(), "name": name, "dark": tithi > 14, "festival": month is not None})
            if name == "holika_dahan" and (pick + timedelta(days=1)).year == year:
                found.append({"date": (pick + timedelta(days=1)).isoformat(), "name": "holi", "dark": True, "festival": True})
    # The Sun's entry into Capricorn; after sunset it is kept on the next day.
    t = reach(lambda j: sidereal(j, swe.SUN)[0], swe.julday(year, 1, 14, 0), 270, .9856)
    when = date.fromisoformat(local(t, zone)[:10])
    if t > sun_day(when, zone, lat, lon)[2]:
        when += timedelta(days=1)
    found.append({"date": when.isoformat(), "name": "makar_sankranti", "dark": False, "festival": True})
    return sorted(found, key=lambda r: (r["date"], not r["festival"]))


def positions(jd):
    out = {}
    for name, body in BODIES:
        values = sidereal(jd, body)
        out[name] = {"longitude": values[0], "sign": int(values[0] // 30), "retro": values[3] < 0}
    ketu = (out["Rahu"]["longitude"] + 180) % 360
    out["Ketu"] = {"longitude": ketu, "sign": int(ketu // 30), "retro": True}
    return out


def ascendant(jd, lat, lon):
    swe.set_sid_mode(swe.SIDM_LAHIRI)
    return swe.houses_ex(jd, lat, lon, b"W", swe.FLG_SIDEREAL)[1][0]


def basics(jd, lat, lon):
    p, asc = positions(jd), ascendant(jd, lat, lon)
    m = p["Moon"]["longitude"]
    return {"moon_sign": p["Moon"]["sign"], "nakshatra": int(m // NAK), "pada": int(m % NAK // (NAK / 4)) + 1,
            "lagna": int(asc // 30), "sun_sign": p["Sun"]["sign"], "western_sun": int(swe.calc_ut(jd, swe.SUN)[0][0] // 30), "moon": m}


def manglik(jd, lat, lon):
    p, lagna = positions(jd), int(ascendant(jd, lat, lon) // 30)
    mars = p["Mars"]["sign"]
    a, b = (mars - lagna) % 12 + 1, (mars - p["Moon"]["sign"]) % 12 + 1
    bad = (1, 2, 4, 7, 8, 12)
    return {"from_lagna": a, "from_moon": b, "lagna": a in bad, "moon": b in bad, "own_or_exalted": mars in (0, 7, 9)}


def kaal_sarp(jd):
    p = positions(jd)
    rahu = p["Rahu"]["longitude"]
    ahead = [(p[n]["longitude"] - rahu) % 360 < 180 for n in ("Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn")]
    return {"present": all(ahead) or not any(ahead), "one_side": max(sum(ahead), 7 - sum(ahead))}


def sade_sati(birth, moon_sign, now, zone):
    """Saturn's stays in the 12th, 1st and 2nd signs from the Moon."""
    sign = lambda t: int(sidereal(t, swe.SATURN)[0] // 30)
    stays, start, current, t, end = [], birth, sign(birth), birth, birth + 100 * 365.25
    while t < end:
        t += 4
        s = sign(t)
        if s != current:
            low, high = t - 4, t
            for _ in range(20):
                mid = (low + high) / 2
                low, high = (mid, high) if sign(mid) == current else (low, mid)
            stays.append((current, start, high))
            start, current = high, s
    stays.append((current, start, end))
    spells = []
    for s, a, b in stays:
        phase = (s - moon_sign + 1) % 12
        if phase > 2:
            continue
        # Retrograde Saturn steps out briefly; that is still one Sade Sati.
        if spells and a - spells[-1][-1][2] < 500:
            spells[-1].append((phase, a, b))
        else:
            spells.append([(phase, a, b)])
    shown = [{"from": local(x[0][1], zone)[:10], "to": local(x[-1][2], zone)[:10], "active": x[0][1] <= now < x[-1][2],
              "past": x[-1][2] <= now, "phases": [{"phase": p, "from": local(a, zone)[:10], "to": local(b, zone)[:10]} for p, a, b in x]}
             for x in spells if x[0][1] < end - 1]
    place = (sign(now) - moon_sign) % 12 + 1
    return {"periods": shown, "saturn_from_moon": place, "phase": {12: 0, 1: 1, 2: 2}.get(place), "dhaiya": place in (4, 8)}


def transits(now, jd, lat, lon):
    b, p = basics(jd, lat, lon), positions(now)
    return {"moon_sign": b["moon_sign"], "lagna": b["lagna"], "planets": [
        {"name": n, "sign": v["sign"], "degree": v["longitude"] % 30, "retro": v["retro"],
         "from_moon": (v["sign"] - b["moon_sign"]) % 12 + 1, "from_lagna": (v["sign"] - b["lagna"]) % 12 + 1} for n, v in p.items()]}


# Ashtakoota tables. Nakshatra 0 = Ashwini, sign 0 = Aries.
YONI = [0, 1, 2, 3, 3, 4, 5, 2, 5, 6, 6, 7, 8, 9, 8, 9, 10, 10, 4, 11, 12, 11, 13, 0, 13, 7, 1]
YONI_POINTS = [[int(c) for c in row] for row in (
    "42232221011321", "24332222312320", "23421213312031", "33242111122202", "22124212210211", "22212402213321", "22111042222212",
    "12312224303221", "03312223412221", "11121120141121", "12220323214221", "33022322212432", "22301212222342", "10121121111224")]
GANA = [0, 1, 2, 1, 0, 1, 0, 0, 2, 2, 1, 1, 0, 2, 0, 2, 0, 2, 2, 1, 1, 0, 2, 2, 1, 1, 0]
GANA_POINTS = [[6, 6, 0], [5, 6, 0], [1, 0, 6]]  # [groom][bride]
VARNA = [2, 1, 0, 3, 2, 1, 0, 3, 2, 1, 0, 3]
VASHYA_POINTS = [[2, 1, 1, 0, 1], [1, 2, .5, 0, 1], [1, .5, 2, 1, 1], [0, 0, 1, 2, 0], [1, 1, 1, 0, 2]]
LORDS = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"]
FRIENDS = {"Sun": ("Moon Mars Jupiter", "Venus Saturn"), "Moon": ("Sun Mercury", ""), "Mars": ("Sun Moon Jupiter", "Mercury"),
           "Mercury": ("Sun Venus", "Moon"), "Jupiter": ("Sun Moon Mars", "Mercury Venus"),
           "Venus": ("Mercury Saturn", "Sun Moon"), "Saturn": ("Mercury Venus", "Sun Moon Mars")}


def vashya(longitude):
    sign, late = int(longitude // 30), longitude % 30 >= 15
    if sign == 8:
        return 0 if late else 1
    if sign == 9:
        return 2 if late else 0
    return [0, 0, 1, 2, 3, 1, 1, 4, None, None, 1, 2][sign]


def regard(a, b):
    if a == b or b in FRIENDS[a][0].split():
        return 2
    return 0 if b in FRIENDS[a][1].split() else 1


def nadi(n):
    return (0, 1, 2, 2, 1, 0)[n % 6]


def match(groom, bride):
    gs, bs, gn, bn = groom["moon_sign"], bride["moon_sign"], groom["nakshatra"], bride["nakshatra"]
    tara = sum(1.5 for a, b in ((gn, bn), (bn, gn)) if ((b - a) % 27 + 1) % 9 not in (3, 5, 7))
    maitri = {(2, 2): 5, (1, 2): 4, (1, 1): 3, (0, 2): 1, (0, 1): .5, (0, 0): 0}[tuple(sorted((regard(LORDS[gs], LORDS[bs]), regard(LORDS[bs], LORDS[gs]))))]
    gap = (bs - gs) % 12
    kootas = [
        ("varna", 1, int(VARNA[gs] >= VARNA[bs])), ("vashya", 2, VASHYA_POINTS[vashya(groom["moon"])][vashya(bride["moon"])]),
        ("tara", 3, tara), ("yoni", 4, YONI_POINTS[YONI[gn]][YONI[bn]]), ("maitri", 5, maitri), ("gana", 6, GANA_POINTS[GANA[gn]][GANA[bn]]),
        ("bhakoot", 7, 0 if gap in (1, 11, 4, 8, 5, 7) else 7), ("nadi", 8, 0 if nadi(gn) == nadi(bn) else 8)]
    return {"kootas": [{"name": n, "max": m, "points": p} for n, m, p in kootas], "total": sum(k[2] for k in kootas)}
