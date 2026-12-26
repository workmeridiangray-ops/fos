import hashlib
import hmac
import json
import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).parents[1]))
os.environ["ADMIN_CODE"] = "a-long-test-only-code"
import market as M  # noqa: E402
import server  # noqa: E402

BIRTH = dict(date="1990-05-12", time="10:30", place="Pune", timezone="Asia/Kolkata", latitude=18.5, longitude=73.8)


FORM = dict(legal_name="Guru", phone="98765 43210", city="Pune", strongest="Vedic", skills=["Vedic"], languages=["Hindi"], years=5, paid_years=3, learned="Family", hours_a_day=4, when="Evenings", adult=True)


@pytest.fixture
def world(monkeypatch):
    if os.environ.get("TEST_DATABASE_URL"):
        monkeypatch.setattr(M, "db", M.storage.Store(url=os.environ["TEST_DATABASE_URL"]))
        with M.db.tx():
            for t in "users logins astrologers wallets ledger chats messages topups refunds payouts settings audit applications papers prefs changes contacts notes tickets ticket_lines steps quality staff photos".split():
                M.db.run(f"DELETE FROM {t}")
    else:
        monkeypatch.setattr(M, "db", M.storage.Store(path=":memory:"))
    clock = [1_800_000_000.0]
    monkeypatch.setattr(M, "now", lambda: clock[0])
    monkeypatch.setattr(M, "limiter", None)

    class W:
        def go(self, seconds):
            clock[0] += seconds

        def person(self, name):
            c = TestClient(server.app, base_url="http://testserver")
            r = c.post("/api/m/signup", json=dict(name=name, email=name.lower() + "@example.com", password="long enough", adult=True))
            assert r.status_code == 200, r.text
            return c

        def check_books(self):
            with M.db.tx():
                for w in M.db.all("SELECT * FROM wallets"):
                    total = M.db.one("SELECT SUM(amount) AS n FROM ledger WHERE user_id=? AND account=? AND mode=?", w["user_id"], w["account"], w["mode"])["n"]
                    assert int(total) == w["balance"], w
                    assert w["account"] != "wallet" or w["balance"] >= 0
    w = W()
    w.admin = w.person("Owner")
    assert w.admin.post("/api/m/admin/claim", json={"code": "wrong wrong wrong wrong"}).status_code == 403
    assert w.admin.post("/api/m/admin/claim", json={"code": "a-long-test-only-code"}).status_code == 200
    w.guru = w.person("Guru")
    assert w.guru.post("/api/m/apply", json=FORM).status_code == 200
    w.gid = w.admin.get("/api/m/admin").json()["astrologers"][0]["id"]
    w.user = w.person("Asha")
    return w


def approve(w, share=50):
    assert w.admin.post("/api/m/admin/astrologer", json=dict(id=w.gid, status="approved", rate=2000, share=share, skip=True)).status_code == 200
    assert w.guru.post("/api/m/desk/online", json={"online": True}).status_code == 200


def ask(w, who=None):
    return (who or w.user).post("/api/m/chats", json=dict(astrologer=w.gid, topic="Career", birth=BIRTH))


def begin(w, who=None):
    who = who or w.user
    r = ask(w, who)
    assert r.status_code == 200, r.text
    cid = r.json()["id"]
    assert w.guru.post("/api/m/desk/accept", json={"chat": cid}).status_code == 200
    assert who.get(f"/api/m/chats/{cid}").json()["state"] == "active"
    return cid


def no_free(w):
    assert w.admin.post("/api/m/admin/settings", json=dict(min_minutes=5, free_minutes=0, share=50, min_payout=1000)).status_code == 200


def stay(w, cid, seconds, who=None):
    for _ in range(seconds // 5):
        w.go(5)
        (who or w.user).get(f"/api/m/chats/{cid}")
        w.guru.get(f"/api/m/chats/{cid}")


def test_unapproved_astrologer_is_hidden_and_cannot_go_online(world):
    assert world.user.get("/api/m/astrologers").json() == []
    assert world.guru.post("/api/m/desk/online", json={"online": True}).status_code == 403
    assert ask(world).status_code == 404


def test_roles_and_privacy(world):
    approve(world)
    cid = begin(world)
    other = world.person("Ravi")
    assert other.get(f"/api/m/chats/{cid}").status_code == 404
    assert other.post(f"/api/m/chats/{cid}/message", json={"body": "hi"}).status_code == 404
    assert world.user.get("/api/m/admin").status_code == 403
    assert TestClient(server.app).get("/api/m/wallet").status_code == 401
    assert world.user.post("/api/m/logout", json={}, headers={"origin": "https://evil.example"}).status_code == 403
    seen = world.guru.get(f"/api/m/chats/{cid}").json()
    assert "example.com" not in json.dumps(seen) and "balance" not in seen


def test_minimum_balance_then_per_minute_billing(world):
    approve(world)
    no_free(world)
    assert ask(world).status_code == 402
    world.user.post("/api/m/wallet/test", json={"amount": 50000})
    cid = begin(world)
    world.guru.post(f"/api/m/chats/{cid}/message", json={"body": "Namaste"})
    assert world.user.get("/api/m/wallet").json()["balance"] == 48000
    stay(world, cid, 130)
    v = world.user.post(f"/api/m/chats/{cid}/end", json={}).json()
    assert (v["state"], v["paid_minutes"], v["charged"]) == ("ended", 3, 6000)
    assert world.guru.get("/api/m/desk").json()["earnings"] == 3000
    world.go(600)
    M.sweep()
    assert world.user.get("/api/m/wallet").json()["balance"] == 44000
    world.check_books()


def test_free_minutes_once_and_stop_at_zero_balance(world):
    approve(world)
    cid = begin(world)
    world.guru.post(f"/api/m/chats/{cid}/message", json={"body": "Namaste"})
    stay(world, cid, 200)
    v = world.user.get(f"/api/m/chats/{cid}").json()
    assert (v["state"], v["reason"], v["charged"], v["ended"] - v["started"]) == ("ended", "balance", 0, 180)
    assert ask(world).status_code == 402
    world.user.post("/api/m/wallet/test", json={"amount": 10000})
    cid = begin(world)
    world.guru.post(f"/api/m/chats/{cid}/message", json={"body": "Hello"})
    stay(world, cid, 400)
    v = world.user.get(f"/api/m/chats/{cid}").json()
    assert (v["reason"], v["paid_minutes"], v["balance"], v["ended"] - v["started"]) == ("balance", 5, 0, 300)
    world.check_books()


def test_no_charge_for_dead_air_or_silent_astrologer(world):
    approve(world)
    no_free(world)
    world.user.post("/api/m/wallet/test", json={"amount": 50000})
    cid = begin(world)
    world.guru.post(f"/api/m/chats/{cid}/message", json={"body": "Hello"})
    stay(world, cid, 50)
    for _ in range(20):  # astrologer's connection drops
        world.go(5)
        v = world.user.get(f"/api/m/chats/{cid}").json()
    assert (v["state"], v["reason"], v["paid_minutes"]) == ("ended", "astrologer_left", 1)
    world.guru.post("/api/m/desk/online", json={"online": True})
    cid = begin(world)
    stay(world, cid, 100)
    v = world.user.post(f"/api/m/chats/{cid}/end", json={}).json()
    assert v["charged"] == 0 and world.user.get("/api/m/wallet").json()["balance"] == 48000
    world.check_books()


def test_server_asleep_does_not_overcharge(world):
    approve(world)
    no_free(world)
    world.user.post("/api/m/wallet/test", json={"amount": 100000})
    cid = begin(world)
    world.guru.post(f"/api/m/chats/{cid}/message", json={"body": "Hello"})
    world.go(3600)
    M.sweep()
    assert world.user.get(f"/api/m/chats/{cid}").json()["charged"] == 2000
    world.check_books()


def test_queue_one_chat_at_a_time_and_no_show(world):
    approve(world)
    ravi = world.person("Ravi")
    first, second = ask(world).json()["id"], None
    world.go(1)
    second = ask(world, ravi).json()["id"]
    assert ask(world).status_code == 409
    assert ravi.get(f"/api/m/chats/{second}").json()["ahead"] == 1
    assert world.guru.post("/api/m/desk/accept", json={"chat": first}).status_code == 200
    assert world.guru.post("/api/m/desk/accept", json={"chat": second}).status_code == 409
    world.go(121)
    assert world.user.get(f"/api/m/chats/{first}").json()["reason"] == "not_joined"
    assert world.user.get("/api/m/me").json()["free"] is True
    assert world.guru.post("/api/m/desk/accept", json={"chat": second}).status_code == 200


def test_contact_details_hidden(world):
    approve(world)
    cid = begin(world)
    for body in ("call 98765 43210", "+91-9876543210", "me@site.com", "wa.me/123"):
        assert world.guru.post(f"/api/m/chats/{cid}/message", json={"body": body}).json()["hidden"]
    assert not world.guru.post(f"/api/m/chats/{cid}/message", json={"body": "Born 1990, dasha till 2031-05-12"}).json()["hidden"]


def test_refund_rating_and_payout(world):
    approve(world)
    no_free(world)
    world.user.post("/api/m/wallet/test", json={"amount": 50000})
    ids = []
    for _ in range(2):
        cid = begin(world)
        world.guru.post(f"/api/m/chats/{cid}/message", json={"body": "Hello"})
        world.user.post(f"/api/m/chats/{cid}/end", json={})
        ids.append(cid)
        world.go(2)
    assert world.user.post(f"/api/m/chats/{ids[0]}/rate", json={"rating": 6}).status_code == 422
    world.user.post(f"/api/m/chats/{ids[0]}/rate", json={"rating": 4, "review": "Helpful"})
    p = world.user.get(f"/api/m/astrologers/{world.gid}").json()
    assert (p["rating"], p["latest"][0]["name"]) == (4.0, "Asha")
    assert world.user.post(f"/api/m/chats/{ids[0]}/refund", json={"reason": "Slow replies"}).status_code == 200
    assert world.guru.post("/api/m/desk/payout", json={"send_to": "guru@bank"}).status_code == 409
    rid = world.admin.get("/api/m/admin").json()["refunds"][0]["id"]
    assert world.admin.post("/api/m/admin/refund", json={"id": rid, "approve": True}).status_code == 200
    assert world.admin.post("/api/m/admin/refund", json={"id": rid, "approve": True}).status_code == 404
    assert world.user.get("/api/m/wallet").json()["balance"] == 48000
    assert world.guru.get("/api/m/desk").json()["earnings"] == 1000
    assert world.guru.post("/api/m/desk/payout", json={"send_to": "guru@bank"}).status_code == 200
    assert world.guru.get("/api/m/desk").json()["earnings"] == 0
    pid = world.admin.get("/api/m/admin").json()["payouts"][0]["id"]
    assert world.admin.post("/api/m/admin/payout", json={"id": pid, "paid": True, "reference": "UTR123"}).status_code == 200
    totals = world.admin.get("/api/m/admin").json()["totals"]
    assert (totals["gross"], totals["astrologers"], totals["platform"]) == (2000, 1000, 1000)
    world.check_books()
    assert world.admin.post("/api/m/admin/clear-test", json={}).status_code == 200
    assert world.user.get("/api/m/wallet").json()["balance"] == 0


def test_razorpay_credit_once_only(world, monkeypatch):
    assert world.user.post("/api/m/wallet/order", json={"amount": 10000}).status_code == 409
    monkeypatch.setattr(M, "RAZOR_ID", "id")
    monkeypatch.setattr(M, "RAZOR_SECRET", "secret")
    monkeypatch.setattr(M, "HOOK_SECRET", "hook")
    monkeypatch.setattr(M, "mode", lambda: "live")
    monkeypatch.setattr(M, "razorpay", lambda path, payload: {"id": "order_1"})
    assert world.user.post("/api/m/wallet/test", json={"amount": 10000}).status_code == 409
    assert world.user.post("/api/m/wallet/order", json={"amount": 10000}).json()["order"] == "order_1"
    good = hmac.new(b"secret", b"order_1|pay_1", hashlib.sha256).hexdigest()
    pay = dict(razorpay_order_id="order_1", razorpay_payment_id="pay_1", razorpay_signature="0" * 64)
    assert world.user.post("/api/m/wallet/verify", json=pay).status_code == 400
    assert world.guru.post("/api/m/wallet/verify", json=pay | {"razorpay_signature": good}).status_code == 404
    assert world.user.post("/api/m/wallet/verify", json=pay | {"razorpay_signature": good}).json()["balance"] == 10000
    raw = json.dumps({"event": "payment.captured", "payload": {"payment": {"entity": {"id": "pay_1", "order_id": "order_1", "amount": 10000}}}}).encode()
    sig = hmac.new(b"hook", raw, hashlib.sha256).hexdigest()
    c = TestClient(server.app)
    assert c.post("/api/m/wallet/webhook", content=raw, headers={"x-razorpay-signature": "bad"}).status_code == 400
    assert c.post("/api/m/wallet/webhook", content=raw, headers={"x-razorpay-signature": sig}).status_code == 200
    assert world.user.get("/api/m/wallet").json()["balance"] == 10000


def test_delete_account_removes_personal_data(world):
    approve(world)
    cid = begin(world)
    world.user.post(f"/api/m/chats/{cid}/message", json={"body": "private"})
    assert world.user.post("/api/m/delete-account", json={"password": "long enough"}).status_code == 409
    world.user.post(f"/api/m/chats/{cid}/end", json={})
    assert world.user.post("/api/m/delete-account", json={"password": "long enough"}).status_code == 200
    v = world.guru.get(f"/api/m/chats/{cid}").json()
    assert v["birth"] == {} and v["messages"] == [] and world.user.get("/api/m/me").json()["user"] is None


def test_photo_is_checked_and_served(world):
    import base64
    good = base64.b64encode(b"\xff\xd8\xff" + b"0" * 100 + b"\xff\xd9").decode()
    assert world.user.post("/api/m/photo", json={"jpeg": good}).status_code == 404
    assert world.guru.post("/api/m/photo", json={"jpeg": base64.b64encode(b"<svg onload=1>").decode()}).status_code == 422
    url = world.guru.post("/api/m/photo", json={"jpeg": good}).json()["photo"]
    r = world.user.get(url)
    assert r.status_code == 200 and r.headers["content-type"] == "image/jpeg"
    approve(world)
    assert world.user.get("/api/m/astrologers").json()[0]["photo"] == url and world.user.get("/api/m/me").json()["online"] == 1
