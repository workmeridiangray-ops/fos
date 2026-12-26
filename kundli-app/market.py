# SPDX-License-Identifier: AGPL-3.0-only
"""Consultation marketplace: accounts, wallet, queue, per-minute chat, payouts.

Money is in paise. Every balance change is a ledger row, so a balance always
equals the sum of its rows. Time rules live in settle(), which is safe to call
at any moment and at any interval.
"""
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import time
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Request, Response
from starlette.concurrency import run_in_threadpool

import store as storage

db = storage.Door(storage.from_env())
router = APIRouter(prefix="/api/m")
now = time.time
DEFAULTS = {"min_minutes": 5, "free_minutes": 3, "share": 50, "min_payout": 50000}
LEFT_AFTER, JOIN_WITHIN, WAIT_SEEN, ONLINE_FOR = 90, 120, 300, 150
OPEN = ("waiting", "accepted", "active")
RAZOR_ID, RAZOR_SECRET = os.environ.get("RAZORPAY_KEY_ID", ""), os.environ.get("RAZORPAY_KEY_SECRET", "")
HOOK_SECRET = os.environ.get("RAZORPAY_WEBHOOK_SECRET", "")


def mode():
    """Real money needs payment keys and a database that survives restarts."""
    return "live" if RAZOR_ID and RAZOR_SECRET and db.lasting else "test"


def space():
    """The practice space this request is in, if any."""
    return db.space.get() if isinstance(db, storage.Door) else None


def fail(status, text):
    raise HTTPException(status, text)


def uid():
    return uuid.uuid4().hex


def text(data, key, limit, low=1, label=None):
    value = data.get(key)
    if not isinstance(value, str) or not low <= len(value.strip()) <= limit:
        fail(422, f"Check the {label or key} and try again.")
    return value.strip()


def whole(data, key, low, high, label=None):
    value = data.get(key)
    if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
        fail(422, f"{(label or key).capitalize()} must be between {low} and {high}.")
    return value


def settings():
    return DEFAULTS | {r["name"]: r["value"] for r in db.all("SELECT * FROM settings")}


# ---------- accounts
def hashed(password, salt=None):
    salt = salt or secrets.token_bytes(16)
    key = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
    return salt.hex() + ":" + key.hex()


def matches(password, saved):
    return hmac.compare_digest(hashed(password, bytes.fromhex(saved.split(":")[0])), saved)


BLANK = hashed("not a real account")


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def visitor(request):
    if space():
        return db.one("SELECT * FROM users WHERE id=?", space().people[space().role])
    token = request.cookies.get("fos_login", "")
    if not token:
        return None
    return db.one("SELECT u.* FROM logins l JOIN users u ON u.id=l.user_id WHERE l.token=? AND l.expires>? AND u.blocked=0", digest(token), now())


def member(request, role=None):
    user = visitor(request) or fail(401, "Please sign in first.")
    if role and role not in areas(user):
        fail(403, "This area is for the site owner." if role == "admin" else "You don’t have access to this area.")
    return user


AREAS = ("recruiter", "support", "finance")


def areas(user):
    """Which parts of the office this person may open."""
    if user["role"] == "admin":
        return ("admin", *AREAS)
    row = db.one("SELECT roles FROM staff WHERE id=?", user["id"])
    return tuple(json.loads(row["roles"])) if row else ()


def sign_in(user_id, request, response):
    token = secrets.token_urlsafe(32)
    db.run("DELETE FROM logins WHERE expires<?", now())
    db.run("INSERT INTO logins VALUES(?,?,?)", digest(token), user_id, now() + 30 * 86400)
    local = request.headers.get("host", "").startswith(("localhost", "127.", "test"))
    response.set_cookie("fos_login", token, max_age=30 * 86400, httponly=True, secure=not local, samesite="lax", path="/")


def real_only():
    if space():
        fail(409, "You’re in practice mode. Leave it first to use a real account.")


def noted(actor, action, target):
    db.run("INSERT INTO audit VALUES(?,?,?,?,?)", uid(), actor, action, target, now())


# ---------- money
def balance(user_id, account="wallet", kind=None):
    row = db.one("SELECT balance FROM wallets WHERE user_id=? AND account=? AND mode=?", user_id, account, kind or mode())
    return row["balance"] if row else 0


def post(user_id, account, kind_mode, kind, amount, ref, at=None):
    """Add to a ledger line and its balance together."""
    if not amount:
        return
    db.run("INSERT INTO wallets VALUES(?,?,?,?) ON CONFLICT(user_id,account,mode) DO UPDATE SET balance=wallets.balance+excluded.balance", user_id, account, kind_mode, amount)
    db.run("INSERT INTO ledger VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(user_id,account,mode,kind,ref) DO UPDATE SET amount=ledger.amount+excluded.amount", uid(), user_id, account, kind_mode, kind, amount, ref, at or now())


def bill(chat, minutes):
    """Make the chat's paid minutes exactly this many, moving money either way."""
    change = minutes - chat["paid_minutes"]
    if change:
        post(chat["customer"], "wallet", chat["mode"], "chat", -change * chat["rate"], chat["id"])
        post(chat["astrologer"], "earnings", chat["mode"], "chat", minutes * chat["rate"] * chat["share"] // 100 - chat["paid_minutes"] * chat["rate"] * chat["share"] // 100, chat["id"])
        db.run("UPDATE chats SET paid_minutes=? WHERE id=?", minutes, chat["id"])
        chat["paid_minutes"] = minutes


# ---------- chat life cycle
def close(chat, state, reason, at):
    db.run("UPDATE chats SET state=?,reason=?,ended=? WHERE id=?", state, reason, at, chat["id"])
    chat.update(state=state, reason=reason, ended=at)


def begun(chat, at):
    """How many minutes have begun by a moment. A minute is billed as it starts."""
    return max(1, int((at - chat["started"]) // 60) + 1)


def settle(chat, at=None):
    at = at or now()
    if chat["state"] == "waiting" and at - chat["seen_customer"] > WAIT_SEEN:
        close(chat, "missed", "customer_left", at)
    elif chat["state"] == "accepted" and at - chat["accepted"] > JOIN_WITHIN:
        close(chat, "missed", "not_joined", at)
    elif chat["state"] == "active":
        stop, reason = at, None
        for who in ("customer", "astrologer"):
            seen = chat["seen_" + who]
            if at - seen > LEFT_AFTER and (reason is None or seen < stop):
                stop, reason = max(seen, chat["started"]), who + "_left"
        due = max(0, begun(chat, stop) - chat["free_minutes"])
        while chat["paid_minutes"] < due:
            if balance(chat["customer"], kind=chat["mode"]) < chat["rate"]:
                stop, reason = chat["started"] + 60 * (chat["free_minutes"] + chat["paid_minutes"]), "balance"
                break
            bill(chat, chat["paid_minutes"] + 1)
        if reason:
            finish(chat, reason, stop)
    return chat


def finish(chat, reason, stop):
    due = max(0, begun(chat, stop) - chat["free_minutes"])
    if not chat["replies"]:
        due = 0  # nobody pays for an astrologer who never answered
    if due < chat["paid_minutes"]:
        bill(chat, due)
    close(chat, "ended", reason, stop)


def sweep():
    with db.tx():
        for chat in db.all("SELECT * FROM chats WHERE state IN ('waiting','accepted','active')"):
            settle(chat)


def busy(astrologer):
    return db.one("SELECT id FROM chats WHERE astrologer=? AND state IN ('accepted','active')", astrologer)


def seconds_left(chat):
    if chat["state"] != "active":
        return None
    minutes = chat["free_minutes"] + chat["paid_minutes"] + balance(chat["customer"], kind=chat["mode"]) // chat["rate"]
    return max(0, int(chat["started"] + 60 * minutes - now()))


def prefs(id):
    row = db.one("SELECT data FROM prefs WHERE id=?", id)
    return json.loads(row["data"]) if row else {}


def india(at=None):
    return datetime.fromtimestamp(at or now(), timezone(timedelta(hours=5, minutes=30)))


def presence(row):
    if not row["online"] or now() - row["seen"] > ONLINE_FOR:
        return "offline"
    p = prefs(row["id"])
    if india().date().isoformat() in p.get("holidays", []):
        return "offline"
    if p.get("daily") and db.one("SELECT COUNT(*) AS n FROM chats WHERE astrologer=? AND state='ended' AND created>?", row["id"], now() - 86400)["n"] >= p["daily"]:
        return "offline"
    if busy(row["id"]):
        return "busy"
    if p.get("pause"):  # a short rest between chats
        last = db.one("SELECT MAX(ended) AS n FROM chats WHERE astrologer=? AND state='ended'", row["id"])["n"]
        if last and now() - last < p["pause"] * 60:
            return "busy"
    return "online"


def price(row, p=None):
    """The rate today, after any offer the astrologer is running."""
    offer = (prefs(row["id"]) if p is None else p).get("offer") or {}
    return row["rate"] * (100 - offer["percent"]) // 100 if offer and offer["until"] >= india().date().isoformat() else row["rate"]


def photo_of(astrologer):
    row = db.one("SELECT version FROM photos WHERE id=?", astrologer)
    return f"/api/m/photo/{astrologer}?v={row['version']}" if row else None


def wait_for(row, waiting):
    """Rough minutes until free: people ahead times this astrologer's usual chat."""
    ahead = waiting + bool(busy(row["id"]))
    if not ahead:
        return 0
    usual = db.one("SELECT AVG(ended-started) AS n FROM chats WHERE astrologer=? AND state='ended' AND replies>0", row["id"])["n"]
    return max(1, round(ahead * (float(usual) / 60 if usual else 10)))


def card(row, full=False):
    marks = db.one("SELECT COUNT(rating) AS reviews, AVG(rating) AS rating, COUNT(*) AS chats FROM chats WHERE astrologer=? AND state='ended' AND mode=?", row["id"], mode())
    waiting = db.one("SELECT COUNT(*) AS n FROM chats WHERE astrologer=? AND state='waiting'", row["id"])["n"]
    out = {k: row[k] for k in ("id", "name", "years", "rate", "bio")} | {
        "skills": json.loads(row["skills"]), "languages": json.loads(row["languages"]), "status": presence(row), "waiting": waiting,
        "photo": photo_of(row["id"]), "wait": wait_for(row, waiting), "reviews": marks["reviews"], "rating": round(float(marks["rating"]), 1) if marks["rating"] else None, "chats": marks["chats"]}
    p, more = prefs(row["id"]), db.one("SELECT stage,details FROM applications WHERE id=?", row["id"])
    details = json.loads(more["details"]) if more else {}
    out |= {"rate": price(row, p), "was": row["rate"], "offer_until": p["offer"]["until"] if price(row, p) < row["rate"] else None, "topics": details.get("topics", []),
            "badge": "trial" if more and more["stage"] == "trial" else "top" if marks["chats"] >= 50 and out["rating"] and out["rating"] >= 4.7 else "verified"}
    if full:
        out |= {"hours": p.get("hours", {}), "method": details.get("method", ""), "remedies": details.get("remedies", ""), "avoid": details.get("avoid", ""), "free_chat": p.get("free_ok", True)}
        out["latest"] = db.all("SELECT c.rating,c.review,c.ended,u.name FROM chats c JOIN users u ON u.id=c.customer WHERE c.astrologer=? AND c.rating IS NOT NULL AND c.mode=? ORDER BY c.ended DESC LIMIT 20", row["id"], mode())
        for r in out["latest"]:
            r["name"] = r["name"].split()[0]
    return out


def chat_view(chat, user):
    mine = "customer" if chat["customer"] == user["id"] else "astrologer"
    a = db.one("SELECT name FROM astrologers WHERE id=?", chat["astrologer"])
    c = db.one("SELECT name FROM users WHERE id=?", chat["customer"])
    out = {k: chat[k] for k in ("id", "state", "topic", "rate", "free_minutes", "paid_minutes", "created", "started", "ended", "reason", "rating", "review", "mode", "refunded")}
    out |= {"me": mine, "astrologer": {"id": chat["astrologer"], "name": a["name"] if a else "Astrologer", "photo": photo_of(chat["astrologer"])}, "customer": {"name": c["name"].split()[0] if c else "Customer"},
            "birth": json.loads(chat["birth"]), "now": now(), "seconds_left": seconds_left(chat), "charged": chat["paid_minutes"] * chat["rate"]}
    if mine == "astrologer":
        out["earned"] = chat["paid_minutes"] * chat["rate"] * chat["share"] // 100
    else:
        out["balance"] = balance(user["id"], kind=chat["mode"])
        refund = db.one("SELECT state FROM refunds WHERE chat=?", chat["id"])
        out["refund"] = refund["state"] if refund else None
    if chat["state"] == "waiting":
        out["ahead"] = db.one("SELECT COUNT(*) AS n FROM chats WHERE astrologer=? AND state='waiting' AND created<?", chat["astrologer"], chat["created"])["n"]
        row = db.one("SELECT * FROM astrologers WHERE id=?", chat["astrologer"])
        out["astrologer"]["status"] = presence(row) if row else "offline"
        out["wait"] = wait_for(row, out["ahead"]) if row else 0
    return out


# ---------- request plumbing
def same_site(request):
    origin = request.headers.get("origin")
    if origin and origin.split("://", 1)[-1] != request.headers.get("host"):
        fail(403, "Open the site directly and try again.")
    if "application/json" not in request.headers.get("content-type", ""):
        fail(415, "Send JSON.")


async def body(request):
    same_site(request)
    try:
        data = json.loads(await request.body())
    except ValueError:
        fail(422, "Check the form and try again.")
    return data if isinstance(data, dict) else fail(422, "Check the form and try again.")


def route(method, path, role=None, open_to_all=False):
    """Register work(user, data, request, response) inside one transaction."""
    def add(work):
        async def handler(request: Request, response: Response):
            data = await body(request) if method == "POST" else dict(request.query_params)
            data |= request.path_params

            def job():
                with db.tx():
                    user = visitor(request) if open_to_all else member(request, role)
                    return work(user, data, request, response)
            return await run_in_threadpool(job)
        router.add_api_route(path, handler, methods=[method])
        return work
    return add


limiter = None  # set by server.py


def slow(request, bucket, count):
    if limiter:
        limiter(request, bucket, count)


# ---------- account routes
@route("GET", "/me", open_to_all=True)
def me(user, data, request, response):
    s = settings()
    online = sum(presence(r) == "online" for r in db.all("SELECT * FROM astrologers WHERE status='approved' AND online=1"))
    out = {"online": online, "mode": mode(), "lasting": db.lasting, "min_minutes": s["min_minutes"], "free_minutes": s["free_minutes"], "share": s["share"], "user": None, "practice": space().role if space() else None}
    if user:
        a = db.one("SELECT status FROM astrologers WHERE id=?", user["id"])
        current = db.one("SELECT id FROM chats WHERE customer=? AND state IN ('waiting','accepted','active')", user["id"])
        out |= {"user": {"name": user["name"], "email": user["email"], "admin": user["role"] == "admin", "areas": areas(user), "astrologer": a["status"] if a else None},
                "balance": balance(user["id"]), "free": not user["free_used"] and s["free_minutes"] > 0, "open_chat": current["id"] if current else None}
    return out


@route("POST", "/signup", open_to_all=True)
def signup(user, data, request, response):
    real_only()
    slow(request, "auth", 12)
    name, email = text(data, "name", 80), text(data, "email", 160, 5).lower()
    password = text(data, "password", 200, 8, "password (at least 8 characters)")
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        fail(422, "Check the email address.")
    if data.get("adult") is not True:
        fail(422, "You need to be 18 or older to use consultations.")
    if db.one("SELECT id FROM users WHERE email=?", email):
        fail(409, "That email already has an account. Sign in instead.")
    new = uid()
    db.run("INSERT INTO users(id,email,name,password,role,created) VALUES(?,?,?,?,?,?)", new, email, name, hashed(password), "customer", now())
    sign_in(new, request, response)
    return {"ok": True}


@route("POST", "/login", open_to_all=True)
def login(user, data, request, response):
    real_only()
    slow(request, "auth", 12)
    row = db.one("SELECT * FROM users WHERE email=?", text(data, "email", 160).lower())
    if not matches(text(data, "password", 200), row["password"] if row else BLANK) or not row or row["blocked"]:
        fail(401, "Email or password is not right.")
    sign_in(row["id"], request, response)
    return {"ok": True}


@route("POST", "/logout", open_to_all=True)
def logout(user, data, request, response):
    real_only()
    db.run("DELETE FROM logins WHERE token=?", digest(request.cookies.get("fos_login", "")))
    response.delete_cookie("fos_login", path="/")
    return {"ok": True}


@route("POST", "/delete-account")
def delete_account(user, data, request, response):
    real_only()
    if not matches(text(data, "password", 200), user["password"]):
        fail(401, "The password is not right.")
    if db.one("SELECT id FROM chats WHERE (customer=? OR astrologer=?) AND state IN ('waiting','accepted','active')", user["id"], user["id"]):
        fail(409, "End your open chat first.")
    if balance(user["id"], kind="live") > 0 or balance(user["id"], "earnings", "live") > 0:
        fail(409, "There is still money in this account. Ask support to settle it first.")
    # Keep amounts for the accounts, remove everything personal.
    db.run("DELETE FROM messages WHERE chat IN (SELECT id FROM chats WHERE customer=?)", user["id"])
    db.run("UPDATE messages SET body='' WHERE sender=?", user["id"])
    db.run("UPDATE chats SET birth='{}',review='',topic='' WHERE customer=?", user["id"])
    for table in ("applications", "papers", "prefs", "staff"):
        db.run(f"DELETE FROM {table} WHERE id=?", user["id"])
    for table in ("contacts", "notes"):
        db.run(f"DELETE FROM {table} WHERE customer=? OR astrologer=?", user["id"], user["id"])
    db.run("DELETE FROM changes WHERE astrologer=?", user["id"])
    db.run("DELETE FROM ticket_lines WHERE ticket IN (SELECT id FROM tickets WHERE user_id=?)", user["id"])
    db.run("DELETE FROM tickets WHERE user_id=?", user["id"])
    db.run("DELETE FROM astrologers WHERE id=?", user["id"])
    db.run("DELETE FROM photos WHERE id=?", user["id"])
    db.run("DELETE FROM logins WHERE user_id=?", user["id"])
    db.run("UPDATE users SET email=?,name='Deleted user',password=?,role='customer',blocked=1 WHERE id=?", "deleted:" + user["id"], BLANK, user["id"])
    response.delete_cookie("fos_login", path="/")
    return {"ok": True}


# ---------- directory
@route("GET", "/astrologers", open_to_all=True)
def directory(user, data, request, response):
    rows = [card(r) for r in db.all("SELECT * FROM astrologers WHERE status='approved'")]
    return sorted(rows, key=lambda r: (("online", "busy", "offline").index(r["status"]), -(r["rating"] or 0), -r["chats"], r["name"]))


@route("GET", "/astrologers/{id}", open_to_all=True)
def profile(user, data, request, response):
    row = db.one("SELECT * FROM astrologers WHERE id=? AND status='approved'", data["id"]) or fail(404, "This astrologer isn’t available.")
    return card(row, True)


# ---------- customer chat routes
@route("POST", "/chats")
def ask(user, data, request, response):
    slow(request, "ask", 10)
    a = db.one("SELECT * FROM astrologers WHERE id=? AND status='approved'", text(data, "astrologer", 60)) or fail(404, "This astrologer isn’t available.")
    if a["id"] == user["id"]:
        fail(409, "You can’t consult yourself.")
    if presence(a) == "offline":
        fail(409, "This astrologer has just gone offline. Try another.")
    if db.one("SELECT id FROM chats WHERE customer=? AND state IN ('waiting','accepted','active')", user["id"]):
        fail(409, "You already have an open chat.")
    if db.one("SELECT blocked FROM contacts WHERE astrologer=? AND customer=? AND blocked=1", a["id"], user["id"]):
        fail(409, "This astrologer can’t take this request. Try another.")
    s, p = settings(), prefs(a["id"])
    cost = price(a, p)
    free = s["free_minutes"] if not user["free_used"] and p.get("free_ok", True) else 0
    if not free and balance(user["id"]) < cost * s["min_minutes"]:
        fail(402, f"Add money first. You need at least ₹{cost * s['min_minutes'] / 100:g}, enough for {s['min_minutes']} minutes.")
    b = data.get("birth")
    if not isinstance(b, dict):
        fail(422, "Add the birth details.")
    birth = {k: text(b, k, 300, label="birth details") for k in ("date", "time", "place", "timezone")}
    for k, edge in (("latitude", 90), ("longitude", 180)):
        v = b.get(k)
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not -edge <= v <= edge:
            fail(422, "Pick the birthplace from the list.")
        birth[k] = v
    new = uid()
    db.run("INSERT INTO chats(id,customer,astrologer,mode,state,topic,birth,rate,share,free_minutes,created,seen_customer) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
           new, user["id"], a["id"], mode(), "waiting", text(data, "topic", 500), json.dumps(birth), cost, a["share"], free, now(), now())
    return {"id": new}


def involved(user, data):
    chat = db.one("SELECT * FROM chats WHERE id=?", data["id"])
    if not chat or user["id"] not in (chat["customer"], chat["astrologer"]):
        fail(404, "Chat not found.")
    return chat


@route("GET", "/chats")
def history(user, data, request, response):
    return [chat_view(settle(c), user) for c in db.all("SELECT * FROM chats WHERE customer=? ORDER BY created DESC LIMIT 50", user["id"])]


@route("GET", "/chats/{id}")
def look(user, data, request, response):
    if space():
        space().play(data["id"])
    chat, at = settle(involved(user, data)), now()
    side = "customer" if chat["customer"] == user["id"] else "astrologer"
    if chat["state"] in OPEN:
        db.run(f"UPDATE chats SET seen_{side}=? WHERE id=?", at, chat["id"])
        chat["seen_" + side] = at
        if side == "astrologer":
            db.run("UPDATE astrologers SET seen=? WHERE id=?", at, user["id"])
        # The clock starts only when both people are in the room.
        if chat["state"] == "accepted" and side == "customer":
            db.run("UPDATE chats SET state='active',started=?,seen_astrologer=? WHERE id=?", at, at, chat["id"])
            if chat["free_minutes"]:
                db.run("UPDATE users SET free_used=1 WHERE id=?", user["id"])
            chat.update(state="active", started=at, seen_astrologer=at)
            settle(chat, at)
    after = int(data["after"]) if str(data.get("after", "")).isdigit() else 0
    return chat_view(chat, user) | {"messages": [
        {"n": m["n"], "mine": m["sender"] == user["id"], "body": m["body"], "at": m["created"]}
        for m in db.all("SELECT * FROM messages WHERE chat=? AND n>? ORDER BY n LIMIT 500", chat["id"], after)]}


HIDDEN = "[contact details hidden]"
CONTACT = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+|(?:https?://|www\.|wa\.me/|t\.me/)\S+|(?<!\d)(?:\+?91[\s-]?)?[6-9](?:[\s-]?\d){9}(?!\d)", re.I)


@route("POST", "/chats/{id}/message")
def say(user, data, request, response):
    slow(request, "say", 60)
    chat = settle(involved(user, data))
    if chat["state"] != "active":
        fail(409, "This chat isn’t open.")
    clean = CONTACT.sub(HIDDEN, text(data, "body", 2000, label="message"))
    n = db.one("SELECT COALESCE(MAX(n),0)+1 AS n FROM messages WHERE chat=?", chat["id"])["n"]
    db.run("INSERT INTO messages VALUES(?,?,?,?,?)", chat["id"], n, user["id"], clean, now())
    if user["id"] == chat["astrologer"]:
        db.run("UPDATE chats SET replies=replies+1 WHERE id=?", chat["id"])
    return {"n": n, "hidden": HIDDEN in clean}


@route("POST", "/chats/{id}/end")
def end(user, data, request, response):
    chat = settle(involved(user, data))
    side = "customer" if chat["customer"] == user["id"] else "astrologer"
    if chat["state"] == "active":
        finish(chat, side + "_ended", now())
    elif chat["state"] in OPEN:
        close(chat, "missed", side + "_cancelled", now())
    return chat_view(chat, user)


@route("POST", "/chats/{id}/rate")
def rate(user, data, request, response):
    chat = involved(user, data)
    if chat["customer"] != user["id"] or chat["state"] != "ended" or not chat["replies"]:
        fail(409, "Only finished chats can be rated.")
    review = data.get("review") if isinstance(data.get("review"), str) else ""
    db.run("UPDATE chats SET rating=?,review=? WHERE id=?", whole(data, "rating", 1, 5), CONTACT.sub(HIDDEN, review.strip()[:600]), chat["id"])
    return {"ok": True}


@route("POST", "/chats/{id}/refund")
def ask_refund(user, data, request, response):
    chat = involved(user, data)
    if chat["customer"] != user["id"] or chat["state"] != "ended" or not chat["paid_minutes"]:
        fail(409, "There is nothing to refund on this chat.")
    if now() - chat["ended"] > 3 * 86400:
        fail(409, "Refunds can be asked for within 3 days of the chat.")
    if db.one("SELECT id FROM refunds WHERE chat=?", chat["id"]):
        fail(409, "You’ve already asked about this chat.")
    db.run("INSERT INTO refunds VALUES(?,?,?,?,?,?)", uid(), chat["id"], user["id"], text(data, "reason", 600, 5), "open", now())
    return {"ok": True}


# ---------- wallet
@route("GET", "/wallet")
def wallet(user, data, request, response):
    return {"mode": mode(), "balance": balance(user["id"]), "key": RAZOR_ID if mode() == "live" else None,
            "lines": db.all("SELECT kind,amount,created FROM ledger WHERE user_id=? AND account='wallet' AND mode=? ORDER BY created DESC LIMIT 100", user["id"], mode())}


@route("POST", "/wallet/test")
def test_credit(user, data, request, response):
    if mode() != "test":
        fail(409, "Test credits are off now that real payments are on.")
    if balance(user["id"]) >= 200000:
        fail(409, "You have plenty of test credits already.")
    post(user["id"], "wallet", "test", "test", whole(data, "amount", 100, 100000), uid())
    return {"balance": balance(user["id"])}


def razorpay(path, payload):
    call = urllib.request.Request("https://api.razorpay.com/v1" + path, json.dumps(payload).encode(), {
        "Content-Type": "application/json", "Authorization": "Basic " + base64.b64encode(f"{RAZOR_ID}:{RAZOR_SECRET}".encode()).decode()})
    with urllib.request.urlopen(call, timeout=20) as reply:
        return json.loads(reply.read())


@router.post("/wallet/order")
async def order(request: Request):
    data = await body(request)

    def job():
        with db.tx():
            user = member(request)
            slow(request, "order", 10)
        if mode() != "live":
            fail(409, "Payments aren’t switched on yet.")
        amount = whole(data, "amount", 5000, 1000000)
        try:
            made = razorpay("/orders", {"amount": amount, "currency": "INR", "receipt": uid()[:30]})
        except Exception:
            fail(502, "The payment service didn’t answer. Nothing was charged. Try again.")
        with db.tx():
            db.run("INSERT INTO topups(id,user_id,amount,state,created) VALUES(?,?,?,?,?)", made["id"], user["id"], amount, "open", now())
        return {"order": made["id"], "amount": amount, "key": RAZOR_ID, "email": user["email"], "name": user["name"]}
    return await run_in_threadpool(job)


def credit(order_id, payment, amount=None):
    """Credit an order once, whichever of checkout or webhook arrives first."""
    row = db.one("SELECT * FROM topups WHERE id=?", order_id)
    if not row or (amount is not None and amount != row["amount"]):
        return False
    if row["state"] != "paid":
        db.run("UPDATE topups SET state='paid',payment=? WHERE id=?", payment, order_id)
        post(row["user_id"], "wallet", "live", "topup", row["amount"], order_id)
    return True


def signed(message, signature, secret):
    return bool(secret) and hmac.compare_digest(hmac.new(secret.encode(), message, hashlib.sha256).hexdigest(), signature or "")


@route("POST", "/wallet/verify")
def verify(user, data, request, response):
    order_id, payment = text(data, "razorpay_order_id", 80), text(data, "razorpay_payment_id", 80)
    if not signed(f"{order_id}|{payment}".encode(), data.get("razorpay_signature"), RAZOR_SECRET):
        fail(400, "The payment could not be confirmed.")
    row = db.one("SELECT user_id FROM topups WHERE id=?", order_id)
    if not row or row["user_id"] != user["id"] or not credit(order_id, payment):
        fail(404, "Payment not found.")
    return {"balance": balance(user["id"])}


@router.post("/wallet/webhook")
async def webhook(request: Request):
    raw = await request.body()
    if not signed(raw, request.headers.get("x-razorpay-signature"), HOOK_SECRET):
        fail(400, "Bad signature.")
    event = json.loads(raw)
    if event.get("event") == "payment.captured":
        p = event["payload"]["payment"]["entity"]

        def job():
            with db.tx():
                credit(p.get("order_id") or "", p["id"], p["amount"])
        await run_in_threadpool(job)
    return {"ok": True}


# ---------- astrologer desk
def listed(data, key):
    items = data.get(key)
    if not isinstance(items, list) or not 1 <= len(items) <= 8 or not all(isinstance(i, str) and 1 <= len(i.strip()) <= 40 for i in items):
        fail(422, f"Add between 1 and 8 {key}.")
    return json.dumps([i.strip() for i in items], ensure_ascii=False)


@route("POST", "/photo")
def save_photo(user, data, request, response):
    slow(request, "photo", 10)
    desk_owner(user)
    raw = data.get("jpeg")
    try:
        picture = base64.b64decode(raw, validate=True) if isinstance(raw, str) else b""
    except ValueError:
        picture = b""
    if not (picture.startswith(b"\xff\xd8\xff") and picture.endswith(b"\xff\xd9") and len(picture) <= 45000):
        fail(422, "Use a JPG or PNG photo.")
    db.run("INSERT INTO photos VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,version=excluded.version", user["id"], raw, int(now()))
    return {"photo": photo_of(user["id"])}


@router.get("/photo/{id}")
async def show_photo(id: str):
    def job():
        with db.tx():
            return db.one("SELECT data FROM photos WHERE id=?", id)
    row = await run_in_threadpool(job) or fail(404, "No photo.")
    return Response(base64.b64decode(row["data"]), media_type="image/jpeg", headers={"Cache-Control": "public, max-age=86400"})


def desk_owner(user):
    a = db.one("SELECT * FROM astrologers WHERE id=?", user["id"]) or fail(404, "Apply to join as an astrologer first.")
    return a


@route("GET", "/desk")
def desk(user, data, request, response):
    a = desk_owner(user)
    if space():
        space().visit(a)
    db.run("UPDATE astrologers SET seen=? WHERE id=?", now(), user["id"])
    chats = [settle(c) for c in db.all("SELECT * FROM chats WHERE astrologer=? AND state IN ('waiting','accepted','active') ORDER BY created", user["id"])]
    done = db.all("SELECT * FROM chats WHERE astrologer=? AND state IN ('ended','missed') ORDER BY created DESC LIMIT 30", user["id"])
    return {"profile": {k: a[k] for k in ("name", "status", "note", "rate", "share", "bio", "years")} | {"photo": photo_of(user["id"]), "online": bool(a["online"]), "skills": json.loads(a["skills"]), "languages": json.loads(a["languages"])},
            "paid_to": json.loads(papers["hint"])["pay"] if (papers := db.one("SELECT hint FROM papers WHERE id=? AND state='verified'", user["id"])) else None,
            "mode": mode(), "queue": [chat_view(c, user) for c in chats if c["state"] in OPEN], "recent": [chat_view(c, user) for c in done],
            "earnings": balance(user["id"], "earnings"), "min_payout": settings()["min_payout"],
            "payouts": db.all("SELECT amount,state,reference,created FROM payouts WHERE astrologer=? AND mode=? ORDER BY created DESC LIMIT 30", user["id"], mode())}


@route("POST", "/desk/online")
def go_online(user, data, request, response):
    if desk_owner(user)["status"] != "approved":
        fail(403, "Your profile hasn’t been approved yet.")
    db.run("UPDATE astrologers SET online=?,seen=? WHERE id=?", int(data.get("online") is True), now(), user["id"])
    return {"ok": True}


@route("POST", "/desk/accept")
def accept(user, data, request, response):
    if desk_owner(user)["status"] != "approved":
        fail(403, "Your profile hasn’t been approved yet.")
    chat = settle(involved(user, {"id": text(data, "chat", 60)}))
    if chat["astrologer"] != user["id"] or chat["state"] != "waiting":
        fail(409, "This request is no longer waiting.")
    if busy(user["id"]):
        fail(409, "Finish your current chat first.")
    db.run("UPDATE chats SET state='accepted',accepted=?,seen_astrologer=? WHERE id=?", now(), now(), chat["id"])
    return {"id": chat["id"]}


@route("POST", "/desk/payout")
def ask_payout(user, data, request, response):
    desk_owner(user)
    amount, low = balance(user["id"], "earnings"), settings()["min_payout"]
    if amount < low:
        fail(409, f"Payouts start at ₹{low / 100:g}.")
    if db.one("SELECT id FROM refunds r WHERE state='open' AND chat IN (SELECT id FROM chats WHERE astrologer=?)", user["id"]):
        fail(409, "A refund request on one of your chats is being reviewed. Try again after that.")
    p = db.one("SELECT * FROM papers WHERE id=?", user["id"])
    if mode() == "live" and not (p and p["state"] == "verified"):
        fail(409, "Your PAN and payment details need to be checked before the first payout.")
    if p and p["hold"] > now():
        fail(409, "Payouts are on hold for 48 hours after a change of payment details.")
    if p and p["state"] == "verified":
        to, new = json.loads(p["hint"])["pay"], uid()  # the full details stay in the encrypted record
    else:
        to, new = text(data, "send_to", 120, 5, "UPI ID"), uid()
        if not re.fullmatch(r"[\w.\-]{2,}@[A-Za-z]{2,}", to):
            fail(422, "Enter a UPI ID, such as name@bank.")
    post(user["id"], "earnings", mode(), "payout", -amount, new)
    db.run("INSERT INTO payouts(id,astrologer,mode,amount,send_to,state,created) VALUES(?,?,?,?,?,?,?)", new, user["id"], mode(), amount, to, "open", now())
    return {"ok": True}


# ---------- owner
@route("POST", "/admin/claim")
def claim(user, data, request, response):
    slow(request, "claim", 5)
    code = os.environ.get("ADMIN_CODE", "")
    if len(code) < 16 or not hmac.compare_digest(code.encode(), text(data, "code", 200).encode()):
        fail(403, "That code is not right.")
    db.run("UPDATE users SET role='admin' WHERE id=?", user["id"])
    noted(user["id"], "claimed admin", user["id"])
    return {"ok": True}


@route("GET", "/admin", role="admin")
def overview(user, data, request, response):
    m = mode()
    took = db.one("SELECT COALESCE(SUM(paid_minutes*rate),0) AS gross, COALESCE(SUM(paid_minutes),0) AS minutes, COUNT(*) AS chats FROM chats WHERE state='ended' AND refunded=0 AND mode=?", m)
    paid = db.one("SELECT COALESCE(SUM(amount),0) AS n FROM ledger WHERE account='earnings' AND mode=? AND kind IN ('chat','refund')", m)["n"]
    name = "SELECT name FROM astrologers WHERE id="
    return {"mode": m, "lasting": db.lasting, "keys": bool(RAZOR_ID and RAZOR_SECRET), "webhook": bool(HOOK_SECRET), "papers": bool(os.environ.get("PAPERS_KEY")), "settings": settings(),
            "totals": {"gross": int(took["gross"]), "minutes": int(took["minutes"]), "chats": took["chats"], "astrologers": int(paid), "platform": int(took["gross"]) - int(paid),
                       "held": int(db.one("SELECT COALESCE(SUM(balance),0) AS n FROM wallets WHERE account='wallet' AND mode=?", m)["n"]), "customers": db.one("SELECT COUNT(*) AS n FROM users WHERE blocked=0")["n"]},
            "astrologers": [{k: a[k] for k in ("id", "name", "years", "bio", "rate", "share", "status", "note", "created", "email")} | {"skills": json.loads(a["skills"]), "languages": json.loads(a["languages"]), "photo": photo_of(a["id"]), "presence": presence(a), "owed": balance(a["id"], "earnings")}
                            for a in db.all("SELECT a.*,u.email FROM astrologers a JOIN users u ON u.id=a.id ORDER BY a.created DESC")],
            "refunds": db.all(f"SELECT r.id,r.chat,r.reason,r.state,r.created,c.paid_minutes*c.rate AS amount,c.reason AS ended,c.replies,({name}c.astrologer) AS astrologer FROM refunds r JOIN chats c ON c.id=r.chat ORDER BY r.created DESC LIMIT 50"),
            "payouts": db.all(f"SELECT p.*,({name}p.astrologer) AS name FROM payouts p ORDER BY p.created DESC LIMIT 50"),
            "chats": db.all(f"SELECT c.id,c.state,c.reason,c.created,c.paid_minutes,c.paid_minutes*c.rate AS amount,c.rating,c.mode,({name}c.astrologer) AS astrologer FROM chats c ORDER BY c.created DESC LIMIT 50")}


@route("POST", "/admin/astrologer", role="admin")
def review(user, data, request, response):
    a = db.one("SELECT * FROM astrologers WHERE id=?", text(data, "id", 60)) or fail(404, "Astrologer not found.")
    status = data.get("status")
    if status not in ("approved", "rejected", "suspended"):
        fail(422, "Choose approve, reject or suspend.")
    note = data.get("note") if isinstance(data.get("note"), str) else ""
    if status == "approved" and a["status"] == "applied":
        if data.get("skip") is not True:
            fail(409, "Move them through the joining steps, or choose to approve without the steps.")
        db.run("UPDATE applications SET stage='live',note='',updated=? WHERE id=?", now(), a["id"])
        noted(user["id"], "approved without the joining steps", a["id"])
    db.run("UPDATE astrologers SET status=?,rate=?,share=?,note=?,online=CASE WHEN ?='approved' THEN online ELSE 0 END WHERE id=?",
           status, whole(data, "rate", 500, 50000, "rate"), whole(data, "share", 1, 100, "share"), note.strip()[:500], status, a["id"])
    noted(user["id"], status, a["id"])
    return {"ok": True}


@route("POST", "/admin/refund", role="support")
def decide(user, data, request, response):
    r = db.one("SELECT * FROM refunds WHERE id=? AND state='open'", text(data, "id", 60)) or fail(404, "This request is already closed.")
    chat = db.one("SELECT * FROM chats WHERE id=?", r["chat"])
    if data.get("approve") is True:
        post(chat["customer"], "wallet", chat["mode"], "refund", chat["paid_minutes"] * chat["rate"], chat["id"])
        post(chat["astrologer"], "earnings", chat["mode"], "refund", -(chat["paid_minutes"] * chat["rate"] * chat["share"] // 100), chat["id"])
        db.run("UPDATE chats SET refunded=1 WHERE id=?", chat["id"])
    db.run("UPDATE refunds SET state=? WHERE id=?", "approved" if data.get("approve") is True else "declined", r["id"])
    noted(user["id"], "refund " + ("approved" if data.get("approve") is True else "declined"), chat["id"])
    return {"ok": True}


@route("POST", "/admin/payout", role="finance")
def pay(user, data, request, response):
    p = db.one("SELECT * FROM payouts WHERE id=? AND state='open'", text(data, "id", 60)) or fail(404, "This payout is already closed.")
    if data.get("paid") is True:
        db.run("UPDATE payouts SET state='paid',reference=? WHERE id=?", text(data, "reference", 120, 3, "payment reference"), p["id"])
    else:
        post(p["astrologer"], "earnings", p["mode"], "payout", p["amount"], p["id"])
        db.run("UPDATE payouts SET state='returned' WHERE id=?", p["id"])
    noted(user["id"], "payout " + ("paid" if data.get("paid") is True else "returned"), p["id"])
    return {"ok": True}


@route("POST", "/admin/settings", role="admin")
def change(user, data, request, response):
    for name, low, high in (("min_minutes", 1, 30), ("free_minutes", 0, 10), ("share", 1, 100), ("min_payout", 0, 1000000)):
        db.run("INSERT INTO settings VALUES(?,?) ON CONFLICT(name) DO UPDATE SET value=excluded.value", name, whole(data, name, low, high, name.replace("_", " ")))
    noted(user["id"], "changed settings", "")
    return {"ok": True}


@route("POST", "/admin/clear-test", role="admin")
def clear_test(user, data, request, response):
    if db.one("SELECT id FROM chats WHERE mode='test' AND state IN ('waiting','accepted','active')"):
        fail(409, "A test chat is still open. End it first.")
    for table in ("messages", "refunds", "quality"):
        db.run(f"DELETE FROM {table} WHERE chat IN (SELECT id FROM chats WHERE mode='test')")
    for table in ("chats", "ledger", "wallets", "payouts"):
        db.run(f"DELETE FROM {table} WHERE mode='test'")
    db.run("UPDATE users SET free_used=0 WHERE id NOT IN (SELECT customer FROM chats)")
    noted(user["id"], "cleared test data", "")
    return {"ok": True}
