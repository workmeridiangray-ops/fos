import json
import re
from datetime import date
from zoneinfo import ZoneInfo

import market as M
import people as P
import server
import tools
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient
from test_market import FORM, approve, begin, no_free, stay, world  # noqa: F401

DETAILS = dict(name="Guru ji", bio="y" * 60, rate=2500, topics=["career"], method="Lahiri", remedies="Mantra", free_ok=True)
PAPERS = dict(pan="abcde1234f", upi="guru@okbank", pan_photo="", address_photo="", selfie="")
GOOD = dict(knowledge=30, communication=20, honesty=18, speed=8, availability=8)


def ok(r, code=200):
    assert r.status_code == code, r.text
    return r.json()


def step(w, **more):
    return w.admin.post("/api/m/office/move", json=dict(id=w.gid, to="next") | more)


def photo():
    import base64
    return base64.b64encode(b"\xff\xd8\xff" + b"0" * 50 + b"\xff\xd9").decode()


def test_joining_from_form_to_full_member(world, monkeypatch):
    w = world
    ok(step(w), 409)  # no photo yet
    ok(w.guru.post("/api/m/photo", json={"jpeg": photo()}))
    ok(step(w))
    ok(w.guru.post("/api/m/apply", json=FORM), 409)  # the form is closed now
    ok(step(w), 422)  # the number has to be reached
    ok(step(w, number_ok=True))
    ok(w.guru.post("/api/m/join/papers", json=PAPERS), 409)  # never before the interviews
    ok(step(w, scores=GOOD), 409)  # profile first
    ok(w.guru.post("/api/m/join/profile", json=DETAILS))
    ok(step(w, scores=GOOD | {"knowledge": 1}), 409)
    ok(step(w, scores=dict(knowledge=35, communication=25, honesty=0, speed=10, availability=10)), 409)
    ok(step(w, scores=GOOD))
    ok(w.guru.post("/api/m/join/papers", json=PAPERS), 422)  # photos needed
    full = PAPERS | dict.fromkeys(("pan_photo", "address_photo", "selfie"), photo())
    ok(w.guru.post("/api/m/join/papers", json=full), 409)  # no safe storage on a throwaway database
    monkeypatch.setattr(P, "locker", lambda: BOX)
    ok(w.guru.post("/api/m/join/papers", json=full))
    with M.db.tx():
        row = M.db.one("SELECT * FROM papers")
    assert "ABCDE1234F" not in json.dumps(row)
    ok(step(w), 409)  # not checked, not signed
    assert ok(w.admin.post("/api/m/office/papers/open", json={"id": w.gid}))["pan"] == "ABCDE1234F"
    ok(w.guru.post("/api/m/office/papers/open", json={"id": w.gid}), 403)
    ok(w.admin.post("/api/m/office/papers", json=dict(id=w.gid, ok=True)))
    ok(step(w), 409)
    ok(w.guru.post("/api/m/join/agree", json=dict(agree=True, signature="Guru")))
    ok(step(w))
    assert w.guru.post("/api/m/desk/online", json={"online": True}).status_code == 403
    right = [q[2] for q in P.QUIZ]
    assert ok(w.guru.post("/api/m/join/quiz", json={"answers": [2] + right[1:]}))["wrong"] == [0]
    assert ok(w.guru.post("/api/m/join/quiz", json={"answers": right}))["stage"] == "trial"
    ok(w.guru.post("/api/m/desk/online", json={"online": True}))
    assert ok(w.user.get("/api/m/astrologers"))[0]["badge"] == "trial"
    ok(step(w), 409)
    ok(step(w, early=True))
    log = [x["action"] for x in ok(w.admin.get("/api/m/office/staff"))["audit"]]
    assert "opened papers" in log and "papers verified" in log


BOX = Fernet(Fernet.generate_key())


def test_direct_approval_must_be_deliberate(world):
    r = world.admin.post("/api/m/admin/astrologer", json=dict(id=world.gid, status="approved", rate=2000, share=50))
    assert r.status_code == 409


def test_rejected_waits_and_phone_is_unique(world):
    w = world
    ok(w.user.post("/api/m/apply", json=FORM), 409)
    ok(w.admin.post("/api/m/office/move", json=dict(id=w.gid, to="reject", note="Not enough practice yet")))
    ok(w.guru.post("/api/m/apply", json=FORM), 409)
    w.go(31 * 86400)
    ok(w.guru.post("/api/m/login", json=dict(email="guru@example.com", password="long enough")))
    ok(w.guru.post("/api/m/apply", json=FORM))


def test_profile_changes_wait_and_rate_moves_once_a_month(world):
    w = world
    approve(w)
    change = dict(name="Guru", bio="z" * 60, rate=3000, skills=["Vedic"], languages=["Hindi", "English"], topics=["career"])
    ok(w.guru.post("/api/m/desk/change", json=change))
    assert ok(w.user.get("/api/m/astrologers"))[0]["rate"] == 2000
    c = ok(w.admin.get("/api/m/office/astrologers"))[0]["change"]
    ok(w.admin.post("/api/m/office/change", json=dict(id=c["id"], ok=True)))
    a = ok(w.user.get("/api/m/astrologers"))[0]
    assert (a["rate"], a["languages"], a["topics"]) == (3000, ["Hindi", "English"], ["career"])
    ok(w.guru.post("/api/m/desk/change", json=change | {"rate": 3500}), 409)
    today = M.india().date().isoformat()
    ok(w.guru.post("/api/m/desk/prefs", json={"offer": {"percent": 20, "until": today}, "hours": {"0": [["18:00", "22:00"]]}}))
    a = ok(w.user.get("/api/m/astrologers"))[0]
    assert (a["rate"], a["was"]) == (2400, 3000)
    assert ok(w.admin.get("/api/m/office/rota"))["cover"][0][17:23] == [0, 1, 1, 1, 1, 0]
    ok(w.guru.post("/api/m/desk/prefs", json={"hours": {"0": [["22:00", "18:00"]]}}), 422)
    ok(w.guru.post("/api/m/desk/prefs", json={"holidays": [today]}))
    assert ok(w.user.get("/api/m/astrologers"))[0]["status"] == "offline"


def test_customer_records_stay_with_their_astrologer(world):
    w = world
    approve(w)
    cid = begin(w)
    ok(w.guru.post(f"/api/m/chats/{cid}/message", json={"body": "Namaste"}))
    ok(w.user.post(f"/api/m/chats/{cid}/end", json={}))
    c = ok(w.guru.get("/api/m/desk/customers"))["customers"][0]
    assert "email" not in json.dumps(ok(w.guru.get(f"/api/m/desk/customer?id={c['id']}")))
    ok(w.guru.post("/api/m/desk/contact", json=dict(customer=c["id"], nickname="Asha T", facts="Likes short answers", grp="Regular")))
    ok(w.guru.post("/api/m/desk/note", json=dict(customer=c["id"], kind="reminder", body="Ask about job", due="2027-01-20")))
    ok(w.guru.post("/api/m/desk/note", json=dict(customer=c["id"], kind="followup", body="How did it go? Call 98765 43210")))
    ok(w.guru.post("/api/m/desk/note", json=dict(customer=c["id"], kind="followup", body="Again")), 409)
    mail = ok(w.user.get("/api/m/inbox"))
    assert "98765" not in mail[0]["body"]
    other = w.person("Other")
    ok(other.get(f"/api/m/desk/customer?id={c['id']}"), 404)
    ok(other.post("/api/m/desk/note", json=dict(customer=c["id"], kind="note", body="hello")), 404)
    ok(w.guru.post("/api/m/desk/contact", json=dict(customer=c["id"], blocked=True, why="Rude language")))
    ok(w.user.post("/api/m/chats", json=dict(astrologer=w.gid, topic="Career", birth={})), 409)
    assert ok(w.admin.get("/api/m/office/tickets"))[0]["kind"] == "report"
    ok(w.user.post("/api/m/delete-account", json={"password": "long enough"}))
    with M.db.tx():
        assert not M.db.all("SELECT * FROM notes") and not M.db.all("SELECT * FROM contacts")


def test_staff_see_only_their_part(world):
    w = world
    helper = w.person("Helper")
    ok(helper.get("/api/m/office/tickets"), 403)
    ok(w.admin.post("/api/m/office/staff", json=dict(email="helper@example.com", roles=["support"])))
    ok(helper.get("/api/m/office/tickets"))
    for path in ("applicants", "money", "staff", "astrologers", "tally"):
        assert helper.get("/api/m/office/" + path).status_code == 403, path
    ok(helper.post("/api/m/office/papers/open", json={"id": w.gid}), 403)
    ok(helper.get("/api/m/admin"), 403)
    ok(helper.post("/api/m/office/staff", json=dict(email="helper@example.com", roles=["finance"])), 403)


def test_steps_and_appeals(world):
    w = world
    approve(w)
    ok(w.admin.post("/api/m/office/step", json=dict(id=w.gid, level="pause", reason="Three slow chats")))
    assert ok(w.user.get("/api/m/astrologers")) == []
    s = ok(w.guru.get("/api/m/desk/profile"))["steps"][0]
    ok(w.user.post("/api/m/desk/appeal", json=dict(id=s["id"], body="not mine to appeal")), 404)
    ok(w.guru.post("/api/m/desk/appeal", json=dict(id=s["id"], body="My internet was down")))
    ok(w.admin.post("/api/m/office/appeal", json=dict(id=s["id"], lift=True)))
    assert len(ok(w.user.get("/api/m/astrologers"))) == 1


def test_accounts_file_balances_every_day(world):
    w = world
    approve(w)
    no_free(w)
    w.user.post("/api/m/wallet/test", json={"amount": 50000})
    cid = begin(w)
    w.guru.post(f"/api/m/chats/{cid}/message", json={"body": "Namaste"})
    stay(w, cid, 130)
    w.user.post(f"/api/m/chats/{cid}/end", json={})
    w.user.post(f"/api/m/chats/{cid}/refund", json={"reason": "Slow replies"})
    ok(w.admin.post("/api/m/admin/refund", json=dict(id=ok(w.admin.get("/api/m/admin"))["refunds"][0]["id"], approve=True)))
    e = ok(w.guru.get("/api/m/desk/earnings"))
    assert e["statement"]["earned"] == 0 and e["statement"]["chats"][0]["yours"] == 3000
    books(w.admin)


def books(admin):
    x = admin.get("/api/m/office/tally").text
    vouchers = re.findall(r"<VOUCHER .*?</VOUCHER>", x)
    assert len(vouchers) >= 3
    for v in vouchers:
        assert abs(sum(float(n) for n in re.findall(r"<AMOUNT>(.*?)</AMOUNT>", v))) < .005, v
        assert "TEST DATA" in v


def test_practice_is_private_and_plays_the_other_side(monkeypatch):
    clock = [1_800_000_000.0]
    monkeypatch.setattr(M, "now", lambda: clock[0])
    monkeypatch.setattr(M, "limiter", None)
    monkeypatch.setattr(M, "db", M.storage.Door(M.storage.Store(path=":memory:")))
    a, b, outside = (TestClient(server.app, base_url="http://testserver") for _ in range(3))
    be = lambda c, role: ok(c.post("/api/m/practice", json={"role": role}))
    be(a, "customer")
    be(b, "admin")
    assert ok(outside.get("/api/m/astrologers")) == [] and outside.get("/api/m/admin").status_code == 401
    guru = next(g for g in ok(a.get("/api/m/astrologers")) if g["status"] == "online")
    from test_market import BIRTH
    cid = ok(a.post("/api/m/chats", json=dict(astrologer=guru["id"], topic="Job", birth=BIRTH)))["id"]
    ok(b.get(f"/api/m/chats/{cid}"), 404)  # another visitor's practice space
    for _ in range(12):
        clock[0] += 3
        v = ok(a.get(f"/api/m/chats/{cid}"))
    assert v["state"] == "active" and v["messages"]
    ok(a.post(f"/api/m/chats/{cid}/message", json={"body": "Hello"}))
    clock[0] += 3
    assert not ok(a.get(f"/api/m/chats/{cid}"))["messages"][-1]["mine"]
    be(a, "astrologer")
    ok(a.post("/api/m/desk/online", json={"online": True}))
    wait = ok(a.get("/api/m/desk"))["queue"]
    assert wait[0]["state"] == "waiting"
    ok(a.post("/api/m/desk/accept", json={"chat": wait[0]["id"]}))
    clock[0] += 2
    ok(a.get(f"/api/m/chats/{wait[0]['id']}"))
    clock[0] += 2
    assert ok(a.get(f"/api/m/chats/{wait[0]['id']}"))["messages"]
    be(a, "admin")
    books(a)
    space = next(iter(__import__("practice").spaces.values()))
    with space.store.tx():
        for w in space.store.all("SELECT * FROM wallets"):
            assert space.store.one("SELECT SUM(amount) AS n FROM ledger WHERE user_id=? AND account=? AND mode=?", w["user_id"], w["account"], w["mode"])["n"] == w["balance"]
            assert w["account"] != "wallet" or w["balance"] >= 0
    ok(a.post("/api/m/logout", json={}), 409)
    be(a, "leave")
    assert ok(a.get("/api/m/me"))["practice"] is None


def test_muhurat_matches_published_delhi_wedding_dates():
    found = {r["date"][5:] for r in tools.muhurat("marriage", date(2027, 1, 1), 59, ZoneInfo("Asia/Kolkata"), 28.65, 77.23)}
    assert found == set("01-15 01-19 01-20 01-24 01-26 01-27 01-30 01-31 02-02 02-03 02-09 02-10 02-11 02-14 02-15 02-21 02-22 02-25 02-26 02-27 02-28".split())


def test_rashifal_covers_every_sign_and_changes_daily():
    one, two = (tools.rashifal(date(2027, 1, d)) for d in (5, 6))
    assert len(one["signs"]) == 12 and one["signs"] != two["signs"]
    assert all(1 <= n <= 5 for s in one["signs"] for n in s["areas"].values())
