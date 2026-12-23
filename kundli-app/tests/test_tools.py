import sys
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo
sys.path.insert(0, str(Path(__file__).parents[1]))
import tools as T

IST, DELHI = ZoneInfo("Asia/Kolkata"), (28.6139, 77.209)


def test_published_festival_dates():
    got = {r["name"]: r["date"][5:] for r in T.calendar(2027, IST, *DELHI) if r["festival"]}
    want = dict(gudi_padwa="04-07", holi="03-22", raksha_bandhan="08-17", ganesh_chaturthi="09-04", navratri="09-30",
                dussehra="10-09", karwa_chauth="10-18", diwali="10-29", basant_panchami="02-11", makar_sankranti="01-15")
    assert {k: got[k] for k in want} == want


def test_saturn_ingresses_set_sade_sati():
    jd = T.to_jd(datetime(1990, 1, 1, 12, tzinfo=IST))
    now = T.to_jd(datetime(2026, 12, 1, tzinfo=IST))
    period = next(p for p in T.sade_sati(jd, 9, now, IST)["periods"] if p["to"].startswith("2025"))
    assert (period["from"], period["to"]) == ("2017-01-26", "2025-03-29")


def test_panchang_is_continuous():
    p = T.panchang(date(2027, 5, 9), IST, *DELHI)
    assert p["day_choghadiya"][0]["from"] == p["sunrise"] and p["night_choghadiya"][-1]["to"] == p["next_sunrise"]
    assert p["day_choghadiya"][-1]["to"] == p["sunset"] and p["weekday"] == 0 and p["day_choghadiya"][0]["name"] == "udveg"


def test_matching_bounds_and_symmetry():
    for i in range(14):
        assert T.YONI_POINTS[i][i] == 4 and all(T.YONI_POINTS[i][j] == T.YONI_POINTS[j][i] for j in range(14))
    for a in range(108):
        for b in range(108):
            people = [dict(moon=(x + .5) * 360 / 108, moon_sign=x // 9, nakshatra=x // 4) for x in (a, b)]
            m = T.match(*people)
            assert 0 <= m["total"] <= 36 and all(0 <= k["points"] <= k["max"] for k in m["kootas"])
